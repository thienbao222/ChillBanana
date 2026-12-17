import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import {
  calculateWarehouseVnBalance,
  getDepositTrackingTitle,
  isDepositPaid,
  resolveDepositPaymentStatus,
} from "./policy";

export interface SettlementOrderSnapshot {
  id: string;
  orderCode: string;
  status: string;
  paymentStatus: string;
  isPriceVerified?: boolean;
  depositAmountVnd: number;
  depositPercent: number;
  totalVnd?: number;
  weightKg?: number | null;
  fulfillmentOrigin?: string | null;
  isSandbox?: boolean;
  reservationExpiresAt?: Date | null;
  paymentMethod?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  productName?: string | null;
}

export interface SettleDepositInput {
  order: SettlementOrderSnapshot;
  amountVnd: number;
  provider: string;
  reference: string;
  actor: string;
  providerTransactionId?: string | null;
  paymentMethod?: string;
  txStatus?: "CONFIRMED" | "SIMULATED";
  markSandbox?: boolean;
  attemptId?: string | null;
  trackingTitle?: string;
  trackingDescription?: string;
  trackingLocation?: string;
  skipAudit?: boolean;
  req?: Request;
}

export type SettleDepositResult =
  | {
      outcome: "confirmed";
      order: any;
      transaction: any;
      recordedPaymentStatus: string;
      nextOrderStatus: string;
      transitioned: boolean;
    }
  | { outcome: "already_deposited"; order: any }
  | { outcome: "duplicate_transaction"; order: any }
  | { outcome: "order_cancelled"; message: string }
  | { outcome: "price_unverified"; message: string }
  | { outcome: "amount_mismatch"; expectedVnd: number; message: string };

export interface SettleBalanceInput {
  order: SettlementOrderSnapshot;
  amountVnd: number;
  provider: string;
  reference: string;
  actor: string;
  providerTransactionId?: string | null;
  paymentMethod?: string;
  txStatus?: "CONFIRMED" | "SIMULATED";
  markSandbox?: boolean;
  attemptId?: string | null;
  trackingTitle?: string;
  trackingDescription?: string;
  trackingLocation?: string;
  skipAudit?: boolean;
  req?: Request;
}

export type SettleBalanceResult =
  | {
      outcome: "confirmed";
      order: any;
      transaction: any;
      remainingBeforeVnd: number;
      alreadyPaidVnd: number;
    }
  | { outcome: "already_paid"; order: any }
  | { outcome: "duplicate_transaction"; order: any }
  | { outcome: "order_cancelled"; message: string }
  | { outcome: "invalid_stage"; message: string }
  | { outcome: "amount_mismatch"; expectedVnd: number; message: string };

export interface RecordRefundInput {
  order: {
    id: string;
    orderCode: string;
    status: string;
    paymentStatus: string;
    paymentMethod?: string | null;
    depositAmountVnd: number;
  };
  actor: string;
  reason?: string;
  reference?: string;
  amountVnd?: number;
  skipAudit?: boolean;
  req?: Request;
}

export type RecordRefundResult =
  | { outcome: "refunded"; refundAmountVnd: number; transaction: any }
  | { outcome: "already_refunded"; refundAmountVnd: number }
  | { outcome: "nothing_to_refund"; refundAmountVnd: 0 };

function isPrismaUniqueViolation(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && "code" in err && (err as { code?: string }).code === "P2002");
}

/** Compute net confirmed/simulated paid VND on an order from ledger, with safe legacy fallback. */
export async function computeConfirmedPaidVnd(
  tx: { paymentTransaction?: { findMany?: (...args: any[]) => Promise<any[]> } },
  order: { id: string; paymentStatus: string; depositAmountVnd: number }
): Promise<number> {
  if (typeof tx.paymentTransaction?.findMany !== "function") {
    return isDepositPaid(order.paymentStatus) || order.paymentStatus === "PENDING_RECONCILE"
      ? Math.max(0, order.depositAmountVnd || 0)
      : 0;
  }

  const rows = await tx.paymentTransaction.findMany({
    where: {
      orderId: order.id,
      status: { in: ["CONFIRMED", "SIMULATED"] },
    },
    select: { kind: true, amountVnd: true },
  });

  if (!Array.isArray(rows) || rows.length === 0) {
    return isDepositPaid(order.paymentStatus) || order.paymentStatus === "PENDING_RECONCILE"
      ? Math.max(0, order.depositAmountVnd || 0)
      : 0;
  }

  let hasPositive = false;
  let netPaid = 0;
  for (const row of rows) {
    if (row.kind === "DEPOSIT" || row.kind === "BALANCE") {
      hasPositive = true;
      netPaid += Math.round(row.amountVnd || 0);
    } else if (row.kind === "REFUND") {
      netPaid -= Math.round(row.amountVnd || 0);
    }
  }

  if (!hasPositive) {
    return isDepositPaid(order.paymentStatus) || order.paymentStatus === "PENDING_RECONCILE"
      ? Math.max(0, order.depositAmountVnd || 0)
      : 0;
  }
  return Math.max(0, netPaid);
}

/**
 * Single authoritative entry point for deposit settlement (Admin VietQR, Bank Webhook, VNPAY IPN, Sandbox).
 */
export async function settleOrderDeposit(input: SettleDepositInput): Promise<SettleDepositResult> {
  const { order, amountVnd, provider, reference, actor } = input;

  if (order.status === "CANCELLED") {
    return { outcome: "order_cancelled", message: "Đơn hàng đã hủy không thể ghi nhận thanh toán." };
  }
  if (order.isPriceVerified === false) {
    return { outcome: "price_unverified", message: "Đơn hàng chưa được duyệt báo giá." };
  }
  if (isDepositPaid(order.paymentStatus)) {
    return { outcome: "already_deposited", order };
  }
  if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0 || amountVnd !== order.depositAmountVnd) {
    return {
      outcome: "amount_mismatch",
      expectedVnd: order.depositAmountVnd,
      message: `Số tiền thanh toán (${amountVnd.toLocaleString("vi-VN")} đ) không khớp số tiền cọc cần thu (${order.depositAmountVnd.toLocaleString("vi-VN")} đ).`,
    };
  }

  const origin = (order.fulfillmentOrigin || "JP").toUpperCase();
  const isVnOrigin = origin === "VN";
  const depositPercent = order.depositPercent || 50;
  const totalVnd = order.totalVnd ?? order.depositAmountVnd;
  const recordedPaymentStatus = resolveDepositPaymentStatus({
    depositPercent,
    fulfillmentOrigin: origin,
    weightKg: order.weightKg ?? 0,
    paidVnd: amountVnd,
    totalVnd,
  });

  const nextOrderStatus =
    order.status === "PENDING_DEPOSIT"
      ? isVnOrigin
        ? "WAREHOUSE_VN"
        : "PURCHASING_JP"
      : order.status;
  const transitioned = nextOrderStatus !== order.status;

  const defaultTitle = getDepositTrackingTitle(depositPercent, recordedPaymentStatus);
  const defaultDescription =
    order.status === "PENDING_DEPOSIT"
      ? isVnOrigin
        ? `Xác nhận thanh toán ${amountVnd.toLocaleString("vi-VN")} đ (${provider} — Mã GD: ${reference}). Hàng sẵn tại kho Việt Nam, chuyển sang chuẩn bị giao nội địa (WAREHOUSE_VN).`
        : recordedPaymentStatus === "DEPOSITED_100"
        ? `Xác nhận thanh toán ${amountVnd.toLocaleString("vi-VN")} đ (100% tiền hàng & phí qua ${provider} — Mã GD: ${reference}). Cước bay quốc tế sẽ tính khi cân tại Tokyo. Chuyển sang PURCHASING_JP.`
        : `Xác nhận nhận cọc ${depositPercent}% (${amountVnd.toLocaleString("vi-VN")} đ qua ${provider} — Mã GD: ${reference}). Đơn chuyển sang trạng thái Đang mua tại Nhật (PURCHASING_JP).`
      : `Ghi nhận khoản thanh toán ${amountVnd.toLocaleString("vi-VN")} đ qua ${provider} (Mã GD: ${reference}).`;

  try {
    const txResult = await prisma.$transaction(async (tx: any) => {
      if (input.providerTransactionId && typeof tx.paymentTransaction?.findFirst === "function") {
        const dup = await tx.paymentTransaction.findFirst({
          where: { provider, providerTransactionId: input.providerTransactionId },
          select: { id: true },
        });
        if (dup) {
          return { duplicate: true as const };
        }
      }

      const updateData: Record<string, unknown> = {
        paymentStatus: recordedPaymentStatus,
        status: nextOrderStatus,
        paymentMethod: input.paymentMethod ?? provider,
      };
      if (input.markSandbox) {
        updateData.isSandbox = true;
      }
      if (order.status === "PENDING_DEPOSIT") {
        updateData.reservationExpiresAt = null;
      }

      const updated = await tx.order.updateMany({
        where: { id: order.id, paymentStatus: "UNPAID" },
        data: updateData,
      });

      if (updated.count !== 1) {
        return { alreadyDeposited: true as const };
      }

      const transaction = await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          provider,
          kind: "DEPOSIT",
          status: input.txStatus ?? "CONFIRMED",
          amountVnd,
          reference,
          providerTransactionId: input.providerTransactionId ?? undefined,
          confirmedByAdmin: actor,
        },
      });

      await tx.trackingLog.create({
        data: {
          orderId: order.id,
          status: nextOrderStatus,
          title: input.trackingTitle ?? defaultTitle,
          description: input.trackingDescription ?? defaultDescription,
          location: input.trackingLocation ?? "Hệ thống ChillBanana Việt Nam",
        },
      });

      if (input.attemptId && typeof tx.paymentAttempt?.updateMany === "function") {
        await tx.paymentAttempt.updateMany({
          where: { id: input.attemptId, status: { in: ["INITIATED", "PENDING"] } },
          data: { status: "CONFIRMED", providerRef: input.providerTransactionId || reference },
        });
      }

      const updatedOrder = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
      return { duplicate: false as const, alreadyDeposited: false as const, order: updatedOrder, transaction };
    });

    if ("duplicate" in txResult && txResult.duplicate) {
      return { outcome: "duplicate_transaction", order };
    }
    if ("alreadyDeposited" in txResult && txResult.alreadyDeposited) {
      return { outcome: "already_deposited", order };
    }

    if (!input.skipAudit) {
      await writeAuditLog({
        actor,
        action: "ORDER_PAYMENT_RECORDED",
        entityType: "Order",
        entityId: order.orderCode,
        summary: `Ghi nhận cọc/thanh toán ${depositPercent}% (${amountVnd.toLocaleString("vi-VN")} đ) cho đơn ${order.orderCode} qua ${provider} (${reference}) -> ${recordedPaymentStatus}.`,
        metadata: {
          provider,
          reference,
          providerTransactionId: input.providerTransactionId ?? null,
          amountVnd,
          oldPaymentStatus: order.paymentStatus,
          newPaymentStatus: recordedPaymentStatus,
          oldStatus: order.status,
          newStatus: nextOrderStatus,
        },
        req: input.req,
      });
    }

    return {
      outcome: "confirmed",
      order: txResult.order,
      transaction: txResult.transaction,
      recordedPaymentStatus,
      nextOrderStatus,
      transitioned,
    };
  } catch (err) {
    if (isPrismaUniqueViolation(err)) {
      return { outcome: "duplicate_transaction", order };
    }
    throw err;
  }
}

/**
 * Single authoritative entry point for settling remaining balance (Đợt 2) at WAREHOUSE_VN or PENDING_RECONCILE.
 */
export async function settleOrderBalance(input: SettleBalanceInput): Promise<SettleBalanceResult> {
  const { order, amountVnd, provider, reference, actor } = input;

  if (order.status === "CANCELLED") {
    return { outcome: "order_cancelled", message: "Đơn hàng đã hủy không thể ghi nhận tất toán." };
  }
  if (order.paymentStatus === "PAID_100") {
    return { outcome: "already_paid", order };
  }

  const allowedStage =
    order.status === "WAREHOUSE_VN" ||
    order.paymentStatus === "PENDING_RECONCILE" ||
    (order.status === "LOCAL_DELIVERY" && isDepositPaid(order.paymentStatus));

  if (!allowedStage) {
    return {
      outcome: "invalid_stage",
      message: "Chỉ tất toán số dư đợt 2 khi hàng đã về kho Việt Nam (WAREHOUSE_VN) hoặc đang chờ đối soát COD.",
    };
  }

  const totalVnd = order.totalVnd ?? order.depositAmountVnd;

  try {
    const txResult = await prisma.$transaction(async (tx: any) => {
      if (input.providerTransactionId && typeof tx.paymentTransaction?.findFirst === "function") {
        const dup = await tx.paymentTransaction.findFirst({
          where: { provider, providerTransactionId: input.providerTransactionId },
          select: { id: true },
        });
        if (dup) {
          return { outcome: "duplicate_transaction" as const };
        }
      }

      const alreadyPaidVnd = await computeConfirmedPaidVnd(tx, order);
      const balanceInfo = calculateWarehouseVnBalance({
        totalVnd,
        totalPaidVnd: alreadyPaidVnd,
        domesticVnShippingEstimateVnd: 0,
      });

      const expectedRemaining = balanceInfo.remainingGoodsBalanceVnd;
      if (expectedRemaining <= 0) {
        return { outcome: "already_paid" as const };
      }
      if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0 || amountVnd !== expectedRemaining) {
        return {
          outcome: "amount_mismatch" as const,
          expectedVnd: expectedRemaining,
        };
      }

      const updated = await tx.order.updateMany({
        where: {
          id: order.id,
          paymentStatus: { in: ["DEPOSITED_50", "DEPOSITED_70", "DEPOSITED_100", "PENDING_RECONCILE"] },
        },
        data: {
          paymentStatus: "PAID_100",
          depositAmountVnd: Math.min(totalVnd, alreadyPaidVnd + amountVnd),
          ...(input.markSandbox ? { isSandbox: true } : {}),
        },
      });

      if (updated.count !== 1) {
        return { outcome: "already_paid" as const };
      }

      const transaction = await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          provider,
          kind: "BALANCE",
          status: input.txStatus ?? "CONFIRMED",
          amountVnd,
          reference,
          providerTransactionId: input.providerTransactionId ?? undefined,
          confirmedByAdmin: actor,
        },
      });

      await tx.trackingLog.create({
        data: {
          orderId: order.id,
          status: order.status,
          title: input.trackingTitle ?? "Đã tất toán 100% giá trị đơn hàng",
          description:
            input.trackingDescription ??
            `Xác nhận nhận số dư còn lại ${amountVnd.toLocaleString("vi-VN")} đ (${provider} — Mã GD: ${reference}). Đơn hàng đủ điều kiện giao nội địa (PAID_100).`,
          location: input.trackingLocation ?? "Kho ChillBanana Việt Nam",
        },
      });

      if (input.attemptId && typeof tx.paymentAttempt?.updateMany === "function") {
        await tx.paymentAttempt.updateMany({
          where: { id: input.attemptId, status: { in: ["INITIATED", "PENDING"] } },
          data: { status: "CONFIRMED", providerRef: input.providerTransactionId || reference },
        });
      }

      const updatedOrder = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
      return {
        outcome: "confirmed" as const,
        order: updatedOrder,
        transaction,
        remainingBeforeVnd: expectedRemaining,
        alreadyPaidVnd,
      };
    });

    if (txResult.outcome === "duplicate_transaction") {
      return { outcome: "duplicate_transaction", order };
    }
    if (txResult.outcome === "already_paid") {
      return { outcome: "already_paid", order };
    }
    if (txResult.outcome === "amount_mismatch") {
      return {
        outcome: "amount_mismatch",
        expectedVnd: txResult.expectedVnd,
        message: `Số dư còn lại cần tất toán là ${txResult.expectedVnd.toLocaleString("vi-VN")} đ (nhận được ${amountVnd.toLocaleString("vi-VN")} đ).`,
      };
    }

    if (!input.skipAudit) {
      await writeAuditLog({
        actor,
        action: "ORDER_BALANCE_SETTLED",
        entityType: "Order",
        entityId: order.orderCode,
        summary: `Tất toán số dư đợt 2 (${amountVnd.toLocaleString("vi-VN")} đ) cho đơn ${order.orderCode} qua ${provider} (${reference}) -> PAID_100.`,
        metadata: {
          provider,
          reference,
          providerTransactionId: input.providerTransactionId ?? null,
          amountVnd,
          alreadyPaidBeforeVnd: txResult.alreadyPaidVnd,
          oldPaymentStatus: order.paymentStatus,
          newPaymentStatus: "PAID_100",
        },
        req: input.req,
      });
    }

    return txResult;
  } catch (err) {
    if (isPrismaUniqueViolation(err)) {
      return { outcome: "duplicate_transaction", order };
    }
    throw err;
  }
}

/**
 * Record an immutable REFUND ledger entry when a paid/deposited order is cancelled or refunded.
 */
export async function recordOrderRefund(input: RecordRefundInput): Promise<RecordRefundResult> {
  const { order, actor, reason, reference } = input;

  if (order.paymentStatus === "REFUNDED") {
    return { outcome: "already_refunded", refundAmountVnd: 0 };
  }

  const txResult = await prisma.$transaction(async (tx: any) => {
    const netPaid = await computeConfirmedPaidVnd(tx, order);
    const refundAmountVnd = input.amountVnd !== undefined ? Math.round(input.amountVnd) : netPaid;

    if (refundAmountVnd <= 0) {
      return { outcome: "nothing_to_refund" as const, refundAmountVnd: 0 as const };
    }

    await tx.order.updateMany({
      where: {
        id: order.id,
        paymentStatus: { in: ["DEPOSITED_50", "DEPOSITED_70", "DEPOSITED_100", "PAID_100", "PENDING_RECONCILE"] },
      },
      data: { paymentStatus: "REFUNDED" },
    });

    const refundTx = await tx.paymentTransaction.create({
      data: {
        orderId: order.id,
        provider: order.paymentMethod || "VIETQR",
        kind: "REFUND",
        status: "CONFIRMED",
        amountVnd: refundAmountVnd,
        reference: reference || `Hoàn tiền hủy đơn ${order.orderCode}`,
        note: reason || "Hoàn tiền cho khách hàng khi hủy đơn",
        confirmedByAdmin: actor,
      },
    });

    return { outcome: "refunded" as const, refundAmountVnd, transaction: refundTx };
  });

  if (txResult.outcome === "refunded" && !input.skipAudit) {
    await writeAuditLog({
      actor,
      action: "ORDER_REFUND_RECORDED",
      entityType: "Order",
      entityId: order.orderCode,
      summary: `Ghi nhận hoàn tiền ${txResult.refundAmountVnd.toLocaleString("vi-VN")} đ cho đơn ${order.orderCode}${reason ? ` (Lý do: ${reason})` : ""}.`,
      metadata: {
        refundAmountVnd: txResult.refundAmountVnd,
        oldPaymentStatus: order.paymentStatus,
        transactionId: txResult.transaction.id,
      },
      req: input.req,
    });
  }

  return txResult;
}
