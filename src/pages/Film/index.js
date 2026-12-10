import { useEffect, useState, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { CiSearch } from "react-icons/ci";
import Swal from "sweetalert2";
import { GoChevronLeft } from "react-icons/go";
import { FaClosedCaptioning, FaLayerGroup, FaServer } from "react-icons/fa";
import { formatLangBadge } from "../../utils/formatLang";
import { getPageCache, setPageCache } from "../../utils/pageCache";
import "./style.scss";

const BLOCKED_KEYWORDS = ["18", "18+", "phim sex", "sex", "sexy", "adult", "xxx", "erotic", "porn", "hentai"];
const HIDDEN_RESULT_KEYWORDS = [
  "kim binh mai",
  "nhuc bo doan",
  "lieu trai chi di",
  "phan kim lien",
  "man thanh thap dai khoc hinh",
];

const normalizeText = (text) => {
  if (!text || typeof text !== "string") return "";
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const isBlockedKeyword = (text) => {
  if (!text || typeof text !== "string") return false;
  return BLOCKED_KEYWORDS.some((k) => text.toLowerCase().includes(k));
};

const isHiddenFilmResult = (film) => {
  if (!film) return false;
  const fields = [film.name, film.original_name, film.slug];
  return fields.some((field) => {
    const normalized = normalizeText(field);
    return normalized && HIDDEN_RESULT_KEYWORDS.some((kw) => normalized.includes(kw));
  });
};

// Rút gọn nhãn ngôn ngữ thống nhất cho cả 4 nguồn (KK, OF, NC, VM)
const resolveLangLabel = (rawLang, fallbackName = "", langKey = null) => {
  const clean = typeof rawLang === "string" ? rawLang.trim() : "";
  if (clean) {
    const norm = normalizeText(clean);
    if (norm === "multisub" || norm === "multi sub" || norm === "sub") {
      return "VS";
    }
    return formatLangBadge(clean);
  }

  // Dự phòng từ lang_key của KKPhim (vd: ["vs", "lt"])
  if (Array.isArray(langKey) && langKey.length > 0) {
    const mapped = langKey
      .map((k) => String(k || "").trim().toUpperCase())
      .filter(Boolean);
    if (mapped.length > 0) return [...new Set(mapped)].join("+");
  }

  // Dự phòng dò trong tên phim (hay gặp ở nguồn VM: "... (Vietsub)", "... (Thuyết Minh)")
  if (typeof fallbackName === "string" && fallbackName) {
    const normName = normalizeText(fallbackName);
    const detected = [];
    if (normName.includes("vietsub") || normName.includes("viet sub")) detected.push("VS");
    if (normName.includes("thuyet minh")) detected.push("TM");
    if (normName.includes("long tieng")) detected.push("LT");
    if (normName.includes("engsub")) detected.push("EN");
    if (detected.length > 0) return detected.join("+");
  }

  return "VS";
};

// Tạo nhãn tập / thời lượng gọn gàng cho góc trên-phải (giống card mẫu: "106 phút", "Tập 11/12", "Full")
const resolveEpisodeLabel = ({ current, total, time, tmdbType, tmdbSeason }) => {
  const curStr = typeof current === "string" ? current.trim() : "";
  const timeStr = typeof time === "string" ? time.trim() : "";
  const isCleanMovieDuration =
    Boolean(timeStr) &&
    timeStr.toLowerCase() !== "n/a" &&
    !/\/\s*t[aậ]p/i.test(timeStr) &&
    /\d/.test(timeStr);

  // Tách số tổng tập từ cả số (12) lẫn chuỗi ("10 Tập" của nguồn OF)
  const totalNum =
    typeof total === "number"
      ? total
      : typeof total === "string"
      ? parseInt(total.replace(/[^\d]/g, ""), 10)
      : NaN;

  const curLower = curStr.toLowerCase();
  const isFullSingleMovie =
    curLower === "full" ||
    curLower === "hoàn tất" ||
    curLower === "hoàn tất (1/1)" ||
    totalNum === 1;

  // Phim lẻ: ưu tiên hiển thị thời lượng thật (vd: "106 phút", "94 phút") giống thiết kế mẫu
  if (isFullSingleMovie) {
    if (isCleanMovieDuration) return timeStr;
    if (curStr && /\d+\s*ph[uú]t/i.test(curStr)) return curStr;
    return "Full";
  }

  // Phim bộ / đang cập nhật tập
  if (curStr) {
    if (
      curStr.includes("/") ||
      curLower.includes("hoàn tất") ||
      curLower.includes("full") ||
      /\d+\s*ph[uú]t/i.test(curStr)
    ) {
      return curStr;
    }
    if (!isNaN(totalNum) && totalNum > 1) {
      return `${curStr}/${totalNum}`;
    }
    return curStr;
  }

  if (isCleanMovieDuration) return timeStr;
  if (tmdbType === "movie") return "Full";
  if (tmdbType === "tv") return tmdbSeason ? `Phần ${tmdbSeason}` : "Phim Bộ";
  return "";
};

export default function FilmListBySlug() {
  const { filmSlug } = useParams();
  const keyword = filmSlug ? filmSlug.replace(/-/g, " ") : "";
  const cacheKey = keyword ? `search:${keyword.toLowerCase()}` : "";
  const initialCached =
    cacheKey && !isBlockedKeyword(keyword) ? getPageCache(cacheKey) : null;

  const [results, setResults] = useState(() => initialCached || []);
  const [loading, setLoading] = useState(() =>
    Boolean(keyword && !isBlockedKeyword(keyword) && !initialCached)
  );
  const [search, setSearch] = useState("");
  const [hoverFilm, setHoverFilm] = useState(null);
  const [enablePreview, setEnablePreview] = useState(window.innerWidth >= 775);
  const inputRef = useRef(null);
  const previewRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const navigate = useNavigate();

  const handleBack = () => navigate(-1);

  useEffect(() => {
    if (!keyword || isBlockedKeyword(keyword)) {
      setResults([]);
      setLoading(false);
      if (isBlockedKeyword(keyword)) {
        Swal.fire({
          icon: "warning",
          title: "Từ khóa không được hỗ trợ",
          text: "Vui lòng tìm kiếm nội dung phù hợp.",
          confirmButtonText: "OK",
        });
      }
      return;
    }

    const cached = getPageCache(cacheKey);
    if (cached) {
      setResults(cached);
      setLoading(false);
      return;
    }

    let isMounted = true;

    async function fetchData() {
      try {
        setLoading(true);

        const fetchAllPages = async (baseUrl, sourceName) => {
          try {
            if (!baseUrl) return [];
            const hasQuery = baseUrl.includes("?");
            const firstRes = await fetch(
              `${baseUrl}${hasQuery ? "&" : "?"}page=1`
            );
            if (!firstRes.ok) return [];
            const firstData = await firstRes.json();

            const extractItems = (data) => {
              if (!data) return [];
              if (Array.isArray(data?.data?.items)) return data.data.items;
              if (Array.isArray(data?.items)) return data.items;
              if (Array.isArray(data?.data)) return data.data;
              return [];
            };

            let allItems = extractItems(firstData);
            const totalPage =
              firstData?.data?.params?.pagination?.totalPages ||
              firstData?.paginate?.total_page ||
              firstData?.totalPages ||
              firstData?.pagination?.totalPages ||
              1;

            // Giới hạn tối đa 5 trang mỗi nguồn để tránh nghẽn mạng và spam request
            const maxPages = Math.min(Number(totalPage) || 1, 5);

            if (maxPages > 1) {
              const fetchPromises = [];
              for (let i = 2; i <= maxPages; i++) {
                fetchPromises.push(
                  fetch(`${baseUrl}${hasQuery ? "&" : "?"}page=${i}`)
                    .then((res) => (res.ok ? res.json() : null))
                    .catch(() => null)
                );
              }
              const remainingPagesData = await Promise.all(fetchPromises);
              remainingPagesData.forEach((data) => {
                if (data) {
                  const items = extractItems(data);
                  if (items.length > 0) {
                    allItems = [...allItems, ...items];
                  }
                }
              });
            }
            return Array.isArray(allItems) ? allItems : [];
          } catch (error) {
            console.error(`[${sourceName}] Lỗi:`, error);
            return [];
          }
        };

        // 1. KKPhim
        const kkBase =
          process.env.REACT_APP_FILM_API_URL || "https://phimapi.com";
        const urlKk = `${kkBase}/v1/api/tim-kiem?keyword=${encodeURIComponent(
          keyword
        )}`;
        // 2. VSMOV (VM)
        const vmBase =
          process.env.REACT_APP_FILM_API_URL_2 || "https://vsmov.com";
        const urlVm = `${vmBase}/api/tim-kiem?keyword=${encodeURIComponent(
          keyword
        )}`;
        // 3. Nguồn C (NC)
        const ncBase =
          process.env.REACT_APP_FILM_API_URL_3 || "https://phim.nguonc.com";
        const urlNc = `${ncBase}/api/films/search?keyword=${encodeURIComponent(
          keyword
        )}`;
        // 4. OnFlix (OF - api.xink.pro)
        const ofBase = (
          process.env.REACT_APP_FILM_API_URL_4 || "https://api.xink.pro"
        ).replace(/\/+$/, "");
        const urlOfPrimary = `${ofBase}/api/content/tim-kiem?q=${encodeURIComponent(
          keyword
        )}&limit=24`;
        const urlOfFallback = `${ofBase}/api/content/key=${encodeURIComponent(
          keyword
        )}`;

        const fetchOfPages = async () => {
          const primaryItems = await fetchAllPages(urlOfPrimary, "OF");
          if (primaryItems.length > 0) return primaryItems;
          return fetchAllPages(urlOfFallback, "OF-Key");
        };

        // Fetch song song 4 nguồn: KK, VM, NC, OF
        const [resKk, resVm, resNc, resOf] = await Promise.all([
          fetchAllPages(urlKk, "KK"),
          fetchAllPages(urlVm, "VM"),
          fetchAllPages(urlNc, "NC"),
          fetchOfPages(),
        ]);

        if (!isMounted) return;

        const getYearFromData = (f) => {
          if (!f) return "";
          if (f.year) {
            if (typeof f.year === "string" || typeof f.year === "number")
              return String(f.year);
            if (typeof f.year === "object" && f.year?.name)
              return String(f.year.name);
          }
          if (f.category && typeof f.category === "object") {
            const categories = Object.values(f.category);
            for (let cat of categories) {
              if (cat && cat.list && Array.isArray(cat.list)) {
                for (let item of cat.list) {
                  if (item && item.name) {
                    const name = String(item.name);
                    if (/^\d{4}$/.test(name)) return name;
                  }
                }
              }
            }
          }
          return "";
        };

        const safeResKk = Array.isArray(resKk) ? resKk.filter(Boolean) : [];
        const safeResVm = Array.isArray(resVm) ? resVm.filter(Boolean) : [];
        const safeResNc = Array.isArray(resNc) ? resNc.filter(Boolean) : [];
        const safeResOf = Array.isArray(resOf) ? resOf.filter(Boolean) : [];

        // 1. Chuẩn hóa KKPhim: poster_url đứng, thumb_url ngang; lang + lang_key; episode_current + time
        const normKk = safeResKk.map((f) => {
          const name =
            typeof f.name === "string" ? f.name : f.name ? String(f.name) : "N/A";
          const poster =
            typeof f.poster_url === "string" && f.poster_url.trim()
              ? f.poster_url
              : typeof f.thumb_url === "string"
              ? f.thumb_url
              : "";
          const thumb =
            typeof f.thumb_url === "string" && f.thumb_url.trim()
              ? f.thumb_url
              : typeof f.poster_url === "string"
              ? f.poster_url
              : "";
          const langRaw = typeof f.lang === "string" ? f.lang : "";
          const langBadge = resolveLangLabel(langRaw, name, f.lang_key);
          const episodeBadge = resolveEpisodeLabel({
            current: f.episode_current,
            total: f.episode_total,
            time: f.time,
            tmdbType: f.tmdb?.type,
            tmdbSeason: f.tmdb?.season,
          });

          return {
            ...f,
            sourceName: "KK",
            isKkphim: true,
            name,
            original_name:
              typeof (f.origin_name || f.original_name) === "string"
                ? f.origin_name || f.original_name
                : "",
            poster_url: poster,
            thumb_url: thumb,
            slug: f.slug || f._id || "",
            path: f.slug || f._id || "",
            episode_total: f.episode_total || "",
            current_episode: f.episode_current || "",
            episode_badge: episodeBadge,
            lang_badge: langBadge,
            language: langRaw || langBadge,
            time: typeof f.time === "string" && f.time.trim() ? f.time : "N/A",
            quality:
              typeof f.quality === "string" && f.quality.trim()
                ? f.quality
                : "N/A",
            year: getYearFromData(f),
          };
        });

        // 2. Chuẩn hóa OnFlix (OF - api.xink.pro): poster_url đứng, thumb_url ngang; sub ("multisub"/""); episode_current ("93 phút" / "Tập 9") + episode_total ("10 Tập")
        const normOf = safeResOf.map((f) => {
          const name =
            typeof f.name === "string" ? f.name : f.name ? String(f.name) : "N/A";
          const poster =
            typeof f.poster_url === "string" && f.poster_url.trim()
              ? f.poster_url
              : typeof f.thumb_url === "string"
              ? f.thumb_url
              : "";
          const thumb =
            typeof f.thumb_url === "string" && f.thumb_url.trim()
              ? f.thumb_url
              : typeof f.poster_url === "string"
              ? f.poster_url
              : "";
          const langRaw =
            typeof f.lang === "string" && f.lang.trim()
              ? f.lang
              : typeof f.sub === "string" && f.sub.trim()
              ? f.sub
              : "";
          const langBadge = resolveLangLabel(langRaw, name);
          const episodeBadge = resolveEpisodeLabel({
            current: f.episode_current,
            total: f.episode_total,
            time: f.time,
            tmdbType: f.type === "movie" ? "movie" : f.type === "tv" ? "tv" : "",
            tmdbSeason: f.season,
          });

          return {
            ...f,
            sourceName: "OF",
            isKkphim: false,
            name,
            original_name:
              typeof (f.origin_name || f.original_name) === "string"
                ? f.origin_name || f.original_name
                : "",
            poster_url: poster,
            thumb_url: thumb,
            slug: f.slug || f._id || "",
            path: f.slug || f._id || "",
            episode_total: f.episode_total || "",
            current_episode: f.episode_current || "",
            episode_badge: episodeBadge,
            lang_badge: langBadge,
            language: langRaw || langBadge,
            time: typeof f.time === "string" && f.time.trim() ? f.time : "N/A",
            quality:
              typeof f.quality === "string" && f.quality.trim()
                ? f.quality
                : "N/A",
            year: getYearFromData(f),
          };
        });

        // 3. Chuẩn hóa Nguồn C (NC): ĐẢO NGƯỢC ảnh (ưu tiên thumb_url_webp làm poster đứng, poster_url_webp làm ảnh ngang); original_name; language; current_episode + total_episodes + time
        const normNc = safeResNc.map((f) => {
          const name =
            typeof f.name === "string" ? f.name : f.name ? String(f.name) : "N/A";
          const poster =
            f.thumb_url_webp ||
            f.thumb_url ||
            f.poster_url_webp ||
            f.poster_url ||
            "";
          const thumb =
            f.poster_url_webp ||
            f.poster_url ||
            f.thumb_url_webp ||
            f.thumb_url ||
            "";
          const langRaw =
            typeof (f.language || f.lang) === "string"
              ? f.language || f.lang
              : "";
          const langBadge = resolveLangLabel(langRaw, name);
          const episodeBadge = resolveEpisodeLabel({
            current: f.current_episode || f.episode_current,
            total: f.total_episodes ?? f.episode_total,
            time: f.time,
            tmdbType: f.tmdb?.type,
            tmdbSeason: f.tmdb?.season,
          });

          return {
            ...f,
            sourceName: "NC",
            isKkphim: false,
            name,
            original_name:
              typeof (f.original_name || f.origin_name) === "string"
                ? f.original_name || f.origin_name
                : "",
            poster_url: poster,
            thumb_url: thumb,
            slug: f.slug || f.id || "",
            path: f.slug || f.id || "",
            episode_total: f.total_episodes ?? f.episode_total ?? "",
            current_episode: f.current_episode || f.episode_current || "",
            episode_badge: episodeBadge,
            lang_badge: langBadge,
            language: langRaw || langBadge,
            time: typeof f.time === "string" && f.time.trim() ? f.time : "N/A",
            quality:
              typeof f.quality === "string" && f.quality.trim()
                ? f.quality
                : "N/A",
            year: getYearFromData(f),
          };
        });

        // 4. Chuẩn hóa VSMOV (VM): ĐẢO NGƯỢC ảnh (thumb_url đứng, poster_url ngang); không trả lang/episode_current nên suy ra sạch từ name + tmdb.type
        const normVm = safeResVm.map((f) => {
          const name =
            typeof f.name === "string" ? f.name : f.name ? String(f.name) : "N/A";
          const rawPoster = typeof f.poster_url === "string" ? f.poster_url : "";
          const rawThumb = typeof f.thumb_url === "string" ? f.thumb_url : "";
          const poster = rawThumb || rawPoster;
          const thumb = rawPoster || rawThumb;
          const langRaw = typeof f.lang === "string" ? f.lang : "";
          const langBadge = resolveLangLabel(langRaw, name);
          const episodeBadge = resolveEpisodeLabel({
            current: f.episode_current || f.current_episode,
            total: f.episode_total ?? f.total_episodes,
            time: f.time,
            tmdbType: f.tmdb?.type,
            tmdbSeason: f.tmdb?.season,
          });

          return {
            ...f,
            sourceName: "VM",
            isKkphim: false,
            name,
            original_name:
              typeof (f.origin_name || f.original_name) === "string"
                ? f.origin_name || f.original_name
                : "",
            poster_url: poster,
            thumb_url: thumb,
            slug: f.slug || f._id || "",
            path: f.slug || f._id || "",
            episode_total: f.episode_total || f.total_episodes || "",
            current_episode: f.episode_current || f.current_episode || "",
            episode_badge: episodeBadge,
            lang_badge: langBadge,
            language: langRaw || langBadge,
            time: typeof f.time === "string" && f.time.trim() ? f.time : "N/A",
            quality:
              typeof f.quality === "string" && f.quality.trim()
                ? f.quality
                : "N/A",
            year: getYearFromData(f),
          };
        });

        const combined = [...normKk, ...normOf, ...normNc, ...normVm];

        // Lọc trùng lặp theo slug + sourceName và ẩn các phim chứa từ khóa hạn chế
        const uniqueResults = Array.from(
          new Map(
            combined
              .filter((item) => item && item.slug && !isHiddenFilmResult(item))
              .map((item) => [`${item.slug}-${item.sourceName}`, item])
          ).values()
        );

        setPageCache(cacheKey, uniqueResults);
        setResults(uniqueResults);
      } catch (err) {
        console.error("Fetch search error:", err);
        setResults([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    fetchData();

    return () => {
      isMounted = false;
    };
  }, [keyword, cacheKey]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (previewRef.current && !previewRef.current.contains(e.target))
        setHoverFilm(null);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [hoverFilm]);

  useEffect(() => {
    const handleResize = () => {
      const enabled = window.innerWidth >= 775;
      setEnablePreview(enabled);
      if (!enabled && hoverFilm) setHoverFilm(null);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [hoverFilm]);

  /* ================= UTILS ================= */
  function getPoster(url, sourceName) {
    if (!url || typeof url !== "string") return "";
    const cleanUrl = url.trim();
    if (!cleanUrl) return "";

    if (cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://"))
      return cleanUrl;
    if (cleanUrl.startsWith("//")) return `https:${cleanUrl}`;

    if (sourceName === "VM") {
      return `https://vsmov.com/${
        cleanUrl.startsWith("/") ? cleanUrl.slice(1) : cleanUrl
      }`;
    }

    if (sourceName === "KK") {
      return `https://phimimg.com/${
        cleanUrl.startsWith("/") ? cleanUrl.slice(1) : cleanUrl
      }`;
    }

    if (sourceName === "NC") {
      return `https://phim.nguonc.com/${
        cleanUrl.startsWith("/") ? cleanUrl.slice(1) : cleanUrl
      }`;
    }

    if (sourceName === "OF") {
      const ofHost = (
        process.env.REACT_APP_FILM_API_URL_4 || "https://api.xink.pro"
      ).replace(/\/+$/, "");
      return `${ofHost}/${
        cleanUrl.startsWith("/") ? cleanUrl.slice(1) : cleanUrl
      }`;
    }

    return cleanUrl;
  }

  const executeSearch = () => {
    if (search.trim() !== "") {
      if (isBlockedKeyword(search)) {
        Swal.fire({
          icon: "warning",
          title: "Từ khóa không hợp lệ",
          text: "Không hỗ trợ tìm kiếm 18+.",
          confirmButtonText: "OK",
        });
        setSearch("");
        return;
      }
      navigate(`/search/${search.trim().toLowerCase().replace(/\s+/g, "-")}`);
      setSearch("");
    }
  };

  const handleMouseEnter = (film) => {
    if (enablePreview)
      hoverTimerRef.current = setTimeout(() => setHoverFilm(film), 5000);
  };
  const handleMouseLeave = () => {
    if (enablePreview && hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  return (
    <div className="film-container">
      <div className="input-search-film">
        <input
          type="text"
          ref={inputRef}
          className="input-film fst-italic"
          placeholder="Tìm kiếm phim khác..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && executeSearch()}
        />
        <CiSearch className="search-film-icon" onClick={executeSearch} />
      </div>
      <h3 className="result-title fst-italic ms-3">
        <GoChevronLeft
          onClick={handleBack}
          style={{
            cursor: "pointer",
            border: "1px solid #ddd",
            borderRadius: "50%",
          }}
        />
        <i className="ms-2">Kết quả cho: {keyword}</i>
      </h3>

      {loading ? (
        <div className="filter-film-grid">
          {Array.from({ length: 18 }).map((_, idx) => (
            <div key={idx} className="filter-film-card skeleton">
              <div className="filter-poster-skeleton" />
            </div>
          ))}
        </div>
      ) : results.length === 0 ? (
        <p className="no-result">
          Không tìm thấy phim, hãy nhập lại đúng tên phim nhé, bạn có thể nhập
          một vài từ trong tên phim nếu bạn không nhớ rõ tên, lưu ý chỉ nhập tên
          phim và không viết tắt, không nhập các từ như phim, tập, mùa, phần,
          season, ss,... vào phần tìm kiếm vì thuật toán sẽ không hiểu được.
        </p>
      ) : (
        <div className={`filter-film-grid ${hoverFilm ? "disable-hover" : ""}`}>
          {results.map((film) => (
            <Link
              to={`/chi-tiet/${film.slug}`}
              state={{ sourceName: film.sourceName }}
              key={`${film.slug}-${film.sourceName}`}
              className="filter-film-card"
              onMouseEnter={
                enablePreview ? () => handleMouseEnter(film) : undefined
              }
              onMouseLeave={enablePreview ? handleMouseLeave : undefined}
            >
              <div className="filter-poster-wrapper">
                <img
                  src={getPoster(film.poster_url, film.sourceName)}
                  alt={film.name}
                  className="filter-poster-img"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src =
                      "https://placehold.co/300x450/141824/ffffff?text=Tecede";
                  }}
                />

                {/* Góc trên-trái: Tag Server (phân màu theo nguồn) nằm trên Tag Lang (xanh sang trắng) */}
                <div className="search-top-left-badges">
                  <span
                    className={`search-server-badge search-server-badge--${String(
                      film.sourceName || ""
                    ).toLowerCase()}`}
                  >
                    <FaServer className="search-server-icon" />
                    <span>{film.sourceName}</span>
                  </span>

                  {film.lang_badge && (
                    <span className="filter-lang-badge">
                      <FaClosedCaptioning className="filter-lang-icon" />
                      <span>{film.lang_badge}</span>
                    </span>
                  )}
                </div>

                {/* Góc trên-phải: Tag tập / thời lượng (xanh lá sang trắng) */}
                {film.episode_badge && (
                  <span className="filter-episode-badge">
                    <FaLayerGroup className="filter-episode-icon" />
                    <span>{film.episode_badge}</span>
                  </span>
                )}

                {/* Lớp phủ đáy: Tên phim tiếng Việt + tên gốc */}
                <div className="filter-poster-overlay">
                  <h6 className="filter-film-name">{film.name}</h6>
                  {(film.original_name || film.year) && (
                    <div className="filter-film-meta">
                      {film.original_name ? (
                        <span className="filter-film-origin">
                          {film.original_name}
                        </span>
                      ) : (
                        <span className="filter-film-year">{film.year}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {enablePreview && hoverFilm && (
        <div className="hover-preview-backdrop">
          <div
            className="hover-preview-card"
            onMouseLeave={() => setHoverFilm(null)}
            ref={previewRef}
            style={{
              backgroundImage: `url(${getPoster(
                hoverFilm.thumb_url || hoverFilm.poster_url,
                hoverFilm.sourceName
              )})`,
            }}
          >
            <div className="preview-info">
              <div className="preview-left">
                <h5 className="preview-name">{hoverFilm.name}</h5>
                <div className="preview-origin">{hoverFilm.original_name}</div>
                <div className="preview-meta">
                  <span className="preview-tag">{hoverFilm.sourceName}</span>
                  {hoverFilm.quality && hoverFilm.quality !== "N/A" && (
                    <span className="preview-tag">{hoverFilm.quality}</span>
                  )}
                  <span className="preview-tag">
                    {hoverFilm.lang_badge || hoverFilm.language}
                  </span>
                  {hoverFilm.year && (
                    <span className="preview-tag">{hoverFilm.year}</span>
                  )}
                </div>
                <div className="preview-actions">
                  <Link
                    to={`/chi-tiet/${hoverFilm.path || hoverFilm.slug}`}
                    state={{ sourceName: hoverFilm.sourceName }}
                    className="btn-watch"
                  >
                    ▶ Xem ngay
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
