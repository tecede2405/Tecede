import { useState } from "react";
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

// Danh sách Thể loại & Quốc gia chuẩn theo Nguồn C (REACT_APP_FILM_API_URL_3)
const NGUONC_GENRES = [
  { slug: "hanh-dong", name: "Hành Động" },
  { slug: "tinh-cam", name: "Tình Cảm" },
  { slug: "phim-hai", name: "Hài Hước" },
  { slug: "co-trang", name: "Cổ Trang" },
  { slug: "tam-ly", name: "Tâm Lý" },
  { slug: "hinh-su", name: "Hình Sự" },
  { slug: "chien-tranh", name: "Chiến Tranh" },
  { slug: "phieu-luu", name: "Phiêu Lưu" },
  { slug: "hoat-hinh", name: "Hoạt Hình" },
  { slug: "kinh-di", name: "Kinh Dị" },
  { slug: "khoa-hoc-vien-tuong", name: "Khoa Học Viễn Tưởng" },
  { slug: "gia-tuong", name: "Giả Tưởng" },
  { slug: "gay-can", name: "Gây Cấn" },
  { slug: "bi-an", name: "Bí Ẩn" },
  { slug: "lang-man", name: "Lãng Mạn" },
  { slug: "gia-dinh", name: "Gia Đình" },
  { slug: "chinh-kich", name: "Chính Kịch" },
  { slug: "lich-su", name: "Lịch Sử" },
  { slug: "tai-lieu", name: "Tài Liệu" },
  { slug: "phim-nhac", name: "Âm Nhạc" },
  { slug: "mien-tay", name: "Miền Tây" },
];

const NGUONC_COUNTRIES = [
  { slug: "han-quoc", name: "Hàn Quốc" },
  { slug: "trung-quoc", name: "Trung Quốc" },
  { slug: "my", name: "Âu Mỹ" },
  { slug: "nhat-ban", name: "Nhật Bản" },
  { slug: "viet-nam", name: "Việt Nam" },
  { slug: "thai-lan", name: "Thái Lan" },
  { slug: "hong-kong", name: "Hồng Kông" },
  { slug: "dai-loan", name: "Đài Loan" },
  { slug: "anh", name: "Anh" },
  { slug: "phap", name: "Pháp" },
  { slug: "an-do", name: "Ấn Độ" },
  { slug: "duc", name: "Đức" },
  { slug: "canada", name: "Canada" },
  { slug: "uc", name: "Úc" },
  { slug: "tay-ban-nha", name: "Tây Ban Nha" },
  { slug: "italy", name: "Ý" },
  { slug: "philippines", name: "Philippines" },
  { slug: "indonesia", name: "Indonesia" },
  { slug: "nga", name: "Nga" },
  { slug: "bi", name: "Bỉ" },
  { slug: "brazil", name: "Brazil" },
  { slug: "thuy-dien", name: "Thụy Điển" },
  { slug: "tho-nhi-ky", name: "Thổ Nhĩ Kỳ" },
  { slug: "ba-lan", name: "Ba Lan" },
  { slug: "dan-mach", name: "Đan Mạch" },
  { slug: "nam-phi", name: "Nam Phi" },
  { slug: "na-uy", name: "Na Uy" },
  { slug: "thuy-si", name: "Thụy Sĩ" },
  { slug: "ukraina", name: "Ukraina" },
  { slug: "a-rap-xe-ut", name: "Ả Rập Xê Út" },
  { slug: "bo-dao-nha", name: "Bồ Đào Nha" },
  { slug: "quoc-gia-khac", name: "Quốc Gia Khác" },
];

function Tabbar({ isOpen, onClose }) {
  const [openTab, setOpenTab] = useState(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const genres = NGUONC_GENRES;
  const countries = NGUONC_COUNTRIES;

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
                  to="/music/deephouse"
                  className="tab-link"
                  onClick={handleLinkClick}
                >
                  Nhạc Deep House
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
