import { afterEach, describe, expect, it } from "vitest";
import { POST as bankWebhook } from "@/app/api/payment/webhook/bank-transfer/route";
import { PATCH as patchOrder } from "@/app/api/orders/[id]/route";
import { GET as getShipments, POST as createShipment } from "@/app/api/vn-jp-shipments/route";
import { PATCH as patchShipment } from "@/app/api/vn-jp-shipments/[id]/route";
import { GET as getChatAnalytics } from "@/app/api/analytics/chats/route";
import { POST as postProduct } from "@/app/api/products/route";
import { POST as postNews } from "@/app/api/news/route";
import { prisma } from "../helpers/db";
import { adminCookies, makeAdmin, makeOrder } from "../helpers/factories";
import { get, json, params, patch, post } from "../helpers/request";

const savedWebhookSecret = process.env.WEBHOOK_SECRET;
afterEach(() => {
  if (savedWebhookSecret === undefined) delete process.env.WEBHOOK_SECRET;
  else process.env.WEBHOOK_SECRET = savedWebhookSecret;
});

describe("Slice 2 Integration — Bank Transfer Webhook & Strict RBAC Roles", () => {
  it("từ chối 503 khi chưa cấu hình WEBHOOK_SECRET và 401 khi token sai", async () => {
    delete process.env.WEBHOOK_SECRET;
    const unconf = await bankWebhook(
      post("/api/payment/webhook/bank-transfer", {
        transactionId: "FT001",
        amountVnd: 500_000,
        content: "CB-TEST-001",
      })
    );
    expect(unconf.status).toBe(503);

    process.env.WEBHOOK_SECRET = "test-webhook-secret-minimum-32-chars-ok";
    const badAuth = await bankWebhook(
      new Request("http://127.0.0.1/api/payment/webhook/bank-transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": "wrong-secret",
        },
        body: JSON.stringify({ transactionId: "FT001", amountVnd: 500_000, content: "CB-TEST-001" }),
      })
    );
    expect(badAuth.status).toBe(401);
  });

  it("khớp cọc CB-... qua webhook, chống chạy trùng transactionId, và tất toán đợt 2 với CB-... TT", async () => {
    process.env.WEBHOOK_SECRET = "test-webhook-secret-minimum-32-chars-ok";
    const order = await makeOrder({
      status: "PENDING_DEPOSIT",
      paymentStatus: "UNPAID",
      isPriceVerified: true,
      productPriceVnd: 1_020_000,
      serviceFeeVnd: 80_000,
      shippingFeeVnd: 185_000,
      totalVnd: 1_285_000,
      depositPercent: 70,
      depositAmountVnd: 770_000,
      weightKg: 1,
    });

    const callWebhook = (payload: Record<string, unknown>) =>
      bankWebhook(
        new Request("http://127.0.0.1/api/payment/webhook/bank-transfer", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer test-webhook-secret-minimum-32-chars-ok",
          },
          body: JSON.stringify(payload),
        })
      );

    // Sai số tiền -> 400
    const badAmt = await callWebhook({
      transactionId: "FT-DEP-BAD",
      amountVnd: 100_000,
      content: `Coc ${order.orderCode}`,
    });
    expect(badAmt.status).toBe(400);

    // Đúng số tiền -> DEPOSITED_70 + PURCHASING_JP
    const depRes = await callWebhook({
      transactionId: "FT-DEP-001",
      amountVnd: 770_000,
      content: `CK ${order.orderCode}`,
    });
    expect(depRes.status).toBe(200);

    const afterDep = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(afterDep.paymentStatus).toBe("DEPOSITED_70");
    expect(afterDep.status).toBe("PURCHASING_JP");

    // Gửi trùng transactionId -> idempotent, không ghi thêm giao dịch
    const dupRes = await callWebhook({
      transactionId: "FT-DEP-001",
      amountVnd: 770_000,
      content: `CK ${order.orderCode}`,
    });
    expect(dupRes.status).toBe(200);
    expect((await json<{ outcome: string }>(dupRes)).outcome).toBe("duplicate_transaction");
    expect(await prisma.paymentTransaction.count({ where: { orderId: order.id } })).toBe(1);

    // Đưa về WAREHOUSE_VN và gửi webhook tất toán phần còn lại (1.285.000 - 770.000 = 515.000)
    await prisma.order.update({ where: { id: order.id }, data: { status: "WAREHOUSE_VN" } });
    const balRes = await callWebhook({
      transactionId: "FT-BAL-002",
      amountVnd: 515_000,
      content: `${order.orderCode} TT`,
    });
    expect(balRes.status).toBe(200);

    const afterBal = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(afterBal.paymentStatus).toBe("PAID_100");
    expect(await prisma.paymentTransaction.count({ where: { orderId: order.id } })).toBe(2);
  });

  it("tất toán vận đơn VN->JP (VNJP-...) qua webhook khi ở bước WAREHOUSE_VN_INSPECTED", async () => {
    process.env.WEBHOOK_SECRET = "test-webhook-secret-minimum-32-chars-ok";
    const createRes = await createShipment(
      post("/api/vn-jp-shipments", {
        senderName: "Nguyen Van A",
        senderPhone: "0912345678",
        senderAddress: "123 Le Loi",
        senderCity: "TP.HCM",
        receiverName: "TRAN THI B",
        receiverPhone: "08012345678",
        receiverPostalCode: "160-0022",
        receiverPrefecture: "Tokyo",
        receiverAddress: "Shinjuku 1-2-3",
        cargoType: "gift",
        cargoDetails: "Quan ao va qua tang",
        estimatedWeightKg: 2.0,
        maffAgreement: true,
      })
    );
    const { shipment, trackingCode } = await json<{ shipment: any; trackingCode: string }>(createRes);
    await prisma.vnJpShipment.update({
      where: { id: shipment.id },
      data: { status: "WAREHOUSE_VN_INSPECTED", chargeableWeightKg: 2.5, totalShippingFeeVnd: 525_000 },
    });

    const whRes = await bankWebhook(
      new Request("http://127.0.0.1/api/payment/webhook/bank-transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-webhook-secret": "test-webhook-secret-minimum-32-chars-ok",
        },
        body: JSON.stringify({
          transactionId: "FT-VNJP-01",
          amountVnd: 525_000,
          content: `Thanh toan ${trackingCode}`,
        }),
      })
    );
    expect(whRes.status).toBe(200);
    const updated = await prisma.vnJpShipment.findUniqueOrThrow({ where: { id: shipment.id } });
    expect(updated.paymentStatus).toBe("PAID");
  });

  it("siết phân quyền roles: ACCOUNTANT bị chặn 403 khi thao tác đơn, vận đơn, sản phẩm, tin tức, chat analytics", async () => {
    await makeAdmin("ketoan_user", "ACCOUNTANT");
    const accCookies = adminCookies("ketoan_user", "ACCOUNTANT");

    const order = await makeOrder({ isPriceVerified: true });
    const orderPatch = await patchOrder(
      patch(`/api/orders/${order.orderCode}`, { status: "CANCELLED", action: "cancel" }, { cookies: accCookies }),
      params({ id: order.orderCode })
    );
    expect(orderPatch.status).toBe(403);

    // ACCOUNTANT được xem danh sách vận đơn VN->JP (audit đọc), nhưng bị chặn 403 khi sửa trạng thái
    expect((await getShipments(get("/api/vn-jp-shipments", { cookies: accCookies }))).status).toBe(200);
    expect(
      (await patchShipment(patch("/api/vn-jp-shipments/fake-id", { status: "CONFIRMED_PICKUP" }, { cookies: accCookies }), params({ id: "fake-id" }))).status
    ).toBe(403);

    expect((await postProduct(post("/api/products", { name: "Test" }, { cookies: accCookies }))).status).toBe(403);
    expect((await getChatAnalytics(get("/api/analytics/chats", { cookies: accCookies }))).status).toBe(403);
    expect((await postNews(post("/api/news", { title: "Tin" }, { cookies: accCookies }))).status).toBe(403);
  });
});
