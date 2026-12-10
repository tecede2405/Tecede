import { useEffect, useState, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { CiSearch } from "react-icons/ci";
import { GoChevronLeft } from "react-icons/go";
import { FaClosedCaptioning, FaLayerGroup } from "react-icons/fa";
import { formatLangBadge } from "../../utils/formatLang";
import { getPageCache, setPageCache } from "../../utils/pageCache";
import "./style.scss";

// Map một số slug cũ của KKPhim sang slug tương ứng của Nguồn C
const NGUONC_GENRE_SLUG_MAP = {
  "hai-huoc": "phim-hai",
  "khoa-hoc": "khoa-hoc-vien-tuong",
  "vien-tuong": "khoa-hoc-vien-tuong",
  "am-nhac": "phim-nhac",
  "than-thoai": "gia-tuong",
};

const NC_PAGES_PER_UI_PAGE = 2; // 2 trang Nguồn C (2 x 10 = 20 phim/trang)

export default function FilmListBySlug() {
  const { slug, page: pageParam } = useParams();
  const navigate = useNavigate();
  const page = Math.max(1, parseInt(pageParam, 10) || 1);
  const resolvedSlug = NGUONC_GENRE_SLUG_MAP[slug] || slug;
  const cacheKey = `genre:${resolvedSlug}:p${page}`;
  const initialCached = getPageCache(cacheKey);

  const [pageInput, setPageInput] = useState(page);
  const [results, setResults] = useState(() => initialCached?.results || []);
  const [categoryName, setCategoryName] = useState(() => initialCached?.categoryName || "");
  const [loading, setLoading] = useState(() => !initialCached);
  const [search, setSearch] = useState("");
  const setPage = (newPage) => {
    if (newPage < 1 || newPage === page) return;
    navigate(`/the-loai/${slug}/${newPage}`);
  };
  const [totalPages, setTotalPages] = useState(() => initialCached?.totalPages || 1);
  const [totalItems, setTotalItems] = useState(() => initialCached?.totalItems || 0);

  const [hoverFilm, setHoverFilm] = useState(null);
  const [enablePreview, setEnablePreview] = useState(window.innerWidth >= 775);

  const inputRef = useRef(null);
  const previewRef = useRef(null);
  const hoverTimerRef = useRef(null);

  const ncApiUrl = (
    process.env.REACT_APP_FILM_API_URL_3 || "https://phim.nguonc.com"
  ).replace(/\/+$/, "");

  const fallbackTitle = (slug || "").replace(/-/g, " ");
  const title = categoryName || fallbackTitle;

  const handleBack = () => {
    navigate(-1);
  };

  /* ================= FETCH DATA (NGUỒN C + LRU CACHE) ================= */
  useEffect(() => {
    const cached = getPageCache(cacheKey);
    if (cached) {
      setResults(cached.results);
      setCategoryName(cached.categoryName);
      setTotalPages(cached.totalPages);
      setTotalItems(cached.totalItems);
      setLoading(false);
      return;
    }

    let isMounted = true;

    async function fetchData() {
      try {
        setLoading(true);

        const ncPageStart = (page - 1) * NC_PAGES_PER_UI_PAGE + 1;
        const firstUrl = `${ncApiUrl}/api/films/the-loai/${resolvedSlug}?page=${ncPageStart}`;
        const firstRes = await fetch(firstUrl);
        if (!firstRes.ok) throw new Error(`HTTP ${firstRes.status}`);
        const firstData = await firstRes.json();

        if (!isMounted) return;

        const firstItems = Array.isArray(firstData?.items) ? firstData.items : [];
        const paginate = firstData?.paginate || {};
        const ncTotalPages = Math.max(1, Number(paginate.total_page) || 1);
        const totalCount = Number(paginate.total_items) || firstItems.length;
        const catTitle = firstData?.cat?.name || firstData?.cat?.title || "";
        const calcTotalPages = Math.max(1, Math.ceil(ncTotalPages / NC_PAGES_PER_UI_PAGE));

        setCategoryName(catTitle);
        setTotalItems(totalCount);
        setTotalPages(calcTotalPages);

        let combinedItems = [...firstItems];

        // Lấy thêm trang kế tiếp của Nguồn C để hiển thị 20 phim/trang cân đối
        const ncPageSecond = ncPageStart + 1;
        if (firstItems.length > 0 && ncPageSecond <= ncTotalPages) {
          try {
            const secondRes = await fetch(
              `${ncApiUrl}/api/films/the-loai/${resolvedSlug}?page=${ncPageSecond}`
            );
            if (secondRes.ok) {
              const secondData = await secondRes.json();
              const secondItems = Array.isArray(secondData?.items)
                ? secondData.items
                : [];
              combinedItems = [...combinedItems, ...secondItems];
            }
          } catch {}
        }

        if (!isMounted) return;

        // Chuẩn hóa dữ liệu Nguồn C (thumb_url là poster đứng, poster_url là ảnh ngang)
        const seen = new Set();
        const mappedItems = [];
        for (const item of combinedItems) {
          if (!item || !item.slug || seen.has(item.slug)) continue;
          seen.add(item.slug);

          const verticalPoster =
            item.thumb_url_webp ||
            item.thumb_url ||
            item.poster_url_webp ||
            item.poster_url ||
            "";
          const horizontalBackdrop =
            item.poster_url_webp ||
            item.poster_url ||
            item.thumb_url_webp ||
            item.thumb_url ||
            "";

          mappedItems.push({
            ...item,
            sourceName: "NC",
            origin_name: item.original_name || item.origin_name || "",
            episode_current: item.current_episode || item.episode_current || "",
            episode_total: item.total_episodes ?? item.episode_total ?? "",
            lang: item.language || item.lang || "",
            card_poster: verticalPoster,
            preview_backdrop: horizontalBackdrop,
          });
        }

        setPageCache(cacheKey, {
          results: mappedItems,
          categoryName: catTitle,
          totalPages: calcTotalPages,
          totalItems: totalCount,
        });
        setResults(mappedItems);
      } catch (err) {
        console.error("Fetch genre error (Nguồn C):", err);
        if (isMounted) {
          setResults([]);
          setTotalItems(0);
          setTotalPages(1);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchData();

    return () => {
      isMounted = false;
    };
  }, [resolvedSlug, page, ncApiUrl, cacheKey]);

  /* ================= PREVIEW LOGIC ================= */
  useEffect(() => {
    if (!hoverFilm) return;

    function handleClickOutside(e) {
      if (previewRef.current && !previewRef.current.contains(e.target)) {
        setHoverFilm(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [hoverFilm]);

  useEffect(() => {
    const handleResize = () => {
      const enabled = window.innerWidth >= 775;
      setEnablePreview(enabled);
      if (!enabled && hoverFilm) {
        setHoverFilm(null);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [hoverFilm]);

  const handleMouseEnter = (film) => {
    if (!enablePreview) return;
    hoverTimerRef.current = setTimeout(() => {
      setHoverFilm(film);
    }, 5000);
  };

  const handleMouseLeave = () => {
    if (!enablePreview) return;
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (hoverFilm && hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, [hoverFilm]);

  /* ================= UTILS ================= */
  const getPoster = (url) => {
    if (!url || typeof url !== "string") return "";
    const cleanUrl = url.trim();
    if (!cleanUrl) return "";
    if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://")) {
      return cleanUrl;
    }
    if (cleanUrl.startsWith("//")) return `https:${cleanUrl}`;
    return `${ncApiUrl}/${cleanUrl.startsWith("/") ? cleanUrl.slice(1) : cleanUrl}`;
  };

  const formatEpisodeBadge = (film) => {
    const current = String(film.episode_current || "").trim();
    const total = film.episode_total;
    if (Number(total) === 1 && !current) return "Full";
    if (!current) return "N/A";
    const lower = current.toLowerCase();
    if (
      lower.includes("full") ||
      lower.includes("hoàn tất") ||
      current.includes("/")
    ) {
      return current;
    }
    if (total && Number(total) > 1) {
      return `${current}/${total}`;
    }
    return current;
  };

  const handleSearch = () => {
    if (!search.trim()) return;
    const searchSlug = search.trim().toLowerCase().replace(/\s+/g, "-");
    navigate(`/search/${searchSlug}`);
    setSearch("");
  };

  /* ================= PAGINATION ================= */
  useEffect(() => {
    setPageInput(page);
  }, [page]);

  const handlePageSubmit = () => {
    if (!pageInput) return;
    let newPage = Number(pageInput);
    if (isNaN(newPage)) return;
    if (newPage < 1) newPage = 1;
    if (newPage > totalPages) newPage = totalPages;
    setPage(newPage);
  };

  const renderPagination = () => {
    if (totalPages <= 1) return null;
    const pages = [];
    const start = Math.max(1, page - 2);
    const end = Math.min(totalPages, page + 2);

    for (let i = start; i <= end; i++) {
      pages.push(
        <button
          key={i}
          className={`page-btn ${page === i ? "active" : ""}`}
          onClick={() => setPage(i)}
        >
          {i}
        </button>
      );
    }

    return (
      <div className="pagination">
        <button disabled={page === 1} onClick={() => setPage(page - 1)}>
          ‹
        </button>
        {start > 1 && (
          <>
            <button
              className={`page-btn ${page === 1 ? "active" : ""}`}
              onClick={() => setPage(1)}
            >
              1
            </button>
            {start > 2 && <span>...</span>}
          </>
        )}
        {pages}
        {end < totalPages && (
          <>
            {end < totalPages - 1 && <span>...</span>}
            <button
              className={`page-btn ${page === totalPages ? "active" : ""}`}
              onClick={() => setPage(totalPages)}
            >
              {totalPages}
            </button>
          </>
        )}
        <button
          disabled={page === totalPages}
          onClick={() => setPage(page + 1)}
        >
          ›
        </button>
        <div className="page-input-wrapper">
          <input
            type="number"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={handlePageSubmit}
            onKeyDown={(e) => e.key === "Enter" && handlePageSubmit()}
            min={1}
            max={totalPages}
          />
          <span>/ {totalPages}</span>
          <button onClick={handlePageSubmit}>Chuyển trang</button>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="container py-4">
        <h4 className="result-title fst-italic">
          Đang tải thể loại: {title}...
        </h4>
      </div>
    );
  }

  return (
    <div className="film-container">
      {/* SEARCH */}
      <div className="input-search-film">
        <input
          ref={inputRef}
          type="text"
          className="input-film fst-italic"
          placeholder="Tìm phim khác..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
        />
        <CiSearch className="search-film-icon" onClick={handleSearch} />
      </div>

      <h3 className="result-title fst-italic">
        <GoChevronLeft
          onClick={handleBack}
          style={{
            cursor: "pointer",
            border: "1px solid #ddd",
            borderRadius: "50%",
          }}
        />
        <i className="ms-2">
          Thể loại: {title} {totalItems > 0 ? `(${totalItems} phim)` : ""}
        </i>
      </h3>

      {/* GRID */}
      <div className={`filter-film-grid ${hoverFilm ? "disable-hover" : ""}`}>
        {results.length === 0 ? (
          <p>Không tìm thấy phim nào trong thể loại này.</p>
        ) : (
          results.map((film) => (
            <Link
              to={`/chi-tiet/${film.slug}`}
              state={{ sourceName: "NC" }}
              key={film.slug}
              className="filter-film-card"
              onMouseEnter={
                enablePreview ? () => handleMouseEnter(film) : undefined
              }
              onMouseLeave={enablePreview ? handleMouseLeave : undefined}
            >
              <div className="filter-poster-wrapper">
                <img
                  src={getPoster(film.card_poster)}
                  alt={film.name}
                  loading="lazy"
                  decoding="async"
                  className="filter-poster-img"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src =
                      "https://placehold.co/300x450/141824/ffffff?text=Tecede";
                  }}
                />

                {/* Episode badge */}
                <span className="filter-episode-badge">
                  <FaLayerGroup className="filter-episode-icon" />
                  <span>{formatEpisodeBadge(film)}</span>
                </span>

                {/* Quality badge */}
                {film.quality && (
                  <span className="filter-quality-badge">{film.quality}</span>
                )}

                {/* Lang badge */}
                {film.lang && (
                  <span
                    className={`filter-lang-badge ${
                      !film.quality ? "no-quality" : ""
                    }`}
                  >
                    <FaClosedCaptioning className="filter-lang-icon" />
                    <span>{formatLangBadge(film.lang)}</span>
                  </span>
                )}

                {/* Overlay info */}
                <div className="filter-poster-overlay">
                  <h6 className="filter-film-name">{film.name}</h6>
                  <div className="filter-film-meta">
                    {film.year && (
                      <span className="filter-film-year">{film.year}</span>
                    )}
                    {film.origin_name && (
                      <span className="filter-film-origin">
                        {film.origin_name}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          ))
        )}
      </div>

      {renderPagination()}

      {/* PREVIEW */}
      {enablePreview && hoverFilm && (
        <div className="hover-preview-backdrop">
          <div
            className="hover-preview-card"
            onMouseLeave={() => {
              setHoverFilm(null);
            }}
            ref={previewRef}
            style={{
              backgroundImage: `url(${getPoster(
                hoverFilm.preview_backdrop || hoverFilm.card_poster
              )})`,
            }}
          >
            <div className="preview-info">
              {/* LEFT */}
              <div className="preview-left">
                <h5 className="preview-name">{hoverFilm.name}</h5>
                <div className="preview-origin">{hoverFilm.origin_name}</div>
                <div className="preview-meta">
                  <span className="preview-tag">
                    {hoverFilm.quality || "N/A"}
                  </span>
                  <span className="preview-tag">{hoverFilm.lang || "N/A"}</span>
                </div>
                <div className="preview-actions">
                  <Link
                    to={`/chi-tiet/${hoverFilm.slug}`}
                    state={{ sourceName: "NC" }}
                    className="btn-watch"
                  >
                    ▶ Xem ngay
                  </Link>
                  <Link
                    to={`/chi-tiet/${hoverFilm.slug}`}
                    state={{ sourceName: "NC" }}
                    className="btn-detail"
                  >
                    Chi tiết
                  </Link>
                </div>
              </div>

              {/* RIGHT */}
              <div className="preview-right">
                <div className="preview-box blue">
                  <b>Chất lượng:</b> {hoverFilm.quality || "N/A"}
                </div>
                <div className="preview-box yellow">
                  <b>Số tập:</b> {formatEpisodeBadge(hoverFilm)}
                </div>
                <div className="preview-box green">
                  <b>Thời lượng:</b> {hoverFilm.time || "N/A"}
                </div>
                <div className="preview-box blue">
                  <b>Ngôn ngữ:</b> {hoverFilm.lang || "N/A"}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
