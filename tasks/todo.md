# Danh Sách Việc Sống — ChillBanana (Mode B)

- [x] **Lát 0:** Tạo nhánh `agent/complete-workflow-v4`, chạy baseline (`unit`, `integration`, `eval`, `build`), ghi `docs/audit/00-baseline.md` và `tasks/plan.md`.
- [x] **Lát 1:** Tạo `src/features/payments/settlement.ts`; sửa luật cọc `<1M` có cân/chưa cân; thêm hoàn tiền `REFUND`; chặn `vnpay-return` ghi nhận DB; dọn 5 đường thanh toán trùng lặp + test thất bại trước.
- [x] **Lát 2:** Thêm `POST /api/payment/webhook/bank-transfer` + cập nhật `.env.example` / `tasks/needs-human.md`; siết `roles` cho `requireAdmin` trên `/api/vn-jp-shipments` & `/api/orders/[id]` + test.
- [x] **Lát 3:** Tạo `src/features/orders/quote-verification.ts` thống nhất duyệt báo giá; đồng bộ cọc khi sửa cân Tokyo; sửa `period-close.ts` & `reports/route.ts` (`DELIVERED_JP`) + cập nhật test.
- [x] **Lát 4:** Sửa 3 agent & orchestrator trong `src/features/ai-workspace/` + cập nhật `ai-workspace.test.ts`.
- [x] **Lát 5:** Nối UI Admin cho tất toán VietQR, hàng đợi 4h, sổ chi phí/lợi nhuận, nhập giá mua thực tế, báo cáo V2 + CSV + chốt kỳ.
- [ ] **Lát 6:** Cập nhật `tracking/page.tsx` (bỏ hardcode 4%, link hãng, VietQR VN→JP), thêm `/dieu-khoan-dich-vu`, `sitemap.ts`, `robots.ts` và 3 chốt chặn Go-Live + test.
- [ ] **Lát 7:** Cập nhật `tests/helpers/db.ts`, chạy toàn bộ suite (`tsc`, `lint`, `unit`, `integration`, `eval`, `build`, `e2e`) và chốt `docs/audit/04-final.md`, `docs/STATUS.md`, `CHANGELOG.md`.
