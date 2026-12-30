import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import "./layout.scss";
import Tabbar from "../../component/tabar/index";
import { useState, useEffect, useRef } from "react";

import {
  FaTimes,
  FaBars,
  FaHome,
  FaBookOpen,
  FaHeadphones,
  FaMusic,
  FaHeart,
  FaChevronDown,
  FaHandHoldingHeart,
  FaPhoneVolume,
  FaEnvelope,
  FaHashtag,
  FaPalette,
  FaCrown,
  FaCheck,
} from "react-icons/fa";
import { MdOutlineAccountCircle } from "react-icons/md";
import { FaClockRotateLeft } from "react-icons/fa6";
import Swal from "sweetalert2";
import { useAuth } from "../../context/AuthContext";
import { useAppTheme } from "../../context/ThemeContext";
import EventThemeCanvas from "../EventsCalendar/components/EventThemeCanvas/index";
import { playClickSound, playHoverSound } from "../../utils/soundEffects";
import {
  VerifiedBadge,
  PremiumBadge,
} from "../../component/VerifiedBadge/index";
import MiniFloatingPlayer from "../../component/MiniFloatingPlayer/index";

function Layout() {
  const [showTabbar, setShowTabbar] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showMusicMenu, setShowMusicMenu] = useState(false);

  const userMenuRef = useRef(null);
  const musicMenuRef = useRef(null);

  const navigate = useNavigate();
  const location = useLocation();
  const isAdminPage = location.pathname.startsWith("/admin");
  const { user, logout } = useAuth();
  const { activeTheme, isEffectEnabled, isGlobalThemeEnabled } = useAppTheme();

  const DarkSwal = Swal.mixin({
    background: "#1f1f1f",
    color: "#fff",
    confirmButtonColor: "#e50914",
    cancelButtonColor: "#444",
    customClass: {
      popup: "swal-dark",
      title: "swal-title",
      htmlContainer: "swal-text",
      confirmButton: "swal-confirm",
    },
    showClass: { popup: "animate__animated animate__fadeInDown" },
    hideClass: { popup: "animate__animated animate__fadeOutUp" },
  });

  const isWatchPage =
    location.pathname.startsWith("/xem-phim") ||
    location.pathname.startsWith("/tecede-yt/watch");

  useEffect(() => {
    setShowUserMenu(false);
    setShowMusicMenu(false);
    setShowTabbar(false);
  }, [location.pathname]);

  // Tự động tắt hiệu ứng theme khi vào trang xem phim để tránh giật lag / phân tâm, mở lại khi rời đi
  useEffect(() => {
    if (typeof document === "undefined") return;
    const body = document.body;

    const clearThemeClasses = () => {
      const classesToRemove = [];
      body.classList.forEach((cls) => {
        if (cls.startsWith("site-theme-") || cls === "site-theme-active") {
          classesToRemove.push(cls);
        }
      });
      classesToRemove.forEach((cls) => body.classList.remove(cls));
    };

    if (isGlobalThemeEnabled && activeTheme && !isWatchPage) {
      clearThemeClasses();
      body.classList.add("site-theme-active");
      body.classList.add(`site-theme-${activeTheme}`);
    } else {
      clearThemeClasses();
    }
  }, [location.pathname, activeTheme, isGlobalThemeEnabled, isWatchPage]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setShowTabbar(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
      if (
        musicMenuRef.current &&
        !musicMenuRef.current.contains(event.target)
      ) {
        setShowMusicMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getAvatarLetter = (name) => {
    if (!name) return "U";
    const words = name.trim().split(" ");
    return words[words.length - 1].charAt(0).toUpperCase();
  };

  const musicGenres = [
    { name: "Nhạc trẻ", path: "nhac-tre" },
    { name: "Nhạc Âu Mỹ", path: "usuk" },
    { name: "Nhạc Trung", path: "trung-quoc" },
    { name: "Nhạc Remix", path: "nhactre-remix" },
    { name: "Nhạc EDM", path: "edm" },
    { name: "Nhạc Phonk", path: "phonk" },
    { name: "Nhạc Không lời", path: "mood" },
    { name: "Nhạc Douyin", path: "nhac-douyin" },
    { name: "Nhạc Lofi", path: "nhac-lofi" },
  ];

  const isVip = Boolean(
    user && (user.role === "admin" || user.role === "premium")
  );

  return (
    <>
      <header className={`header header--tet ${isVip ? "header--vip-gold" : ""}`}>
        <div className="header-tet-decor" aria-hidden="true">
          {/* Pháo treo rải đều từ sau logo tới trước icon ngôi nhà */}
          <span className="tet-firecracker tet-firecracker--left">
            <span className="tet-firecracker__knot" />
            <span className="tet-firecracker__cord">
              <span className="tet-firecracker__tube tet-firecracker__tube--l" />
              <span className="tet-firecracker__tube tet-firecracker__tube--r" />
              <span className="tet-firecracker__tube tet-firecracker__tube--l" />
              <span className="tet-firecracker__tube tet-firecracker__tube--r" />
            </span>
          </span>
          <span className="tet-firecracker tet-firecracker--left-sm">
            <span className="tet-firecracker__knot" />
            <span className="tet-firecracker__cord">
              <span className="tet-firecracker__tube tet-firecracker__tube--l" />
              <span className="tet-firecracker__tube tet-firecracker__tube--r" />
              <span className="tet-firecracker__tube tet-firecracker__tube--l" />
            </span>
          </span>

          {/* Hoa mai vàng & hoa đào hồng */}
          <svg className="tet-flower tet-flower--1" viewBox="0 0 24 24">
            <g fill="#facc15">
              <circle cx="12" cy="5.5" r="4" />
              <circle cx="18.2" cy="10" r="4" />
              <circle cx="15.8" cy="17.2" r="4" />
              <circle cx="8.2" cy="17.2" r="4" />
              <circle cx="5.8" cy="10" r="4" />
            </g>
            <circle cx="12" cy="12" r="2.6" fill="#dc2626" />
          </svg>
          <svg className="tet-flower tet-flower--2" viewBox="0 0 24 24">
            <g fill="#fda4af">
              <circle cx="12" cy="5.5" r="4" />
              <circle cx="18.2" cy="10" r="4" />
              <circle cx="15.8" cy="17.2" r="4" />
              <circle cx="8.2" cy="17.2" r="4" />
              <circle cx="5.8" cy="10" r="4" />
            </g>
            <circle cx="12" cy="12" r="2.6" fill="#fde047" />
          </svg>
          <svg className="tet-flower tet-flower--3" viewBox="0 0 24 24">
            <g fill="#fde047">
              <circle cx="12" cy="5.5" r="4" />
              <circle cx="18.2" cy="10" r="4" />
              <circle cx="15.8" cy="17.2" r="4" />
              <circle cx="8.2" cy="17.2" r="4" />
              <circle cx="5.8" cy="10" r="4" />
            </g>
            <circle cx="12" cy="12" r="2.6" fill="#b91c1c" />
          </svg>
          <svg className="tet-flower tet-flower--4" viewBox="0 0 24 24">
            <g fill="#fb7185">
              <circle cx="12" cy="5.5" r="4" />
              <circle cx="18.2" cy="10" r="4" />
              <circle cx="15.8" cy="17.2" r="4" />
              <circle cx="8.2" cy="17.2" r="4" />
              <circle cx="5.8" cy="10" r="4" />
            </g>
            <circle cx="12" cy="12" r="2.6" fill="#fef08a" />
          </svg>
          <svg className="tet-flower tet-flower--5" viewBox="0 0 24 24">
            <g fill="#facc15">
              <circle cx="12" cy="5.5" r="4" />
              <circle cx="18.2" cy="10" r="4" />
              <circle cx="15.8" cy="17.2" r="4" />
              <circle cx="8.2" cy="17.2" r="4" />
              <circle cx="5.8" cy="10" r="4" />
            </g>
            <circle cx="12" cy="12" r="2.6" fill="#dc2626" />
          </svg>
        </div>
        {isVip && <div className="header-vip-shine" />}
        <div className="header__left">
          <button
            className="hamburger-btn"
            onClick={() => setShowTabbar(!showTabbar)}
          >
            {showTabbar ? <FaTimes /> : <FaBars />}
          </button>
          <img
            src="https://i.ibb.co/XP5rKQM/logo-tet.webp"
            alt="logo-Page"
            className="header__image"
            onClick={() => navigate("/")}
          />
        </div>

        {/* Cụm Mini Music Player nằm ở khoảng trống giữa Header */}
        <MiniFloatingPlayer />

        <div className="header__right">
          {/* Cụm này sẽ ẨN trên Mobile (Home, Truyện, Nhạc) */}
          <div className="nav-icons">
            <NavLink
              to="/"
              className={({ isActive }) =>
                isActive ? "nav-icon active" : "nav-icon"
              }
            >
              <FaHome />
            </NavLink>

            <NavLink
              to="/truyen"
              className={({ isActive }) =>
                isActive ? "nav-icon active" : "nav-icon"
              }
            >
              <FaBookOpen />
            </NavLink>

            <div
              className="nav-icon music-wrapper"
              style={{ position: "relative" }}
              ref={musicMenuRef}
            >
              <FaHeadphones onClick={() => setShowMusicMenu(!showMusicMenu)} />

              {showMusicMenu && (
                <div className="music-menu-modal">
                  <div className="music-menu-scroll">
                    {musicGenres.map((genre, idx) => (
                      <button
                        key={idx}
                        className="menu-action-btn"
                        onClick={() => {
                          setShowMusicMenu(false);
                          navigate(`/music/${genre.path}`);
                        }}
                      >
                        <FaMusic
                          className="icon-purple"
                          style={{ fontSize: "14px" }}
                        />
                        <span>{genre.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Cụm này LUÔN HIỆN kể cả trên Mobile (Heart, History, Theme) */}
          <div className="action-icons">
            <NavLink
              to="/ung-ho"
              className={({ isActive }) =>
                isActive ? "act-icon active" : "act-icon"
              }
              title="Ủng hộ"
            >
              <FaHandHoldingHeart />
            </NavLink>
            <NavLink
              to="/history"
              className={({ isActive }) =>
                isActive ? "act-icon active" : "act-icon"
              }
              title="Lịch sử xem"
            >
              <FaClockRotateLeft />
            </NavLink>
            <NavLink
              to="/chu-de"
              className={({ isActive }) =>
                isActive ? "act-icon active" : "act-icon"
              }
              title="Chủ đề & Giao diện"
              onClick={playClickSound}
              onMouseEnter={playHoverSound}
            >
              <FaPalette />
            </NavLink>
          </div>

          <div className="user-wrapper" ref={userMenuRef}>
            {user ? (
              <>
                <div
                  className="user-trigger"
                  onClick={() => setShowUserMenu(!showUserMenu)}
                >
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt="avatar"
                      className="user-trigger-avatar"
                    />
                  ) : (
                    <div className="user-trigger-fallback">
                      {getAvatarLetter(user.display_name)}
                    </div>
                  )}
                  <FaChevronDown
                    className={`chevron-icon ${showUserMenu ? "open" : ""}`}
                  />
                </div>

                {showUserMenu && (
                  <div className="user-menu-modal">
                    <div className="user-profile">
                      {user.avatar ? (
                        <img
                          src={user.avatar}
                          alt="avatar"
                          className="user-avatar"
                        />
                      ) : (
                        <div className="avatar-fallback">
                          {getAvatarLetter(user.display_name)}
                        </div>
                      )}
                      <div className="user-profile-info">
                        <div className="user-name">
                          {user.display_name}
                          {user.role === "admin" && <VerifiedBadge />}
                          {user.role === "premium" && (
                            <PremiumBadge showText={false} />
                          )}
                        </div>
                        {user.role === "admin" ? (
                          <span className="user-role">Admin</span>
                        ) : user.role === "premium" ? (
                          <span
                            className="user-role"
                            style={{ color: "#facc15", fontWeight: 700 }}
                          >
                            Premium
                          </span>
                        ) : (
                          <span className="user-role">Thành viên</span>
                        )}
                      </div>
                    </div>
                    <div className="user-menu-divider"></div>
                    <div className="user-menu-actions">
                      {user.role === "admin" && (
                        <button
                          className="menu-action-btn"
                          onClick={() => navigate("/admin")}
                        >
                          <FaBars className="icon-purple" />{" "}
                          <span>Trang quản trị</span>
                        </button>
                      )}
                      <button
                        className="menu-action-btn"
                        onClick={() => navigate("/history")}
                      >
                        <FaClockRotateLeft className="icon-purple" />{" "}
                        <span>Lịch sử xem</span>
                      </button>
                      <button
                        className="menu-action-btn"
                        onClick={() => {
                          navigate("/yeu-thich");
                          setShowUserMenu(false);
                        }}
                      >
                        <FaHeart className="icon-red" />{" "}
                        <span>Phim yêu thích</span>
                      </button>
                      <button
                        className="menu-action-btn"
                        onClick={() => navigate("/profile")}
                      >
                        <MdOutlineAccountCircle className="icon-purple" />{" "}
                        <span>Trang cá nhân</span>
                      </button>
                      <button
                        className="menu-action-btn menu-action-btn--premium"
                        onClick={() => {
                          setShowUserMenu(false);
                          navigate("/premium");
                        }}
                      >
                        <FaCrown className="menu-premium-crown" style={{ color: "#facc15" }} />{" "}
                        <span className="menu-premium-text" style={{ fontWeight: 700 }}>
                          Premium
                        </span>
                        {(user.role === "premium" || user.role === "admin") && (
                          <FaCheck
                            style={{
                              color: "#22c55e",
                              fontSize: "11px",
                              marginLeft: "auto",
                            }}
                            title="Đã kích hoạt Premium"
                          />
                        )}
                      </button>
                      <button
                        className="logout-btn"
                        onClick={() => {
                          logout();
                          setShowUserMenu(false);
                          DarkSwal.fire({
                            icon: "success",
                            title: "Đăng xuất thành công",
                            timer: 1500,
                            showConfirmButton: false,
                          }).then(() => navigate("/"));
                        }}
                      >
                        Đăng xuất
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <NavLink to="/login" className="login-btn">
                <MdOutlineAccountCircle
                  style={{ fontSize: "1.25rem", marginRight: "4px" }}
                />{" "}
                Đăng nhập
              </NavLink>
            )}
          </div>
        </div>
      </header>

      {showTabbar && (
        <>
          <div
            className="tabbar-overlay"
            onClick={() => setShowTabbar(false)}
          />
          <Tabbar isOpen={showTabbar} onClose={() => setShowTabbar(false)} />
        </>
      )}

      {/* GLOBAL THEME PARTICLES & AMBIENT GLOW */}
      {isGlobalThemeEnabled && activeTheme && !isWatchPage && (
        <>
          <div className="global-theme-glow glow-top" />
          <div className="global-theme-glow glow-bottom" />
          {isEffectEnabled && !location.pathname.startsWith("/lich-") && (
            <EventThemeCanvas theme={activeTheme} isEnabled={isEffectEnabled} />
          )}
        </>
      )}

      {/* NHÁNH MAI VÀNG & ĐÈN LỒNG GÓC PHẢI DƯỚI HEADER */}
      {!isWatchPage && !isAdminPage && (
        <div className="tet-branches" aria-hidden="true">
          <svg
            className="tet-branch tet-branch--right"
            viewBox="0 0 280 220"
            fill="none"
          >
            <defs>
              <radialGradient id="tetLanternGrad1" cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#fca5a5" />
                <stop offset="45%" stopColor="#ef4444" />
                <stop offset="100%" stopColor="#991b1b" />
              </radialGradient>
              <radialGradient id="tetLanternGrad2" cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#f87171" />
                <stop offset="50%" stopColor="#dc2626" />
                <stop offset="100%" stopColor="#7f1d1d" />
              </radialGradient>
              <g id="mai-flower">
                <circle cx="0" cy="-6.5" r="4.5" />
                <circle cx="6.2" cy="-2" r="4.5" />
                <circle cx="3.8" cy="5.3" r="4.5" />
                <circle cx="-3.8" cy="5.3" r="4.5" />
                <circle cx="-6.2" cy="-2" r="4.5" />
                <circle cx="0" cy="0" r="2.4" fill="#b45309" />
              </g>
            </defs>

            {/* Cành mai chính & nhánh phụ uốn lượn */}
            <path
              d="M286 12 C238 20, 196 36, 146 40 C112 43, 86 30, 58 18"
              stroke="#5c3a28"
              strokeWidth="4.8"
              strokeLinecap="round"
            />
            <path
              d="M224 24 C198 48, 178 68, 148 82"
              stroke="#5c3a28"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M254 18 C242 46, 232 66, 212 84"
              stroke="#5c3a28"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M174 37 C154 20, 134 12, 114 10"
              stroke="#5c3a28"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* Đèn lồng 1 (trái) */}
            <g className="tet-branch-lantern">
              <line x1="196" y1="42" x2="196" y2="96" stroke="#facc15" strokeWidth="1.5" />
              <rect x="191" y="94" width="10" height="3.5" rx="1.5" fill="#facc15" />
              <ellipse cx="196" cy="110" rx="14" ry="13" fill="url(#tetLanternGrad1)" stroke="#facc15" strokeWidth="1.2" />
              <ellipse cx="196" cy="110" rx="7" ry="13" stroke="#fca5a5" strokeOpacity="0.45" strokeWidth="0.9" fill="none" />
              <rect x="191" y="122" width="10" height="3.5" rx="1.5" fill="#facc15" />
              <line x1="196" y1="125" x2="196" y2="144" stroke="#facc15" strokeWidth="1.8" />
              <line x1="193.5" y1="126" x2="192.5" y2="141" stroke="#dc2626" strokeWidth="1.1" />
              <line x1="198.5" y1="126" x2="199.5" y2="141" stroke="#dc2626" strokeWidth="1.1" />
            </g>

            {/* Đèn lồng 2 (phải, treo thấp hơn) */}
            <g className="tet-branch-lantern tet-branch-lantern--2">
              <line x1="252" y1="22" x2="252" y2="136" stroke="#facc15" strokeWidth="1.6" />
              <rect x="246" y="134" width="12" height="4" rx="1.5" fill="#facc15" />
              <ellipse cx="252" cy="152" rx="16" ry="15" fill="url(#tetLanternGrad2)" stroke="#facc15" strokeWidth="1.3" />
              <ellipse cx="252" cy="152" rx="8" ry="15" stroke="#fca5a5" strokeOpacity="0.45" strokeWidth="1" fill="none" />
              <rect x="246" y="166" width="12" height="4" rx="1.5" fill="#facc15" />
              <line x1="252" y1="170" x2="252" y2="192" stroke="#facc15" strokeWidth="2" />
              <line x1="249" y1="171" x2="248" y2="188" stroke="#dc2626" strokeWidth="1.2" />
              <line x1="255" y1="171" x2="256" y2="188" stroke="#dc2626" strokeWidth="1.2" />
            </g>

            {/* Chùm hoa mai rực rỡ nhiều tầng */}
            <use href="#mai-flower" transform="translate(262 18) scale(1.1)" fill="#fde047" />
            <use href="#mai-flower" transform="translate(242 28) scale(0.9)" fill="#facc15" />
            <use href="#mai-flower" transform="translate(226 16) scale(0.75)" fill="#fef08a" />
            <use href="#mai-flower" transform="translate(216 38) scale(1.15)" fill="#facc15" />
            <use href="#mai-flower" transform="translate(244 52) scale(0.85)" fill="#fde047" />
            <use href="#mai-flower" transform="translate(224 68) scale(0.95)" fill="#fef08a" />
            <use href="#mai-flower" transform="translate(206 84) scale(0.7)" fill="#facc15" />
            <use href="#mai-flower" transform="translate(194 26) scale(0.85)" fill="#fde047" />
            <use href="#mai-flower" transform="translate(182 48) scale(1.05)" fill="#facc15" />
            <use href="#mai-flower" transform="translate(168 68) scale(0.8)" fill="#fef08a" />
            <use href="#mai-flower" transform="translate(152 80) scale(0.9)" fill="#fde047" />
            <use href="#mai-flower" transform="translate(156 32) scale(1.1)" fill="#fde047" />
            <use href="#mai-flower" transform="translate(138 18) scale(0.75)" fill="#facc15" />
            <use href="#mai-flower" transform="translate(122 40) scale(0.95)" fill="#fef08a" />
            <use href="#mai-flower" transform="translate(106 24) scale(0.8)" fill="#facc15" />
            <use href="#mai-flower" transform="translate(92 36) scale(0.9)" fill="#fde047" />
            <use href="#mai-flower" transform="translate(72 24) scale(0.7)" fill="#fef08a" />

            {/* Nụ mai & lá non */}
            <circle cx="54" cy="18" r="3" fill="#facc15" />
            <circle cx="112" cy="10" r="2.8" fill="#fde047" />
            <circle cx="136" cy="84" r="3" fill="#facc15" />
            <circle cx="234" cy="82" r="2.8" fill="#fde047" />
            <circle cx="268" cy="36" r="3.2" fill="#fef08a" />
            <circle cx="174" cy="14" r="2.6" fill="#facc15" />
            <ellipse cx="204" cy="54" rx="5.5" ry="2.4" transform="rotate(-24 204 54)" fill="#65a30d" />
            <ellipse cx="140" cy="52" rx="5.5" ry="2.4" transform="rotate(18 140 52)" fill="#4d7c0f" />
          </svg>
        </div>
      )}

      <div className="layout-main">
        <Outlet />
      </div>

      {!isAdminPage && (
        <footer className="footer-custom">
          <div className="footer-container">
            <div className="footer-grid">
              {/* Cột 1: Thương hiệu */}
              <div className="footer-brand-section">
                <NavLink to="/" className="footer-logo-link">
                  <img
                    src="https://i.ibb.co/C3PLG9T9/2c06afde0ebca0c687b0d3add5f4b1f2.webp"
                    alt="logo-footer"
                    className="footer-logo"
                  />
                </NavLink>
                <p className="footer-desc">
                  Tecede - Website xem phim miễn phí lỏ nhất Việt Nam.
                </p>
                <div className="footer-tags">
                  <span className="footer-tag">
                    <FaHashtag /> tecede
                  </span>
                  <span className="footer-tag">
                    <FaHashtag /> tecedeblog
                  </span>
                </div>
              </div>

              {/* Cột 2: Khám phá */}
              <div className="footer-col footer-col--explore">
                <h6 className="footer-subtitle">Khám phá</h6>
                <ul className="footer-list">
                  <li>
                    <NavLink to="/">Trang chủ</NavLink>
                  </li>
                  <li>
                    <NavLink to="/truyen">Đọc truyện</NavLink>
                  </li>
                  <li>
                    <NavLink to="/music">Nghe nhạc</NavLink>
                  </li>
                  <li>
                    <NavLink to="/tecede-yt">TecedeYT</NavLink>
                  </li>
                </ul>
              </div>

              {/* Cột 3: Tiện ích & Liên kết */}
              <div className="footer-col">
                <h6 className="footer-subtitle">Liên kết</h6>
                <ul className="footer-list">
                  <li>
                    <NavLink to="/tai-app">Tải ứng dụng</NavLink>
                  </li>
                  <li>
                    <NavLink to="/tai-app-tv">App Android TV</NavLink>
                  </li>
                  <li>
                    <NavLink to="/ung-ho">Ủng hộ web</NavLink>
                  </li>
                  <li>
                    <a href="/sitemap.xml">Sitemap</a>
                  </li>
                </ul>
              </div>

              {/* Cột 4: Liên hệ hỗ trợ */}
              <div className="footer-col">
                <h6 className="footer-subtitle">Liên hệ hỗ trợ</h6>
                <ul className="footer-list footer-contact-list">
                  <li>
                    <span className="footer-contact-icon">
                      <FaPhoneVolume />
                    </span>
                    <span>+84 3x4 5x7 xxx</span>
                  </li>
                  <li>
                    <a
                      href="mailto:erenjeager6753@gmail.com"
                      className="footer-contact-link"
                    >
                      <span className="footer-contact-icon">
                        <FaEnvelope />
                      </span>
                      <span>erenjeager6753@gmail.com</span>
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div className="footer-bottom">
              <span>© {new Date().getFullYear()} Tecede. All rights reserved.</span>
              <span className="footer-bottom__note">
                Xem phim • Đọc truyện • Nghe nhạc miễn phí
              </span>
            </div>
          </div>
        </footer>
      )}
    </>
  );
}

export default Layout;
