# Phát Hiện Ngoài Phạm Vi (Findings) — ChillBanana

Tài liệu ghi nhận các điểm phát hiện ngoài phạm vi từng lát cắt trong quá trình thực thi Mode B (`agent/complete-workflow-v4`).

1. **Môi trường Playwright trên máy cục bộ thiếu binary trình duyệt Chromium (`smoke.spec.ts`):**
   - **Hiện trạng:** Khi chạy `npm.cmd run test:e2e`, toàn bộ 8/8 kịch bản HTTP/API/DB trong [tests/e2e/journey.spec.ts](file:///d:/BAITAP/ChillBanana-main/tests/e2e/journey.spec.ts) và test API trong [tests/e2e/smoke.spec.ts](file:///d:/BAITAP/ChillBanana-main/tests/e2e/smoke.spec.ts) đều đạt, nhưng 9 test mở trình duyệt kiểm tra SSR/CSR trên các route UI thất bại với lỗi `Executable doesn't exist at ...\ms-playwright\chromium_headless_shell-1248\chrome-headless-shell-win64\chrome-headless-shell.exe`.
   - **Lý do chưa tự tải:** Theo ranh giới `AGENTS.md`, AI không ghi dữ liệu ngoài thư mục gốc dự án (bao gồm `%USERPROFILE%\AppData\Local\ms-playwright`).
   - **Cách xử lý của người vận hành:** Chạy `npx playwright install` trên máy trước khi chạy lại `npm.cmd run test:e2e`.

2. **Cảnh báo ESLint tồn đọng sẵn (`next lint` exit 0 với warnings):**
   - Một số file cũ như [AiTrendsTab.tsx](file:///d:/BAITAP/ChillBanana-main/src/app/admin/components/AiTrendsTab.tsx), [OrderManagementTab.tsx](file:///d:/BAITAP/ChillBanana-main/src/app/admin/components/OrderManagementTab.tsx), [CustomersTab.tsx](file:///d:/BAITAP/ChillBanana-main/src/app/admin/components/CustomersTab.tsx), [tracking/page.tsx](file:///d:/BAITAP/ChillBanana-main/src/app/tracking/page.tsx), [NeoDaylightCosmos.tsx](file:///d:/BAITAP/ChillBanana-main/src/components/NeoDaylightCosmos.tsx) còn cảnh báo `@typescript-eslint/no-explicit-any`, `@typescript-eslint/no-unused-vars`, `react-hooks/exhaustive-deps` và `@next/next/no-img-element`. Không có lỗi chặn build (0 errors).
   - `next lint` hiện thông báo deprecated trước khi nâng lên Next.js 16 (nên cân nhắc chuyển sang ESLint CLI khi nâng cấp framework).

3. **Biến môi trường phục hồi admin / demo và VietQR client:**
   - Khi triển khai `APP_ENV=production`, người vận hành cần đảm bảo đặt `NEXT_PUBLIC_APP_ENV="production"` trên Vercel để ẩn mẫu đơn mô phỏng (`CB-2026-DEMO`) và thông báo sandbox ở `/tracking`, đồng thời cấu hình `WEBHOOK_SECRET`, `NEXT_PUBLIC_BANK_ACCOUNT`, `SMTP_*` theo [tasks/needs-human.md](file:///d:/BAITAP/ChillBanana-main/tasks/needs-human.md).
