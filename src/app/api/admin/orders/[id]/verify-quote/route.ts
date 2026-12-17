import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { verifyAndRecalculateOrderQuote } from "@/features/orders/quote-verification";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(req, { roles: ["SUPER_ADMIN", "OPERATOR"] });
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const adminUsername = guard.username || "admin";

  try {
    let body: Record<string, unknown> = {};
    try {
      body = (await req.json()) ?? {};
    } catch {
      body = {};
    }

    const result = await verifyAndRecalculateOrderQuote({
      orderIdOrCode: id,
      priceJpy: body.priceJpy,
      weightKg: body.weightKg,
      depositPercent: body.depositPercent,
      verifiedBy: adminUsername,
      req,
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      order: result.order,
      emailSent: result.emailSent,
      message: `Đã phê duyệt báo giá cho đơn hàng #${result.order.orderCode}.`,
    });
  } catch (error) {
    console.error("[VerifyQuote] Lỗi duyệt báo giá:", error);
    return NextResponse.json({ error: "Lỗi hệ thống khi duyệt báo giá." }, { status: 500 });
  }
}
