"use client";

import React, { useEffect, useState } from "react";
import { X, PlusCircle, Ban, Calculator, AlertTriangle } from "lucide-react";
import { useAdminToast } from "@/context/AdminToastContext";

interface CostLineRow {
  id: string;
  category: string;
  amountOriginal: number;
  currency: string;
  fxRate: number | null;
  amountVnd: number;
  note: string | null;
  receiptUrl: string | null;
  createdBy: string;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
}

interface OrderCostsSummary {
  totalOrderVnd: number;
  totalCostVnd: number;
  grossProfitVnd: number | null;
  hasGoodsJpy: boolean;
  statusFlag: string | null;
  activeLinesCount: number;
}

const CATEGORY_LABELS: Record<string, string> = {
  GOODS_JPY: "Giá mua hàng thực tế (JPY/VND)",
  JP_DOMESTIC_SHIP: "Ship nội địa Nhật",
  TOKYO_HANDLING: "Đóng gói / Xử lý kho Tokyo",
  INTL_FREIGHT: "Cước bay quốc tế JP -> VN",
  VN_DOMESTIC_SHIP: "Ship nội địa Việt Nam",
  IMPORT_TAX: "Thuế / Phí hải quan",
  PAYMENT_FEE: "Phí cổng thanh toán",
  FX_FEE: "Phí chênh lệch tỷ giá",
  OTHER: "Chi phí phát sinh khác",
};

export default function OrderCostsModal({
  orderCode,
  onClose,
}: {
  orderCode: string | null;
  onClose: () => void;
}) {
  const { adminToast } = useAdminToast();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [costLines, setCostLines] = useState<CostLineRow[]>([]);
  const [summary, setSummary] = useState<OrderCostsSummary | null>(null);

  const [category, setCategory] = useState("GOODS_JPY");
  const [currency, setCurrency] = useState<"JPY" | "VND">("JPY");
  const [amountOriginal, setAmountOriginal] = useState("");
  const [fxRate, setFxRate] = useState("170");
  const [note, setNote] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const fetchCosts = async () => {
    if (!orderCode) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderCode)}/costs`);
      const data = await res.json();
      if (res.ok && data.success) {
        setCostLines(data.costLines || []);
        setSummary(data.summary || null);
      } else {
        adminToast.error(data.error || "Chỉ Super Admin mới xem được sổ chi phí.");
      }
    } catch {
      adminToast.error("Không thể tải dữ liệu chi phí đơn hàng.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderCode) {
      fetchCosts();
    }
  }, [orderCode]);

  if (!orderCode) return null;

  const numOrig = Number(amountOriginal);
  const numFx = Number(fxRate);
  const computedVnd =
    Number.isFinite(numOrig) && numOrig > 0
      ? currency === "JPY"
        ? Math.round(numOrig * (Number.isFinite(numFx) && numFx > 0 ? numFx : 170))
        : Math.round(numOrig)
      : 0;

  const handleAddCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(numOrig) || numOrig <= 0) {
      adminToast.error("Vui lòng nhập số tiền gốc dương.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderCode)}/costs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          currency,
          amountOriginal: numOrig,
          fxRate: currency === "JPY" ? numFx : null,
          amountVnd: computedVnd,
          note: note.trim() || undefined,
          receiptUrl: receiptUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        adminToast.success("Đã ghi nhận dòng chi phí mới.");
        setAmountOriginal("");
        setNote("");
        setReceiptUrl("");
        await fetchCosts();
      } else {
        adminToast.error(data.error || "Không thể ghi nhận chi phí.");
      }
    } catch {
      adminToast.error("Lỗi kết nối khi thêm chi phí.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoidLine = async (costLineId: string) => {
    if (voidReason.trim().length < 3) {
      adminToast.error("Vui lòng nhập lý do hủy dòng chi phí (tối thiểu 3 ký tự).");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderCode)}/costs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "void",
          costLineId,
          reason: voidReason.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        adminToast.success("Đã vô hiệu hóa dòng chi phí.");
        setVoidingId(null);
        setVoidReason("");
        await fetchCosts();
      } else {
        adminToast.error(data.error || "Không thể hủy dòng chi phí.");
      }
    } catch {
      adminToast.error("Lỗi kết nối khi hủy dòng chi phí.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Calculator className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-lg font-bold text-slate-900">Sổ Chi Phí Thực Tế &amp; Lợi Nhuận Gộp</h3>
              <p className="text-xs text-slate-500">Đơn hàng <span className="font-mono font-bold">#{orderCode}</span> (Bất biến kế toán — hủy bằng bản ghi đảo)</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">Đang tải sổ chi phí...</div>
        ) : (
          <div className="mt-4 space-y-5">
            {summary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <div className="text-[11px] text-slate-500">Tổng thu đơn (VND)</div>
                  <div className="text-base font-bold font-mono text-navy-900">{summary.totalOrderVnd.toLocaleString("vi-VN")} đ</div>
                </div>
                <div className="p-3 bg-rose-50 rounded-2xl border border-rose-200">
                  <div className="text-[11px] text-rose-700">Tổng chi thực ({summary.activeLinesCount} dòng)</div>
                  <div className="text-base font-bold font-mono text-rose-700">{summary.totalCostVnd.toLocaleString("vi-VN")} đ</div>
                </div>
                <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200">
                  <div className="text-[11px] text-emerald-800">Lợi nhuận gộp</div>
                  <div className="text-base font-bold font-mono text-emerald-700">
                    {summary.grossProfitVnd !== null ? `${summary.grossProfitVnd.toLocaleString("vi-VN")} đ` : "Chờ COMPLETED & GOODS_JPY"}
                  </div>
                </div>
                <div className="p-3 bg-amber-50 rounded-2xl border border-amber-200">
                  <div className="text-[11px] text-amber-800">Kiểm tra GOODS_JPY</div>
                  <div className="text-xs font-bold text-amber-900 mt-1">
                    {summary.hasGoodsJpy ? "Đã có giá mua gốc" : "Chưa ghi nhận GOODS_JPY"}
                  </div>
                </div>
              </div>
            )}

            {summary?.statusFlag && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>{summary.statusFlag}</span>
              </div>
            )}

            <form onSubmit={handleAddCost} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <PlusCircle className="w-4 h-4 text-emerald-600" />
                <span>Thêm dòng chi phí mới (OrderCostLine)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-medium sm:col-span-2"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as "JPY" | "VND")}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-medium"
                >
                  <option value="JPY">JPY (¥)</option>
                  <option value="VND">VND (đ)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder={currency === "JPY" ? "Số tiền ¥" : "Số tiền đ"}
                  value={amountOriginal}
                  onChange={(e) => setAmountOriginal(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {currency === "JPY" && (
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    placeholder="Tỷ giá quy đổi"
                    value={fxRate}
                    onChange={(e) => setFxRate(e.target.value)}
                    className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                )}
                <input
                  type="text"
                  placeholder="Ghi chú (VD: Bill Mercari, DHL...)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                />
                <input
                  type="url"
                  placeholder="Link chứng từ / ảnh hóa đơn (tùy chọn)"
                  value={receiptUrl}
                  onChange={(e) => setReceiptUrl(e.target.value)}
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-600">
                  Quy đổi hệ thống: <strong className="font-mono text-navy-900">{computedVnd.toLocaleString("vi-VN")} đ</strong>
                </span>
                <button
                  type="submit"
                  disabled={submitting || computedVnd <= 0}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {submitting ? "Đang lưu..." : "Ghi nhận chi phí"}
                </button>
              </div>
            </form>

            <div className="max-h-64 overflow-y-auto space-y-2">
              {costLines.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400">Chưa có dòng chi phí nào cho đơn hàng này.</div>
              ) : (
                costLines.map((line) => (
                  <div
                    key={line.id}
                    className={`p-3 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      line.voidedAt ? "bg-slate-100 border-slate-200 opacity-60 line-through" : "bg-white border-slate-200"
                    }`}
                  >
                    <div>
                      <div className="font-bold text-slate-800">
                        {CATEGORY_LABELS[line.category] || line.category} —{" "}
                        <span className="font-mono text-rose-700">{line.amountVnd.toLocaleString("vi-VN")} đ</span>
                        {line.currency === "JPY" && (
                          <span className="text-slate-500 font-normal ml-1">
                            ({line.amountOriginal.toLocaleString()} ¥ × {line.fxRate})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Người nhập: {line.createdBy} {line.note ? `• ${line.note}` : ""}
                        {line.voidReason ? ` • Đã hủy: ${line.voidReason}` : ""}
                      </div>
                    </div>
                    {!line.voidedAt && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {voidingId === line.id ? (
                          <>
                            <input
                              type="text"
                              placeholder="Lý do hủy..."
                              value={voidReason}
                              onChange={(e) => setVoidReason(e.target.value)}
                              className="px-2 py-1 text-xs border rounded-lg w-36"
                            />
                            <button
                              type="button"
                              onClick={() => handleVoidLine(line.id)}
                              disabled={submitting}
                              className="px-2.5 py-1 bg-rose-600 text-white rounded-lg font-bold"
                            >
                              Xác nhận hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => { setVoidingId(null); setVoidReason(""); }}
                              className="px-2 py-1 bg-slate-200 rounded-lg"
                            >
                              Đóng
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => { setVoidingId(line.id); setVoidReason(""); }}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold flex items-center gap-1"
                          >
                            <Ban className="w-3 h-3" /> Vô hiệu hóa
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
