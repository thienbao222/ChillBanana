import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    order: { findFirst: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn() },
    paymentTransaction: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
    trackingLog: { create: vi.fn() },
    paymentAttempt: { updateMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/audit", () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
}));

import {
  calculateDepositSummary,
  resolveDepositPaymentStatus,
} from "@/features/payments/policy";
import {
  settleOrderDeposit,
  settleOrderBalance,
  recordOrderRefund,
} from "@/features/payments/settlement";
import { prisma } from "@/lib/prisma";

describe("Slice 1 — Centralized Payment Settlement & <1M Rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("calculateDepositSummary & resolveDepositPaymentStatus", () => {
    it("đơn < 1.000.000 đ đã có cân nặng thu đủ 100% gồm cả cước bay và đạt PAID_100", () => {
      const summary = calculateDepositSummary({
        baseOrderCostVnd: 700_000,
        shippingFeeVnd: 120_000,
        weightKg: 0.6,
        depositPercent: 100,
        fulfillmentOrigin: "JP",
      });

      expect(summary.tier).toBe("LOW");
      expect(summary.depositPercent).toBe(100);
      expect(summary.depositAmountVnd).toBe(820_000);
      expect(summary.remainingAmountVnd).toBe(0);
      expect(summary.includesShippingInUpfront).toBe(true);

      const status = resolveDepositPaymentStatus({
        depositPercent: summary.depositPercent,
        fulfillmentOrigin: "JP",
        weightKg: 0.6,
        paidVnd: 820_000,
        totalVnd: 820_000,
      });
      expect(status).toBe("PAID_100");
    });

    it("đơn < 1.000.000 đ chưa có cân nặng (weightKg = 0) chỉ thu tiền hàng+phí và giữ ở DEPOSITED_100", () => {
      const summary = calculateDepositSummary({
        baseOrderCostVnd: 700_000,
        shippingFeeVnd: 0,
        weightKg: 0,
        depositPercent: 100,
        fulfillmentOrigin: "JP",
      });

      expect(summary.tier).toBe("LOW");
      expect(summary.depositPercent).toBe(100);
      expect(summary.depositAmountVnd).toBe(700_000);
      expect(summary.includesShippingInUpfront).toBe(false);

      const status = resolveDepositPaymentStatus({
        depositPercent: summary.depositPercent,
        fulfillmentOrigin: "JP",
        weightKg: 0,
        paidVnd: 700_000,
        totalVnd: 700_000,
      });
      expect(status).toBe("DEPOSITED_100");
    });

    it("đơn >= 1.000.000 đ chọn 100% vẫn giữ cước bay thanh toán sau và ở DEPOSITED_100", () => {
      const summary = calculateDepositSummary({
        baseOrderCostVnd: 1_100_000,
        shippingFeeVnd: 148_000,
        weightKg: 0.8,
        depositPercent: 100,
        fulfillmentOrigin: "JP",
      });

      expect(summary.tier).toBe("STANDARD");
      expect(summary.depositPercent).toBe(100);
      expect(summary.depositAmountVnd).toBe(1_100_000);
      expect(summary.remainingAmountVnd).toBe(148_000);

      const status = resolveDepositPaymentStatus({
        depositPercent: 100,
        fulfillmentOrigin: "JP",
        weightKg: 0.8,
        paidVnd: 1_100_000,
        totalVnd: 1_248_000,
      });
      expect(status).toBe("DEPOSITED_100");
    });
  });

  describe("settleOrderDeposit tracking log percentage accuracy", () => {
    it("ghi TrackingLog đúng 70% khi đơn cọc 70% (không hardcode cọc 50%)", async () => {
      let createdTrackingTitle = "";
      vi.mocked(prisma.$transaction).mockImplementationOnce(async (cb: any) => {
        const tx = {
          order: {
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
            findUniqueOrThrow: vi.fn().mockResolvedValue({
              id: "o1",
              orderCode: "CB-70",
              status: "PURCHASING_JP",
              paymentStatus: "DEPOSITED_70",
              totalVnd: 2_000_000,
              depositAmountVnd: 1_260_000,
              depositPercent: 70,
            }),
          },
          paymentTransaction: { create: vi.fn().mockResolvedValue({ id: "tx-1" }) },
          trackingLog: {
            create: vi.fn().mockImplementation(async (args: any) => {
              createdTrackingTitle = args.data.title;
              return {};
            }),
          },
          paymentAttempt: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
        };
        return cb(tx);
      });

      const res = await settleOrderDeposit({
        order: {
          id: "o1",
          orderCode: "CB-70",
          status: "PENDING_DEPOSIT",
          paymentStatus: "UNPAID",
          isPriceVerified: true,
          depositAmountVnd: 1_260_000,
          depositPercent: 70,
          totalVnd: 2_000_000,
          weightKg: 1,
          fulfillmentOrigin: "JP",
          isSandbox: false,
          reservationExpiresAt: null,
        },
        amountVnd: 1_260_000,
        provider: "VNPAY",
        reference: "VNP-70",
        actor: "vnpay-ipn",
      });

      expect(res.outcome).toBe("confirmed");
      expect(createdTrackingTitle).toContain("70%");
      expect(createdTrackingTitle).not.toContain("50%");
    });
  });

  describe("settleOrderBalance & recordOrderRefund", () => {
    it("cho phép tất toán từ DEPOSITED_100 (chờ cước bay) sang PAID_100 tại WAREHOUSE_VN", async () => {
      let updatedPaymentStatus = "";
      vi.mocked(prisma.$transaction).mockImplementationOnce(async (cb: any) => {
        const tx = {
          order: {
            updateMany: vi.fn().mockImplementation(async (args: any) => {
              updatedPaymentStatus = args.data.paymentStatus;
              return { count: 1 };
            }),
            findUniqueOrThrow: vi.fn().mockResolvedValue({
              id: "o2",
              orderCode: "CB-100-AIR",
              status: "WAREHOUSE_VN",
              paymentStatus: "PAID_100",
              totalVnd: 820_000,
            }),
          },
          paymentTransaction: {
            findMany: vi.fn().mockResolvedValue([
              { id: "tx-dep", kind: "DEPOSIT", status: "CONFIRMED", amountVnd: 700_000 },
            ]),
            create: vi.fn().mockResolvedValue({ id: "tx-bal" }),
          },
          trackingLog: { create: vi.fn().mockResolvedValue({}) },
          paymentAttempt: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
        };
        return cb(tx);
      });

      const res = await settleOrderBalance({
        order: {
          id: "o2",
          orderCode: "CB-100-AIR",
          status: "WAREHOUSE_VN",
          paymentStatus: "DEPOSITED_100",
          depositAmountVnd: 700_000,
          depositPercent: 100,
          totalVnd: 820_000,
          weightKg: 0.6,
          fulfillmentOrigin: "JP",
          isSandbox: false,
        },
        amountVnd: 120_000,
        provider: "VIETQR",
        reference: "FT-BAL-1",
        actor: "admin",
      });

      expect(res.outcome).toBe("confirmed");
      expect(updatedPaymentStatus).toBe("PAID_100");
    });

    it("recordOrderRefund tạo bản ghi PaymentTransaction kind REFUND khi hoàn tiền", async () => {
      let createdRefund: any = null;
      vi.mocked(prisma.$transaction).mockImplementationOnce(async (cb: any) => {
        const tx = {
          paymentTransaction: {
            findMany: vi.fn().mockResolvedValue([
              { id: "tx-1", kind: "DEPOSIT", status: "CONFIRMED", amountVnd: 1_050_000 },
            ]),
            create: vi.fn().mockImplementation(async (args: any) => {
              createdRefund = args.data;
              return { id: "tx-refund", ...args.data };
            }),
          },
          order: {
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          },
          trackingLog: { create: vi.fn().mockResolvedValue({}) },
        };
        return cb(tx);
      });

      const res = await recordOrderRefund({
        order: {
          id: "o3",
          orderCode: "CB-REFUND",
          status: "PURCHASING_JP",
          paymentStatus: "DEPOSITED_70",
          paymentMethod: "VIETQR",
          depositAmountVnd: 1_050_000,
        },
        actor: "admin_super",
        reason: "Khách hủy do hết hàng",
      });

      expect(res.outcome).toBe("refunded");
      expect(res.refundAmountVnd).toBe(1_050_000);
      expect(createdRefund).toMatchObject({
        orderId: "o3",
        kind: "REFUND",
        status: "CONFIRMED",
        amountVnd: 1_050_000,
      });
    });
  });

  describe("vnpay-return front-channel guard", () => {
    it("vnpay-return không gọi confirmVnpayPayment (chỉ vnpay-ipn được tất toán)", () => {
      const content = fs.readFileSync(
        path.resolve("src/app/api/payment/vnpay-return/route.ts"),
        "utf-8"
      );
      expect(content).not.toContain("confirmVnpayPayment");
    });
  });
});
