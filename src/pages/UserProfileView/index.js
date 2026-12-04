import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { VerifiedBadge, PremiumBadge } from "../../component/VerifiedBadge";
import {
  FaArrowLeft,
  FaShieldAlt,
  FaCrown,
  FaUserCheck,
  FaCalendarAlt,
  FaIdCard,
  FaUser,
  FaLock,
  FaCheckCircle,
  FaAt,
  FaCopy,
  FaCheck,
  FaShareAlt,
  FaFingerprint,
  FaClock,
} from "react-icons/fa";
import "../ProfilePage/style.scss";
import "./style.scss";

export default function UserProfileView() {
  const { id } = useParams();
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();

  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");

  const getAvatarLetter = (str) => {
    if (!str) return "U";
    const words = str.trim().split(" ");
    return words[words.length - 1].charAt(0).toUpperCase();
  };

  const handleCopy = (key, text) => {
    if (!text || typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(String(text)).then(() => {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? "" : prev));
      }, 1800);
    }).catch(() => {});
  };

  const getMembershipDuration = (dateStr) => {
    if (!dateStr) return "Mới tham gia";
    const parsed = new Date(String(dateStr).replace(" ", "T"));
    if (isNaN(parsed.getTime())) return "Thành viên";
    const diffDays = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24)));
    if (diffDays < 1) return "Hôm nay";
    if (diffDays < 30) return `${diffDays} ngày`;
    const months = Math.floor(diffDays / 30);
    if (months < 12) return `${months} tháng`;
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    return remMonths > 0 ? `${years} năm ${remMonths} th` : `${years} năm`;
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [id]);

  useEffect(() => {
    let isMounted = true;

    const fetchUserById = async () => {
      if (!id) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const headers = {};
        if (currentUser?.token) {
          headers.Authorization = `Bearer ${currentUser.token}`;
        }

        let res = await fetch(
          `${process.env.REACT_APP_SERVER_API_URL}/auth/users/${encodeURIComponent(id)}`,
          { headers }
        );

        let data = await res.json();

        // Fallback endpoint nếu cần
        if (!res.ok && res.status === 404) {
          const fallbackRes = await fetch(
            `${process.env.REACT_APP_SERVER_API_URL}/auth/${encodeURIComponent(id)}`,
            { headers }
          );
          if (fallbackRes.ok) {
            data = await fallbackRes.json();
            res = fallbackRes;
          }
        }

        if (isMounted) {
          if (res.ok && (data.success || data.user)) {
            setUserData(data.user || data.data || data);
          } else {
            setError(data.message || "Không tìm thấy thông tin người dùng này.");
          }
        }
      } catch (err) {
        if (isMounted) {
          console.error("Lỗi lấy thông tin user theo ID:", err);
          setError("Không thể kết nối đến máy chủ. Vui lòng thử lại sau.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchUserById();

    return () => {
      isMounted = false;
    };
  }, [id, currentUser?.token]);

  // Yêu cầu đăng nhập nếu chưa có token
  if (!currentUser?.token) {
    return (
      <div className="fb-profile-page view-only-profile">
        <div className="view-profile-notice-box">
          <FaLock className="notice-icon" />
          <h2>Yêu cầu đăng nhập</h2>
          <p>
            Vui lòng đăng nhập vào hệ thống Tecede để xem thông tin trang cá nhân của thành viên này.
          </p>
          <div className="notice-actions">
            <button
              className="view-btn view-btn--primary"
              onClick={() => navigate("/login")}
            >
              Đăng nhập ngay
            </button>
            <button
              className="view-btn view-btn--secondary"
              onClick={() => navigate(-1)}
            >
              <FaArrowLeft /> Quay lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="fb-profile-loading">
        <div className="loading-spinner" />
        <p>Đang tải thông tin thành viên #{id}...</p>
      </div>
    );
  }

  if (error || !userData) {
    return (
      <div className="fb-profile-page view-only-profile">
        <div className="view-profile-notice-box">
          <FaUser className="notice-icon" />
          <h2>Không tìm thấy người dùng</h2>
          <p>{error || "Người dùng không tồn tại hoặc đã bị khóa tài khoản."}</p>
          <div className="notice-actions">
            <button
              className="view-btn view-btn--secondary"
              onClick={() => navigate(-1)}
            >
              <FaArrowLeft /> Quay lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  const userRole = userData.role || "user";
  const isAdmin = userRole === "admin";
  const isPremium = userRole === "premium";
  const displayName = userData.display_name || (isAdmin ? "Quản trị viên" : userData.username) || "Thành viên";
  const displayUsername = userData.username || "user";
  const displayId = userData.id ?? id;

  const formattedCreatedAt = userData.created_at
    ? (() => {
        const d = new Date(String(userData.created_at).replace(" ", "T"));
        if (isNaN(d.getTime())) return null;
        return d.toLocaleDateString("vi-VN", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      })()
    : null;

  const membershipDuration = getMembershipDuration(userData.created_at);

  const roleTitle = isAdmin
    ? "Quản trị viên hệ thống"
    : isPremium
    ? "Thành viên VIP Premium"
    : "Thành viên chính thức";

  return (
    <div className={`fb-profile-page view-only-profile ${isAdmin ? "fb-profile-page--admin" : isPremium ? "fb-profile-page--premium" : ""}`}>
      {/* ẢNH BÌA COVER BANNER */}
      <div className={`fb-cover-banner ${isAdmin ? "fb-cover-banner--admin" : isPremium ? "fb-cover-banner--premium" : ""}`}>
        <div className="fb-cover-overlay" />
        <div className="fb-cover-particles" />
        <div className="fb-cover-shine" />
        <div className="fb-cover-badge">
          {isAdmin ? (
            <>
              <FaShieldAlt className="cover-admin-icon" />
              <span>Quản Trị Viên Hệ Thống</span>
            </>
          ) : isPremium ? (
            <>
              <FaCrown className="cover-crown-icon" />
              <span>Thành viên VIP Premium</span>
            </>
          ) : (
            <>
              <span className="cover-glow-dot" />
              <span>Hồ sơ thành viên</span>
            </>
          )}
        </div>
      </div>

      {/* HEADER PROFILE */}
      <div className="fb-profile-header-bar">
        <div className="fb-container fb-profile-header">
          <div className="fb-profile-header__left">
            {/* AVATAR KHÔNG CÓ NÚT EDIT */}
            <div className="fb-avatar-container">
              <div className="fb-avatar-ring">
                {userData.avatar ? (
                  <img
                    src={userData.avatar}
                    alt={displayName}
                    className="fb-avatar-img"
                    onError={(e) => {
                      e.target.src =
                        "https://ui-avatars.com/api/?name=User&background=111827&color=fff";
                    }}
                  />
                ) : (
                  <div className="fb-avatar-fallback">
                    {getAvatarLetter(displayName)}
                  </div>
                )}
              </div>
            </div>

            {/* THÔNG TIN USER */}
            <div className="fb-user-details">
              <div className="fb-user-name-row">
                <h1 className="fb-user-name" title={displayName}>
                  {displayName}
                </h1>
                {isAdmin && (
                  <span className="fb-verified-wrap" title="Quản trị viên đã xác minh">
                    <VerifiedBadge />
                  </span>
                )}
                {isPremium && (
                  <span className="fb-verified-wrap" title="Thành viên Premium">
                    <PremiumBadge showText={true} />
                  </span>
                )}
              </div>

              <div className="fb-user-meta">
                {!isAdmin && (
                  <div className="fb-meta-item fb-username-item" title="Tên đăng nhập">
                    <span className="meta-at">@</span>
                    <span className="meta-text">{displayUsername}</span>
                  </div>
                )}

                {displayId && (
                  <div className="fb-meta-item fb-id-item" title={`ID tài khoản: #${displayId}`}>
                    <span className="meta-hash">#</span>
                    <span className="meta-text">{displayId}</span>
                  </div>
                )}

                {!isAdmin && <span className="fb-meta-dot">•</span>}

                <span
                  className={`fb-role-badge ${
                    isAdmin
                      ? "fb-role-badge--admin"
                      : isPremium
                      ? "fb-role-badge--premium"
                      : "fb-role-badge--member"
                  }`}
                >
                  {isAdmin ? (
                    <>
                      <FaShieldAlt className="role-icon" />
                      <span>Quản trị viên</span>
                    </>
                  ) : isPremium ? (
                    <>
                      <FaCrown className="role-icon" />
                      <span>Thành viên Premium</span>
                    </>
                  ) : (
                    <>
                      <FaUserCheck className="role-icon" />
                      <span>Thành viên</span>
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="fb-profile-header__actions">
            <button
              type="button"
              className="fb-action-btn fb-action-btn--secondary"
              onClick={() => navigate(-1)}
              title="Quay lại trang trước"
            >
              <FaArrowLeft className="icon" />
              <span>Quay lại</span>
            </button>
          </div>
        </div>
      </div>

      {/* NỘI DUNG ONLY-READ: BỐ CỤC 2 CỘT CÂN ĐỐI (THẺ ĐỊNH DANH + CHI TIẾT TÀI KHOẢN) */}
      <div className="fb-container fb-profile-body">
        <div className="vp-layout-grid">
          {/* CỘT TRÁI: THẺ ĐỊNH DANH THÀNH VIÊN */}
          <aside className="vp-identity-card">
            <div className="vp-identity-card__top">
              <div className="vp-identity-kicker">
                {isAdmin ? (
                  <FaShieldAlt className="kicker-icon" />
                ) : isPremium ? (
                  <FaCrown className="kicker-icon" />
                ) : (
                  <FaUserCheck className="kicker-icon" />
                )}
                <span>Thẻ thành viên Tecede</span>
              </div>
              <span className="vp-live-pill">
                <span className="live-dot" />
                Hoạt động
              </span>
            </div>

            <div className="vp-identity-hero">
              <h3 className="vp-identity-role">{roleTitle}</h3>
            </div>

            <div className="vp-identity-stats">
              <div className="vp-stat-box">
                <span className="vp-stat-label">Mã ID</span>
                <div className="vp-stat-val-row">
                  <span className="vp-stat-value vp-stat-value--mono">#{displayId}</span>
                  <button
                    type="button"
                    className={`vp-mini-copy ${copiedKey === "id" ? "is-copied" : ""}`}
                    onClick={() => handleCopy("id", `#${displayId}`)}
                    title="Sao chép mã ID"
                  >
                    {copiedKey === "id" ? <FaCheck /> : <FaCopy />}
                  </button>
                </div>
              </div>

              <div className="vp-stat-box">
                <span className="vp-stat-label">Thâm niên</span>
                <div className="vp-stat-val-row">
                  <FaClock className="vp-stat-icon" />
                  <span className="vp-stat-value">{membershipDuration}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className={`vp-share-profile-btn ${copiedKey === "link" ? "is-copied" : ""}`}
              onClick={() => handleCopy("link", window.location.href)}
            >
              {copiedKey === "link" ? (
                <>
                  <FaCheck />
                  <span>Đã sao chép liên kết hồ sơ</span>
                </>
              ) : (
                <>
                  <FaShareAlt />
                  <span>Sao chép liên kết hồ sơ</span>
                </>
              )}
            </button>
          </aside>

          {/* CỘT PHẢI: CHI TIẾT THÔNG TIN TÀI KHOẢN */}
          <section className="view-profile-card">
            <div className="view-profile-card__header">
              <div className="header-title-wrap">
                <div className="header-icon-box">
                  <FaIdCard className="header-icon" />
                </div>
                <div className="header-text-group">
                  <h2>Thông tin tài khoản</h2>
                  <p>Thông tin định danh công khai của thành viên trên hệ thống</p>
                </div>
              </div>
              <span className="read-only-badge">
                <FaCheckCircle className="check-icon" /> Hồ sơ công khai
              </span>
            </div>

            <div className="vp-info-list">
              <div className="vp-info-row">
                <div className="vp-row-left">
                  <span className="vp-row-icon">
                    <FaUser />
                  </span>
                  <div className="vp-row-text">
                    <span className="vp-row-label">Biệt danh hiển thị</span>
                    <span className="vp-row-hint">Tên hiển thị khi bình luận & tương tác</span>
                  </div>
                </div>
                <div className="vp-row-right">
                  <span className="vp-row-value vp-row-value--strong">{displayName}</span>
                </div>
              </div>

              {!isAdmin && (
                <div className="vp-info-row">
                  <div className="vp-row-left">
                    <span className="vp-row-icon">
                      <FaAt />
                    </span>
                    <div className="vp-row-text">
                      <span className="vp-row-label">Tên tài khoản</span>
                      <span className="vp-row-hint">Định danh duy nhất của thành viên</span>
                    </div>
                  </div>
                  <div className="vp-row-right">
                    <span className="vp-code-chip">@{displayUsername}</span>
                    <button
                      type="button"
                      className={`vp-copy-icon-btn ${copiedKey === "username" ? "is-copied" : ""}`}
                      onClick={() => handleCopy("username", `@${displayUsername}`)}
                      title="Sao chép tên tài khoản"
                    >
                      {copiedKey === "username" ? <FaCheck /> : <FaCopy />}
                    </button>
                  </div>
                </div>
              )}

              <div className="vp-info-row">
                <div className="vp-row-left">
                  <span className="vp-row-icon">
                    <FaFingerprint />
                  </span>
                  <div className="vp-row-text">
                    <span className="vp-row-label">Mã ID hệ thống</span>
                    <span className="vp-row-hint">Số thứ tự hồ sơ định danh</span>
                  </div>
                </div>
                <div className="vp-row-right">
                  <span className="vp-code-chip vp-code-chip--accent">#{displayId}</span>
                  <button
                    type="button"
                    className={`vp-copy-icon-btn ${copiedKey === "id-row" ? "is-copied" : ""}`}
                    onClick={() => handleCopy("id-row", `#${displayId}`)}
                    title="Sao chép mã ID"
                  >
                    {copiedKey === "id-row" ? <FaCheck /> : <FaCopy />}
                  </button>
                </div>
              </div>

              <div className="vp-info-row">
                <div className="vp-row-left">
                  <span className="vp-row-icon">
                    {isAdmin ? <FaShieldAlt /> : isPremium ? <FaCrown /> : <FaUserCheck />}
                  </span>
                  <div className="vp-row-text">
                    <span className="vp-row-label">Vai trò tài khoản</span>
                    <span className="vp-row-hint">Cấp bậc hiện tại trên Tecede</span>
                  </div>
                </div>
                <div className="vp-row-right">
                  <span
                    className={`vp-role-pill ${
                      isAdmin
                        ? "vp-role-pill--admin"
                        : isPremium
                        ? "vp-role-pill--premium"
                        : "vp-role-pill--user"
                    }`}
                  >
                    {isAdmin ? (
                      <>
                        <FaShieldAlt /> Quản trị viên (Admin)
                      </>
                    ) : isPremium ? (
                      <>
                        <FaCrown /> Thành viên Premium (VIP)
                      </>
                    ) : (
                      <>
                        <FaUserCheck /> Thành viên chính thức
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="vp-info-row">
                <div className="vp-row-left">
                  <span className="vp-row-icon">
                    <FaCalendarAlt />
                  </span>
                  <div className="vp-row-text">
                    <span className="vp-row-label">Ngày tham gia hệ thống</span>
                    <span className="vp-row-hint">Thời điểm khởi tạo tài khoản</span>
                  </div>
                </div>
                <div className="vp-row-right">
                  {formattedCreatedAt ? (
                    <span className="vp-row-value vp-row-value--date">{formattedCreatedAt}</span>
                  ) : (
                    <span className="vp-row-muted">Chưa cập nhật</span>
                  )}
                </div>
              </div>

              <div className="vp-info-row">
                <div className="vp-row-left">
                  <span className="vp-row-icon vp-row-icon--status">
                    <FaCheckCircle />
                  </span>
                  <div className="vp-row-text">
                    <span className="vp-row-label">Trạng thái tài khoản</span>
                    <span className="vp-row-hint">Tình trạng xác thực hiện tại</span>
                  </div>
                </div>
                <div className="vp-row-right">
                  <span className="status-online-pill">
                    <span className="online-dot" /> Đang hoạt động
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
