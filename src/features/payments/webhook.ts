import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { sendPaymentSuccessEmail } from "@/lib/mailer";
import { isDepositPaid } from "./policy";
import { settleOrderBalance, settleOrderDeposit } from "./settlement";

export interface ParsedTransferMemo {
  targetType: "ORDER" | "VN_JP_SHIPMENT";
  code: string;
  phaseHint: "AUTO" | "BALANCE";
}

/**
 * Pure parser for bank transfer description strings.
 * Matches:
 * - "CB-... TT" / "CB-... BALANCE" / "CB-... TATTOAN" -> balance phase
 * - "CB-..." -> auto (deposit if UNPAID, balance if already deposited at WAREHOUSE_VN)
 * - "VNJP-..." -> VN->JP shipment freight settlement
 */
export function parseBankTransferMemo(content: string | null | undefined): ParsedTransferMemo | null {
  if (!content || typeof content !== "string") return null;
  const trimmed = content.trim();
  if (!trimmed) return null;

  const vnJpMatch = trimmed.match(/\b(VNJP-[A-Z0-9-]+)\b/i);
  if (vnJpMatch) {
    return {
      targetType: "VN_JP_SHIPMENT",
      code: vnJpMatch[1].toUpperCase(),
      phaseHint: "BALANCE",
    };
  }

  const cbBalanceMatch = trimmed.match(/\b(CB-[A-Z0-9-]+?)\s+(?:TT|BALANCE|TATTOAN|TAT\s*TOAN)\b/i);
  if (cbBalanceMatch) {
    return {
      targetType: "ORDER",
      code: cbBalanceMatch[1].toUpperCase(),
      phaseHint: "BALANCE",
    };
  }

  const cbMatch = trimmed.match(/\b(CB-[A-Z0-9-]+)\b/i);
  if (cbMatch) {
    return {
      targetType: "ORDER",
      code: cbMatch[1].toUpperCase(),
      phaseHint: "AUTO",
    };
  }

  return null;
}

export function verifyWebhookSecret(req: Request): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const configured = process.env.WEBHOOK_SECRET?.trim();
  if (!configured) {
    return { ok: false, status: 503, error: "WEBHOOK_SECRET chưa được cấu hình trên máy chủ." };
  }

  const authHeader = req.headers.get("authorization") || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerToken = (req.headers.get("x-webhook-secret") || "").trim();
  const supplied = bearerToken || headerToken;

  if (!supplied) {
    return { ok: false, status: 401, error: "Thiếu thông tin xác thực webhook." };
  }

  const expectedDigest = crypto.createHash("sha256").update(configured, "utf8").digest();
  const suppliedDigest = crypto.createHash("sha256").update(supplied, "utf8").digest();
  if (!crypto.timingSafeEqual(expectedDigest, suppliedDigest)) {
    return { ok: false, status: 401, error: "Chữ ký webhook không hợp lệ." };
  }

  return { ok: true };
}

export async function processBankTransferWebhook(params: {
  transactionId: string;
  amountVnd: number;
  content: string;
  bankCode?: string;
  req?: Request;
}) {
  const provider = "BANK_TRANSFER_WEBHOOK";
  const transactionId = params.transactionId.trim();
  const amountVnd = params.amountVnd;
  const parsed = parseBankTransferMemo(params.content);

  if (!parsed) {
    return { status: 422, body: { success: false, error: "Không tìm thấy mã đơn (CB-...) hoặc mã vận đơn (VNJP-...) trong nội dung chuyển khoản." } };
  }

  if (parsed.targetType === "VN_JP_SHIPMENT") {
    const existingAudit = await prisma.auditLog.findFirst({
      where: {
        action: "VNJP_BANK_WEBHOOK_PAID",
        entityId: parsed.code,
        summary: { contains: transactionId },
      },
      select: { id: true },
    });
    if (existingAudit) {
      return { status: 200, body: { success: true, outcome: "duplicate_transaction", trackingCode: parsed.code } };
    }

    const shipment = await prisma.vnJpShipment.findUnique({
      where: { trackingCode: parsed.code },
    });
    if (!shipment) {
      return { status: 404, body: { success: false, error: `Không tìm thấy vận đơn ${parsed.code}.` } };
    }
    if (shipment.status === "CANCELLED") {
      return { status: 409, body: { success: false, error: "Vận đơn đã hủy." } };
    }
    if (shipment.paymentStatus === "PAID") {
      return { status: 200, body: { success: true, outcome: "already_paid", trackingCode: shipment.trackingCode } };
    }
    if (shipment.status !== "WAREHOUSE_VN_INSPECTED" || !shipment.chargeableWeightKg || shipment.totalShippingFeeVnd <= 0) {
      return { status: 409, body: { success: false, error: "Chỉ thanh toán cước VN->JP sau khi kiện hàng đã kiểm tra & cân đo tại kho VN (WAREHOUSE_VN_INSPECTED)." } };
    }
    if (amountVnd !== shipment.totalShippingFeeVnd) {
      return {
        status: 400,
        body: {
          success: false,
          error: `Số tiền thanh toán (${amountVnd.toLocaleString("vi-VN")} đ) không khớp cước vận đơn (${shipment.totalShippingFeeVnd.toLocaleString("vi-VN")} đ).`,
        },
      };
    }

    const claimed = await prisma.vnJpShipment.updateMany({
      where: { id: shipment.id, paymentStatus: "UNPAID" },
      data: { paymentStatus: "PAID" },
    });
    if (claimed.count !== 1) {
      return { status: 200, body: { success: true, outcome: "already_paid", trackingCode: shipment.trackingCode } };
    }

    await writeAuditLog({
      actor: "bank-webhook",
      action: "VNJP_BANK_WEBHOOK_PAID",
      entityType: "VnJpShipment",
      entityId: shipment.trackingCode,
      summary: `Webhook ngân hàng (${transactionId}) xác nhận thanh toán cước VN->JP ${amountVnd.toLocaleString("vi-VN")} đ cho ${shipment.trackingCode}.`,
      metadata: { transactionId, amountVnd, bankCode: params.bankCode ?? null },
      req: params.req,
    });

    return {
      status: 200,
      body: { success: true, outcome: "confirmed", targetType: "VN_JP_SHIPMENT", trackingCode: shipment.trackingCode },
    };
  }

  // ORDER settlement (Deposit or Balance)
  const existingTx = await prisma.paymentTransaction.findFirst({
    where: { provider, providerTransactionId: transactionId },
    select: { id: true, orderId: true },
  });
  if (existingTx) {
    return { status: 200, body: { success: true, outcome: "duplicate_transaction", orderCode: parsed.code } };
  }

  const order = await prisma.order.findFirst({
    where: { orderCode: parsed.code },
    select: {
      id: true,
      orderCode: true,
      status: true,
      paymentStatus: true,
      isPriceVerified: true,
      depositAmountVnd: true,
      depositPercent: true,
      totalVnd: true,
      weightKg: true,
      reservationExpiresAt: true,
      fulfillmentOrigin: true,
      isSandbox: true,
    },
  });

  if (!order) {
    return { status: 404, body: { success: false, error: `Không tìm thấy đơn hàng ${parsed.code}.` } };
  }

  const shouldSettleBalance =
    parsed.phaseHint === "BALANCE" ||
    (isDepositPaid(order.paymentStatus) && order.paymentStatus !== "PAID_100") ||
    order.paymentStatus === "PENDING_RECONCILE";

  if (shouldSettleBalance) {
    const res = await settleOrderBalance({
      order,
      amountVnd,
      provider,
      providerTransactionId: transactionId,
      paymentMethod: "VIETQR",
      reference: transactionId,
      actor: "bank-webhook",
      req: params.req,
    });

    if (res.outcome === "duplicate_transaction" || res.outcome === "already_paid") {
      return { status: 200, body: { success: true, outcome: res.outcome, orderCode: order.orderCode } };
    }
    if (res.outcome === "amount_mismatch") {
      return { status: 400, body: { success: false, error: res.message } };
    }
    if (res.outcome !== "confirmed") {
      return { status: 409, body: { success: false, error: res.message } };
    }

    sendPaymentSuccessEmail(res.order).catch((e) => console.warn("[Webhook Email Error]", e));
    return {
      status: 200,
      body: { success: true, outcome: "confirmed", phase: "BALANCE", orderCode: order.orderCode, paymentStatus: res.order.paymentStatus },
    };
  }

  const res = await settleOrderDeposit({
    order,
    amountVnd,
    provider,
    providerTransactionId: transactionId,
    paymentMethod: "VIETQR",
    reference: transactionId,
    actor: "bank-webhook",
    req: params.req,
  });

  if (res.outcome === "duplicate_transaction" || res.outcome === "already_deposited") {
    return { status: 200, body: { success: true, outcome: res.outcome, orderCode: order.orderCode } };
  }
  if (res.outcome === "amount_mismatch") {
    return { status: 400, body: { success: false, error: res.message } };
  }
  if (res.outcome !== "confirmed") {
    return { status: 409, body: { success: false, error: res.message } };
  }

  sendPaymentSuccessEmail(res.order).catch((e) => console.warn("[Webhook Email Error]", e));
  return {
    status: 200,
    body: {
      success: true,
      outcome: "confirmed",
      phase: "DEPOSIT",
      orderCode: order.orderCode,
      paymentStatus: res.recordedPaymentStatus,
      orderStatus: res.nextOrderStatus,
    },
  };
}
