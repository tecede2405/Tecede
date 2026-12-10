import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode } from "swiper/modules";
import "swiper/css";
import "swiper/css/free-mode";
import ComicCard from "../../component/MangaCard/index";
import SearchComic from "../../component/SearchComic/index";
import {
  FaFire,
  FaClock,
  FaStar,
  FaBookOpen,
  FaChevronLeft,
  FaChevronRight,
  FaImage,
  FaFeatherAlt,
  FaSyncAlt,
  FaCompass,
  FaHistory,
  FaTrashAlt,
  FaPlayCircle,
  FaTimes,
  FaEye,
  FaArrowRight,
  FaCrown,
} from "react-icons/fa";
import { fetchStories, fetchGenres, getCoverUrl } from "../../utils/truyenApi";
import { getPageCache, setPageCache } from "../../utils/pageCache";
import "./style.scss";

// Hàm hiển thị thời gian tương đối
const formatTimeAgo = (timestamp) => {
  if (!timestamp) return "";
  const diffMs = Date.now() - Number(timestamp);
  if (diffMs < 0) return "Vừa xong";
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return "Vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} tháng trước`;
  return `${Math.floor(diffMonth / 12)} năm trước`;
};

const formatCompactNumber = (num) => {
  if (!num) return "0";
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
  return String(num);
};

export default function Manga() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Đọc các bộ lọc trực tiếp từ URL query parameters
  const selectedType = searchParams.get("type") || ""; // "" | "manga" | "novel" | "history"
  const selectedSort = searchParams.get("sort") || "updated_desc";
  const selectedStatus = searchParams.get("status") || "";
  const selectedGenre = searchParams.get("genre") || "";
  const currentPage = parseInt(searchParams.get("page") || "1", 10) || 1;

  // Cập nhật bộ lọc lên URL query params
  const updateFilters = useCallback(
    (newParams) => {
      const current = Object.fromEntries(searchParams.entries());
      const next = { ...current, ...newParams };

      Object.keys(next).forEach((key) => {
        if (
          !next[key] ||
          (key === "sort" && next[key] === "updated_desc") ||
          (key === "page" && Number(next[key]) === 1)
        ) {
          delete next[key];
        }
      });

      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  // Lịch sử đọc truyện từ localStorage
  const [readingHistory, setReadingHistory] = useState([]);

  const genresCacheKey = "manga:genres";
  const trendingCacheKey = `manga:trending:${selectedType}`;
  const listCacheKey = `manga:list:${selectedType}:${selectedSort}:${selectedStatus}:${selectedGenre}:p${currentPage}`;

  const initialGenres = getPageCache(genresCacheKey);
  const initialTrending = selectedType !== "history" ? getPageCache(trendingCacheKey) : null;
  const initialList = selectedType !== "history" ? getPageCache(listCacheKey) : null;

  // Dữ liệu (khởi tạo đồng bộ từ cache để bấm Back không bị nháy skeleton)
  const [trendingStories, setTrendingStories] = useState(() => initialTrending || []);
  const [stories, setStories] = useState(() => initialList?.data || []);
  const [genresList, setGenresList] = useState(() => initialGenres || []);
  const [meta, setMeta] = useState(
    () => initialList?.meta || { page: 1, perPage: 24, total: 0, totalPages: 1 }
  );
  const [loading, setLoading] = useState(() => selectedType !== "history" && !initialList);
  const [trendingLoading, setTrendingLoading] = useState(
    () => selectedType !== "history" && !initialTrending
  );

  const listRef = useRef(null);
  const homeHistorySwiperRef = useRef(null);
  const trendingSwiperRef = useRef(null);

  // Lưu URL danh sách truyện hiện tại để khi ở chi tiết quay lại đúng vị trí
  useEffect(() => {
    try {
      const currentUrl = window.location.pathname + window.location.search;
      sessionStorage.setItem("lastMangaListUrl", currentUrl);
    } catch (e) {}
  }, [searchParams]);

  // Tải danh sách thể loại sạch (có cache 30 phút)
  useEffect(() => {
    const cachedGenres = getPageCache(genresCacheKey);
    if (cachedGenres) {
      setGenresList(cachedGenres);
      return;
    }
    fetchGenres().then((data) => {
      const list = data || [];
      if (list.length > 0) setPageCache(genresCacheKey, list, 30 * 60 * 1000);
      setGenresList(list);
    });
  }, []);

  // Tải lịch sử đọc từ localStorage
  const loadHistory = useCallback(() => {
    try {
      const data = JSON.parse(localStorage.getItem("readingHistory")) || [];
      if (Array.isArray(data)) {
        setReadingHistory(data);
      }
    } catch (e) {
      console.warn("Lỗi đọc readingHistory:", e);
      setReadingHistory([]);
    }
  }, []);

  useEffect(() => {
    loadHistory();
    const handleStorage = (e) => {
      if (e.key === "readingHistory") loadHistory();
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [loadHistory]);

  const handleRemoveHistoryItem = (e, slug) => {
    e.stopPropagation();
    try {
      const updated = readingHistory.filter((item) => item.slug !== slug);
      localStorage.setItem("readingHistory", JSON.stringify(updated));
      setReadingHistory(updated);
    } catch (err) {
      console.warn("Lỗi xoá mục lịch sử:", err);
    }
  };

  const handleClearHistory = () => {
    if (window.confirm("Bạn có chắc chắn muốn xoá toàn bộ lịch sử đọc truyện không?")) {
      try {
        localStorage.removeItem("readingHistory");
        setReadingHistory([]);
      } catch (err) {
        console.warn("Lỗi xoá lịch sử:", err);
      }
    }
  };

  // Tải top truyện thịnh hành theo selectedType (có LRU cache)
  useEffect(() => {
    if (selectedType === "history") return;
    const cachedTrending = getPageCache(trendingCacheKey);
    if (cachedTrending) {
      setTrendingStories(cachedTrending);
      setTrendingLoading(false);
      return;
    }
    let active = true;
    setTrendingLoading(true);
    fetchStories({
      type: selectedType,
      sort: "views_desc",
      perPage: 12,
      page: 1,
    })
      .then((res) => {
        if (!active) return;
        const list = res?.data || [];
        if (list.length > 0) setPageCache(trendingCacheKey, list);
        setTrendingStories(list);
      })
      .finally(() => {
        if (active) setTrendingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedType, trendingCacheKey]);

  // Tải danh sách truyện theo bộ lọc và phân trang (có LRU cache)
  const loadStories = useCallback(() => {
    if (selectedType === "history") return;
    const cachedList = getPageCache(listCacheKey);
    if (cachedList) {
      setStories(cachedList.data || []);
      if (cachedList.meta) setMeta(cachedList.meta);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchStories({
      type: selectedType,
      sort: selectedSort,
      filter: selectedStatus,
      genres: selectedGenre,
      page: currentPage,
      perPage: 24,
    })
      .then((res) => {
        const list = res?.data || [];
        const nextMeta = res?.meta || { page: currentPage, perPage: 24, total: list.length, totalPages: 1 };
        if (list.length > 0) {
          setPageCache(listCacheKey, { data: list, meta: nextMeta });
        }
        setStories(list);
        if (res?.meta) setMeta(res.meta);
      })
      .finally(() => setLoading(false));
  }, [selectedType, selectedSort, selectedStatus, selectedGenre, currentPage, listCacheKey]);

  useEffect(() => {
    loadStories();
  }, [loadStories]);

  // Chuyển trang
  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > meta.totalPages || newPage === currentPage) return;
    updateFilters({ page: newPage });
    if (listRef.current) {
      listRef.current.scrollIntoView({ behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleTypeChange = (type) => updateFilters({ type, page: 1 });
  const handleSortChange = (sort) => updateFilters({ sort, page: 1 });
  const handleStatusChange = (status) => updateFilters({ status, page: 1 });
  const handleGenreChange = (genre) => updateFilters({ genre, page: 1 });
  const handleResetFilters = () => setSearchParams({});

  const hasActiveDiscoverFilters = Boolean(
    selectedGenre || selectedStatus || selectedSort !== "updated_desc"
  );

  // Truyện spotlight #1 cho Hero
  const spotlightStory = trendingStories[0] || null;
  const spotlightCover = spotlightStory
    ? getCoverUrl(spotlightStory.cover || spotlightStory.thumb_url)
    : "";
  const spotlightChap =
    Array.isArray(spotlightStory?.chapters) && spotlightStory.chapters.length > 0
      ? spotlightStory.chapters[0]?.numberText ||
        (spotlightStory.chapters[0]?.num !== undefined
          ? `Chương ${spotlightStory.chapters[0].num}`
          : null)
      : spotlightStory?.chaptersLatest?.[0]?.chapter_name
      ? `Chương ${spotlightStory.chaptersLatest[0].chapter_name}`
      : null;

  // Render thẻ truyện trong lịch sử đọc
  const renderHistoryCard = (item, idx) => {
    const targetUrl =
      item.chapterSlug || item.chapterId
        ? `/truyen/doc/${item.slug}/${item.chapterSlug || item.chapterId}`
        : `/truyen/chi-tiet/${item.slug}`;

    return (
      <div
        key={item.slug || idx}
        className="manga-card manga-card--history"
        onClick={() => navigate(targetUrl)}
        title={`${item.comicName} - ${item.chapterText || "Đang đọc"}`}
      >
        <div className="manga-card__thumb">
          <img
            src={getCoverUrl(item.thumb)}
            alt={item.comicName}
            loading="lazy"
            decoding="async"
            draggable="false"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src =
                "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=60";
            }}
          />
          <div className="manga-card__vignette" />
          <div className="manga-card__overlay">
            <span className="read-pill">
              <FaPlayCircle className="read-icon" />
              <span>Đọc tiếp</span>
            </span>
          </div>

          <button
            type="button"
            className="manga-card__delete-btn"
            title="Xoá khỏi lịch sử"
            onClick={(e) => handleRemoveHistoryItem(e, item.slug)}
          >
            <FaTimes />
          </button>

          <span className="manga-badge manga-badge--chapter">
            {item.chapterText || (item.chapter ? `Ch. ${item.chapter}` : "Đang đọc")}
          </span>
        </div>

        <div className="manga-card__info">
          <h4 className="manga-title">{item.comicName}</h4>
          <div className="manga-meta">
            <span className="manga-history-time">
              <FaClock />
              {formatTimeAgo(item.time)}
            </span>
            <span className="manga-history-action">Tiếp &rarr;</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="manga-home">
      {/* HERO BANNER */}
      <section className="manga-hero">
        {spotlightCover && (
          <div
            className="manga-hero__backdrop"
            style={{ backgroundImage: `url(${spotlightCover})` }}
            aria-hidden="true"
          />
        )}
        <div className="manga-hero__inner">
          <div className="manga-hero__left">
            <div className="manga-hero__badge">
              <span className="dot" />
              <span>Kho Truyện Tranh &amp; Tiểu Thuyết</span>
            </div>

            <h1 className="manga-hero__title">Thế Giới Truyện Tecede</h1>
            <p className="manga-hero__desc">
              Đọc truyện tranh sắc nét và tiểu thuyết hỗ trợ giọng đọc AI mượt mà, cập nhật chương mới liên tục mỗi ngày.
            </p>

            <div className="manga-hero__search-wrap">
              <SearchComic />
            </div>

            {/* Thanh chuyển định dạng thống nhất (không lặp lại bên dưới) */}
            <div className="manga-type-pills" role="tablist" aria-label="Chọn định dạng truyện">
              <button
                type="button"
                role="tab"
                aria-selected={selectedType === ""}
                className={`type-pill ${selectedType === "" ? "active" : ""}`}
                onClick={() => handleTypeChange("")}
              >
                <FaBookOpen className="type-pill__icon" />
                <span>Tất cả</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedType === "manga"}
                className={`type-pill manga ${selectedType === "manga" ? "active" : ""}`}
                onClick={() => handleTypeChange("manga")}
              >
                <FaImage className="type-pill__icon" />
                <span>Truyện tranh</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedType === "novel"}
                className={`type-pill novel ${selectedType === "novel" ? "active" : ""}`}
                onClick={() => handleTypeChange("novel")}
              >
                <FaFeatherAlt className="type-pill__icon" />
                <span>Truyện chữ</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedType === "history"}
                className={`type-pill history ${selectedType === "history" ? "active" : ""}`}
                onClick={() => handleTypeChange("history")}
              >
                <FaHistory className="type-pill__icon" />
                <span>Lịch sử</span>
                {readingHistory.length > 0 && (
                  <span className="type-pill__badge">{readingHistory.length}</span>
                )}
              </button>
            </div>
          </div>

          {/* SPOTLIGHT #1 TRÊN PC */}
          {spotlightStory && selectedType !== "history" && (
            <div
              className="manga-hero__spotlight"
              onClick={() => navigate(`/truyen/chi-tiet/${spotlightStory.slug}`)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  navigate(`/truyen/chi-tiet/${spotlightStory.slug}`);
                }
              }}
            >
              <div className="spotlight-cover">
                <img
                  src={spotlightCover}
                  alt={spotlightStory.title || spotlightStory.name}
                  decoding="async"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src =
                      "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=60";
                  }}
                />
                <span className="spotlight-rank-tag">
                  <FaCrown /> Top #1
                </span>
              </div>
              <div className="spotlight-info">
                <span className="spotlight-kicker">Đề cử nổi bật</span>
                <h2 className="spotlight-title">
                  {spotlightStory.title || spotlightStory.name}
                </h2>
                <div className="spotlight-meta">
                  {spotlightChap && <span className="spotlight-pill">{spotlightChap}</span>}
                  {spotlightStory.views > 0 && (
                    <span className="spotlight-stat">
                      <FaEye /> {formatCompactNumber(spotlightStory.views)}
                    </span>
                  )}
                  {spotlightStory.rating > 0 && (
                    <span className="spotlight-stat spotlight-stat--star">
                      <FaStar /> {Number(spotlightStory.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <span className="spotlight-cta">
                  Đọc ngay <FaArrowRight />
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="manga-sections">
        {selectedType === "history" ? (
          /* TAB LỊCH SỬ ĐỌC TRUYỆN DẠNG LƯỚI ĐẦY ĐỦ */
          <section className="manga-block manga-block--history-tab">
            <div className="manga-section-head">
              <div className="section-head-left">
                <span className="section-accent-bar section-accent-bar--amber" />
                <div>
                  <h2 className="manga-block__title">
                    <span>Lịch Sử Đọc Truyện</span>
                    {readingHistory.length > 0 && (
                      <span className="manga-count-badge">{readingHistory.length} bộ</span>
                    )}
                  </h2>
                  <p className="manga-block__sub">
                    Toàn bộ truyện bạn đã mở đọc gần đây được lưu tự động trên thiết bị này
                  </p>
                </div>
              </div>

              {readingHistory.length > 0 && (
                <button
                  type="button"
                  className="btn-clear-history"
                  onClick={handleClearHistory}
                  title="Xoá toàn bộ lịch sử"
                >
                  <FaTrashAlt /> Xoá tất cả
                </button>
              )}
            </div>

            {readingHistory.length > 0 ? (
              <div className="comicList">
                {readingHistory.map((item, idx) => renderHistoryCard(item, idx))}
              </div>
            ) : (
              <div className="manga-empty-state">
                <FaHistory className="empty-icon" />
                <h4>Chưa có lịch sử đọc truyện</h4>
                <p>
                  Bạn chưa mở đọc bộ truyện nào. Hãy chọn một bộ truyện tranh hoặc tiểu thuyết để bắt đầu nhé!
                </p>
                <button
                  type="button"
                  className="btn-empty-reset"
                  onClick={() => handleTypeChange("")}
                >
                  Khám phá truyện ngay
                </button>
              </div>
            )}
          </section>
        ) : (
          <>
            {/* SECTION 1: TIẾP TỤC ĐỌC (LỊCH SỬ GẦN ĐÂY) */}
            {currentPage === 1 && !selectedGenre && readingHistory.length > 0 && (
              <section className="manga-block manga-block--history">
                <div className="manga-section-head">
                  <div className="section-head-left">
                    <span className="section-accent-bar section-accent-bar--emerald" />
                    <div>
                      <h2 className="manga-block__title">
                        <span>Tiếp Tục Đọc</span>
                        <span className="manga-count-badge">{readingHistory.length}</span>
                      </h2>
                      <p className="manga-block__sub">
                        Quay lại đúng chương đang đọc dở chỉ với một chạm
                      </p>
                    </div>
                  </div>

                  {readingHistory.length > 6 && (
                    <button
                      type="button"
                      className="btn-view-all-link"
                      onClick={() => handleTypeChange("history")}
                    >
                      Tất cả ({readingHistory.length}) <FaChevronRight />
                    </button>
                  )}
                </div>

                <div className="manga-swiper-shell">
                  <button
                    type="button"
                    className="swiper-nav-btn swiper-nav-btn--prev"
                    onClick={() => homeHistorySwiperRef.current?.slidePrev()}
                    aria-label="Cuộn sang trái"
                  >
                    <FaChevronLeft />
                  </button>

                  <Swiper
                    onSwiper={(swiper) => {
                      homeHistorySwiperRef.current = swiper;
                    }}
                    modules={[FreeMode]}
                    freeMode={true}
                    slidesPerView="auto"
                    spaceBetween={12}
                    grabCursor={true}
                    className="manga-row-swiper"
                  >
                    {readingHistory.slice(0, 10).map((item, idx) => (
                      <SwiperSlide key={item.slug || idx}>
                        {renderHistoryCard(item, idx)}
                      </SwiperSlide>
                    ))}
                  </Swiper>

                  <button
                    type="button"
                    className="swiper-nav-btn swiper-nav-btn--next"
                    onClick={() => homeHistorySwiperRef.current?.slideNext()}
                    aria-label="Cuộn sang phải"
                  >
                    <FaChevronRight />
                  </button>
                </div>
              </section>
            )}

            {/* SECTION 2: BẢNG XẾP HẠNG THỊNH HÀNH (CAROUSEL TOP #1 -> #12) */}
            {currentPage === 1 && !selectedGenre && (
              <section className="manga-block manga-block--trending">
                <div className="manga-section-head">
                  <div className="section-head-left">
                    <span className="section-accent-bar section-accent-bar--amber" />
                    <div>
                      <h2 className="manga-block__title">
                        <FaFire className="title-fire-icon" />
                        <span>
                          {selectedType === "manga"
                            ? "Bảng Xếp Hạng Truyện Tranh"
                            : selectedType === "novel"
                            ? "Bảng Xếp Hạng Truyện Chữ"
                            : "Bảng Xếp Hạng Thịnh Hành"}
                        </span>
                      </h2>
                      <p className="manga-block__sub">
                        Top 12 tác phẩm có lượt đọc nổi bật nhất tuần này
                      </p>
                    </div>
                  </div>
                </div>

                {trendingLoading ? (
                  <div className="manga-swiper-skeleton">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div key={idx} className="manga-card skeleton">
                        <div className="skeleton-box manga-card__thumb" />
                        <div className="manga-card__info">
                          <div className="skeleton-line title" />
                          <div className="skeleton-line small" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : trendingStories.length > 0 ? (
                  <div className="manga-swiper-shell">
                    <button
                      type="button"
                      className="swiper-nav-btn swiper-nav-btn--prev"
                      onClick={() => trendingSwiperRef.current?.slidePrev()}
                      aria-label="Cuộn sang trái"
                    >
                      <FaChevronLeft />
                    </button>

                    <Swiper
                      onSwiper={(swiper) => {
                        trendingSwiperRef.current = swiper;
                      }}
                      modules={[FreeMode]}
                      freeMode={true}
                      slidesPerView="auto"
                      spaceBetween={14}
                      grabCursor={true}
                      className="manga-row-swiper manga-row-swiper--trending"
                    >
                      {trendingStories.slice(0, 12).map((item, idx) => (
                        <SwiperSlide key={item.id || item.slug || idx}>
                          <ComicCard comic={item} rank={idx + 1} />
                        </SwiperSlide>
                      ))}
                    </Swiper>

                    <button
                      type="button"
                      className="swiper-nav-btn swiper-nav-btn--next"
                      onClick={() => trendingSwiperRef.current?.slideNext()}
                      aria-label="Cuộn sang phải"
                    >
                      <FaChevronRight />
                    </button>
                  </div>
                ) : null}
              </section>
            )}

            {/* SECTION 3: KHÁM PHÁ + THANH BỘ LỌC TÍCH HỢP GỌN GÀNG */}
            <section className="manga-block manga-block--discover" ref={listRef}>
              <div className="manga-section-head">
                <div className="section-head-left">
                  <span className="section-accent-bar section-accent-bar--sky" />
                  <div>
                    <h2 className="manga-block__title">
                      <FaCompass className="title-compass-icon" />
                      <span>
                        {selectedType === "manga"
                          ? "Khám Phá Truyện Tranh"
                          : selectedType === "novel"
                          ? "Khám Phá Truyện Chữ"
                          : "Khám Phá Kho Truyện"}
                      </span>
                      {meta.total > 0 && (
                        <span className="manga-count-badge">
                          {meta.total.toLocaleString()} bộ
                        </span>
                      )}
                    </h2>
                  </div>
                </div>

                {hasActiveDiscoverFilters && (
                  <button
                    type="button"
                    className="btn-reset-filters"
                    onClick={handleResetFilters}
                    title="Đặt lại tất cả bộ lọc"
                  >
                    <FaSyncAlt /> Đặt lại
                  </button>
                )}
              </div>

              {/* THANH LỌC 1 HÀNG DUY NHẤT: SẮP XẾP + TRẠNG THÁI + THỂ LOẠI */}
              <div className="manga-filter-bar">
                <div className="filter-pills" role="group" aria-label="Sắp xếp truyện">
                  <button
                    type="button"
                    className={`filter-btn ${selectedSort === "updated_desc" ? "active" : ""}`}
                    onClick={() => handleSortChange("updated_desc")}
                  >
                    <FaClock /> Mới cập nhật
                  </button>
                  <button
                    type="button"
                    className={`filter-btn ${selectedSort === "views_desc" ? "active" : ""}`}
                    onClick={() => handleSortChange("views_desc")}
                  >
                    <FaFire /> Đọc nhiều
                  </button>
                  <button
                    type="button"
                    className={`filter-btn ${selectedSort === "rating_desc" ? "active" : ""}`}
                    onClick={() => handleSortChange("rating_desc")}
                  >
                    <FaStar /> Đánh giá cao
                  </button>
                  <button
                    type="button"
                    className={`filter-btn ${selectedSort === "chapter_desc" ? "active" : ""}`}
                    onClick={() => handleSortChange("chapter_desc")}
                  >
                    <FaBookOpen /> Nhiều chương
                  </button>
                </div>

                <div className="filter-selects">
                  <select
                    value={selectedStatus}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="filter-select"
                    aria-label="Lọc theo trạng thái"
                  >
                    <option value="">Trạng thái: Tất cả</option>
                    <option value="ongoing">Đang phát hành</option>
                    <option value="completed">Đã hoàn thành</option>
                  </select>

                  {genresList.length > 0 && (
                    <select
                      value={selectedGenre}
                      onChange={(e) => handleGenreChange(e.target.value)}
                      className="filter-select"
                      aria-label="Lọc theo thể loại"
                    >
                      <option value="">Thể loại: Tất cả</option>
                      {genresList.map((g) => (
                        <option key={g.slug} value={g.slug}>
                          {g.name} {g.count ? `(${g.count})` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* GRID DANH SÁCH TRUYỆN */}
              {loading ? (
                <div className="comicList">
                  {Array.from({ length: 18 }).map((_, idx) => (
                    <div key={idx} className="manga-card skeleton">
                      <div className="skeleton-box manga-card__thumb" />
                      <div className="manga-card__info">
                        <div className="skeleton-line title" />
                        <div className="skeleton-line small" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : stories.length > 0 ? (
                <div className="comicList">
                  {stories.map((item) => (
                    <ComicCard key={item.id || item.slug} comic={item} />
                  ))}
                </div>
              ) : (
                <div className="manga-empty-state">
                  <FaBookOpen className="empty-icon" />
                  <h4>Không tìm thấy bộ truyện nào</h4>
                  <p>Hãy thử thay đổi bộ lọc hoặc tìm kiếm với từ khóa khác nhé.</p>
                  <button
                    type="button"
                    className="btn-empty-reset"
                    onClick={handleResetFilters}
                  >
                    Xem tất cả truyện
                  </button>
                </div>
              )}

              {/* PHÂN TRANG */}
              {meta.totalPages > 1 && (
                <div className="manga-pagination">
                  <button
                    type="button"
                    className="page-btn prev"
                    disabled={currentPage <= 1}
                    onClick={() => handlePageChange(currentPage - 1)}
                    title="Trang trước"
                  >
                    <FaChevronLeft />
                  </button>

                  <div className="page-numbers">
                    {currentPage > 3 && (
                      <>
                        <button
                          type="button"
                          className="page-btn"
                          onClick={() => handlePageChange(1)}
                        >
                          1
                        </button>
                        {currentPage > 4 && <span className="page-dots">...</span>}
                      </>
                    )}

                    {Array.from({ length: 5 }, (_, i) => currentPage - 2 + i)
                      .filter((p) => p >= 1 && p <= meta.totalPages)
                      .map((p) => (
                        <button
                          type="button"
                          key={p}
                          className={`page-btn ${p === currentPage ? "active" : ""}`}
                          onClick={() => handlePageChange(p)}
                        >
                          {p}
                        </button>
                      ))}

                    {currentPage < meta.totalPages - 2 && (
                      <>
                        {currentPage < meta.totalPages - 3 && (
                          <span className="page-dots">...</span>
                        )}
                        <button
                          type="button"
                          className="page-btn"
                          onClick={() => handlePageChange(meta.totalPages)}
                        >
                          {meta.totalPages}
                        </button>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    className="page-btn next"
                    disabled={currentPage >= meta.totalPages}
                    onClick={() => handlePageChange(currentPage + 1)}
                    title="Trang sau"
                  >
                    <FaChevronRight />
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
