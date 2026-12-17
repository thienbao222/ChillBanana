import Link from "next/link";

export const metadata = {
  title: "Điều Khoản Dịch Vụ Mua Hộ & Vận Chuyển Nhật - Việt | ChillBanana",
  description:
    "Điều khoản sử dụng dịch vụ mua hộ hàng nội địa Nhật Bản (JP → VN), ký gửi hàng không Việt - Nhật (VN → JP), chính sách đặt cọc 3 bậc và kiểm dịch hàng không.",
};

export default function TermsOfServicePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-8 space-y-6">
        <div className="inline-block px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-bold">
          Quy chuẩn vận hành thương mại • ChillBanana 2026
        </div>

        <h1 className="text-3xl font-extrabold text-stone-900">
          Điều Khoản Dịch Vụ &amp; Quy Định Mua Hộ Quốc Tế
        </h1>

        <p className="text-stone-600 leading-relaxed text-sm">
          Khi khởi tạo đơn mua hộ Nhật → Việt hoặc vận đơn ký gửi Việt → Nhật trên nền tảng ChillBanana, Quý khách đồng ý tuân thủ các quy định vận hành, thanh toán và kiểm dịch hàng không dưới đây.
        </p>

        <section className="space-y-5 text-stone-700 text-sm">
          <div>
            <h2 className="text-lg font-bold text-stone-900 mb-2">1. Phí dịch vụ &amp; Tỷ giá quy đổi JPY/VND</h2>
            <ul className="list-disc list-inside space-y-1">
              <li>Phí mua hộ áp dụng theo biểu phí bậc thang (6% cho phần dưới 1.000.000 đ, 5% cho phần vượt trên 1.000.000 đ; sàn tối thiểu 80.000 đ/đơn) theo bảng cấu hình công khai.</li>
              <li>Tỷ giá quy đổi được chốt theo tỷ giá công bố tại thời điểm khởi tạo hoặc duyệt báo giá đơn hàng.</li>
              <li>Báo giá hàng ngoài catalog từ link sàn Nhật cần nhân viên ChillBanana xác minh lại (cam kết SLA trong 4 giờ làm việc) trước khi khách hàng thanh toán cọc.</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-900 mb-2">2. Chính sách đặt cọc 3 bậc &amp; Giữ hàng tồn kho</h2>
            <ul className="list-disc list-inside space-y-1">
              <li><strong>Đơn dưới 1.000.000 đ:</strong> Yêu cầu thanh toán 100% giá trị tiền hàng &amp; phí (cùng cước bay ước tính nếu đã có cân nặng; nếu chưa cân tại lúc đặt, phần cước bay sẽ được tất toán khi hàng về kho VN).</li>
              <li><strong>Đơn từ 1.000.000 đ đến 10.000.000 đ:</strong> Đặt cọc tối thiểu 70% tiền hàng &amp; phí.</li>
              <li><strong>Đơn trên 10.000.000 đ:</strong> Đặt cọc tối thiểu 50% tiền hàng &amp; phí.</li>
              <li>Đơn hàng mua sản phẩm sẵn kho/catalog giữ suất tồn kho tối đa 30 phút chờ thanh toán cọc.</li>
              <li>Số dư còn lại và cước vận chuyển quốc tế (nếu phát sinh chênh lệch vượt ngưỡng dung sai 5% hoặc 50g khi cân tại kho Tokyo) được tất toán trước khi xuất giao nội địa tại Việt Nam.</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-900 mb-2">3. Quy định tuyến gửi hàng Việt Nam → Nhật Bản (MAFF &amp; IATA)</h2>
            <ul className="list-disc list-inside space-y-1">
              <li>Nghiêm cấm tuyệt đối các mặt hàng vi phạm Luật Kiểm dịch Động Thực vật Nhật Bản (MAFF) như thịt gia súc/gia cầm, giò chả, xúc xích, trứng sữa tươi, hạt giống chưa qua kiểm dịch.</li>
              <li>Tuân thủ an ninh hàng không IATA: không vận chuyển chất dễ cháy nổ, bình khí nén, pin lithium rời dung lượng cao trái quy định.</li>
              <li>Trọng lượng tính cước áp dụng chuẩn IATA: giá trị lớn hơn giữa cân nặng thực tế và cân nặng quy đổi thể tích (Dài × Rộng × Cao / 5000).</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-bold text-stone-900 mb-2">4. Chính sách hủy đơn &amp; Hoàn tiền</h2>
            <p>
              Khách hàng có thể tự hủy đơn khi đơn còn ở trạng thái Chờ đặt cọc và chưa thanh toán. Trường hợp người bán Nhật hết hàng hoặc hủy giao dịch sau khi đã cọc, ChillBanana hoàn lại 100% số tiền khách đã thanh toán và ghi nhận chứng từ hoàn trả minh bạch trên hệ thống.
            </p>
          </div>
        </section>

        <div className="border-t border-stone-200 pt-6 mt-8 flex flex-wrap justify-between items-center gap-4 text-sm">
          <Link href="/" className="text-amber-700 font-semibold hover:underline">
            ← Quay về trang chủ ChillBanana
          </Link>
          <Link href="/chinh-sach-bao-mat" className="text-stone-600 hover:text-amber-700 font-medium underline">
            Xem Chính sách Bảo mật →
          </Link>
        </div>
      </div>
    </div>
  );
}
