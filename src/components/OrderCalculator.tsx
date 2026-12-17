"use client";

import React, { useState, useEffect } from "react";
import {
  Calculator,
  ArrowRight,
  ExternalLink,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Users,
  ShieldCheck,
  Info,
  RefreshCw,
  Activity
} from "lucide-react";
import { calculateOrderPrice, DEFAULT_EXCHANGE_RATE } from "@/features/pricing/calculator";
import { getVnJpRatePerKg, VN_JP_CARGO_LABELS } from "@/features/pricing/vn-jp-rates";
import { ShoppingCart } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  JP_VN_CATEGORIES,
  getCategoryCustomsInfo,
} from "@/features/pricing/customs-categories";
import { JAPAN_SUPPORTED_STORES } from "@/features/pricing/japan-stores";
import { calculateDepositV2, calculateDepositSummary } from "@/features/payments/policy";

export default function OrderCalculator() {
  const { addToCart, items, clearCart, pricingConfig } = useCart();
  const { customer } = useAuth();
  const { toast } = useToast();

  const [direction, setDirectionState] = useState<"JP_TO_VN" | "VN_TO_JP">("JP_TO_VN");

  const setDirection = (newDirection: "JP_TO_VN" | "VN_TO_JP") => {
    if (newDirection === "VN_TO_JP" && items.length > 0) {
      if (window.confirm("Chuyển sang gửi hàng đi Nhật sẽ xóa các sản phẩm mua hộ đang có trong giỏ hàng. Bạn có chắc chắn?")) {
        clearCart();
        setDirectionState(newDirection);
      }
    } else {
      setDirectionState(newDirection);
    }
  };

  const [productUrl, setProductUrl] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [productName, setProductName] = useState("");
  const [productImage, setProductImage] = useState("");
  const [detectedStore, setDetectedStore] = useState("");
  const [category, setCategory] = useState("cosmetics");
  const [categoryBreadcrumb, setCategoryBreadcrumb] = useState<string | null>(null);
  const [priceJpy, setPriceJpy] = useState<number>(3500);
  const [weightKg, setWeightKg] = useState<number>(0);
  const [showWeightPreview, setShowWeightPreview] = useState(false);
  const [isGroupBuy, setIsGroupBuy] = useState(false);
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeSuccess, setScrapeSuccess] = useState(false);
  const [isPriceLocked, setIsPriceLocked] = useState(false);

  // Tỷ giá thời gian thực tế
  const [exchangeRate, setExchangeRate] = useState<number>(DEFAULT_EXCHANGE_RATE);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateSource, setRateSource] = useState("Tỷ giá liên ngân hàng");
  const [isRateStale, setIsRateStale] = useState(false);

  // Trạng thái modal đặt hàng nhanh
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [depositChoice, setDepositChoice] = useState<"50" | "70" | "100">("100");
  const [customerNote, setCustomerNote] = useState("");
  const [policyAgreed, setPolicyAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [orderSuccessData, setOrderSuccessData] = useState<any>(null);

  // VN -> JP Form state
  const [vnJpSenderName, setVnJpSenderName] = useState("");
  const [vnJpSenderPhone, setVnJpSenderPhone] = useState("");
  const [vnJpSenderAddress, setVnJpSenderAddress] = useState("");
  const [vnJpPickupDate, setVnJpPickupDate] = useState("Sáng mai (8h - 12h)");
  const [vnJpReceiverName, setVnJpReceiverName] = useState("");
  const [vnJpReceiverPhone, setVnJpReceiverPhone] = useState("");
  const [vnJpReceiverPostalCode, setVnJpReceiverPostalCode] = useState("");
  const [vnJpReceiverAddress, setVnJpReceiverAddress] = useState("");
  const [vnJpCargoType, setVnJpCargoType] = useState("gift");
  const [vnJpCargoDetails, setVnJpCargoDetails] = useState("");
  const [vnJpWeightKg, setVnJpWeightKg] = useState<number>(2);
  const [vnJpCity, setVnJpCity] = useState("Tokyo");
  const [vnJpMaffAgreement, setVnJpMaffAgreement] = useState(true);
  const [vnJpInspectingAi, setVnJpInspectingAi] = useState(false);
  const [vnJpInspectionResult, setVnJpInspectionResult] = useState<any | null>(null);

  const handleVnJpInspectMaffAi = async () => {
    if (!vnJpCargoDetails.trim()) {
      toast.error("Vui lòng nhập mô tả chi tiết hàng hóa trước khi quét AI.");
      return;
    }
    setVnJpInspectingAi(true);
    try {
      const res = await fetch("/api/ai/vn-jp-inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cargoDetails: vnJpCargoDetails,
          estimatedWeightKg: vnJpWeightKg,
          receiverName: vnJpReceiverName,
          receiverPostalCode: vnJpReceiverPostalCode,
          receiverPrefecture: vnJpCity,
          senderCity: "Hà Nội",
          mode: "CUSTOMER",
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.inspection) {
        setVnJpInspectionResult(data.inspection);
        toast.success("Neo AI đã hoàn tất quét kiểm dịch hàng hóa!");
      } else {
        toast.error(data.error || "Không thể thực hiện quét kiểm dịch AI.");
      }
    } catch {
      toast.error("Lỗi kết nối máy chủ AI kiểm dịch.");
    } finally {
      setVnJpInspectingAi(false);
    }
  };

  const handleApplyCleanedCargoOrderCalc = () => {
    if (!vnJpInspectionResult) return;
    if (vnJpInspectionResult.cleanedCargoDetails) {
      setVnJpCargoDetails(vnJpInspectionResult.cleanedCargoDetails);
    }
    if (vnJpInspectionResult.suggestedCargoType) {
      setVnJpCargoType(vnJpInspectionResult.suggestedCargoType);
    }
    if (vnJpInspectionResult.normalizedRomajiName) {
      setVnJpReceiverName(vnJpInspectionResult.normalizedRomajiName);
    }
    setVnJpInspectionResult(null);
    toast.success("Đã tự động loại bỏ món cấm & chuẩn hóa tên Romaji!");
  };

  const [vnJpSubmitted, setVnJpSubmitted] = useState(false);
  const [vnJpDispatchCode, setVnJpDispatchCode] = useState("");
  const [vnJpLoading, setVnJpLoading] = useState(false);

  

  const getVnJpCargoLabel = (type: string) => VN_JP_CARGO_LABELS[type] || "Kiện quà / Đồ cá nhân";

  // Lắng nghe URL param để tự động dán và cào dữ liệu khi từ chat qua
  useEffect(() => {
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      const urlToScrape = urlParams.get("url");
      if (urlToScrape) {
        setProductUrl(urlToScrape);
        setProductId(null);
        // Tự động cuộn xuống phần calculator
        const el = document.getElementById("calculator");
        if (el) el.scrollIntoView({ behavior: "smooth" });
        // Chạy scrape luôn
        handleAutoScrape(urlToScrape);
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-fill from customer account if logged in (functional updates)
  useEffect(() => {
    if (customer) {
      setCustomerName((prev) => prev || customer.name || "");
      setCustomerEmail((prev) => prev || customer.email || "");
      setCustomerPhone((prev) => prev || customer.phone || "");
      setCustomerAddress((prev) => prev || customer.address || "");
    }
  }, [customer]);

  // Tải tỷ giá live từ API
  const loadLiveRate = async () => {
    setRateLoading(true);
    try {
      const res = await fetch("/api/exchange-rate");
      const json = await res.json();
      const stale = Boolean(json.data?.isStale || !json.success);
      setIsRateStale(stale);
      if (json.success && json.data?.roundedRate) {
        setExchangeRate(json.data.roundedRate);
        if (json.data.source) {
          setRateSource(stale ? `${json.data.source} (Tạm gián đoạn)` : json.data.source);
        }
      }
    } catch (err) {
      console.warn("Could not fetch live rate:", err);
      setIsRateStale(true);
    } finally {
      setRateLoading(false);
    }
  };

  useEffect(() => {
    loadLiveRate();

    const handleSelectProduct = (e: any) => {
      if (e.detail) {
        if (e.detail.id) setProductId(e.detail.id);
        if (e.detail.name) setProductName(e.detail.name);
        if (e.detail.priceJpy) {
          setPriceJpy(e.detail.priceJpy);
          setIsPriceLocked(true);
        }
        if (e.detail.weightKg) setWeightKg(e.detail.weightKg);
        if (e.detail.imageUrl) setProductImage(e.detail.imageUrl);
        if (e.detail.originalStore) setDetectedStore(e.detail.originalStore);
        setScrapeSuccess(true);
      }
    };

    window.addEventListener("chillbanana:select_product", handleSelectProduct);
    return () => {
      window.removeEventListener("chillbanana:select_product", handleSelectProduct);
    };
  }, []);

  // Hàm tự động cào dữ liệu từ URL thật
  const handleAutoScrape = async (overrideUrl?: string | React.MouseEvent) => {
    const targetUrl = typeof overrideUrl === "string" ? overrideUrl : productUrl;
    if (typeof overrideUrl === "string") {
      setProductUrl(overrideUrl);
    }
    if (!targetUrl || !targetUrl.startsWith("http")) {
      toast.warning("Vui lòng nhập đường dẫn đầy đủ bắt đầu bằng https://.");
      return;
    }

    setIsScraping(true);
    setScrapeSuccess(false);
    setProductId(null);

    try {
      const res = await fetch("/api/scrape-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: targetUrl }),
      });

      const data = await res.json();
      if (res.ok && data.success && data.data) {
        if (data.data.title) setProductName(data.data.title);
        if (data.data.priceJpy && data.data.priceJpy > 0) {
          setPriceJpy(data.data.priceJpy);
          setIsPriceLocked(true);
        } else {
          setIsPriceLocked(false);
        }
        if (data.data.imageUrl) setProductImage(data.data.imageUrl);
        if (data.data.storeName) setDetectedStore(data.data.storeName);
        if (data.data.category) setCategory(data.data.category);
        if (data.data.categoryBreadcrumb) setCategoryBreadcrumb(data.data.categoryBreadcrumb);
        // Trọng lượng để 0 để chờ cân đo thực tế tại kho Tokyo/VN, không tự động gán
        setWeightKg(0);
        setShowWeightPreview(false);
        setScrapeSuccess(true);
      } else {
        toast.info(data.error || "Chưa đọc được thông tin từ link này. Bạn có thể nhập tên và giá Yên thủ công.");
      }
    } catch (err) {
      console.warn(err);
      toast.error("Không kết nối được để đọc link. Bạn có thể nhập thông tin sản phẩm thủ công.");
    } finally {
      setIsScraping(false);
    }
  };

  const handleCategoryChange = (newCat: string) => {
    setCategory(newCat);
  };

  const currentCategoryInfo = getCategoryCustomsInfo(category);
  const calc = calculateOrderPrice(priceJpy, weightKg, exchangeRate, isGroupBuy, pricingConfig);
  const customsFeeVnd = Math.round(calc.productPriceVnd * (currentCategoryInfo.surchargePercent / 100));
  const effectiveBaseOrderCostVnd = calc.baseOrderCostVnd;
  const effectiveDeposit50Vnd = Math.round(effectiveBaseOrderCostVnd * 0.5);
  const effectiveDeposit70Vnd = Math.round(effectiveBaseOrderCostVnd * 0.7);
  const effectiveTotalVnd = effectiveBaseOrderCostVnd + calc.shippingFeeVnd;

  const calculatorTieredPolicy = calculateDepositV2(effectiveTotalVnd);
  const allowedDepositChoices: ("50" | "70" | "100")[] =
    calculatorTieredPolicy.tier === "LOW"
      ? ["100"]
      : calculatorTieredPolicy.tier === "STANDARD"
      ? ["70", "100"]
      : ["50", "70", "100"];

  useEffect(() => {
    if (!allowedDepositChoices.includes(depositChoice)) {
      setDepositChoice(allowedDepositChoices[0]);
    }
  }, [allowedDepositChoices, depositChoice]);

  const calcDepositSummary = calculateDepositSummary({
    baseOrderCostVnd: effectiveBaseOrderCostVnd,
    shippingFeeVnd: calc.shippingFeeVnd,
    weightKg,
    depositPercent: Number(depositChoice),
    fulfillmentOrigin: "JP",
  });
  const effectiveDepositAmountVnd = calcDepositSummary.depositAmountVnd;
  const upfront100Vnd =
    calculatorTieredPolicy.tier === "LOW" && weightKg > 0 && calc.shippingFeeVnd > 0
      ? effectiveTotalVnd
      : effectiveBaseOrderCostVnd;

  // ---- VNPAY: Chuyển hướng đến trang thanh toán ----
  const handleVnpayPayment = async (order: any) => {
    setIsRedirecting(true);
    try {
      const res = await fetch("/api/payment/vnpay-create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCode: order.orderCode,
          amount: order.depositAmountVnd,
          orderInfo: `Thanh toan ${order.depositPercent || depositChoice}% don hang ${order.orderCode} - ChillBanana`,
          accessToken: order.accessToken,
          phone: (customerPhone || "").replace(/\s+/g, ""),
        }),
      });
      const data = await res.json();
      if (data.success && data.paymentUrl) {
        window.location.href = data.paymentUrl;
      } else {
        toast.error(data.error || "Không thể tạo link thanh toán VNPAY. Vui lòng thử lại.");
        setIsRedirecting(false);
      }
    } catch (err) {
      console.error("[VNPAY REDIRECT]", err);
      toast.error("Lỗi kết nối. Vui lòng thử lại.");
      setIsRedirecting(false);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (isRateStale) {
      toast.error("Tỷ giá trực tuyến đang gián đoạn, tạm dừng nhận đơn mới để bảo vệ giá cho khách; các đơn hàng cũ vẫn xử lý bình thường.");
      return;
    }

    if ((!productUrl || productUrl.trim() === "") && !productId) {
      toast.warning("Vui lòng dán link sản phẩm trước.");
      return;
    }
    if (!productName || productName.trim() === "") {
      toast.warning("Vui lòng nhập tên sản phẩm.");
      return;
    }
    if (!customerName || !customerPhone || !customerAddress) {
      toast.warning("Vui lòng điền đầy đủ họ tên, số điện thoại và địa chỉ giao hàng.");
      return;
    }
    const cleanPhone = customerPhone.replace(/\s+/g, "");
    if (!/^(03|05|07|08|09)\d{8}$/.test(cleanPhone)) {
      toast.warning("Số điện thoại không hợp lệ (cần đúng 10 số, đầu 03, 05, 07, 08, 09).");
      return;
    }
    if (!customerEmail || !customerEmail.trim()) {
      toast.warning("Vui lòng nhập email để nhận vận đơn và bảo mật tra cứu.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      toast.warning("Định dạng email không hợp lệ.");
      return;
    }
    if (!policyAgreed) {
      toast.warning("Vui lòng xác nhận đồng ý với chính sách mua hộ và đặt cọc.");
      return;
    }
    if (priceJpy < 100 || !Number.isInteger(priceJpy)) {
      toast.warning("Giá sản phẩm tối thiểu là 100 JPY và phải là số nguyên (đồng Yên không có số thập phân).");
      return;
    }

    setIsSubmitting(true);
    try {
      const orderPayload = {
        customerName,
        customerEmail,
        customerPhone: cleanPhone,
        customerAddress,
        originalUrl: productUrl || "",
        productName: productName,
        category,
        priceJpy,
        weightKg,
        exchangeRate,
        productPriceVnd: calc.productPriceVnd,
        serviceFeeVnd: calc.serviceFeeVnd,
        shippingFeeVnd: calc.shippingFeeVnd,
        totalVnd: effectiveTotalVnd,
        depositPercent: Number(depositChoice),
        paymentMethod: "VNPAY",
        isGroupBuy,
        customerNote,
        direction,
        items: productId
          ? [{ id: productId, name: productName, quantity: 1, priceJpy, weightKg }]
          : [{ id: "calc-" + Date.now(), name: productName, quantity: 1, priceJpy, weightKg }],
      };

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setOrderSuccessData({ ...data.order, accessToken: data.accessToken });
      } else {
        toast.error(data.error || "Có lỗi khi tạo đơn. Vui lòng thử lại.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Lỗi kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="calculator" className="relative py-12 px-4 sm:px-6 lg:px-8 max-w-[1600px] w-[95%] mx-auto">
      {/* Background Decor */}
      <div className="absolute inset-0 bg-gradient-to-b from-banana-50/50 to-white -z-10 rounded-3xl border border-banana-200 shadow-sm" />

      {/* Section Header */}
      <div className="text-center max-w-3xl mx-auto mb-10">
        <div className="inline-flex items-center space-x-2 bg-banana-100 text-banana-900 border border-banana-300 px-3.5 py-1 rounded-full text-xs font-bold mb-3">
          <Calculator className="w-3.5 h-3.5 text-banana-600" />
          <span>Công Cụ Tự Động Bóc Tách Link & Báo Giá Trọn Gói</span>
        </div>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-serif font-bold text-navy-900">
          Dán Link Nhật - ChillBanana Báo Giá Trong 3 Giây
        </h2>
        <p className="mt-2 text-sm sm:text-base text-slate-600">
          Hỗ trợ bóc tách tự động link từ Amazon JP, Mercari, Rakuten, Yahoo! Auctions, Uniqlo, Surugaya, Bic Camera, Yodobashi... Tỷ giá cập nhật liên tục, cước vận chuyển minh bạch, bảo hiểm 100%.
        </p>

        {/* Chuyển đổi chiều mua */}
        <div className="mt-5 inline-flex p-1 bg-slate-200/80 rounded-2xl">
          <button
            onClick={() => setDirection("JP_TO_VN")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center ${
              direction === "JP_TO_VN"
                ? "bg-navy-900 text-white shadow-sm"
                : "text-slate-700 hover:text-navy-900"
            }`}
          >
            <span className="mr-1.5">🇯🇵 ➔ 🇻🇳</span> Mua Hàng Từ Nhật Về Việt Nam
          </button>
          <button
            onClick={() => setDirection("VN_TO_JP")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center ${
              direction === "VN_TO_JP"
                ? "bg-navy-900 text-white shadow-sm"
                : "text-slate-700 hover:text-navy-900"
            }`}
          >
            <span className="mr-1.5">🇻🇳 ➔ 🇯🇵</span> Gửi Quà / Hàng Sang Nhật Bản
          </button>
        </div>
      </div>

      {/* Main Calculator Grid or VN -> JP Dedicated Panel */}
      {direction === "VN_TO_JP" ? (
        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm max-w-4xl mx-auto space-y-6">
          <div className="flex items-center space-x-3 pb-4 border-b">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-xs font-extrabold whitespace-nowrap">
              VN➔JP
            </div>
            <div>
              <h3 className="text-xl font-serif font-bold text-navy-900">
                Tuyến Vận Chuyển Hàng & Quà Tặng Từ Việt Nam Sang Nhật Bản
              </h3>
              <p className="text-xs text-slate-500">
                Bay thẳng hàng không Tân Sơn Nhất / Nội Bài ➔ Tokyo (Haneda/Narita), Osaka (KIX). Giao hàng tận tay trong 2 - 4 ngày làm việc.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50">
              <span className="text-xs font-bold text-blue-700 block mb-1">📦 Kiện Quà / Đồ Khô / Quần Áo</span>
              <span className="text-2xl font-bold font-serif text-navy-900">180.000 <small className="text-xs font-normal">đ/kg</small></span>
              <p className="text-[11px] text-slate-500 mt-1">Từ 1kg trở lên · Miễn phí đóng thùng carton đạt chuẩn bay</p>
            </div>
            <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50">
              <span className="text-xs font-bold text-amber-800 block mb-1">⚡ Chuyển Phát Hỏa Tốc EMS</span>
              <span className="text-2xl font-bold font-serif text-navy-900">210.000 <small className="text-xs font-normal">đ/kg</small></span>
              <p className="text-[11px] text-slate-500 mt-1">Hồ sơ du học, giấy tờ, hợp đồng · Giao trong 48h tại Tokyo/Osaka</p>
            </div>
            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50">
              <span className="text-xs font-bold text-emerald-800 block mb-1">🍲 Thực Phẩm & Đặc Sản Quê</span>
              <span className="text-2xl font-bold font-serif text-navy-900">220.000 <small className="text-xs font-normal">đ/kg</small></span>
              <p className="text-[11px] text-slate-500 mt-1">Cà phê, trà, bánh pía, đồ khô · Hỗ trợ thủ tục kiểm dịch</p>
            </div>
          </div>

          {!vnJpSubmitted ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (vnJpLoading) return; // BẢO MẬT (P2-07): Chống double-submit form VN -> JP
                if (!vnJpSenderName.trim() || !vnJpSenderPhone.trim() || !vnJpSenderAddress.trim()) {
                  toast.error("Vui lòng điền đầy đủ họ tên, SĐT và địa chỉ lấy hàng tại Việt Nam.");
                  return;
                }
                const phoneClean = vnJpSenderPhone.replace(/\s+/g, "");
                if (!/^(03|05|07|08|09)\d{8}$/.test(phoneClean)) {
                  toast.error("Số điện thoại người gửi không hợp lệ (10 số, đầu 03, 05, 07, 08, 09).");
                  return;
                }
                if (!vnJpReceiverName.trim() || !vnJpReceiverPhone.trim() || !vnJpReceiverPostalCode.trim() || !vnJpReceiverAddress.trim()) {
                  toast.error("Vui lòng điền đầy đủ thông tin người nhận tại Nhật (Họ tên, SĐT, Mã bưu điện 〒 7 số, Số phòng).");
                  return;
                }
                if (!vnJpCargoDetails.trim()) {
                  toast.error("Vui lòng mô tả danh mục hàng gửi chi tiết (không ghi chung chung quà tặng).");
                  return;
                }
                if (!vnJpMaffAgreement) {
                  toast.error("Bạn bắt buộc phải cam kết không gửi hàng cấm kiểm dịch MAFF sang Nhật.");
                  return;
                }

                setVnJpLoading(true);
                try {
                  const res = await fetch("/api/vn-jp-shipments", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      senderName: vnJpSenderName,
                      senderPhone: vnJpSenderPhone,
                      senderAddress: vnJpSenderAddress,
                      senderCity: "Hà Nội",
                      pickupDate: vnJpPickupDate,
                      receiverName: vnJpReceiverName,
                      receiverPhone: vnJpReceiverPhone,
                      receiverPostalCode: vnJpReceiverPostalCode,
                      receiverPrefecture: vnJpCity,
                      receiverAddress: vnJpReceiverAddress,
                      cargoType: vnJpCargoType,
                      cargoDetails: vnJpCargoDetails,
                      estimatedWeightKg: vnJpWeightKg,
                      maffAgreement: vnJpMaffAgreement,
                    }),
                  });
                  const data = await res.json();
                  if (res.ok && data.success) {
                    setVnJpDispatchCode(data.trackingCode);
                    setVnJpSubmitted(true);
                    toast.success(`Đã ghi nhận phiếu điều phối #${data.trackingCode}!`);
                  } else {
                    toast.error(data.error || "Lỗi ghi nhận phiếu gửi hàng.");
                  }
                } catch {
                  toast.error("Lỗi kết nối máy chủ. Vui lòng thử lại!");
                } finally {
                  setVnJpLoading(false);
                }
              }}
              className="space-y-4 pt-4 border-t border-slate-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div>
                  <h4 className="font-extrabold text-base text-navy-950 flex items-center gap-1.5">
                    <span>✈️ Phiếu Đăng Ký Vận Đơn Tuyến Việt Nam ➔ Nhật Bản</span>
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Điều phối bưu tá lấy hàng tận nơi tại Việt Nam và chuyển phát tận tay tại Nhật Bản.
                  </p>
                </div>
                <span className="text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300 px-2.5 py-0.5 rounded-full">
                  ⚡ Chuẩn Bay IATA & Thông Quan Nhanh
                </span>
              </div>

              {/* KHỐI 1: THÔNG TIN NGƯỜI GỬI TẠI VIỆT NAM */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span>🇻🇳 1. Thông Tin Người Gửi & Điểm Lấy Hàng Tại Việt Nam</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Họ tên người gửi tại VN *</label>
                    <input
                      type="text"
                      required
                      value={vnJpSenderName}
                      onChange={(e) => setVnJpSenderName(e.target.value)}
                      placeholder="VD: Trần Hoàng Long"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại / Zalo người gửi *</label>
                    <input
                      type="tel"
                      required
                      value={vnJpSenderPhone}
                      onChange={(e) => setVnJpSenderPhone(e.target.value)}
                      placeholder="VD: 0912 345 678"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ lấy hàng tận nhà (Số nhà, Phường, Quận) *</label>
                    <input
                      type="text"
                      required
                      value={vnJpSenderAddress}
                      onChange={(e) => setVnJpSenderAddress(e.target.value)}
                      placeholder="VD: Số 18 Ngõ 45 Cầu Giấy, Dịch Vọng, Hà Nội"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hẹn thời gian lấy</label>
                    <select
                      value={vnJpPickupDate}
                      onChange={(e) => setVnJpPickupDate(e.target.value)}
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    >
                      <option value="Sáng mai (8h - 12h)">Sáng mai (8h - 12h)</option>
                      <option value="Chiều mai (13h - 18h)">Chiều mai (13h - 18h)</option>
                      <option value="Trong ngày hôm nay (Hỏa tốc)">Hôm nay (Hỏa tốc)</option>
                      <option value="Hẹn ngày khác">Hẹn ngày khác</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* KHỐI 2: THÔNG TIN NGƯỜI NHẬN TẠI NHẬT BẢN */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span>🇯🇵 2. Thông Tin Người Nhận Tại Nhật Bản (Bắt buộc để bưu tá Yamato/Sagawa giao tận nơi)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Họ tên người nhận (Romaji in hoa) *</label>
                    <input
                      type="text"
                      required
                      value={vnJpReceiverName}
                      onChange={(e) => setVnJpReceiverName(e.target.value)}
                      placeholder="VD: NGUYEN VAN A"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT nội địa Nhật *</label>
                    <input
                      type="text"
                      required
                      value={vnJpReceiverPhone}
                      onChange={(e) => setVnJpReceiverPhone(e.target.value)}
                      placeholder="070-1234-5678 hoặc 080/090"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mã bưu điện (〒 7 số) *</label>
                    <input
                      type="text"
                      required
                      value={vnJpReceiverPostalCode}
                      onChange={(e) => setVnJpReceiverPostalCode(e.target.value)}
                      placeholder="VD: 160-0022"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tỉnh/Thành tại Nhật Bản *</label>
                    <select
                      value={vnJpCity}
                      onChange={(e) => setVnJpCity(e.target.value)}
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    >
                      <option value="Tokyo">Tokyo (東京都)</option>
                      <option value="Osaka">Osaka (大阪府)</option>
                      <option value="Kanagawa">Kanagawa (神奈川県)</option>
                      <option value="Aichi">Aichi (愛知県)</option>
                      <option value="Saitama">Saitama (埼玉県)</option>
                      <option value="Chiba">Chiba (千葉県)</option>
                      <option value="Fukuoka">Fukuoka (福岡県)</option>
                      <option value="Other">Tỉnh khác</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ chi tiết (Tòa nhà Mansion, Số phòng) *</label>
                    <input
                      type="text"
                      required
                      value={vnJpReceiverAddress}
                      onChange={(e) => setVnJpReceiverAddress(e.target.value)}
                      placeholder="VD: Shinjuku Sky Mansion Room 302, 1-2-3 Shinjuku"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* KHỐI 3: HÀNG HÓA & CƯỚC TÍNH IATA */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span>📦 3. Chi Tiết Mặt Hàng & Tạm Tính Cước Phí</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Loại mặt hàng</label>
                    <select
                      value={vnJpCargoType}
                      onChange={(e) => setVnJpCargoType(e.target.value)}
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    >
                      <option value="gift">Quà biếu / Quần áo / Đồ dùng cá nhân (180.000 đ/kg)</option>
                      <option value="food">Thực phẩm khô / Cà phê / Trà / Bánh kẹo (220.000 đ/kg)</option>
                      <option value="doc">Tài liệu / Hồ sơ du học / Bằng cấp (210.000 đ/kg)</option>
                      <option value="other">Hàng mẫu / Hàng hóa khác (200.000 đ/kg)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Cân nặng dự kiến (kg)</label>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={vnJpWeightKg}
                      onChange={(e) => setVnJpWeightKg(Math.max(0.5, Number(e.target.value) || 0.5))}
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục hàng hóa cụ thể (Bắt buộc khai báo hải quan) *</label>
                  <input
                    type="text"
                    required
                    value={vnJpCargoDetails}
                    onChange={(e) => setVnJpCargoDetails(e.target.value)}
                    placeholder="VD: 2 hộp bánh đậu xanh (1kg), 1 áo khoác len (0.8kg), 2 gói cà phê hòa tan"
                    className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500 bg-white"
                  />

                  {/* NÚT KÍCH HOẠT NEO AI QUÉT KIỂM DỊCH */}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleVnJpInspectMaffAi}
                      disabled={vnJpInspectingAi || !vnJpCargoDetails.trim()}
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-sm transition"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>{vnJpInspectingAi ? "✨ Neo AI Đang Quét..." : "✨ Neo AI Quét Kiểm Dịch MAFF & Chuẩn Hóa"}</span>
                    </button>
                    <span className="text-[10px] text-slate-500">Phát hiện món cấm, gợi ý thùng IATA & chuẩn hóa Romaji</span>
                  </div>

                  {/* THẺ KẾT QUẢ NEO UNIVERSE AI */}
                  {vnJpInspectionResult && (
                    <div className="mt-3 p-3.5 rounded-2xl border-2 border-purple-300 bg-gradient-to-br from-purple-50/90 via-indigo-50/50 to-slate-50 space-y-3 text-xs shadow-sm">
                      <div className="flex items-start space-x-2">
                        <span className="text-lg">🛸</span>
                        <div className="flex-1">
                          <div className="font-extrabold text-purple-950 flex items-center gap-1.5">
                            <span>Neo Universe AI Kiểm Dịch</span>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                              vnJpInspectionResult.overallRisk === "PROHIBITED"
                                ? "bg-rose-100 text-rose-800 border border-rose-300"
                                : vnJpInspectionResult.overallRisk === "CONDITIONAL"
                                ? "bg-amber-100 text-amber-800 border border-amber-300"
                                : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            }`}>
                              {vnJpInspectionResult.overallRisk === "PROHIBITED" ? "🔴 CÓ MÓN CẤM" : vnJpInspectionResult.overallRisk === "CONDITIONAL" ? "🟡 CẦN HÚT CHÂN KHÔNG" : "🟢 100% HỢP LỆ BAY"}
                            </span>
                          </div>
                          <p className="text-slate-700 italic mt-0.5 leading-relaxed font-serif text-[11px]">
                            &ldquo;{vnJpInspectionResult.neoKuudereComment}&rdquo;
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1 pt-1 border-t border-purple-200/60">
                        {vnJpInspectionResult.items.map((item: any, idx: number) => (
                          <div
                            key={idx}
                            className={`p-2 rounded-lg border flex items-center justify-between gap-1 text-[11px] ${
                              item.status === "PROHIBITED"
                                ? "bg-rose-50 border-rose-200 text-rose-950 font-semibold"
                                : item.status === "CONDITIONAL"
                                ? "bg-amber-50 border-amber-200 text-amber-950"
                                : "bg-emerald-50 border-emerald-200 text-emerald-950"
                            }`}
                          >
                            <span>{item.status === "PROHIBITED" ? "🔴" : item.status === "CONDITIONAL" ? "🟡" : "🟢"} {item.rawText}</span>
                            <span className="text-[9px] font-mono opacity-80">{item.status === "PROHIBITED" ? "CẤM BAY" : item.status === "CONDITIONAL" ? "ĐIỀU KIỆN" : "AN TOÀN"}</span>
                          </div>
                        ))}
                      </div>

                      {/* Gợi ý thùng IATA & Tên Romaji */}
                      <div className="text-[10px] bg-white/70 p-2 rounded-lg border border-purple-200 flex justify-between">
                        <span>Thùng IATA: <b>{vnJpInspectionResult.recommendedBox.boxCode}</b></span>
                        <span>Romaji: <b className="font-mono">{vnJpInspectionResult.normalizedRomajiName || "(Trống)"}</b></span>
                      </div>

                      {/* Nút 1-click */}
                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={handleApplyCleanedCargoOrderCalc}
                          className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white font-bold rounded-lg text-xs shadow-sm transition"
                        >
                          🧹 Loại bỏ món cấm & Chuẩn hóa (1-Click)
                        </button>
                        <button
                          type="button"
                          onClick={() => setVnJpInspectionResult(null)}
                          className="text-slate-500 hover:text-slate-700 text-xs px-1"
                        >
                          Đóng
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Hộp tự động tính Tạm tính cước vận chuyển VN ➔ JP */}
                {(() => {
                  const rate = getVnJpRatePerKg(vnJpCargoType);
                  const totalEst = Math.round(rate * vnJpWeightKg);
                  return (
                    <div className="p-3 bg-gradient-to-r from-amber-50 to-emerald-50 border border-amber-200 rounded-xl flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <span className="text-xs font-bold text-slate-700 block">
                          Tạm tính cước vận chuyển VN ➔ JP ({vnJpWeightKg} kg):
                        </span>
                        <span className="text-xs text-slate-600">
                          Đơn giá: <b>{rate.toLocaleString("vi-VN")} đ/kg</b> × {vnJpWeightKg} kg —{" "}
                          <span className="text-emerald-700 font-bold">Đã gồm đóng thùng carton đạt chuẩn bay</span>
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-black text-navy-950 font-mono">
                          {totalEst.toLocaleString("vi-VN")} đ
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Cam kết kiểm dịch MAFF */}
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="maffCalcCheck"
                    checked={vnJpMaffAgreement}
                    onChange={(e) => setVnJpMaffAgreement(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-rose-600"
                    required
                  />
                  <label htmlFor="maffCalcCheck" className="text-xs text-rose-800 leading-relaxed cursor-pointer">
                    <b>CAM KẾT KIỂM DỊCH MAFF:</b> Tôi cam đoan kiện hàng <b>KHÔNG CHỨA</b> các loại thịt động vật (thịt tươi, khô bò, khô gà, xúc xích, giò chả, nem chua, chà bông), hoa quả tươi hay chất cấm/dễ cháy nổ theo quy định kiểm dịch của Bộ Nông Lâm Thủy Sản Nhật Bản. Tôi chịu hoàn toàn trách nhiệm pháp lý nếu vi phạm.
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={vnJpLoading}
                  className="px-6 py-3 bg-gradient-to-r from-banana-500 to-banana-600 hover:from-banana-600 hover:to-banana-700 text-navy-950 font-extrabold text-sm rounded-xl shadow-md transition-all flex items-center space-x-1.5"
                >
                  <span>{vnJpLoading ? "Đang xử lý..." : "Khởi Tạo Vận Đơn & Hẹn Lấy Hàng"}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="tel:19006868"
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl transition-all"
                >
                  📞 Hotline 1900 6868 (Miễn cước)
                </a>
              </div>
            </form>
          ) : (
            <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-3xl text-center space-y-3">
              <span className="text-3xl block">✅</span>
              <h4 className="font-bold text-base text-emerald-900">
                Đã Ghi Nhận Phiếu Điều Phối Vận Đơn VN ➔ JP Thành Công!
              </h4>
              {vnJpDispatchCode && (
                <div className="inline-block px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full font-mono font-bold text-xs border border-emerald-300">
                  Mã vận đơn: {vnJpDispatchCode}
                </div>
              )}
              <div className="bg-white p-4 rounded-2xl border border-emerald-100 text-xs text-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                <div>
                  <span className="text-slate-400 block font-semibold">Người gửi tại VN:</span>
                  <b>{vnJpSenderName}</b> ({vnJpSenderPhone})
                  <div className="text-[11px] text-slate-500">📍 {vnJpSenderAddress}</div>
                </div>
                <div>
                  <span className="text-slate-400 block font-semibold">Người nhận tại Nhật Bản:</span>
                  <b>{vnJpReceiverName}</b> ({vnJpReceiverPhone})
                  <div className="text-[11px] text-slate-500">〒 {vnJpReceiverPostalCode} · {vnJpCity} · {vnJpReceiverAddress}</div>
                </div>
                <div>
                  <span className="text-slate-400 block font-semibold">Hàng hóa & Cân nặng:</span>
                  <b>{vnJpWeightKg} kg</b> ({getVnJpCargoLabel(vnJpCargoType)})
                  <div className="text-[11px] text-slate-500">📦 {vnJpCargoDetails}</div>
                </div>
                <div>
                  <span className="text-slate-400 block font-semibold">Tổng cước tạm tính:</span>
                  <b className="text-emerald-700 text-sm">
                    {Math.round(getVnJpRatePerKg(vnJpCargoType) * vnJpWeightKg).toLocaleString("vi-VN")} đ
                  </b>{" "}
                  <small className="text-emerald-600">(Đã gồm thùng carton chuẩn bay)</small>
                </div>
              </div>
              <p className="text-xs text-emerald-700">
                Điều phối viên ChillBanana đang tiếp nhận trên hệ thống và sẽ liên hệ số <strong>{vnJpSenderPhone}</strong> để xác nhận lịch bưu tá qua lấy hàng tận nơi!
              </p>
              <button
                type="button"
                onClick={() => {
                  setVnJpSubmitted(false);
                  setVnJpSenderName("");
                  setVnJpSenderPhone("");
                  setVnJpSenderAddress("");
                  setVnJpReceiverName("");
                  setVnJpReceiverPhone("");
                  setVnJpReceiverPostalCode("");
                  setVnJpReceiverAddress("");
                  setVnJpCargoDetails("");
                  setVnJpDispatchCode("");
                }}
                className="mt-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all"
              >
                Gửi yêu cầu kiện hàng khác
              </button>
            </div>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Form: Input link & params (7 cols) */}
        <div className="lg:col-span-7 bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-5">
          {/* Link Input with Live Scrape Button */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                1. Dán Đường Dẫn Link Sản Phẩm Nhật Bản
              </label>
              <span className="text-[11px] text-banana-700 font-semibold flex items-center">
                <Sparkles className="w-3 h-3 mr-1" />
                Tự động lấy Tên, Ảnh & Giá Yên
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type="url"
                  value={productUrl}
                  onChange={(e) => {
                    setProductUrl(e.target.value);
                    setProductId(null);
                  }}
                  placeholder="Dán link Amazon JP, Mercari, Rakuten, Yahoo, Uniqlo, Surugaya, Bic Camera, Yodobashi..."
                  className="w-full pl-4 pr-10 py-3 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-banana-500 focus:bg-white transition-all"
                />
                <ExternalLink className="absolute right-3.5 top-3.5 w-4 h-4 text-slate-400" />
              </div>
              <button
                type="button"
                onClick={() => handleAutoScrape()}
                disabled={isScraping || !productUrl}
                className="px-4 py-3 bg-banana-500 hover:bg-banana-600 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow transition-all flex items-center justify-center space-x-1.5 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isScraping ? "animate-spin" : ""}`} />
                <span>{isScraping ? "Đang quét..." : "Quét Link Tự Động"}</span>
              </button>
            </div>

            {/* Sàn hỗ trợ bóc tách */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2.5 text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Sàn hỗ trợ bóc tách:</span>
              {JAPAN_SUPPORTED_STORES.map((store) => (
                <div
                  key={store.id}
                  className="inline-flex items-center rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 hover:text-sky-900 text-[11px] font-medium transition overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => handleAutoScrape(store.sampleUrl)}
                    title={`Bấm để điền và quét link mẫu sàn ${store.name}`}
                    className="px-2 py-0.5 hover:bg-sky-200/50 transition cursor-pointer"
                  >
                    <span>{store.shortName || store.name}</span>
                  </button>
                  <a
                    href={store.homeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Mở trang chủ chính thức ${store.name} trong tab mới`}
                    className="px-1 py-0.5 border-l border-sky-200 hover:bg-sky-200/70 transition flex items-center justify-center text-sky-600 hover:text-sky-800"
                  >
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              ))}
            </div>

            {/* Preview ảnh & tên hoặc Loading Skeleton */}
            {isScraping ? (
              <div className="mt-3 p-3 bg-white border border-slate-200 rounded-2xl flex items-center space-x-3">
                <div className="w-14 h-14 rounded-xl bg-slate-200 animate-pulse shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-slate-200 rounded w-24 animate-pulse" />
                  <div className="h-4 bg-slate-200 rounded w-full animate-pulse" />
                  <div className="h-3 bg-slate-200 rounded w-1/2 animate-pulse" />
                </div>
              </div>
            ) : scrapeSuccess && (
              <div className="mt-3 p-3 bg-banana-50/70 border border-banana-200 rounded-2xl flex items-center space-x-3 animate-in fade-in duration-200">
                {productImage && (
                  <img
                    src={productImage}
                    alt="Preview"
                    className="w-14 h-14 object-cover rounded-xl border border-banana-200 shrink-0 bg-white"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold text-banana-800 bg-banana-200/80 px-2 py-0.5 rounded">
                      {detectedStore || "Website Nhật"}
                    </span>
                    {categoryBreadcrumb && (
                      <span className="text-[10px] text-amber-800 bg-amber-100/90 border border-amber-200 px-1.5 py-0.5 rounded font-medium">
                        🔍 Phân loại sàn: {categoryBreadcrumb}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-navy-900 truncate mt-1">
                    {productName}
                  </p>
                  <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                    ✓ Đã cập nhật giá gốc: {priceJpy.toLocaleString()} ¥
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Tên sản phẩm & Danh mục */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                2. Tên Sản Phẩm (Hiển thị trên đơn)
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="VD: Kem chống nắng Anessa / Mô hình Gundam"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-banana-500 focus:bg-white"
              />
              <div className="mt-1 text-[11px] text-slate-400">
                {productName ? "✓ Tên sản phẩm đã trích xuất từ sàn" : "Tự động điền khi quét link hoặc nhập tay"}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  3. Danh Mục Hàng Hóa
                </label>
                <span className="text-[11px] text-banana-700 font-semibold">
                  {currentCategoryInfo.surchargePercent > 0
                    ? `Phụ phí ~${currentCategoryInfo.surchargePercent}%`
                    : "0% phụ phí"}
                </span>
              </div>
              <select
                value={category}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-banana-500 focus:bg-white cursor-pointer"
              >
                {Object.values(JP_VN_CATEGORIES).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.selectOptionLabel}
                  </option>
                ))}
              </select>
              {categoryBreadcrumb ? (
                <div className="mt-1 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 flex items-center gap-1.5 leading-snug">
                  <span className="shrink-0 text-amber-600 font-bold">🔍</span>
                  <span className="truncate">
                    <strong>Khớp từ sàn:</strong> {categoryBreadcrumb}
                  </span>
                </div>
              ) : (
                <div className="mt-1 text-[11px] text-slate-400">
                  {currentCategoryInfo.customsRuleNote}
                </div>
              )}
            </div>
          </div>

          {/* Giá Yên & Cân Nặng */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex flex-wrap justify-between items-center gap-1 mb-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    4. Giá Gốc Tại Nhật (¥ Yên)
                  </label>
                  {isPriceLocked && (
                    <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                      <span>🔒</span> Đã khóa giá sàn
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isPriceLocked && (
                    <button
                      type="button"
                      onClick={() => setIsPriceLocked(false)}
                      className="text-[11px] text-amber-600 hover:text-amber-700 hover:underline font-medium"
                      title="Bấm để mở khóa sửa nếu có coupon hoặc giá khác"
                    >
                      ✏️ Mở khóa sửa
                    </button>
                  )}
                  <span className="text-xs text-banana-700 font-bold">
                    ≈ {(priceJpy * exchangeRate).toLocaleString("vi-VN")} đ
                  </span>
                </div>
              </div>

              <div className="relative">
                <input
                  type="number"
                  min={100}
                  step={1}
                  value={priceJpy}
                  readOnly={isPriceLocked}
                  onChange={(e) => {
                    const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                    setPriceJpy(Math.max(0, v));
                  }}
                  className={`w-full pl-8 pr-9 py-2.5 rounded-xl text-sm font-bold focus:outline-none transition-all ${
                    isPriceLocked
                      ? "bg-slate-100 border border-slate-300 text-slate-700 cursor-not-allowed select-none"
                      : "bg-slate-50 border border-amber-400 text-slate-900 focus:ring-2 focus:ring-banana-500 focus:bg-white"
                  }`}
                />
                <span className="absolute left-3 top-2.5 text-slate-500 font-bold">¥</span>
                {isPriceLocked && (
                  <span className="absolute right-3 top-2.5 text-slate-400 text-xs" title="Giá đã khóa tự động từ website sàn Nhật">
                    🔒
                  </span>
                )}
              </div>

              {/* Cảnh báo khi người dùng tự mở khóa sửa giá thủ công */}
              {!isPriceLocked && scrapeSuccess && (
                <div className="mt-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-start gap-1.5 leading-snug">
                  <span className="shrink-0 text-amber-600 font-bold">⚠️</span>
                  <span>
                    <strong>Cảnh báo đối soát:</strong> Bạn đang tự sửa giá thủ công. Nhân viên văn phòng Tokyo sẽ kiểm tra lại giá niêm yết trên web gốc trước khi tiến hành thanh toán cho người bán.
                  </span>
                </div>
              )}
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  5. Trọng Lượng Kiện Hàng
                </label>
                <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                  {weightKg > 0 ? `${weightKg} kg (Ước tính)` : "Cân đo thực tế tại kho"}
                </span>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2">
                <div className="flex items-start space-x-2 text-slate-600">
                  <span className="text-blue-600 font-bold mt-0.5">ℹ️</span>
                  <span className="text-[11px] leading-relaxed">
                    Hệ thống <strong>không áp đặt số kg mặc định</strong> vào tiền cọc. Kiện hàng về kho Tokyo sẽ được cân đo chính xác theo gram để bảo đảm công bằng nhất.
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setShowWeightPreview(!showWeightPreview)}
                    className="text-[11px] font-bold text-blue-700 hover:text-blue-900 flex items-center space-x-1 cursor-pointer"
                  >
                    <span>{showWeightPreview ? "▼ Thu gọn ước tính cước bay" : "▶ Bạn muốn ước tính thử cước bay trước? (Tùy chọn)"}</span>
                  </button>

                  {showWeightPreview && (
                    <div className="mt-2.5 pt-1 space-y-1.5">
                      <div className="flex items-center space-x-2">
                        <label className="text-[11px] font-semibold text-slate-600">Nhập số kg bạn dự tính:</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          value={weightKg === 0 ? "" : weightKg}
                          onChange={(e) => setWeightKg(Math.max(0, parseFloat(e.target.value) || 0))}
                          placeholder="VD: 3.5"
                          className="w-24 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs font-bold font-mono focus:ring-2 focus:ring-banana-500 focus:outline-none"
                        />
                        <span className="text-xs font-bold text-slate-700">kg</span>
                        {weightKg > 0 && (
                          <button
                            type="button"
                            onClick={() => setWeightKg(0)}
                            className="text-[10px] text-rose-600 hover:underline ml-auto"
                          >
                            Xóa ước tính
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400">
                        * Chỉ để xem cước bay tham khảo. Tiền cọc mua hàng đợt 1 chỉ tính trên tiền hàng gốc.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Hạn mức tối thiểu & Gộp đơn */}
          <div className="pt-3 border-t border-slate-100">
            <div className={`p-4 rounded-2xl border transition-all ${
              calc.isUnderMinOrder
                ? "bg-amber-50 border-amber-300"
                : "bg-emerald-50/70 border-emerald-300"
            }`}>
              <div className="flex items-start space-x-3">
                {calc.isUnderMinOrder ? (
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <div className="text-xs text-slate-700 space-y-1">
                  {calc.isUnderMinOrder ? (
                    <>
                      <p className="font-bold text-amber-900">
                        Giá trị tiền hàng và phí dịch vụ ({effectiveBaseOrderCostVnd.toLocaleString("vi-VN")} đ, chưa gồm vận chuyển) chưa đạt mức tối thiểu ({pricingConfig.minimumBaseOrderVnd.toLocaleString("vi-VN")} đ)
                      </p>
                      <p className="text-slate-600">
                        👉 <strong>Giải pháp Chill:</strong> Hãy tích chọn <strong>&quot;Gộp Đơn (Group Buy)&quot;</strong> để ghép chung chuyến vận chuyển, nhận ưu đãi giảm {pricingConfig.groupBuyShippingDiscountPercent}% cước vận chuyển quốc tế!
                      </p>
                    </>
                  ) : (
                    <p className="font-bold text-emerald-900">
                      Đơn hàng đã đạt hạn mức tối thiểu và đủ điều kiện vận chuyển chuyên biệt!
                    </p>
                  )}

                  {/* Toggle Gộp Đơn */}
                  <label className="flex items-center space-x-2.5 mt-2 cursor-pointer select-none pt-1">
                    <input
                      type="checkbox"
                      checked={isGroupBuy}
                      onChange={(e) => setIsGroupBuy(e.target.checked)}
                      className="w-4 h-4 text-banana-500 rounded border-slate-300 focus:ring-banana-500 cursor-pointer"
                    />
                    <span className="font-bold text-navy-900 flex items-center">
                      <Users className="w-3.5 h-3.5 mr-1 text-banana-600" />
                      Bật Chế Độ Gộp Đơn (Tiết kiệm {pricingConfig.groupBuyShippingDiscountPercent}% cước cho kiện ≤ {pricingConfig.groupBuyMaxWeightKg}kg)
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Card: Realtime Price Breakdown with Live Rate */}
        <div className="lg:col-span-5 bg-navy-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl relative overflow-hidden flex flex-col justify-between border border-slate-800">
          <div>
            <div className="flex justify-between items-center pb-4 border-b border-white/15">
              <span className="text-xs font-bold text-banana-400 uppercase tracking-wider flex items-center">
                <ShieldCheck className="w-4 h-4 mr-1 text-banana-400" />
                Bảng Kê Chi Phí Trọn Gói
              </span>
              <div className="flex items-center space-x-1.5 bg-white/10 px-2.5 py-1 rounded-full text-[11px] text-slate-300" title={`Nguồn: ${rateSource}`}>
                <Activity className="w-3 h-3 text-emerald-400 animate-pulse" />
                <span>1 JPY = {exchangeRate} đ</span>
                <button onClick={loadLiveRate} title={`Cập nhật tỷ giá live (${rateSource})`}>
                  <RefreshCw className={`w-2.5 h-2.5 text-banana-300 ${rateLoading ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            {/* Chi tiết từng khoản phí */}
            <div className="mt-5 space-y-3.5 text-xs sm:text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Tiền hàng gốc ({priceJpy.toLocaleString()} ¥):</span>
                <span className="font-medium text-white">{calc.productPriceVnd.toLocaleString("vi-VN")} đ</span>
              </div>
              {/* Phí dịch vụ mua hộ lũy tiến 2 bậc & Đặc quyền VIP */}
              {calc.serviceFeeBreakdown?.isVipEligible ? (
                <div className="bg-amber-500/10 border border-amber-400/40 rounded-xl p-3 my-2 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-amber-300 font-bold">
                    <span className="flex items-center gap-1.5">
                      <span>⭐</span>
                      <span>Đặc Quyền VIP 5% (Lũy Tiến)</span>
                    </span>
                    <span className="text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded text-[10px] border border-emerald-500/40">
                      TIẾT KIỆM PHÍ
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300 text-[11px]">
                    <span>• 5.000.000 đ đầu ({calc.serviceFeeBreakdown.tier1RatePercent}%):</span>
                    <span>{calc.serviceFeeBreakdown.tier1FeeVnd.toLocaleString("vi-VN")} đ</span>
                  </div>
                  <div className="flex justify-between text-emerald-300 font-medium text-[11px]">
                    <span>• Phần vượt {calc.serviceFeeBreakdown.tier2BaseVnd.toLocaleString("vi-VN")} đ (Ưu đãi {calc.serviceFeeBreakdown.tier2RatePercent}%):</span>
                    <span>{calc.serviceFeeBreakdown.tier2FeeVnd.toLocaleString("vi-VN")} đ</span>
                  </div>
                  <div className="pt-1.5 border-t border-amber-400/20 flex justify-between font-bold text-white">
                    <span>Tổng phí dịch vụ:</span>
                    <span className="text-banana-400 text-sm">{calc.serviceFeeVnd.toLocaleString("vi-VN")} đ</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span className="flex items-center">
                      Phí dịch vụ ({pricingConfig.serviceFeePercent}% · Tối thiểu {pricingConfig.serviceFeeMinimumVnd.toLocaleString("vi-VN")}đ):
                      <Info className="w-3 h-3 ml-1 text-slate-400" />
                    </span>
                    <span className="font-medium text-white">{calc.serviceFeeVnd.toLocaleString("vi-VN")} đ</span>
                  </div>
                  {calc.productPriceVnd > 0 && calc.serviceFeeBreakdown && calc.serviceFeeBreakdown.remainingToVipVnd > 0 && (
                    <div className="bg-blue-950/40 border border-blue-500/30 rounded-lg px-2.5 py-1 text-[11px] text-blue-200 flex items-center justify-between">
                      <span>🎯 Thêm {calc.serviceFeeBreakdown.remainingToVipVnd.toLocaleString("vi-VN")} đ mở khóa:</span>
                      <span className="font-bold text-blue-300">VIP 5% PHẦN VƯỢT</span>
                    </div>
                  )}
                </div>
              )}
              <div className="flex justify-between text-slate-300">
                <span className="flex items-center">
                  Phụ phí hải quan (Đối chiếu: {currentCategoryInfo.shortLabel}):
                </span>
                <span className={`font-medium ${currentCategoryInfo.surchargePercent > 0 ? "text-amber-400" : "text-emerald-400"}`}>
                  {currentCategoryInfo.surchargePercent > 0
                    ? `Tính sau khi qua hải quan (~${customsFeeVnd.toLocaleString("vi-VN")} đ · ${currentCategoryInfo.surchargePercent}% theo danh mục)`
                    : "Tính sau khi qua hải quan (0% phụ phí danh mục)"}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span className="flex items-center">
                  Cước bay quốc tế:
                  {isGroupBuy && <span className="ml-1 text-[10px] text-banana-300 bg-banana-900/60 px-1.5 rounded">-{pricingConfig.groupBuyShippingDiscountPercent}% Gộp</span>}
                </span>
                <span className="font-medium text-emerald-400">
                  {weightKg > 0 ? `~${calc.shippingFeeVnd.toLocaleString("vi-VN")} đ (${weightKg}kg · Tính sau khi qua hải quan)` : "Tính sau khi qua hải quan & cân đo tại kho"}
                </span>
              </div>
            </div>

            {/* Tổng tiền & Mức thanh toán đã chọn */}
            <div className="mt-6 pt-5 border-t border-white/15">
              <div className="flex justify-between items-baseline">
                <span className="text-sm font-bold text-slate-200">Tiền Hàng &amp; Phí Mua Hộ:</span>
                <div className="text-right">
                  <span className="text-2xl sm:text-3xl font-bold font-serif text-banana-400">
                    {effectiveBaseOrderCostVnd.toLocaleString("vi-VN")} <span className="text-base font-normal">đ</span>
                  </span>
                </div>
              </div>

              {/* Nút chuyển đổi Cọc theo bậc quy định */}
              <div className={`grid gap-2 mt-3 mb-1 ${
                allowedDepositChoices.length === 1
                  ? "grid-cols-1"
                  : allowedDepositChoices.length === 2
                  ? "grid-cols-2"
                  : "grid-cols-3"
              }`}>
                {allowedDepositChoices.includes("50") && (
                  <button
                    type="button"
                    onClick={() => setDepositChoice("50")}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                      depositChoice === "50"
                        ? "bg-banana-400 text-navy-950 border-banana-300 shadow-sm font-extrabold"
                        : "bg-white/10 text-slate-300 border-white/10 hover:bg-white/15"
                    }`}
                  >
                    <span>Cọc 50%</span>
                    {depositChoice === "50" && <span className="text-[10px]">✓</span>}
                  </button>
                )}
                {allowedDepositChoices.includes("70") && (
                  <button
                    type="button"
                    onClick={() => setDepositChoice("70")}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                      depositChoice === "70"
                        ? "bg-banana-400 text-navy-950 border-banana-300 shadow-sm font-extrabold"
                        : "bg-white/10 text-slate-300 border-white/10 hover:bg-white/15"
                    }`}
                  >
                    <span>Cọc 70%</span>
                    {depositChoice === "70" && <span className="text-[10px]">✓</span>}
                  </button>
                )}
                {allowedDepositChoices.includes("100") && (
                  <button
                    type="button"
                    onClick={() => setDepositChoice("100")}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                      depositChoice === "100"
                        ? "bg-banana-400 text-navy-950 border-banana-300 shadow-sm font-extrabold"
                        : "bg-white/10 text-slate-300 border-white/10 hover:bg-white/15"
                    }`}
                  >
                    <span>Thanh toán 100%</span>
                    {depositChoice === "100" && <span className="text-[10px]">✓</span>}
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex justify-between items-center text-xs bg-white/10 p-3 rounded-2xl">
                <div>
                  <span className="text-slate-200 font-bold block">{depositChoice === "100" ? "Thanh toán 100%:" : `Đặt cọc ${depositChoice}%:`}</span>
                  <span className="text-[10px] text-emerald-400 font-medium">{depositChoice}% tiền hàng + phí mua hộ</span>
                </div>
                <strong className="text-banana-300 text-sm sm:text-base font-mono">
                  {effectiveDepositAmountVnd.toLocaleString("vi-VN")} đ
                </strong>
              </div>

              {/* Ghi chú minh bạch về cân nặng & cước bay */}
              <div className="mt-3 p-2.5 rounded-xl bg-banana-500/10 border border-banana-500/20 text-[11px] text-banana-200 flex items-start space-x-2">
                <Info className="w-4 h-4 text-banana-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  <strong>Chuẩn quốc tế:</strong> Đợt 1 bạn chỉ cần đặt cọc trên Tiền hàng gốc &amp; Phí mua hộ. Cước bay quốc tế và Phụ phí hải quan (đối chiếu từ danh mục hàng hóa thực tế) sẽ được tính sau khi kiện hàng thông quan hải quan và cân đo tại kho!
                </span>
              </div>

              {/* Chính sách bảo vệ rủi ro biến động giá */}
              <div className="mt-2 p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/80 text-[11px] text-slate-300 flex items-start space-x-2">
                <span className="text-emerald-400 font-bold shrink-0 mt-0.5">🛡️</span>
                <span className="leading-relaxed">
                  <strong>Bảo vệ rủi ro giá:</strong> Nếu người bán Nhật đổi giá hoặc hết hàng sau khi cọc, ChillBanana sẽ liên hệ xác nhận ngay hoặc <strong>hoàn 100% tiền cọc</strong> trong 24h.
                </span>
              </div>
            </div>
          </div>

          {/* CTA Buttons */}
          <div className="mt-8 space-y-2.5">
            {isRateStale && (
              <div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span><strong>Tạm dừng nhận đơn mới:</strong> Tỷ giá trực tuyến đang gián đoạn, tạm dừng nhận đơn mới để bảo vệ giá cho khách; các đơn hàng cũ vẫn xử lý bình thường.</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isRateStale}
                onClick={() => {
                  addToCart({
                    id: "calc-" + Date.now(),
                    name: productName || "Sản phẩm mua hộ Nhật Bản",
                    priceJpy,
                    priceVnd: calc.productPriceVnd,
                    weightKg,
                    imageUrl: productImage || "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80",
                    originalStore: detectedStore || "Sàn thương mại Nhật Bản",
                    originalUrl: productUrl || undefined,
                    category,
                  });
                }}
                className={`py-3.5 px-4 rounded-2xl font-bold text-xs sm:text-sm border transition-all flex items-center justify-center space-x-1.5 ${
                  isRateStale
                    ? "bg-white/5 border-white/10 text-slate-400 cursor-not-allowed opacity-50"
                    : "bg-white/15 hover:bg-white/25 text-white border-white/20 hover:border-banana-400"
                }`}
              >
                <ShoppingCart className="w-4 h-4 text-banana-400" />
                <span>Thêm Vào Giỏ Hàng</span>
              </button>

              <button
                type="button"
                disabled={isRateStale}
                onClick={() => {
                  if (isRateStale) {
                    toast.warning("Tỷ giá trực tuyến đang gián đoạn, tạm dừng nhận đơn mới để bảo vệ giá cho khách; các đơn hàng cũ vẫn xử lý bình thường.");
                    return;
                  }
                  setShowOrderModal(true);
                }}
                className={`py-3.5 px-4 rounded-2xl font-extrabold text-xs sm:text-sm shadow-lg transition-all flex items-center justify-center space-x-1.5 ${
                  isRateStale
                    ? "bg-slate-700/80 text-slate-400 border border-slate-600/50 cursor-not-allowed opacity-60"
                    : "bg-gradient-to-r from-banana-500 to-banana-600 hover:from-banana-600 hover:to-banana-700 text-navy-950 hover:shadow-xl group"
                }`}
              >
                <span>{isRateStale ? "Tạm Dừng Nhận Đơn" : "Đặt Cọc & Mua Ngay"}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent("open-ai-chat"));
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold transition-colors flex items-center justify-center space-x-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-banana-400" />
              <span>Hỏi ChillBanana AI tư vấn về sản phẩm này</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Modal Điền Thông Tin Đặt Hàng & Thanh Toán VietQR */}
      {showOrderModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative my-8">
            <button
              onClick={() => {
                setShowOrderModal(false);
                setOrderSuccessData(null);
              }}
              className="absolute right-5 top-5 text-slate-400 hover:text-slate-700 text-lg font-bold"
            >
              ✕
            </button>

            {!orderSuccessData ? (
              <form onSubmit={handleCreateOrder} className="space-y-4">
                <div className="border-b pb-3">
                  <span className="text-xs font-bold text-banana-700 uppercase tracking-wider">
                    Xác Nhận Đơn Hàng ChillBanana
                  </span>
                  <h3 className="text-xl font-bold font-serif text-navy-900">
                    Điền Thông Tin Nhận Hàng & Nhận Mã VietQR
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Đơn hàng: <strong>{productName || "Đơn hàng Nhật Bản"}</strong> — Tiền hàng &amp; phí: <strong>{effectiveBaseOrderCostVnd.toLocaleString("vi-VN")} đ</strong> (Cước bay cân thực tế khi về kho)
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Họ và Tên Người Nhận *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="VD: Nguyễn Văn An"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Số Điện Thoại Nhận Hàng * <span className="text-slate-400 font-normal">(10 số, đầu 03/05/07/08/09)</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="VD: 0912345678"
                        className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Email Nhận Thông Báo & Vận Đơn *
                      </label>
                      <input
                        type="email"
                        required
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Địa Chỉ Nhận Hàng Tại Việt Nam *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder="Số nhà, tên đường, Phường/Xã, Quận/Huyện, Tỉnh/TP"
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500"
                    />
                  </div>

                  {/* Lựa chọn mức cọc */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Lựa Chọn Mức Thanh Toán / Đặt Cọc
                    </label>
                    <div className={`grid gap-3 ${
                      allowedDepositChoices.length === 1
                        ? "grid-cols-1"
                        : allowedDepositChoices.length === 2
                        ? "grid-cols-2"
                        : "grid-cols-3"
                    }`}>
                      {allowedDepositChoices.includes("50") && (
                        <label className={`flex items-center p-3 rounded-2xl border cursor-pointer ${
                          depositChoice === "50" ? "border-banana-500 bg-banana-50/70" : "border-slate-200"
                        }`}>
                          <input
                            type="radio"
                            name="deposit"
                            value="50"
                            checked={depositChoice === "50"}
                            onChange={() => setDepositChoice("50")}
                            className="mr-2 text-banana-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">Đặt cọc 50%</p>
                            <p className="text-[11px] text-banana-800 font-bold">
                              {effectiveDeposit50Vnd.toLocaleString("vi-VN")} đ
                            </p>
                          </div>
                        </label>
                      )}

                      {allowedDepositChoices.includes("70") && (
                        <label className={`flex items-center p-3 rounded-2xl border cursor-pointer ${
                          depositChoice === "70" ? "border-banana-500 bg-banana-50/70" : "border-slate-200"
                        }`}>
                          <input
                            type="radio"
                            name="deposit"
                            value="70"
                            checked={depositChoice === "70"}
                            onChange={() => setDepositChoice("70")}
                            className="mr-2 text-banana-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">Đặt cọc 70%</p>
                            <p className="text-[11px] text-banana-800 font-bold">
                              {effectiveDeposit70Vnd.toLocaleString("vi-VN")} đ
                            </p>
                          </div>
                        </label>
                      )}

                      {allowedDepositChoices.includes("100") && (
                        <label className={`flex items-center p-3 rounded-2xl border cursor-pointer ${
                          depositChoice === "100" ? "border-banana-500 bg-banana-50/70" : "border-slate-200"
                        }`}>
                          <input
                            type="radio"
                            name="deposit"
                            value="100"
                            checked={depositChoice === "100"}
                            onChange={() => setDepositChoice("100")}
                            className="mr-2 text-banana-600"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-800">Thanh toán 100%</p>
                            <p className="text-[11px] text-banana-800 font-bold">
                              {upfront100Vnd.toLocaleString("vi-VN")} đ
                            </p>
                          </div>
                        </label>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ghi Chú Cho Nhân Viên ChillBanana Tại Nhật
                    </label>
                    <textarea
                      rows={2}
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="VD: Kiểm tra kỹ đúng màu, date xa giúp mình..."
                      className="w-full px-3.5 py-2 border rounded-xl text-sm focus:ring-2 focus:ring-banana-500"
                    />
                  </div>

                  {/* Checkbox cam kết chính sách mua hộ */}
                  <label className="flex items-start space-x-2 text-xs text-slate-700 cursor-pointer pt-2">
                    <input
                      type="checkbox"
                      checked={policyAgreed}
                      onChange={(e) => setPolicyAgreed(e.target.checked)}
                      className="w-4 h-4 text-banana-500 rounded border-slate-300 focus:ring-banana-500 mt-0.5 cursor-pointer"
                      required
                    />
                    <span>
                      Tôi xác nhận đã đọc và đồng ý với <strong>Chính sách mua hộ &amp; đặt cọc của ChillBanana</strong> (đơn hàng không hoàn lại cọc nếu tự ý hủy sau khi nhân viên đã mua hàng tại Nhật Bản).
                    </span>
                  </label>
                </div>

                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-3.5 bg-navy-900 hover:bg-slate-800 text-white font-bold rounded-2xl text-sm shadow-md transition-all flex items-center justify-center space-x-2"
                  >
                    {isSubmitting ? (
                      <span>Đang khởi tạo đơn hàng...</span>
                    ) : (
                      <>
                        <span>Xác Nhận Đặt Mua & Sinh Mã VietQR Napas</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              /* Màn hình hiển thị kết quả đặt hàng và nút VNPAY */
              <div className="text-center space-y-4">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-xl font-bold font-serif text-navy-900">
                    Tạo Đơn Hàng Thành Công!
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Mã đơn hàng ChillBanana của bạn: <strong className="text-banana-600 text-sm">{orderSuccessData.orderCode}</strong>
                  </p>
                </div>

                {/* Thông tin thanh toán */}
                <div className="p-4 bg-slate-50 rounded-3xl border border-slate-200 max-w-sm mx-auto">
                  <div className="mt-3 text-xs space-y-2 text-slate-600 text-left bg-white p-3 rounded-xl border border-emerald-100 shadow-sm">
                    <div className="flex justify-between items-center">
                      <span>{orderSuccessData.isPriceVerified ? `Số tiền cần thanh toán (${orderSuccessData.depositPercent}%):` : "Mức thanh toán tạm tính:"}</span>
                      <strong className="text-banana-700 font-bold text-sm">{orderSuccessData.depositAmountVnd.toLocaleString("vi-VN")} đ</strong>
                    </div>
              {orderSuccessData.isPriceVerified ? <p className="text-[11px] text-amber-700 italic mt-2 border-t pt-2 border-slate-100">Đây là luồng sandbox/mô phỏng để kiểm thử; không thu tiền thật và kết quả thử nghiệm không xác nhận đơn đã thanh toán.</p> : <p className="text-[11px] text-amber-700 italic mt-2 border-t pt-2 border-slate-100">Đơn hàng cần được duyệt báo giá trước. Vui lòng chưa thanh toán; số tiền cuối cùng sẽ được cập nhật trên trang theo dõi.</p>}
                  </div>

                  {orderSuccessData.isPriceVerified && <button onClick={() => handleVnpayPayment(orderSuccessData)} disabled={isRedirecting} className="mt-4 w-full py-3 bg-[#0066CC] hover:bg-[#0052a3] text-white font-extrabold text-sm rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-60">{isRedirecting ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Đang mở trang kiểm thử...</> : <><ExternalLink className="w-4 h-4" />Thử luồng thanh toán</>}</button>}
                </div>

                <div className="flex space-x-3 pt-2">
                  <a
                    href={`/tracking?orderCode=${orderSuccessData.orderCode}`}
                    className="flex-1 py-3 bg-navy-900 hover:bg-slate-800 text-white text-xs font-bold rounded-2xl transition-colors text-center flex items-center justify-center"
                  >
                    Tra Cứu Đơn Hàng (7 Bước)
                  </a>
                  <button
                    onClick={() => {
                      setShowOrderModal(false);
                      setOrderSuccessData(null);
                    }}
                    className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-2xl"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}