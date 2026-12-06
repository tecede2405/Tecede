import { useEffect, useState } from "react";
import {
  FaYoutube,
  FaFilm,
  FaMusic,
  FaGlobeAsia,
  FaBook,
  FaFacebook,
  FaFilter,
  FaHandHoldingHeart,
  FaDownload,
  FaLaptopCode,
  FaCalendarAlt,
  FaCrown,
  FaCheck,
  FaUsers,
} from "react-icons/fa";
import { GoChevronDown, GoChevronRight } from "react-icons/go";
import { NavLink, useNavigate } from "react-router-dom";
import { MdOutlineAccountCircle, MdLogout } from "react-icons/md";
import Swal from "sweetalert2";
import { useAuth } from "../../context/AuthContext";
import { VerifiedBadge, PremiumBadge } from "../VerifiedBadge/index";
import "./style.scss";

const TABBAR_META_CACHE_KEY = "tecede_tabbar_film_meta_v1";
const TABBAR_META_TTL_MS = 30 * 60 * 1000; // 30 phút
const BLOCKED_GENRE_KEYWORDS = ["18", "18+", "adult", "sex", "sexy", "erotic", "xxx"];

let tabbarMetaMemory = null;
let tabbarMetaPromise = null;

function readTabbarMetaCache() {
  if (tabbarMetaMemory && Date.now() - tabbarMetaMemory.ts < TABBAR_META_TTL_MS) {
    return tabbarMetaMemory;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(TABBAR_META_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.ts && Date.now() - parsed.ts < TABBAR_META_TTL_MS) {
      tabbarMetaMemory = parsed;
      return parsed;
    }
  } catch {}
  return null;
}

function fetchTabbarMetaOnce() {
  const cached = readTabbarMetaCache();
  if (cached) return Promise.resolve(cached);
  if (tabbarMetaPromise) return tabbarMetaPromise;

  const isBlockedGenre = (genre) => {
    if (!genre) return false;
    const text = `${genre.slug || ""} ${genre.name || ""}`.toLowerCase();
    return BLOCKED_GENRE_KEYWORDS.some((k) => text.includes(k));
  };

  const apiBase = process.env.REACT_APP_FILM_API_URL || "https://phimapi.com";
  tabbarMetaPromise = Promise.all([
    fetch(`${apiBase}/the-loai`).then((r) => r.json()).catch(() => null),
    fetch(`${apiBase}/quoc-gia`).then((r) => r.json()).catch(() => null),
  ])
    .then(([genreRes, countryRes]) => {
      const rawGenres = genreRes?.data?.items || genreRes?.items || [];
      const rawCountries = countryRes?.data?.items || countryRes?.items || [];
      const result = {
        genres: Array.isArray(rawGenres) ? rawGenres.filter((g) => !isBlockedGenre(g)) : [],
        countries: Array.isArray(rawCountries)
          ? rawCountries.filter((c) => c && c.slug !== "ha-lan")
          : [],
        ts: Date.now(),
      };
      if (result.genres.length > 0 || result.countries.length > 0) {
        tabbarMetaMemory = result;
        try {
          sessionStorage.setItem(TABBAR_META_CACHE_KEY, JSON.stringify(result));
        } catch {}
      }
      return result;
    })
    .finally(() => {
      tabbarMetaPromise = null;
    });

  return tabbarMetaPromise;
}

function Tabbar({ isOpen, onClose }) {
  const [openTab, setOpenTab] = useState(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const initialMeta = readTabbarMetaCache();
  const [genres, setGenres] = useState(() => initialMeta?.genres || []);
  const [countries, setCountries] = useState(() => initialMeta?.countries || []);

  const handleLogout = () => {
    Swal.fire({
      title: "Xác nhận đăng xuất",
      text: "Bạn có chắc chắn muốn đăng xuất không?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#e50914",
      cancelButtonColor: "#444",
      confirmButtonText: "Đăng xuất",
      cancelButtonText: "Hủy",
      background: "#1f1f1f",
      color: "#fff",
      customClass: {
        popup: "swal-dark",
        title: "swal-title",
        htmlContainer: "swal-text",
        confirmButton: "swal-confirm",
      },
    }).then((result) => {
      if (result.isConfirmed) {
        logout();
        navigate("/");
        onClose?.();
        Swal.fire({
          title: "Đã đăng xuất!",
          text: "Hẹn gặp lại bạn.",
          icon: "success",
          timer: 1500,
          showConfirmButton: false,
          background: "#1f1f1f",
          color: "#fff",
        });
      }
    });
  };

  const toggleTab = (key) => {
    setOpenTab(openTab === key ? null : key);
  };

  useEffect(() => {
    let active = true;
    fetchTabbarMetaOnce().then((meta) => {
      if (!active || !meta) return;
      setGenres(meta.genres || []);
      setCountries(meta.countries || []);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleLinkClick = () => {
    onClose?.();
  };

  const getAvatarLetter = (name) => {
    if (!name) return "U";
    const words = name.trim().split(" ");
    return words[words.length - 1].charAt(0).toUpperCase();
  };

  const isVip = Boolean(
    user && (user.role === "admin" || user.role === "premium")
  );

  return (
    <>
      <div className={`tabbar ${isOpen ? "show" : ""} ${isVip ? "tabbar--vip-gold" : ""}`}>
        {isVip && <div className="tabbar-vip-shine" />}
        <div className="tabbar-scroll-area">
          {/* MUSIC */}
          <div className={`tab-parent ${openTab === "music" ? "open" : ""}`}>
            <button
              onClick={() => toggleTab("music")}
              className={openTab === "music" ? "active-btn" : ""}
            >
              <span className="title">
                <FaMusic style={{ fontSize: "16px" }} />
                <span className="tab-label">Nghe nhạc</span>
              </span>
              {openTab === "music" ? (
                <GoChevronRight className="arrow" />
              ) : (
                <GoChevronDown className="arrow" />
              )}
            </button>

            <ul className="tab-child">
              <li>
                <NavLink
                  to="/music/playlist"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Khám phá ngay
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/nhac-tre"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Trẻ
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/usuk"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Âu Mỹ
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/trung-quoc"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Trung Quốc
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/nhactre-remix"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Remix
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/edm"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc EDM
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/phonk"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Phonk
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/mood"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Không Lời
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/nhac-douyin"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Douyin
                </NavLink>
              </li>
              <li>
                <NavLink
                  to="/music/nhac-lofi"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Lofi
                </NavLink>
              </li>
            </ul>
          </div>

          {/* COMIC */}
          <div className="tab-parent">
            <NavLink
              to="/truyen"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaBook style={{ fontSize: "16px" }} />
                <span className="tab-label">Đọc truyện</span>
              </span>
            </NavLink>
          </div>

          {/* FANPAGE */}
          <div className={`tab-parent ${openTab === "fanpage" ? "open" : ""}`}>
            <button
              onClick={() => toggleTab("fanpage")}
              className={openTab === "fanpage" ? "active-btn" : ""}
            >
              <span className="title">
                <FaFacebook style={{ fontSize: "16px" }} />
                <span className="tab-label">Follow Fanpage</span>
              </span>
              {openTab === "fanpage" ? (
                <GoChevronRight className="arrow" />
              ) : (
                <GoChevronDown className="arrow" />
              )}
            </button>

            <ul className="tab-child">
              <li>
                {/* Nếu link Fanpage dẫn ra ngoài trang web (ví dụ facebook.com), nên dùng thẻ <a> thông thường */}
                <a
                  href="https://www.facebook.com/profile.php?id=100084710083595"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Fanpage
                </a>
              </li>
            </ul>
          </div>

          {/* DONATE */}
          <div className="tab-parent">
            <NavLink
              to="/ung-ho"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaHandHoldingHeart style={{ fontSize: "16px" }} />
                <span className="tab-label">Donate</span>
              </span>
            </NavLink>
          </div>

          {/* THUÊ LÀM WEB */}
          <div className="tab-parent">
            <NavLink
              to="/design-web"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaLaptopCode style={{ fontSize: "16px" }} />
                <span className="tab-label">Thuê làm web</span>
              </span>
            </NavLink>
          </div>

          {/* LỊCH VÀ SỰ KIỆN */}
          <div className="tab-parent">
            <NavLink
              to="/lich-su-kien"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaCalendarAlt style={{ fontSize: "16px" }} />
                <span className="tab-label">Lịch &amp; Sự kiện</span>
              </span>
            </NavLink>
          </div>

          {/* XEM CHUNG PHIM (WATCH PARTY) */}
          <div className="tab-parent">
            <NavLink
              to="/xem-chung"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaUsers style={{ fontSize: "16px" }} />
                <span className="tab-label">Xem chung</span>
              </span>
            </NavLink>
          </div>

          {/* TECEDE YT */}
          <div className="tab-parent">
            <NavLink
              to="/tecede-yt"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaYoutube style={{ fontSize: "16px" }} />
                <span className="tab-label">
                  Tecede<span className="text-yt-red">YT</span>
                </span>
              </span>
              <span className="badge-premium-shine">
                <span className="badge-shine-effect" />
                <FaCrown className="badge-crown-icon" />
                <span className="badge-premium-text">Premium</span>
              </span>
            </NavLink>
          </div>

          {/* TẢI APP */}
          <div className="tab-parent">
            <NavLink
              to="/tai-app"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaDownload style={{ fontSize: "15px" }} />
                <span className="tab-label">Tải app</span>
              </span>
              <span className="badge-app-new">
                <span className="badge-shine-effect" />
                <span className="badge-new-dot" />
                <span className="badge-new-text">Mới</span>
              </span>
            </NavLink>
          </div>

          {/* <div className="tab-parent">
            <NavLink
              to="/ban-gemini-pro"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <SiGooglegemini style={{ fontSize: "16px" }} />
                <span className="tab-label">Gemini Pro giá rẻ</span>
              </span>
            </NavLink>
          </div> */}

          <div className={`tab-parent ${openTab === "country" ? "open" : ""}`}>
            <button
              onClick={() => toggleTab("country")}
              className={openTab === "country" ? "active-btn" : ""}
            >
              <span className="title">
                <FaGlobeAsia style={{ fontSize: "16px" }} />
                <span className="tab-label">Quốc gia</span>
              </span>
              {openTab === "country" ? (
                <GoChevronRight className="arrow" />
              ) : (
                <GoChevronDown className="arrow" />
              )}
            </button>

            <ul className="tab-child">
              {countries.map((country) => (
                <li key={country.slug}>
                  <NavLink
                    to={`/quoc-gia/${country.slug}`}
                    className="tab-link"
                    onClick={handleLinkClick}
                  >
                    {country.name}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>

          {/* LỌC PHIM */}
          <div className="tab-parent">
            <NavLink
              to="/loc-phim"
              className="tab-link-direct"
              onClick={handleLinkClick}
            >
              <span className="title">
                <FaFilter style={{ fontSize: "16px" }} />
                <span className="tab-label">Lọc phim</span>
              </span>
            </NavLink>
          </div>

          {/* FILM */}
          <div className={`tab-parent ${openTab === "genre" ? "open" : ""}`}>
            <button
              onClick={() => toggleTab("genre")}
              className={openTab === "genre" ? "active-btn" : ""}
            >
              <span className="title">
                <FaFilm style={{ fontSize: "16px" }} />
                <span className="tab-label">Thể loại phim</span>
              </span>
              {openTab === "genre" ? (
                <GoChevronRight className="arrow" />
              ) : (
                <GoChevronDown className="arrow" />
              )}
            </button>

            <ul className="tab-child">
              {genres.map((genre) => (
                <li key={genre.slug}>
                  <NavLink
                    to={`/the-loai/${genre.slug}`}
                    className="tab-link"
                    onClick={handleLinkClick}
                  >
                    {genre.name}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Cụm User dưới đáy Tabbar */}
        <div className="tabbar-user-section">
          <div className="tabbar-divider"></div>
          {user ? (
            <>
              <div className="tabbar-user-profile">
                <div className="tabbar-user-main">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt="avatar"
                      className="tabbar-user-avatar"
                    />
                  ) : (
                    <div className="tabbar-user-fallback">
                      {getAvatarLetter(user.display_name)}
                    </div>
                  )}
                  <div className="tabbar-user-info">
                    <div className="tabbar-user-name">
                      {user.display_name}
                      {user.role === "admin" && <VerifiedBadge />}
                      {user.role === "premium" && <PremiumBadge showText={false} />}
                    </div>
                    <div className="tabbar-user-role">
                      {user.role === "admin"
                        ? "Admin"
                        : user.role === "premium"
                        ? "Premium"
                        : "Thành viên"}
                    </div>
                  </div>
                </div>
                <button
                  className="tabbar-logout-btn"
                  onClick={handleLogout}
                  title="Đăng xuất"
                >
                  <MdLogout size={15} />
                </button>
              </div>

              {/* Nút Premium đặt bên dưới tabbar-user-profile */}
              <button
                className={`tabbar-premium-upgrade-btn ${
                  user.role === "premium" || user.role === "admin" ? "is-verified" : ""
                }`}
                onClick={() => {
                  navigate("/premium");
                  onClose?.();
                }}
                title={
                  user.role === "premium" || user.role === "admin"
                    ? "Tài khoản đã kích hoạt đặc quyền Premium"
                    : "Nâng cấp Tecede Premium"
                }
              >
                <span className="premium-btn-shimmer" />
                <FaCrown className="premium-btn-icon" />
                <span className="premium-btn-text">Premium</span>
                {(user.role === "premium" || user.role === "admin") && (
                  <FaCheck className="premium-green-check" title="Đã xác thực Premium" />
                )}
              </button>
            </>
          ) : (
            <NavLink
              to="/login"
              className="tabbar-login-btn"
              onClick={handleLinkClick}
            >
              <MdOutlineAccountCircle />
              <span>Đăng nhập</span>
            </NavLink>
          )}
        </div>
      </div>
    </>
  );
}

export default Tabbar;
