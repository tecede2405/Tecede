import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  FaArrowLeft,
  FaSyncAlt,
  FaFeatherAlt,
  FaHeart,
  FaClock,
  FaUserClock,
  FaQuoteLeft,
  FaSignInAlt,
  FaExclamationTriangle,
  FaCheckCircle,
  FaTimes,
} from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { VerifiedBadge, PremiumBadge } from "../../component/VerifiedBadge";
import FarewellForm from "../../component/FarewellForm";
import {
  fetchFarewellMessages,
  getCachedFarewellMessages,
  formatVietnamDateTime,
  formatVietnamDate,
  getInitialChar,
  FAREWELL_UPDATED_EVENT,
} from "../../services/farewellApi";
import "./style.scss";

function AuthorAvatar({ avatar, name }) {
  const [failed, setFailed] = useState(false);

  if (avatar && !failed) {
    return (
      <img
        src={avatar}
        alt={name}
        className="farewell-card__avatar-img"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <span className="farewell-card__avatar-fallback">
      {getInitialChar(name)}
    </span>
  );
}

export default function FarewellMessagesPage() {
  const { user } = useAuth();
  const isLoggedIn = Boolean(user && user.token);

  const cached = getCachedFarewellMessages();
  const [items, setItems] = useState(cached.items);
  const [total, setTotal] = useState(cached.total);
  const [warning, setWarning] = useState(cached.warning);
  const [loading, setLoading] = useState(cached.fetchedAt === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [statusNote, setStatusNote] = useState(null); // { type: 'success' | 'info' | 'error', text: string }
  const [showComposer, setShowComposer] = useState(false);

  const statusTimerRef = useRef(null);

  const flashStatus = useCallback((type, text) => {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
    }
    setStatusNote({ type, text });
    statusTimerRef.current = setTimeout(() => {
      setStatusNote(null);
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const loadMessages = useCallback(
    async ({ refresh = false, silentFeedback = false } = {}) => {
      if (refresh) {
        setRefreshing(true);
      } else if (getCachedFarewellMessages().fetchedAt === 0) {
        setLoading(true);
      }
      setError("");

      const prevCount = getCachedFarewellMessages().items.length;

      try {
        const res = await fetchFarewellMessages({ refresh });
        setItems(res.items);
        setTotal(res.total);
        setWarning(res.warning);

        if (refresh && !silentFeedback) {
          const diff = res.items.length - prevCount;
          if (res.warning) {
            flashStatus("info", "Đã tải lại dữ liệu mới nhất (máy chủ đang tạm giới hạn đọc).");
          } else if (diff > 0) {
            flashStatus("success", `Đã tải thêm ${diff} lời nhắn mới!`);
          } else {
            flashStatus("success", "Đã làm mới — đang hiển thị tất cả lời nhắn mới nhất.");
          }
        }
      } catch (err) {
        const msg = err?.message || "Không thể tải danh sách lời nhắn.";
        setError(msg);
        if (refresh && !silentFeedback) {
          flashStatus("error", msg);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [flashStatus]
  );

  useEffect(() => {
    loadMessages({ refresh: false, silentFeedback: true });

    const handleUpdated = () => {
      const latest = getCachedFarewellMessages();
      setItems(latest.items);
      setTotal(latest.total);
      setWarning(latest.warning);
      setLoading(false);
    };

    window.addEventListener(FAREWELL_UPDATED_EVENT, handleUpdated);
    return () => {
      window.removeEventListener(FAREWELL_UPDATED_EVENT, handleUpdated);
    };
  }, [loadMessages]);

  const handleRefreshClick = () => {
    if (refreshing) return;
    loadMessages({ refresh: true });
  };

  const handleComposerSuccess = () => {
    setShowComposer(false);
    flashStatus("success", "Cảm ơn bạn! Lời nhắn tạm biệt đã được đăng thành công.");
  };

  return (
    <div className="farewell-page">
      <Helmet>
        <title>Lời nhắn tạm biệt - Tecede</title>
        <meta
          name="description"
          content="Tất cả lời nhắn tạm biệt và kỷ niệm của cộng đồng gửi đến Admin Tecede."
        />
      </Helmet>

      <div className="farewell-page__inner">
        {/* Top Back Bar */}
        <div className="farewell-page__topbar">
          <Link to="/" className="farewell-back-link">
            <FaArrowLeft />
            <span>Quay lại trang chủ</span>
          </Link>

          <div className="farewell-count-pill">
            <FaHeart className="farewell-count-pill__icon" />
            <span>{total} lời nhắn đã gửi</span>
          </div>
        </div>

        {/* Hero Section */}
        <header className="farewell-hero">
          <div className="farewell-hero__badge">
            <FaFeatherAlt />
            <span>LƯU BÚT CHIA TAY TECEDE</span>
          </div>

          <h1 className="farewell-hero__title">Lời Nhắn Tạm Biệt Admin</h1>

          <p className="farewell-hero__desc">
            Nơi lưu giữ những dòng tâm sự, kỷ niệm và lời chúc của tất cả thành viên đã đồng hành cùng trang web trong suốt chặng đường vừa qua.
          </p>

          <div className="farewell-hero__actions">
            <button
              type="button"
              className={`farewell-action-btn farewell-action-btn--refresh ${
                refreshing ? "is-refreshing" : ""
              }`}
              onClick={handleRefreshClick}
              disabled={refreshing}
            >
              <FaSyncAlt className="btn-refresh-icon" />
              <span>{refreshing ? "Đang làm mới..." : "Làm mới"}</span>
            </button>

            {isLoggedIn ? (
              <button
                type="button"
                className="farewell-action-btn farewell-action-btn--write"
                onClick={() => setShowComposer((prev) => !prev)}
              >
                {showComposer ? <FaTimes /> : <FaFeatherAlt />}
                <span>{showComposer ? "Đóng khung viết" : "Viết lời nhắn"}</span>
              </button>
            ) : (
              <Link
                to="/login"
                className="farewell-action-btn farewell-action-btn--write"
              >
                <FaSignInAlt />
                <span>Đăng nhập để gửi lời nhắn</span>
              </Link>
            )}
          </div>
        </header>

        {/* Thông báo nhanh khi bấm Làm mới / Gửi thành công */}
        {statusNote && (
          <div
            className={`farewell-toast farewell-toast--${statusNote.type}`}
            role="status"
          >
            {statusNote.type === "success" ? (
              <FaCheckCircle />
            ) : (
              <FaExclamationTriangle />
            )}
            <span>{statusNote.text}</span>
          </div>
        )}

        {/* Form viết lời nhắn ngay trên trang chi tiết nếu đã đăng nhập */}
        {isLoggedIn && showComposer && (
          <section className="farewell-composer-card">
            <div className="farewell-composer-card__head">
              <h2>Gửi lời nhắn mới</h2>
              <button
                type="button"
                className="farewell-composer-card__close"
                onClick={() => setShowComposer(false)}
                aria-label="Đóng khung viết"
              >
                <FaTimes />
              </button>
            </div>

            <FarewellForm
              user={user}
              onSuccess={handleComposerSuccess}
              onCancel={() => setShowComposer(false)}
              cancelLabel="Hủy"
              submitLabel="Đăng lời nhắn"
            />
          </section>
        )}

        {/* Cảnh báo fallback từ Cloudflare Worker (ví dụ giới hạn đọc D1) */}
        {warning && (
          <div className="farewell-banner farewell-banner--warning">
            <FaExclamationTriangle className="farewell-banner__icon" />
            <div className="farewell-banner__content">
              <strong>Thông báo từ máy chủ:</strong>{" "}
              <span>
                Hệ thống cơ sở dữ liệu tạm chạm giới hạn lượt đọc trong ngày ({warning}). Bạn có thể thử bấm <b>Làm mới</b> lại sau ít phút.
              </span>
            </div>
          </div>
        )}

        {/* Lỗi mạng */}
        {error && !loading && (
          <div className="farewell-banner farewell-banner--error">
            <FaExclamationTriangle className="farewell-banner__icon" />
            <div className="farewell-banner__content">
              <strong>Lỗi tải dữ liệu:</strong> <span>{error}</span>
            </div>
            <button
              type="button"
              className="farewell-banner__retry"
              onClick={handleRefreshClick}
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Danh sách lời nhắn */}
        {loading ? (
          <div className="farewell-grid">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div className="farewell-skeleton" key={`sk-${idx}`}>
                <div className="farewell-skeleton__head">
                  <div className="farewell-skeleton__avatar" />
                  <div className="farewell-skeleton__meta">
                    <div className="farewell-skeleton__line farewell-skeleton__line--name" />
                    <div className="farewell-skeleton__line farewell-skeleton__line--sub" />
                  </div>
                </div>
                <div className="farewell-skeleton__body">
                  <div className="farewell-skeleton__line" />
                  <div className="farewell-skeleton__line" />
                  <div className="farewell-skeleton__line farewell-skeleton__line--short" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="farewell-empty">
            <div className="farewell-empty__orb">
              <FaHeart />
            </div>
            <h2>Chưa có lời nhắn nào được ghi lại</h2>
            <p>
              Hãy là người đầu tiên lưu lại những kỷ niệm và lời chúc tạm biệt gửi tới Admin nhé.
            </p>
            <div className="farewell-empty__actions">
              {isLoggedIn ? (
                <button
                  type="button"
                  className="farewell-action-btn farewell-action-btn--write"
                  onClick={() => setShowComposer(true)}
                >
                  <FaFeatherAlt />
                  <span>Viết lời nhắn đầu tiên</span>
                </button>
              ) : (
                <Link
                  to="/login"
                  className="farewell-action-btn farewell-action-btn--write"
                >
                  <FaSignInAlt />
                  <span>Đăng nhập để gửi lời nhắn</span>
                </Link>
              )}

              <button
                type="button"
                className="farewell-action-btn farewell-action-btn--refresh"
                onClick={handleRefreshClick}
                disabled={refreshing}
              >
                <FaSyncAlt className={refreshing ? "btn-refresh-icon is-spinning" : ""} />
                <span>Kiểm tra lời nhắn mới</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="farewell-grid">
            {items.map((item, idx) => {
              const authorName = item.display_name || "Thành viên";
              const joinedText = formatVietnamDate(item.joined_at);
              const createdText = formatVietnamDateTime(item.created_at);
              const isAdmin = item.role === "admin";
              const isPremium = item.role === "premium";

              return (
                <article
                  className={`farewell-card ${
                    isAdmin
                      ? "farewell-card--admin"
                      : isPremium
                      ? "farewell-card--premium"
                      : ""
                  }`}
                  key={item.id || `${item.user_id}-${idx}`}
                >
                  <div className="farewell-card__header">
                    {item.user_id ? (
                      <Link
                        to={`/profile/${item.user_id}`}
                        className="farewell-card__avatar"
                        title={`Xem trang cá nhân của ${authorName}`}
                      >
                        <AuthorAvatar avatar={item.avatar} name={authorName} />
                      </Link>
                    ) : (
                      <div className="farewell-card__avatar">
                        <AuthorAvatar avatar={item.avatar} name={authorName} />
                      </div>
                    )}

                    <div className="farewell-card__author-meta">
                      <div className="farewell-card__name-row">
                        {item.user_id ? (
                          <Link
                            to={`/profile/${item.user_id}`}
                            className="farewell-card__name"
                          >
                            {authorName}
                          </Link>
                        ) : (
                          <span className="farewell-card__name">{authorName}</span>
                        )}

                        {isAdmin && <VerifiedBadge />}
                        {isPremium && <PremiumBadge showText={true} size={15} />}
                      </div>

                      <div className="farewell-card__chips">
                        {item.known_since && (
                          <span className="farewell-card__since-chip">
                            <FaClock />
                            <span>Biết đến web: {item.known_since}</span>
                          </span>
                        )}

                        {joinedText && (
                          <span className="farewell-card__joined">
                            <FaUserClock />
                            <span>Tham gia: {joinedText}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="farewell-card__body">
                    <FaQuoteLeft className="farewell-card__quote-icon" aria-hidden="true" />
                    <p className="farewell-card__message">{item.message}</p>
                  </div>

                  <footer className="farewell-card__footer">
                    <span className="farewell-card__time">
                      {createdText || "Vừa gửi"}
                    </span>
                    {item.id && (
                      <span className="farewell-card__id">#{item.id}</span>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
