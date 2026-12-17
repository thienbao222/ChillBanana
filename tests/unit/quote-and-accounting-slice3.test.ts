import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    order: { findMany: vi.fn() },
    vnJpShipment: { findMany: vi.fn() },
    paymentTransaction: { findMany: vi.fn() },
    orderCostLine: { findMany: vi.fn() },
    periodClose: { findUnique: vi.fn(), create: vi.fn() },
  },
}));

vi.mock("@/lib/audit", () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/admin-guard", () => ({
  requireAdmin: vi.fn(async () => ({
    ok: true,
    username: "super_admin",
    role: "SUPER_ADMIN",
    admin: { username: "super_admin", role: "SUPER_ADMIN" },
  })),
}));

import { prisma } from "@/lib/prisma";
import { closePeriod } from "@/features/finance/period-close";
import { GET as getReports } from "@/app/api/admin/reports/route";
import { get } from "../helpers/request";

describe("Slice 3 Unit — Period Close Math & Reports VN->JP DELIVERED_JP", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("closePeriod tính đúng totalGmvVnd = productPriceVnd và grossProfitVnd = totalVnd - totalCost (dương khi có lãi)", async () => {
    vi.mocked(prisma.periodClose.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.order.findMany).mockResolvedValueOnce([
      {
        id: "ord-1",
        productPriceVnd: 800_000,
        totalVnd: 1_000_000,
        serviceFeeVnd: 50_000,
        shippingFeeVnd: 150_000,
        handlingFeeVnd: 0,
        fxFeeVnd: 0,
        costLines: [
          { amountVnd: 800_000, voidedAt: null },
          { amountVnd: 120_000, voidedAt: null },
        ],
      },
      {
        id: "ord-2",
        productPriceVnd: 1_700_000,
        totalVnd: 2_000_000,
        serviceFeeVnd: 100_000,
        shippingFeeVnd: 200_000,
        handlingFeeVnd: 0,
        fxFeeVnd: 0,
        costLines: [
          { amountVnd: 1_600_000, voidedAt: null },
          { amountVnd: 180_000, voidedAt: null },
        ],
      },
    ] as any);

    vi.mocked(prisma.periodClose.create).mockImplementationOnce(async (args: any) => ({
      id: "pc-1",
      period: args.data.period,
      closedBy: args.data.closedBy,
      closedAt: new Date(),
      totalGmvVnd: args.data.totalGmvVnd,
      totalRevenueVnd: args.data.totalRevenueVnd,
      totalCostVnd: args.data.totalCostVnd,
      grossProfitVnd: args.data.grossProfitVnd,
      ordersCount: args.data.ordersCount,
      notes: args.data.notes,
    }) as any);

    const res = await closePeriod("2026-10", "super_admin");
    expect(res.totalGmvVnd).toBe(2_500_000);
    expect(res.totalRevenueVnd).toBe(500_000);
    expect(res.totalCostVnd).toBe(2_700_000);
    expect(res.grossProfitVnd).toBe(300_000);
  });

  it("GET /api/admin/reports đếm đúng vận đơn VN->JP đã hoàn tất bằng DELIVERED_JP", async () => {
    vi.mocked(prisma.order.findMany).mockResolvedValueOnce([] as any);
    vi.mocked(prisma.vnJpShipment.findMany).mockResolvedValueOnce([
      {
        id: "s1",
        trackingCode: "VNJP-1",
        status: "DELIVERED_JP",
        paymentStatus: "PAID",
        totalShippingFeeVnd: 440_000,
        chargeableWeightKg: 2.0,
        receiverPrefecture: "Tokyo",
      },
      {
        id: "s2",
        trackingCode: "VNJP-2",
        status: "IN_FLIGHT_TO_JP",
        paymentStatus: "PAID",
        totalShippingFeeVnd: 300_000,
        chargeableWeightKg: 1.5,
        receiverPrefecture: "Osaka",
      },
    ] as any);

    const res = await getReports(get("/api/admin/reports?range=30d"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.vnJpSummary.completedShipments).toBe(1);
    expect(body.vnJpSummary.activeShipments).toBe(1);
  });
});
