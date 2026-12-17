"use client";

import React, { useEffect, useState } from "react";
import { X, Clock, AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { useAdminToast } from "@/context/AdminToastContext";

interface QuoteQueueItem {
  id: string;
  orderCode: string;
  customerName: string;
  productName: string;
  totalVnd: number;
  priceJpy: number;
  weightKg: number;
  ageHours: number;
  isOverdue4h: boolean;
  sources: string[];
  createdAt: string;
}

export default function QuoteQueueModal({
  open,
  onClose,
  onVerified,
}: {
  open: boolean;
  onClose: () => void;
  onVerified: () => void;
}) {
  const { adminToast } = useAdminToast();
  const [loading, setLoading] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState<string | null>(null);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sourceFilter, setSourceFilter] = useState("");
  const [queue, setQueue] = useState<QuoteQueueItem[]>([]);
  const [overdueCount, setOverdueCount] = useState(0);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (overdueOnly) params.set("overdue4h", "true");
      if (sourceFilter) params.set("quoteSource", sourceFilter);
      const res = await fetch(`/api/admin/orders/quote-queue?${params.toString()}`);
      const data = await res.json();
      if (res.ok && data.success) {
        setQueue(data.queue || []);
        setOverdueCount(data.overdueCount || 0);
      } else {
        adminToast.error(data.error || "Không thể tải hàng đợi duyệt giá.");
      }
    } catch {
      adminToast.error("Lỗi kết nối hàng đợi duyệt giá.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadQueue();
  }, [open, overdueOnly, sourceFilter]);

  if (!open) return null;

  const handleQuickVerify = async (orderCode: string) => {
    setVerifyingCode(orderCode);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderCode)}/verify-quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        adminToast.success(data.message || `Đã duyệt giá đơn #${orderCode}`);
        await loadQueue();
        onVerified();
      } else {
        adminToast.error(data.error || "Không thể duyệt giá đơn hàng.");
      }
    } catch {
      adminToast.error("Lỗi kết nối khi duyệt giá.");
    } finally {
      setVerifyingCode(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="text-lg font-bold text-slate-900">Hàng Đợi Duyệt Báo Giá (SLA 4 giờ)</h3>
              <p className="text-xs text-slate-500">
                Hiện có <strong className="text-rose-600">{overdueCount}</strong> đơn quá hạn SLA 4 giờ chưa duyệt giá.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <button
            type="button"
            onClick={() => setOverdueOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
              overdueOnly ? "bg-rose-600 text-white border-rose-600" : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            Chỉ xem quá hạn ≥ 4h ({overdueCount})
          </button>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 font-medium"
          >
            <option value="">Tất cả nguồn báo giá</option>
            <option value="SCRAPE">SCRAPE</option>
            <option value="EXTENSION">EXTENSION</option>
            <option value="MANUAL">MANUAL</option>
            <option value="API_RAKUTEN">API_RAKUTEN</option>
            <option value="API_YAHOO">API_YAHOO</option>
          </select>
          <button
            type="button"
            onClick={loadQueue}
            className="ml-auto px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold flex items-center gap-1 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="mt-4 max-h-96 overflow-y-auto space-y-2.5">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Đang tải hàng đợi...</div>
          ) : queue.length === 0 ? (
            <div className="py-10 text-center text-xs text-emerald-700 font-medium bg-emerald-50 rounded-2xl border border-emerald-200">
              Tuyệt vời! Không còn đơn báo giá nào tồn đọng trong bộ lọc hiện tại.
            </div>
          ) : (
            queue.map((q) => (
              <div
                key={q.id}
                className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  q.isOverdue4h ? "bg-rose-50/70 border-rose-300" : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-xs text-navy-900">#{q.orderCode}</span>
                    {q.isOverdue4h && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3" /> Quá SLA {q.ageHours}h
                      </span>
                    )}
                    {!q.isOverdue4h && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        {q.ageHours}h chờ duyệt
                      </span>
                    )}
                    {q.sources.map((src) => (
                      <span key={src} className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600">
                        {src}
                      </span>
                    ))}
                  </div>
                  <div className="text-xs font-bold text-slate-900">{q.customerName} — {q.productName}</div>
                  <div className="text-[11px] text-slate-600">
                    Tạm tính: <strong className="font-mono">{q.priceJpy.toLocaleString()} ¥</strong> · {q.weightKg}kg ·{" "}
                    <strong className="font-mono text-emerald-700">{q.totalVnd.toLocaleString("vi-VN")} đ</strong>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={verifyingCode === q.orderCode}
                  onClick={() => handleQuickVerify(q.orderCode)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{verifyingCode === q.orderCode ? "Đang duyệt..." : "Duyệt nhanh giá hiện tại"}</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
