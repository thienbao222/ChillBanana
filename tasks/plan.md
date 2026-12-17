# Kế Hoạch Thực Thi Chế Độ B — Hoàn Thiện Nền Tảng ChillBanana

MODE: B (approved)

- **Nhánh:** `agent/complete-workflow-v4` (tách từ `main` @ `38df46b`)
- **Mục tiêu:** Đưa cả 2 luồng vận hành (**Mua hộ JP → VN** và **Ký gửi/Vận chuyển VN → JP**) cùng hệ thống kế toán, AI Workspace, giao diện Admin & Khách hàng về trạng thái hoàn chỉnh kỹ thuật cho cả 2 chế độ `APP_ENV=demo` (đồ án/kỷ niệm) và `APP_ENV=production` (sẵn sàng mở bán mềm với VietQR + webhook ngân hàng).
- **Quy tắc kinh doanh đã chốt với chủ sở hữu:**
  - Đơn `< 1.000.000 đ` (mức 100%):
    - Nếu `weightKg > 0` (`shippingFeeVnd > 0`) ngay lúc tạo đơn: thu đủ 100% `totalVnd` (gồm hàng + phí + cước bay) và đánh dấu `PAID_100`.
    - Nếu `weightKg === 0` (chưa cân lúc tạo đơn): thu phần `baseOrderCostVnd` trước và giữ trạng thái thanh toán dưới `PAID_100` (chỉ lên `PAID_100` khi cân tại kho Tokyo/VN và tất toán phần cước bay còn lại trước khi giao nội địa `LOCAL_DELIVERY`).

---

## Lộ Trình 7 Lát Mỏng

1. **Lát 0 — Chụp nền & chuẩn bị (Pha 0):**
   - Tạo nhánh `agent/complete-workflow-v4`, chạy baseline unit/integration/eval/build, cập nhật `docs/audit/00-baseline.md`, `tasks/plan.md`, `tasks/todo.md`.
2. **Lát 1 — Trung tâm thanh toán thống nhất (`src/features/payments/settlement.ts`):**
   - Gom 5 đường tất toán trùng lặp về 1 engine duy nhất (`settleOrderDeposit`, `settleOrderBalance`, `recordOrderRefund`) qua transaction nguyên tử + `AuditLog` + `TrackingLog` động theo % cọc thực tế (`50%`/`70%`/`100%`).
   - Sửa luật cọc 100% cho đơn `< 1.000.000 đ` (có cân vs chưa cân) đồng bộ giữa API và Cart/Calculator/Tracking.
   - Bổ sung ghi nhận `PaymentTransaction(kind: "REFUND")` / `REVERSAL` khi hủy đơn hoàn tiền.
   - Chặn `vnpay-return` (front-channel) không tự xác nhận tiền vào DB; chỉ `vnpay-ipn` mới ghi nhận giao dịch.
3. **Lát 2 — Webhook ngân hàng tự động (VietQR) & siết RBAC toàn diện:**
   - Tạo `POST /api/payment/webhook/bank-transfer` xác thực `WEBHOOK_SECRET`, khớp mã `CB-...` (cọc) hoặc `CB-... TT` (tất toán `WAREHOUSE_VN`), chống trùng lặp theo `transactionId`, kiểm tra số tiền hợp lệ.
   - Khai báo `WEBHOOK_SECRET` trong `.env.example` và `tasks/needs-human.md`.
   - Bổ sung `roles` tường minh cho `requireAdmin` ở `/api/vn-jp-shipments` và `/api/orders/[id]`.
4. **Lát 3 — Thống nhất duyệt báo giá & sửa công thức Kế toán / Báo cáo:**
   - Tạo `src/features/orders/quote-verification.ts` để `PATCH /api/orders/[id]` và `POST /api/admin/orders/[id]/verify-quote` dùng chung một quy trình nguyên tử (tính lại tổng & mức cọc phân tầng, đánh dấu `quoteVerified*`, bật `reservationExpiresAt`, ghi `AuditLog`, gửi email).
   - Đồng bộ cập nhật mức cọc khi chỉnh cân nặng tại kho Tokyo vượt dung sai.
   - Sửa `src/features/finance/period-close.ts` (`GMV = sum(productPriceVnd)`, `grossProfit = totalVnd - totalCost`) và sửa `DELIVERED_JP` trong `src/app/api/admin/reports/route.ts`.
   - Cập nhật test kế toán (`operations-and-period-close.test.ts` — thay thế assertion lợi nhuận âm cũ bằng hành vi đúng và ghi rõ trong báo cáo nghiệm thu).
5. **Lát 4 — Tái cấu trúc lõi AI Agent Workspace:**
   - Sửa `purchasing-agent.ts` (giữ `Order.status = "PURCHASING_JP"`, cập nhật `PurchaseTask` sang `PURCHASED`, tạo `TrackingLog` và `OrderCostLine` nếu có).
   - Sửa `financial-audit-agent.ts` (gọi `settleOrderBalance` từ `settlement.ts`, tính cọc đúng theo `baseOrderCostVnd` / luật mới).
   - Sửa `executive-assistant-agent.ts` & `agent-orchestrator.ts` (bỏ status `"PURCHASED"` sai và bỏ số giả lập; đọc dữ liệu thật từ DB và gửi/ghi log nhắc cọc thật).
6. **Lát 5 — Hoàn thiện nối UI ↔ API cho Cổng Quản Trị (`/admin`):**
   - `OrderManagementTab.tsx`: nút "Ghi nhận tất toán (VietQR)" ở cột `WAREHOUSE_VN` và bảng đơn hàng, hàng đợi duyệt giá 4h (`/api/admin/orders/quote-queue`), modal Sổ chi phí & Lợi nhuận gộp (`/api/admin/orders/[id]/costs`), sửa wording `"cọc 50%"` cũ.
   - `AdminPurchaseTasksTab.tsx`: bổ sung `actualPriceJpy`, `fxRate`, `receiptUrl` để hạch toán `GOODS_JPY`.
   - `ReportsTab.tsx`: hiển thị KPI tài chính V2, nút Export CSV (`/api/admin/reports/export`), panel Chốt kỳ kế toán (`/api/admin/finance/close-period`).
7. **Lát 6 — Hoàn thiện UI Khách hàng, Thanh toán VN→JP & 3 Chốt Chặn Go-Live:**
   - `tracking/page.tsx`: hiển thị phí bậc thang động thay vì `"4%"`, link tra cứu vận đơn trực tiếp các hãng (GHN/GHTK/ViettelPost/Yamato/Sagawa), khối thanh toán VietQR cho đơn ký gửi `VnJpShipment` ở bước `WAREHOUSE_VN_INSPECTED`, ẩn nhãn mô phỏng khi `APP_ENV !== "demo"`.
   - Tạo `src/app/dieu-khoan-dich-vu/page.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts` và gắn liên kết ở footer.
   - 3 chốt chặn Go-Live:
     1. Khóa `prisma/seed.js` trên `production`, bỏ `prisma:seed` khi `APP_ENV=production` trong `scripts/vercel-build.js`, chuyển `prisma:migrate:deploy` thành `fatal=true`.
     2. Chặn chữ `"Không chuyển khoản thật"` trong `src/lib/mailer.ts` & UI trừ khi `APP_ENV=demo`.
     3. Khóa `allowDemoFallback` trong `src/features/pricing/exchange-rate.ts` chỉ bật khi `APP_ENV=demo`.
8. **Lát 7 — Nghiệm thu cuối & Cập nhật tài liệu (Pha 4):**
   - Bổ sung bảng mới vào `tests/helpers/db.ts`.
   - Chạy lại toàn bộ `validate`, `tsc`, `lint`, `unit`, `integration`, `eval`, `build`, `playwright e2e`.
   - Cập nhật `tasks/todo.md`, `docs/STATUS.md`, `docs/audit/04-final.md` (liệt kê rõ mọi test đã thay thế và lý do), và `CHANGELOG.md`.
