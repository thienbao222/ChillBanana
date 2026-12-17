import { NextRequest, NextResponse } from "next/server";
import { processBankTransferWebhook, verifyWebhookSecret } from "@/features/payments/webhook";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = verifyWebhookSecret(req);
  if (!auth.ok) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const rawTxId = body?.transactionId ?? body?.referenceCode ?? body?.id;
    const transactionId = typeof rawTxId === "string" || typeof rawTxId === "number"
      ? String(rawTxId).trim()
      : "";
    const amountVnd = Number(body?.amountVnd ?? body?.transferAmount ?? body?.amount);
    const content = typeof body?.content === "string"
      ? body.content
      : typeof body?.description === "string"
      ? body.description
      : "";
    const bankCode = typeof body?.bankCode === "string"
      ? body.bankCode
      : typeof body?.gateway === "string"
      ? body.gateway
      : undefined;

    if (!transactionId || transactionId.length < 3 || transactionId.length > 120) {
      return NextResponse.json({ success: false, error: "Thiếu mã giao dịch ngân hàng hợp lệ (transactionId)." }, { status: 400 });
    }
    if (!Number.isSafeInteger(amountVnd) || amountVnd <= 0) {
      return NextResponse.json({ success: false, error: "Số tiền chuyển khoản (amountVnd) phải là số nguyên dương." }, { status: 400 });
    }
    if (!content.trim()) {
      return NextResponse.json({ success: false, error: "Thiếu nội dung chuyển khoản (content)." }, { status: 400 });
    }

    const result = await processBankTransferWebhook({
      transactionId,
      amountVnd,
      content,
      bankCode,
      req,
    });
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error("[BANK TRANSFER WEBHOOK ERROR]", error);
    return NextResponse.json({ success: false, error: "Không thể xử lý webhook chuyển khoản." }, { status: 500 });
  }
}
