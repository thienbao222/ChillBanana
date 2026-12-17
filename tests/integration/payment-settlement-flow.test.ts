import { describe, expect, it } from "vitest";
import { GET as vnpayReturn } from "@/app/api/payment/vnpay-return/route";
import { PATCH as patchOrder } from "@/app/api/orders/[id]/route";
import { POST as createOrder } from "@/app/api/orders/route";
import { POST as recordAdminPayment } from "@/app/api/admin/orders/[id]/payments/route";
import { prisma } from "../helpers/db";
import { adminCookies, makeAdmin, makeOrder, makeProduct, orderPayload } from "../helpers/factories";
import { get, json, patch, post } from "../helpers/request";
import { signVnpay } from "../helpers/vnpay";

describe("Slice 1 Integration — Luồng tiền thống nhất, <1M có cân/chưa cân, hoàn tiền & vnpay-return", () => {
  it("<1M có cân nặng: thu đủ 100% cả cước bay từ đầu -> PAID_100 -> cho phép giao nội địa", async () => {
    const product = await makeProduct({ priceJpy: 3000, weightKg: 0.5, stockSlots: 5 });
    // 3000 * 170 = 510.000; phí 80.000; cước 0.5 * 185.000 = 92.500 -> tổng 682.500 (< 1M)
    const createRes = await createOrder(post("/api/orders", orderPayload([{ id: product.id, quantity: 1 }])));
    const { order } = await json<{ order: any }>(createRes);

    expect(createRes.status).toBe(200);
    expect(order.totalVnd).toBe(682_500);
    expect(order.depositPercent).toBe(100);
    expect(order.depositAmountVnd).toBe(682_500);

    const admin = await makeAdmin("admin1", "SUPER_ADMIN");
    const cookies = adminCookies(admin.username, admin.role);

    const payRes = await recordAdminPayment(
      post(
        `/api/admin/orders/${order.orderCode}/payments`,
        { amountVnd: 682_500, reference: "FT-FULL-01" },
        { cookies }
      ),
      { params: Promise.resolve({ id: order.orderCode }) }
    );
    expect(payRes.status).toBe(200);

    const afterPay = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(afterPay.paymentStatus).toBe("PAID_100");
    expect(afterPay.status).toBe("PURCHASING_JP");

    await prisma.order.update({ where: { id: order.id }, data: { status: "WAREHOUSE_VN" } });
    const delivRes = await patchOrder(
      patch(`/api/orders/${order.orderCode}`, { status: "LOCAL_DELIVERY" }, { cookies }),
      { params: Promise.resolve({ id: order.orderCode }) }
    );
    expect(delivRes.status).toBe(200);
  });

  it("<1M chưa có cân nặng (weightKg = 0): thu tiền hàng+phí -> DEPOSITED_100 -> chặn giao cho tới khi tất toán cước", async () => {
    const product = await makeProduct({ priceJpy: 3000, weightKg: 0, stockSlots: 5 });
    const createRes = await createOrder(post("/api/orders", orderPayload([{ id: product.id, quantity: 1 }])));
    const { order } = await json<{ order: any }>(createRes);

    expect(createRes.status).toBe(200);
    expect(order.weightKg).toBe(0);
    expect(order.totalVnd).toBe(590_000);
    expect(order.depositAmountVnd).toBe(590_000);

    const admin = await makeAdmin("admin1", "SUPER_ADMIN");
    const cookies = adminCookies(admin.username, admin.role);

    const depRes = await recordAdminPayment(
      post(
        `/api/admin/orders/${order.orderCode}/payments`,
        { amountVnd: 590_000, reference: "FT-BASE-01" },
        { cookies }
      ),
      { params: Promise.resolve({ id: order.orderCode }) }
    );
    expect(depRes.status).toBe(200);

    const afterDeposit = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(afterDeposit.paymentStatus).toBe("DEPOSITED_100");

    // Giả lập cân tại kho Tokyo thêm 0.5kg -> +92.500đ cước bay (tổng 682.500đ) và chuyển tới kho VN
    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: "WAREHOUSE_VN",
        weightKg: 0.5,
        shippingFeeVnd: 92_500,
        totalVnd: 682_500,
      },
    });

    const blockedRes = await patchOrder(
      patch(`/api/orders/${order.orderCode}`, { status: "LOCAL_DELIVERY" }, { cookies }),
      { params: Promise.resolve({ id: order.orderCode }) }
    );
    expect(blockedRes.status).toBe(409);

    const balRes = await recordAdminPayment(
      post(
        `/api/admin/orders/${order.orderCode}/payments`,
        { amountVnd: 92_500, reference: "FT-SHIP-01" },
        { cookies }
      ),
      { params: Promise.resolve({ id: order.orderCode }) }
    );
    expect(balRes.status).toBe(200);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).paymentStatus).toBe("PAID_100");

    const delivRes = await patchOrder(
      patch(`/api/orders/${order.orderCode}`, { status: "LOCAL_DELIVERY" }, { cookies }),
      { params: Promise.resolve({ id: order.orderCode }) }
    );
    expect(delivRes.status).toBe(200);
  });

  it("hủy đơn có hoàn tiền (REFUNDED) tự động tạo PaymentTransaction kind REFUND", async () => {
    const admin = await makeAdmin("admin1", "SUPER_ADMIN");
    const cookies = adminCookies(admin.username, admin.role);
    const order = await makeOrder({
      status: "PURCHASING_JP",
      paymentStatus: "DEPOSITED_70",
      productPriceVnd: 1_400_000,
      serviceFeeVnd: 100_000,
      shippingFeeVnd: 185_000,
      totalVnd: 1_685_000,
      depositPercent: 70,
      depositAmountVnd: 1_050_000,
      isPriceVerified: true,
    });
    await prisma.paymentTransaction.create({
      data: {
        orderId: order.id,
        provider: "VIETQR",
        kind: "DEPOSIT",
        status: "CONFIRMED",
        amountVnd: 1_050_000,
        reference: "FT-DEP-70",
      },
    });

    const res = await patchOrder(
      patch(
        `/api/orders/${order.orderCode}`,
        { action: "cancel", paymentStatus: "REFUNDED", reason: "Nhà bán Nhật hủy đơn" },
        { cookies }
      ),
      { params: Promise.resolve({ id: order.orderCode }) }
    );
    expect(res.status).toBe(200);

    const txs = await prisma.paymentTransaction.findMany({ where: { orderId: order.id } });
    expect(txs).toHaveLength(2);
    const refund = txs.find((t) => t.kind === "REFUND");
    expect(refund?.amountVnd).toBe(1_050_000);
    expect(refund?.status).toBe("CONFIRMED");
  });

  it("GET /api/payment/vnpay-return không tự xác nhận thanh toán khi IPN chưa gọi", async () => {
    const order = await makeOrder({ depositAmountVnd: 500_000, isPriceVerified: true });
    const rawParams = {
      vnp_TmnCode: process.env.VNPAY_TMN_CODE ?? "TESTTMN1",
      vnp_TxnRef: `${order.orderCode}_1700000000000`,
      vnp_Amount: String(order.depositAmountVnd * 100),
      vnp_TransactionNo: "99887766",
      vnp_ResponseCode: "00",
      vnp_TransactionStatus: "00",
      vnp_PayDate: "20261015120000",
      vnp_OrderInfo: `Thanh toan don hang ${order.orderCode}`,
    };
    const params = new URLSearchParams({
      ...rawParams,
      vnp_SecureHash: signVnpay(rawParams, process.env.VNPAY_HASH_SECRET ?? ""),
    });

    const res = await vnpayReturn(get(`/api/payment/vnpay-return?${params.toString()}`));
    expect(res.status).toBe(307);

    const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(dbOrder.paymentStatus).toBe("UNPAID");
    expect(await prisma.paymentTransaction.count({ where: { orderId: order.id } })).toBe(0);
  });
});
