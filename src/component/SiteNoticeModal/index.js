import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  FaExclamationTriangle,
  FaFacebook,
  FaExternalLinkAlt,
  FaCheck,
  FaTimes,
  FaHeart,
  FaArrowRight,
  FaCheckCircle,
} from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import FarewellForm from "../FarewellForm";
import "./style.scss";

const FANPAGE_URL = "https://www.facebook.com/profile.php?id=100084710083595";

export default function SiteNoticeModal() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(true);
  const [step, setStep] = useState("notice"); // "notice" | "form" | "success"
  const [submittedData, setSubmittedData] = useState(null);

  const isLoggedIn = Boolean(user && user.token);

  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible]);

  if (!visible) return null;

  const handleNoticeOk = () => {
    if (isLoggedIn) {
      setStep("form");
    } else {
      setVisible(false);
    }
  };

  const handleClose = () => {
    setVisible(false);
  };

  const handleFormSuccess = (createdData) => {
    setSubmittedData(createdData || null);
    setStep("success");
  };

  return (
    <div
      className="site-notice-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-notice-title"
    >
      <div
        className={`site-notice-modal ${
          step === "form"
            ? "site-notice-modal--farewell"
            : step === "success"
            ? "site-notice-modal--success"
            : ""
        }`}
      >
        {/* Thanh sáng rực phía trên */}
        <div className="site-notice-top-bar" />

        {/* Hào quang nền bên trong */}
        <div className="site-notice-glow" aria-hidden="true" />

        {/* Nút đóng nhanh ở bước form / success */}
        {step !== "notice" && (
          <button
            type="button"
            className="site-notice-close-btn"
            onClick={handleClose}
            aria-label="Đóng cửa sổ"
          >
            <FaTimes />
          </button>
        )}

        {step === "notice" && (
          <div className="site-notice-body">
            {/* Badge cảnh báo nhấp nháy */}
            <div className="site-notice-pill">
              <span className="pill-pulse-dot" />
              <span>THÔNG BÁO QUAN TRỌNG</span>
            </div>

            {/* Icon nổi bật có vòng tỏa sáng */}
            <div className="site-notice-icon-wrap">
              <span className="icon-ring" />
              <div className="icon-orb">
                <FaExclamationTriangle />
              </div>
            </div>

            <h2 id="site-notice-title" className="site-notice-title">
              THÔNG BÁO TỪ ADMIN
            </h2>

            <div className="site-notice-message-box">
              <p className="site-notice-message">
                Ad có thể sẽ gỡ trang web này trong vài ngày tới và sẽ tìm giải pháp để giúp mọi người. Nếu có gỡ hi vọng mọi người sẽ sớm tìm được bến đỗ mới. Mọi người tranh thủ tải các app trong{" "}
                <Link
                  to="/tai-app"
                  className="site-notice-inline-link"
                  onClick={handleClose}
                >
                  trang tải app
                </Link>{" "}
                nếu cần thiết nhé.
              </p>
            </div>

            {/* 2 nút hành động */}
            <div className="site-notice-actions">
              <a
                href={FANPAGE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="site-notice-btn site-notice-btn--fanpage"
              >
                <span className="btn-shine" />
                <FaFacebook className="btn-icon" />
                <span>Chi tiết thông báo ở Fanpage</span>
                <FaExternalLinkAlt className="btn-ext-icon" />
              </a>

              <button
                type="button"
                className="site-notice-btn site-notice-btn--ok"
                onClick={handleNoticeOk}
              >
                <FaCheck className="btn-icon" />
                <span>OK</span>
              </button>
            </div>
          </div>
        )}

        {step === "form" && (
          <div className="site-notice-body site-notice-body--farewell">
            <div className="site-notice-pill site-notice-pill--warm">
              <FaHeart className="pill-heart-icon" />
              <span>LƯU BÚT CHIA TAY</span>
            </div>

            <h2 id="site-notice-title" className="site-notice-title site-notice-title--warm">
              Gửi lời nhắn Admin
            </h2>

            <p className="site-notice-farewell-sub">
              Trước khi web chính thức khép lại, hãy để lại đôi dòng kỷ niệm cùng cộng đồng nhé.
            </p>

            <FarewellForm
              user={user}
              onSuccess={handleFormSuccess}
              onCancel={handleClose}
              cancelLabel="Để sau"
              submitLabel="Gửi lời nhắn"
              compact
            />

            <div className="site-notice-farewell-footer">
              <Link
                to="/loi-nhan"
                className="site-notice-wall-link"
                onClick={handleClose}
              >
                <span>Xem tất cả lời nhắn của mọi người</span>
                <FaArrowRight />
              </Link>
            </div>
          </div>
        )}

        {step === "success" && (
          <div className="site-notice-body site-notice-body--success">
            <div className="site-notice-success-icon">
              <FaCheckCircle />
            </div>

            <h2 id="site-notice-title" className="site-notice-title site-notice-title--warm">
              Cảm ơn lời nhắn của bạn!
            </h2>

            <p className="site-notice-farewell-sub">
              Lời nhắn của bạn đã được lưu lại trên tường lưu bút của trang web.
            </p>

            {submittedData?.message && (
              <div className="site-notice-preview-card">
                {submittedData.known_since && (
                  <span className="preview-since">
                    Biết đến web từ: {submittedData.known_since}
                  </span>
                )}
                <p className="preview-msg">"{submittedData.message}"</p>
              </div>
            )}

            <div className="site-notice-actions">
              <Link
                to="/loi-nhan"
                className="site-notice-btn site-notice-btn--wall"
                onClick={handleClose}
              >
                <FaHeart className="btn-icon" />
                <span>Xem tất cả lời nhắn</span>
                <FaArrowRight className="btn-ext-icon" />
              </Link>

              <button
                type="button"
                className="site-notice-btn site-notice-btn--close-muted"
                onClick={handleClose}
              >
                <span>Đóng</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
