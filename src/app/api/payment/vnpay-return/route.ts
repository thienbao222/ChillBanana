import { NextRequest, NextResponse } from "next/server";
import { verifyVnpaySignature } from "@/lib/vnpay-payment";
import { resolvePaymentMode } from "@/features/payments/provider";
import { isDepositPaid } from "@/features/payments/policy";
import { prisma } from "@/lib/prisma";

function getAppUrl() {
  return (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || (process.env.NODE_ENV === "production" ? "https://chill-banana.vercel.app" : "http://localhost:3000")).replace(/\/+$/, "");
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const rawTxnRef = params.get("vnp_TxnRef") || "";
  const orderCode = rawTxnRef.includes("_") ? rawTxnRef.split("_")[0] : rawTxnRef;
  const paymentMode = resolvePaymentMode();

  if (paymentMode !== "sandbox") {
    return NextResponse.redirect(`${getAppUrl()}/tracking?orderCode=${encodeURIComponent(orderCode)}&payment=disabled`);
  }
  if (!verifyVnpaySignature(params)) {
    return NextResponse.redirect(`${getAppUrl()}/tracking?orderCode=${encodeURIComponent(orderCode)}&payment=invalid`);
  }

  if (params.get("vnp_ResponseCode") !== "00" || params.get("vnp_TransactionStatus") !== "00") {
    return NextResponse.redirect(`${getAppUrl()}/tracking?orderCode=${encodeURIComponent(orderCode)}&payment=failed`);
  }

  // Front-channel VNPAY return chỉ kiểm tra chữ ký và đọc trạng thái hiện tại trong DB;
  // mọi xác nhận thanh toán chính thức chỉ thực hiện ở server-to-server VNPAY IPN.
  try {
    const order = await prisma.order.findUnique({
      where: { orderCode },
      select: { paymentStatus: true, isSandbox: true },
    });

    const isPaid = Boolean(order && isDepositPaid(order.paymentStatus));
    const payment = isPaid
      ? paymentMode === "sandbox" || order?.isSandbox
        ? "simulated"
        : "confirmed"
      : "pending";
    return NextResponse.redirect(`${getAppUrl()}/tracking?orderCode=${encodeURIComponent(orderCode)}&payment=${payment}`);
  } catch (error) {
    console.error("[VNPAY RETURN] Order lookup failed:", error);
    return NextResponse.redirect(`${getAppUrl()}/tracking?orderCode=${encodeURIComponent(orderCode)}&payment=pending`);
  }
}
