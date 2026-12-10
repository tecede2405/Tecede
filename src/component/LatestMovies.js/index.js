import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaChevronLeft, FaChevronRight, FaFilm, FaClock } from "react-icons/fa";
import { formatTimeAgo } from "../../services/pipedApi";
import "./style.scss";

export default function LatestMovies() {
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const filmApiUrl = (
    process.env.REACT_APP_FILM_API_URL_3 || "https://phim.nguonc.com"
  ).replace(/\/+$/, "");

  useEffect(() => {
    let isMounted = true;
    async function fetchData() {
      setLoading(true);
      try {
        const res = await fetch(
          `${filmApiUrl}/api/films/phim-moi-cap-nhat?page=${currentPage}`
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        if (!isMounted) return;

        const items = Array.isArray(data?.items) ? data.items : [];
        setMovies(items);

        // Xử lý phân trang của Nguồn C (data.paginate)
        const paginate = data?.paginate;
        if (paginate?.total_page) {
          setTotalPages(Number(paginate.total_page) || 1);
        } else if (paginate?.total_items && paginate?.items_per_page) {
          setTotalPages(
            Math.ceil(Number(paginate.total_items) / Number(paginate.items_per_page))
          );
        } else if (data?.pagination?.totalPages) {
          setTotalPages(Number(data.pagination.totalPages) || 1);
        } else {
          setTotalPages(items.length > 0 ? currentPage : 1);
        }
      } catch (err) {
        console.error("Lỗi tải phim mới cập nhật (Nguồn C):", err);
        if (isMounted) setMovies([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchData();

    return () => {
      isMounted = false;
    };
  }, [currentPage, filmApiUrl]);

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    setCurrentPage(newPage);
    const element = document.getElementById("latest-movies-widget");
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  /* ================= UTILS ================= */
  const getPoster = (url) => {
    if (!url || typeof url !== "string") return "";
    const cleanUrl = url.trim();
    if (!cleanUrl) return "";
    if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
      return cleanUrl;
    }
    if (cleanUrl.startsWith("//")) return `https:${cleanUrl}`;
    return `${filmApiUrl}/${cleanUrl.startsWith("/") ? cleanUrl.slice(1) : cleanUrl}`;
  };

  const getModifiedTimeAgo = (modified) => {
    const raw = typeof modified === "string" ? modified : modified?.time;
    if (!raw) return "";
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return formatTimeAgo(parsed);
    }
    return formatTimeAgo(raw);
  };

  return (
    <div className="latest-movies-widget" id="latest-movies-widget">
      {/* HEADER SECTION (PHONG CÁCH YT-WATCH-RIGHT) */}
      <div className="latest-movies-header">
        <h3 className="latest-movies-title">
          <FaFilm className="title-icon" /> Phim mới cập nhật
        </h3>
        <span className="latest-movies-badge">
          Trang {currentPage} / {totalPages}
        </span>
      </div>

      {/* SKELETON LOADING STATE */}
      {loading && (
        <div className="compact-skeletons">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="compact-skel-card">
              <div className="skel-thumb" />
              <div className="skel-info">
                <div className="skel-line title" />
                <div className="skel-line sub" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* DANH SÁCH PHIM THIẾT KẾ COMPACT GỌN ĐẸP NHƯ YT-WATCH-RIGHT */}
      {!loading && (
        <div className="movie-compact-list">
          {movies.map((movie) => {
            let status = (
              movie.current_episode ||
              movie.episode_current ||
              ""
            ).trim();
            if (!status) {
              status =
                movie.tmdb?.type === "tv" && movie.tmdb?.season
                  ? `Tập ${movie.tmdb.season}`
                  : "Full";
            }

            // Nếu số liệu là chữ hoặc full là màu xanh lá cây, nếu số liệu là số thì background màu vàng
            const isFullOrText =
              status.toLowerCase().includes("full") ||
              status.toLowerCase().includes("hoàn tất") ||
              !/\d/.test(status);

            // Nguồn C dùng thumb_url (ưu tiên bản webp) làm poster đứng
            const poster = getPoster(
              movie.thumb_url_webp ||
                movie.thumb_url ||
                movie.poster_url_webp ||
                movie.poster_url
            );
            const originName = movie.original_name || movie.origin_name || movie.name;
            const timeAgo = getModifiedTimeAgo(movie.modified);

            return (
              <Link
                key={movie.slug || movie.id || movie._id}
                to={`/chi-tiet/${movie.slug}`}
                state={{ sourceName: "NC" }}
                className="movie-compact-card"
                title={`${movie.name}${originName && originName !== movie.name ? ` (${originName})` : ""}`}
              >
                {/* POSTER / THUMBNAIL */}
                <div className="compact-thumb-wrap">
                  <img
                    src={poster}
                    alt={movie.name}
                    loading="lazy"
                    decoding="async"
                    className="compact-thumb-img"
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src =
                        "https://placehold.co/128x184/18181b/ffffff?text=Tecede";
                    }}
                  />
                </div>

                {/* META INFO */}
                <div className="compact-meta">
                  <h4 className="compact-title">{movie.name}</h4>

                  <p className="compact-origin">
                    {originName}
                    {movie.year ? ` • ${movie.year}` : ""}
                  </p>

                  {/* HÀNG STATS: SỐ TẬP + NGÀY CẬP NHẬT CÙNG HÀNG */}
                  <div className="compact-stats">
                    {status && (
                      <span
                        className={`compact-ep-badge ${
                          isFullOrText ? "badge-green" : "badge-yellow"
                        }`}
                      >
                        {status}
                      </span>
                    )}
                    {status && <span className="compact-dot">•</span>}
                    <span className="compact-date">
                      <FaClock className="clock-icon" /> {timeAgo || "Mới cập nhật"}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* PHÂN TRANG COMPACT TINH TẾ */}
      <div className="latest-movies-pagination">
        <button
          type="button"
          className="btn-page-nav prev"
          disabled={currentPage === 1 || loading}
          onClick={() => handlePageChange(currentPage - 1)}
          title="Trang trước"
        >
          <FaChevronLeft className="icon" />
          <span>Trước</span>
        </button>

        <div className="page-indicator">
          <span>{currentPage}</span> / {totalPages}
        </div>

        <button
          type="button"
          className="btn-page-nav next"
          disabled={currentPage >= totalPages || loading}
          onClick={() => handlePageChange(currentPage + 1)}
          title="Trang sau"
        >
          <span>Sau</span>
          <FaChevronRight className="icon" />
        </button>
      </div>
    </div>
  );
}
