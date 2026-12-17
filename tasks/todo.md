# Danh Sách Việc Sống — ChillBanana (Mode B)

- [x] **Lát 0:** Tạo nhánh `agent/complete-workflow-v4`, chạy baseline (`unit`, `integration`, `eval`, `build`), ghi `docs/audit/00-baseline.md` và `tasks/plan.md`.
- [x] **Lát 1:** Tạo `src/features/payments/settlement.ts`; sửa luật cọc `<1M` có cân/chưa cân; thêm hoàn tiền `REFUND`; chặn `vnpay-return` ghi nhận DB; dọn 5 đường thanh toán trùng lặp + test thất bại trước.
- [x] **Lát 2:** Thêm `POST /api/payment/webhook/bank-transfer` + cập nhật `.env.example` / `tasks/needs-human.md`; siết `roles` cho `requireAdmin` trên `/api/vn-jp-shipments` & `/api/orders/[id]` + test.
- [x] **Lát 3:** Tạo `src/features/orders/quote-verification.ts` thống nhất duyệt báo giá; đồng bộ cọc khi sửa cân Tokyo; sửa `period-close.ts` & `reports/route.ts` (`DELIVERED_JP`) + cập nhật test.
- [x] **Lát 4:** Sửa 3 agent & orchestrator trong `src/features/ai-workspace/` + cập nhật `ai-workspace.test.ts`.
- [x] **Lát 5:** Nối UI Admin cho tất toán VietQR, hàng đợi 4h, sổ chi phí/lợi nhuận, nhập giá mua thực tế, báo cáo V2 + CSV + chốt kỳ.
- [x] **Lát 6:** Cập nhật `tracking/page.tsx` (bỏ hardcode 4%, link hãng, VietQR VN→JP), thêm `/dieu-khoan-dich-vu`, `sitemap.ts`, `robots.ts` và 3 chốt chặn Go-Live + test (`2a342a1`).
- [x] **Lát 7:** Bổ sung 6 bảng mới vào `tests/helpers/db.ts`, chạy toàn bộ suite (`validate`, `tsc`, `lint`, `eval`, `unit` 73/73 = 551, `integration` 21/21 = 207, `next build` 22/22 trang, `e2e` HTTP/API 9/9 pass; 9 browser UI smoke chờ `npx playwright install`), chốt `docs/audit/04-final.md`, `docs/STATUS.md`, `CHANGELOG.md`, `tasks/findings.md`.
