import { describe, expect, it } from "vitest";
import { POST as verifyQuotePost } from "@/app/api/admin/orders/[id]/verify-quote/route";
import { PATCH as patchOrder } from "@/app/api/orders/[id]/route";
import { prisma } from "../helpers/db";
import { adminCookies, makeAdmin, makeOrder, makeProduct } from "../helpers/factories";
import { json, params, patch, post } from "../helpers/request";
import { sendPriceApprovedEmail } from "@/lib/mailer";

describe("Slice 3 Integration — Unified Quote Verification Engine", () => {
  it("POST /api/admin/orders/[id]/verify-quote tính lại giá, cập nhật OrderItem, bật reservationExpiresAt & gửi email", async () => {
    await makeAdmin("ops1", "OPERATOR");
    const cookies = adminCookies("ops1", "OPERATOR");
    const prod = await makeProduct({ priceJpy: 3000, weightKg: 0.4, stockSlots: 5 });

    const order = await makeOrder({
      status: "PENDING_DEPOSIT",
      paymentStatus: "UNPAID",
      isPriceVerified: false,
      priceVerifiedAt: null,
      reservationExpiresAt: null,
      quoteHoldExpiresAt: new Date(Date.now() + 24 * 3600_000),
      priceJpy: 1000,
      weightKg: 0,
      depositPercent: 100,
      depositAmountVnd: 100_000,
      productPriceVnd: 170_000,
      serviceFeeVnd: 80_000,
      shippingFeeVnd: 0,
      totalVnd: 250_000,
    });
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        itemType: "CATALOG",
        productId: prod.id,
        productName: prod.name,
        priceJpy: 3000,
        weightKg: 0.4,
        quantity: 1,
        quoteSource: "MANUAL",
      },
    });

    const res = await verifyQuotePost(
      post(`/api/admin/orders/${order.orderCode}/verify-quote`, { priceJpy: 3000, weightKg: 0.5 }, { cookies }),
      params({ id: order.orderCode })
    );
    expect(res.status).toBe(200);
    const body = await json<{ success: boolean; order: any }>(res);
    expect(body.success).toBe(true);

    const dbOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { orderItems: true },
    });
    // 3000*170 = 510.000, fee = 80.000, shipping 0.5*185.000 = 92.500 -> total 682.500 (< 1M weighed -> upfront 682.500)
    expect(dbOrder.isPriceVerified).toBe(true);
    expect(dbOrder.totalVnd).toBe(682_500);
    expect(dbOrder.depositPercent).toBe(100);
    expect(dbOrder.depositAmountVnd).toBe(682_500);
    expect(dbOrder.quoteHoldExpiresAt).toBeNull();
    expect(dbOrder.reservationExpiresAt).not.toBeNull();
    expect(dbOrder.orderItems[0].quoteVerifiedAt).not.toBeNull();
    expect(dbOrder.orderItems[0].quoteVerifiedBy).toBe("ops1");
    expect(sendPriceApprovedEmail).toHaveBeenCalled();
  });

  it("PATCH /api/orders/[id] duyệt giá dùng chung engine: cập nhật OrderItem.quoteVerifiedAt & tier deposit", async () => {
    await makeAdmin("ops2", "OPERATOR");
    const cookies = adminCookies("ops2", "OPERATOR");

    const order = await makeOrder({
      status: "PENDING_DEPOSIT",
      paymentStatus: "UNPAID",
      isPriceVerified: false,
      priceVerifiedAt: null,
      reservationExpiresAt: null,
      priceJpy: 1000,
      weightKg: 0,
      depositPercent: 50,
      depositAmountVnd: 100_000,
    });
    await prisma.orderItem.create({
      data: {
        orderId: order.id,
        itemType: "EXTERNAL",
        productName: "Sản phẩm ngoài catalog",
        priceJpy: 1000,
        weightKg: 0,
        quantity: 1,
        quoteSource: "SCRAPE",
      },
    });

    const res = await patchOrder(
      patch(`/api/orders/${order.orderCode}`, { isPriceVerified: true, priceJpy: 10_000, weightKg: 0.5 }, { cookies }),
      params({ id: order.orderCode })
    );
    expect(res.status).toBe(200);

    const dbOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { orderItems: true },
    });
    expect(dbOrder.isPriceVerified).toBe(true);
    expect(dbOrder.depositPercent).toBe(70); // STANDARD tier 1M-10M >= 70%
    expect(dbOrder.depositAmountVnd).toBe(1_261_400);
    expect(dbOrder.orderItems[0].quoteVerifiedAt).not.toBeNull();
    expect(dbOrder.orderItems[0].quoteVerifiedBy).toBe("ops2");
  });
});
