import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin-guard";
import { sendPaymentSuccessEmail } from "@/lib/mailer";
import { isDepositPaid } from "@/features/payments/policy";
import { settleOrderBalance, settleOrderDeposit } from "@/features/payments/settlement";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(req, { roles: ["SUPER_ADMIN", "OPERATOR"] });
  if (!guard.ok) return guard.response;

  try {
    const { id: orderId } = await params;
    const body = await req.json();
    const amountVnd = Number(body?.amountVnd);
    const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
    if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0 || reference.length < 4 || reference.length > 120) {
      return NextResponse.json({ error: "Vui lòng nhập số tiền hợp lệ và mã tham chiếu chuyển khoản từ 4 đến 120 ký tự." }, { status: 400 });
    }

    const existingOrder = await prisma.order.findFirst({
      where: { OR: [{ orderCode: orderId }, { id: orderId }] },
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
      },
    });
    if (!existingOrder) return NextResponse.json({ error: "Không tìm thấy đơn hàng." }, { status: 404 });

    const isBalanceSettlement =
      isDepositPaid(existingOrder.paymentStatus) && existingOrder.paymentStatus !== "PAID_100"
      || existingOrder.paymentStatus === "PENDING_RECONCILE";

    if (isBalanceSettlement) {
      const result = await settleOrderBalance({
        order: existingOrder,
        amountVnd,
        provider: "MANUAL_BANK_TRANSFER",
        paymentMethod: "VIETQR",
        reference,
        actor: guard.username,
        req,
      });

      if (result.outcome === "invalid_stage") {
        return NextResponse.json({ error: result.message }, { status: 409 });
      }
      if (result.outcome === "already_paid") {
        return NextResponse.json({ error: "Đơn hàng vừa được thanh toán hoặc đã thu đủ 100%." }, { status: 409 });
      }
      if (result.outcome === "amount_mismatch") {
        return NextResponse.json({ error: `Số tiền tất toán phải khớp chính xác với số dư còn lại: ${result.expectedVnd.toLocaleString("vi-VN")} đ.` }, { status: 400 });
      }
      if (result.outcome !== "confirmed") {
        return NextResponse.json({ error: "Không thể ghi nhận tất toán cho đơn hàng này." }, { status: 409 });
      }

      sendPaymentSuccessEmail(result.order).catch((error) => console.warn("[Manual Payment Email Error]", error));
      return NextResponse.json({ success: true, order: result.order });
    }

    if (existingOrder.status !== "PENDING_DEPOSIT" || existingOrder.paymentStatus !== "UNPAID" || !existingOrder.isPriceVerified) {
      return NextResponse.json({ error: "Chỉ ghi nhận thanh toán cho đơn đang chờ cọc và đã được duyệt giá hoặc đơn tại kho VN chờ thu số dư." }, { status: 409 });
    }
    if (existingOrder.reservationExpiresAt && existingOrder.reservationExpiresAt <= new Date()) {
      return NextResponse.json({ error: "Thời gian giữ hàng đã hết. Hãy kiểm tra tồn kho và xử lý lại đơn trước khi ghi nhận tiền." }, { status: 409 });
    }

    const result = await settleOrderDeposit({
      order: existingOrder,
      amountVnd,
      provider: "MANUAL_BANK_TRANSFER",
      paymentMethod: "VIETQR",
      reference,
      actor: guard.username,
      req,
    });

    if (result.outcome === "amount_mismatch") {
      return NextResponse.json({ error: `Số tiền phải khớp chính xác với ${result.expectedVnd.toLocaleString("vi-VN")} đ.` }, { status: 400 });
    }
    if (result.outcome !== "confirmed") {
      return NextResponse.json({ error: "Đơn hàng vừa được thanh toán hoặc cập nhật. Hãy tải lại danh sách." }, { status: 409 });
    }

    sendPaymentSuccessEmail(result.order).catch((error) => console.warn("[Manual Payment Email Error]", error));
    return NextResponse.json({ success: true, order: result.order });
  } catch (error) {
    console.error("Lỗi ghi nhận chuyển khoản thủ công:", error);
    return NextResponse.json({ error: "Không thể ghi nhận thanh toán lúc này." }, { status: 500 });
  }
}
