import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit";
import { sendPriceApprovedEmail } from "@/lib/mailer";
import { calculateOrderPrice } from "@/features/pricing/calculator";
import { getCurrentPricingConfig } from "@/features/pricing/config";
import { estimateMargin } from "@/features/pricing/unit-economics";
import { calculateDepositSummary } from "@/features/payments/policy";

export interface QuoteVerificationOrderSnapshot {
  id: string;
  orderCode: string;
  status: string;
  paymentStatus: string;
  isPriceVerified: boolean;
  exchangeRate: number;
  isGroupBuy: boolean;
  fulfillmentOrigin?: string | null;
  depositPercent: number;
  priceJpy: number;
  weightKg: number;
  orderItems: Array<{ itemType: string; productId: string | null }>;
}

export async function computeVerifiedQuoteFields(params: {
  order: QuoteVerificationOrderSnapshot;
  priceJpy: number;
  weightKg: number;
  depositPercent?: number | null;
}) {
  const { order, priceJpy, weightKg } = params;
  const origin = (order.fulfillmentOrigin || "JP") as "JP" | "VN";
  const pricingConfig = await getCurrentPricingConfig();
  const finalPrice = calculateOrderPrice(
    priceJpy,
    weightKg,
    order.exchangeRate,
    order.isGroupBuy,
    pricingConfig.values,
    origin
  );

  const depositSummary = calculateDepositSummary({
    baseOrderCostVnd: finalPrice.baseOrderCostVnd,
    shippingFeeVnd: finalPrice.shippingFeeVnd,
    weightKg,
    depositPercent: params.depositPercent ?? order.depositPercent,
    fulfillmentOrigin: origin,
  });

  const marginInfo = estimateMargin(
    {
      priceJpy,
      weightKg,
      exchangeRate: order.exchangeRate,
      isGroupBuy: order.isGroupBuy,
      fulfillmentOrigin: origin,
    },
    undefined,
    pricingConfig.values
  );

  const hasCatalogReservation = order.orderItems.some(
    (item) => item.itemType === "CATALOG" && item.productId
  );

  return {
    pricingConfigVersion: pricingConfig.version || null,
    priceJpy,
    weightKg,
    productPriceVnd: finalPrice.productPriceVnd,
    serviceFeeVnd: finalPrice.serviceFeeVnd,
    handlingFeeVnd: finalPrice.handlingFeeVnd,
    fxFeeVnd: finalPrice.fxFeeVnd,
    shippingFeeVnd: finalPrice.shippingFeeVnd,
    taxEstimateVnd: finalPrice.taxEstimateVnd,
    totalVnd: finalPrice.totalVnd,
    belowMargin: marginInfo.isBelowMargin,
    depositPercent: depositSummary.depositPercent,
    depositAmountVnd: depositSummary.depositAmountVnd,
    reservationExpiresAt: hasCatalogReservation ? new Date(Date.now() + 30 * 60 * 1000) : undefined,
    quoteHoldExpiresAt: hasCatalogReservation ? null : undefined,
  };
}

export async function verifyAndRecalculateOrderQuote(params: {
  orderIdOrCode: string;
  priceJpy?: unknown;
  weightKg?: unknown;
  depositPercent?: unknown;
  verifiedBy: string;
  req?: Request;
}) {
  const existingOrder = await prisma.order.findFirst({
    where: { OR: [{ id: params.orderIdOrCode }, { orderCode: params.orderIdOrCode }] },
    include: { orderItems: true },
  });

  if (!existingOrder) {
    return { status: 404 as const, error: "Không tìm thấy đơn hàng." };
  }
  if (existingOrder.status === "CANCELLED") {
    return { status: 409 as const, error: "Đơn hàng đã hủy không thể duyệt giá." };
  }
  if (existingOrder.paymentStatus !== "UNPAID") {
    return { status: 409 as const, error: "Không thể sửa/duyệt lại báo giá sau khi đơn hàng đã thanh toán." };
  }
  if (existingOrder.isPriceVerified) {
    return { status: 400 as const, error: "Đơn hàng này đã được nhân viên duyệt giá trước đó." };
  }

  const finalPriceJpy = params.priceJpy !== undefined && params.priceJpy !== null
    ? Number(params.priceJpy)
    : existingOrder.priceJpy;
  const finalWeightKg = params.weightKg !== undefined && params.weightKg !== null
    ? Number(params.weightKg)
    : existingOrder.weightKg;

  if (
    !Number.isSafeInteger(finalPriceJpy) ||
    finalPriceJpy < 100 ||
    finalPriceJpy > 10_000_000 ||
    !Number.isFinite(finalWeightKg) ||
    finalWeightKg < 0 ||
    finalWeightKg > 1000
  ) {
    return {
      status: 400 as const,
      error: "Để duyệt giá, vui lòng nhập giá JPY hợp lệ (100 - 10,000,000 ¥) và cân nặng từ 0 đến 1000 kg.",
    };
  }

  const requestedDeposit =
    params.depositPercent !== undefined && params.depositPercent !== null
      ? Number(params.depositPercent)
      : existingOrder.depositPercent;

  const computed = await computeVerifiedQuoteFields({
    order: existingOrder,
    priceJpy: finalPriceJpy,
    weightKg: finalWeightKg,
    depositPercent: requestedDeposit,
  });

  const now = new Date();
  const updatedOrder = await prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: {
        id: existingOrder.id,
        isPriceVerified: false,
        status: "PENDING_DEPOSIT",
        paymentStatus: "UNPAID",
      },
      data: {
        isPriceVerified: true,
        priceVerifiedAt: now,
        priceJpy: computed.priceJpy,
        weightKg: computed.weightKg,
        productPriceVnd: computed.productPriceVnd,
        serviceFeeVnd: computed.serviceFeeVnd,
        handlingFeeVnd: computed.handlingFeeVnd,
        fxFeeVnd: computed.fxFeeVnd,
        shippingFeeVnd: computed.shippingFeeVnd,
        taxEstimateVnd: computed.taxEstimateVnd,
        totalVnd: computed.totalVnd,
        belowMargin: computed.belowMargin,
        pricingConfigVersion: computed.pricingConfigVersion,
        depositPercent: computed.depositPercent,
        depositAmountVnd: computed.depositAmountVnd,
        ...(computed.reservationExpiresAt !== undefined ? { reservationExpiresAt: computed.reservationExpiresAt } : {}),
        ...(computed.quoteHoldExpiresAt !== undefined ? { quoteHoldExpiresAt: computed.quoteHoldExpiresAt } : {}),
      },
    });
    if (claimed.count !== 1) return null;

    await tx.orderItem.updateMany({
      where: { orderId: existingOrder.id },
      data: {
        quoteVerifiedAt: now,
        quoteVerifiedBy: params.verifiedBy,
      },
    });

    await tx.trackingLog.create({
      data: {
        orderId: existingOrder.id,
        status: existingOrder.status,
        title: "Báo giá đơn hàng đã được phê duyệt",
        description: `Nhân viên [${params.verifiedBy}] đã xác minh báo giá (${computed.totalVnd.toLocaleString("vi-VN")} đ, cần thanh toán cọc ${computed.depositPercent}%: ${computed.depositAmountVnd.toLocaleString("vi-VN")} đ).`,
        location: "Hệ thống Quản trị ChillBanana",
      },
    });

    return tx.order.findUniqueOrThrow({
      where: { id: existingOrder.id },
      include: { trackingLogs: { orderBy: { createdAt: "desc" } }, orderItems: true },
    });
  });

  if (!updatedOrder) {
    return { status: 409 as const, error: "Đơn hàng vừa được cập nhật bởi yêu cầu khác. Hãy tải lại danh sách." };
  }

  await writeAuditLog({
    actor: params.verifiedBy,
    action: "ORDER_PRICE_APPROVED",
    entityType: "Order",
    entityId: existingOrder.orderCode,
    summary: `Nhân viên ${params.verifiedBy} duyệt báo giá đơn ${existingOrder.orderCode} -> Tổng ${computed.totalVnd.toLocaleString("vi-VN")} đ (Cọc ${computed.depositPercent}% = ${computed.depositAmountVnd.toLocaleString("vi-VN")} đ).`,
    metadata: {
      orderCode: existingOrder.orderCode,
      itemsCount: existingOrder.orderItems.length,
      totalVnd: computed.totalVnd,
      depositPercent: computed.depositPercent,
      depositAmountVnd: computed.depositAmountVnd,
    },
    req: params.req,
  });

  const emailSent = await sendPriceApprovedEmail(updatedOrder).catch(() => false);
  return { status: 200 as const, order: updatedOrder, emailSent };
}
