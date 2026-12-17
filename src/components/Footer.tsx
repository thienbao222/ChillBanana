import React from "react";
import Link from "next/link";
import { ShieldCheck, MapPin, Phone, Mail, Clock } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-navy-900 text-white pt-14 pb-8 border-t border-slate-800">
      <div className="max-w-[1600px] w-[95%] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-white/10 text-xs text-slate-300">
          {/* Col 1: Brand & Intro */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2.5">
              <div
                className="relative w-10 h-10 rounded-full flex items-center justify-center p-1.5 shadow overflow-hidden"
                style={{
                  background:
                    "radial-gradient(1px 1px at 28% 24%, #fff 100%, transparent), radial-gradient(1px 1px at 70% 30%, #fff 100%, transparent), radial-gradient(circle at 35% 30%, #fffbe0 0%, #fee440 28%, #f59e0b 60%, #1e1b4b 100%)",
                  boxShadow:
                    "inset -3px -4px 8px rgba(15,23,42,0.7), inset 1.5px 1.5px 5px rgba(255,255,255,0.8), 0 0 0 2px rgba(248,219,85,0.4), 0 0 14px rgba(245,158,11,0.5)",
                }}
              >
                <img src="/logo.png" alt="ChillBanana" className="w-full h-full object-contain" />
              </div>
              <span className="text-xl font-bold font-serif text-white">
                Chill<span className="text-banana-400">Banana</span>
              </span>
            </div>
            <p className="leading-relaxed text-slate-300">
              Nền tảng thương mại điện tử mua hộ và ủy thác order hàng nội địa Nhật Bản tích hợp trợ lý ChillBanana AI tư vấn 24/7, bóc tách link tự động và thanh toán VietQR Napas 247.
            </p>
            <div className="pt-1">
              <span className="inline-block bg-white/10 text-banana-300 text-[11px] px-3 py-1 rounded-full font-bold">
                🍌 Mua Hàng Nhật Thư Thái Cùng ChillBanana
              </span>
            </div>
          </div>

          {/* Col 2: Hệ Thống Kho Hàng 2 Đầu */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider font-serif">
              Hệ Thống Kho Hàng Nhật – Việt
            </h4>
            <div className="space-y-2.5">
              <div className="flex items-start space-x-2">
                <MapPin className="w-4 h-4 text-banana-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">Kho Tokyo (Nhật Bản):</p>
                  <p className="text-slate-400">Edogawa-ku, Tokyo 134-0088, Japan</p>
                </div>
              </div>
              <div className="flex items-start space-x-2">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">Kho Hà Nội (Việt Nam):</p>
                  <p className="text-slate-400">Tòa nhà CMC, Phố Duy Tân, Cầu Giấy, Hà Nội</p>
                </div>
              </div>
              <div className="flex items-start space-x-2">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-white">Kho TP.HCM (Việt Nam):</p>
                  <p className="text-slate-400">Đường Trường Sơn, P.2, Q. Tân Bình, TP.HCM</p>
                </div>
              </div>
            </div>
          </div>

          {/* Col 3: Liên Kết Nhanh */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider font-serif">
              Dịch Vụ &amp; Tra Cứu
            </h4>
            <ul className="space-y-2 text-slate-300">
              <li>
                <Link href="/#quote" className="hover:text-banana-400 transition-colors">
                  ➔ Công cụ bóc tách link &amp; tính giá tự động
                </Link>
              </li>
              <li>
                <Link href="/tracking" className="hover:text-banana-400 transition-colors">
                  ➔ Tra cứu hành trình đơn hàng 7 bước
                </Link>
              </li>
              <li>
                <Link href="/#hot" className="hover:text-banana-400 transition-colors">
                  ➔ 4 Danh mục hàng Nhật nội địa hot
                </Link>
              </li>
              <li>
                <Link href="/#news" className="hover:text-banana-400 transition-colors">
                  ➔ Cẩm nang săn sale &amp; Lịch bay hỏa tốc
                </Link>
              </li>
              <li>
                <Link href="/gui-hang-di-nhat" className="hover:text-banana-400 transition-colors">
                  ➔ Ký gửi hàng không Việt Nam ➔ Nhật Bản
                </Link>
              </li>
              <li>
                <Link href="/dieu-khoan-dich-vu" className="hover:text-banana-400 transition-colors">
                  ➔ Điều khoản dịch vụ &amp; Chính sách cọc
                </Link>
              </li>
              <li>
                <Link href="/chinh-sach-bao-mat" className="hover:text-banana-400 transition-colors">
                  ➔ Chính sách bảo mật dữ liệu (CN23 / PII)
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-banana-400 transition-colors">
                  ➔ Bảng Quản Trị Đơn Hàng (Admin)
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 4: Hỗ Trợ Khách Hàng */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider font-serif">
              Tổng Đài &amp; Kênh Hỗ Trợ 24/7
            </h4>
            <div className="space-y-2.5">
              <div className="flex items-center space-x-2">
                <Phone className="w-4 h-4 text-banana-400" />
                <span>Hotline: <strong className="text-white text-sm">1900 6868</strong></span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-sm">💬</span>
                <span>Zalo Tư Vấn: <a href="https://zalo.me/0912345678" target="_blank" rel="noopener noreferrer" className="text-banana-400 hover:underline font-bold">0912.345.678</a></span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-sm">🔵</span>
                <span>Facebook: <a href="https://facebook.com/chillbanana.vn" target="_blank" rel="noopener noreferrer" className="text-banana-400 hover:underline font-medium">fb.com/chillbanana.vn</a></span>
              </div>
              <div className="flex items-center space-x-2">
                <Mail className="w-4 h-4 text-banana-400" />
                <span>Email: support@chillbanana.vn</span>
              </div>
              <div className="flex items-center space-x-2">
                <Clock className="w-4 h-4 text-banana-400" />
                <span>Giờ làm việc: 08:00 - 22:00 hàng ngày</span>
              </div>
            </div>

            <div className="pt-2">
              <div className="p-3 bg-white/5 rounded-2xl border border-white/10 flex items-center space-x-2.5">
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0" />
                <span className="text-[11px] text-slate-300">
                  Bảo hiểm 100% đền bù nếu kiện hàng bị thất lạc hoặc hư hỏng trong quá trình bay
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="pt-6 flex flex-col sm:flex-row justify-between items-center text-[11px] text-slate-400 gap-2">
          <p>© 2026 ChillBanana.vn — Nền tảng Mua Hộ Hàng Nhật Bản Uy Tín.</p>
          <p className="flex items-center space-x-2">
            <span>Google Gemini AI Powered</span>
            <span>•</span>
            <span>VietQR Napas 247 Integration</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
