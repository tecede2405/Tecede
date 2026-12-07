import { useState } from "react";
import {
  FaCalendarAlt,
  FaPaperPlane,
  FaFeatherAlt,
  FaSpinner,
  FaExclamationCircle,
} from "react-icons/fa";
import { useFarewell } from "../../context/FarewellContext";
import { getInitialChar } from "../../services/farewellApi";
import "./style.scss";

const KNOWN_SINCE_MAX = 100;
const MESSAGE_MAX = 2000;

export default function FarewellForm({
  user,
  onSuccess,
  onCancel,
  cancelLabel = "Để sau",
  submitLabel = "Gửi lời nhắn",
  compact = false,
}) {
  const { submitMessage } = useFarewell({ autoLoad: false });
  const [knownSince, setKnownSince] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);

  const displayName = user?.display_name || user?.username || "Thành viên";
  const showAvatarImg = Boolean(user?.avatar) && !avatarFailed;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const cleanKnown = knownSince.trim();
    const cleanMsg = message.trim();

    if (!cleanKnown) {
      setError("Vui lòng nhập ngày hoặc tháng bạn biết đến trang web.");
      return;
    }
    if (!cleanMsg) {
      setError("Vui lòng viết lời nhắn gửi tạm biệt Admin.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitMessage({
        known_since: cleanKnown,
        message: cleanMsg,
        token: user?.token,
      });
      setKnownSince("");
      setMessage("");
      if (onSuccess) onSuccess(result.data, result.message);
    } catch (err) {
      setError(err?.message || "Không thể gửi lời nhắn. Vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      className={`farewell-form ${compact ? "farewell-form--compact" : ""}`}
      onSubmit={handleSubmit}
      noValidate
    >
      {/* Thông tin người gửi lấy tự động từ tài khoản đang đăng nhập */}
      <div className="farewell-form__author">
        <div className="farewell-form__avatar">
          {showAvatarImg ? (
            <img
              src={user.avatar}
              alt={displayName}
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span>{getInitialChar(displayName)}</span>
          )}
        </div>
        <div className="farewell-form__author-info">
          <span className="farewell-form__author-name">{displayName}</span>
          <span className="farewell-form__author-hint">
            Gửi với tư cách tài khoản đang đăng nhập
          </span>
        </div>
      </div>

      {/* Trường 1: Biết đến web từ khi nào */}
      <div className="farewell-form__field">
        <div className="farewell-form__label-row">
          <label htmlFor="farewell-known-since" className="farewell-form__label">
            <FaCalendarAlt className="farewell-form__label-icon" />
            <span>Bạn biết đến web từ khi nào?</span>
            <span className="farewell-form__req">*</span>
          </label>
          <span
            className={`farewell-form__counter ${
              knownSince.length >= KNOWN_SINCE_MAX ? "is-limit" : ""
            }`}
          >
            {knownSince.length}/{KNOWN_SINCE_MAX}
          </span>
        </div>

        <input
          id="farewell-known-since"
          type="text"
          className="farewell-form__input"
          value={knownSince}
          onChange={(e) => {
            if (error) setError("");
            setKnownSince(e.target.value.slice(0, KNOWN_SINCE_MAX));
          }}
          placeholder="VD: Tháng 05/2025, đầu năm 2024, 15/08/2025..."
          maxLength={KNOWN_SINCE_MAX}
          disabled={submitting}
          required
        />
      </div>

      {/* Trường 2: Textarea lời nhắn dài */}
      <div className="farewell-form__field">
        <div className="farewell-form__label-row">
          <label htmlFor="farewell-message" className="farewell-form__label">
            <FaFeatherAlt className="farewell-form__label-icon" />
            <span>Lời nhắn gửi tạm biệt Admin</span>
            <span className="farewell-form__req">*</span>
          </label>
          <span
            className={`farewell-form__counter ${
              message.length >= MESSAGE_MAX ? "is-limit" : ""
            }`}
          >
            {message.length}/{MESSAGE_MAX}
          </span>
        </div>

        <textarea
          id="farewell-message"
          className="farewell-form__textarea"
          rows={compact ? 5 : 6}
          value={message}
          onChange={(e) => {
            if (error) setError("");
            setMessage(e.target.value.slice(0, MESSAGE_MAX));
          }}
          placeholder="Viết vài dòng kỷ niệm, cảm nhận hoặc lời chúc bạn muốn gửi đến Admin trước khi web đóng cửa..."
          maxLength={MESSAGE_MAX}
          disabled={submitting}
          required
        />
      </div>

      {error && (
        <div className="farewell-form__error" role="alert">
          <FaExclamationCircle className="farewell-form__error-icon" />
          <span>{error}</span>
        </div>
      )}

      <div className="farewell-form__actions">
        {onCancel && (
          <button
            type="button"
            className="farewell-form__btn farewell-form__btn--secondary"
            onClick={onCancel}
            disabled={submitting}
          >
            {cancelLabel}
          </button>
        )}

        <button
          type="submit"
          className="farewell-form__btn farewell-form__btn--primary"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <FaSpinner className="farewell-form__spin" />
              <span>Đang gửi...</span>
            </>
          ) : (
            <>
              <FaPaperPlane />
              <span>{submitLabel}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
