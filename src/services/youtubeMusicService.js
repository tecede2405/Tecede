// src/services/youtubeMusicService.js
// Dịch vụ tìm kiếm, gợi ý, thịnh hành, bài tương tự YouTube (đã benchmark tốc độ & CORS)
// + Cache Map cho 9 Playlist Sẵn (Server) và LRCLIB Lyrics đồng bộ.

export const API_BASE =
  process.env.REACT_APP_API_URL ||
  "https://my-worker-backend.pqtmv2.workers.dev";

/**
 * Bảng xếp hạng thực tế sau khi benchmark các YouTube API trên trình duyệt Web:
 *
 * 1. TÌM KIẾM / THỊNH HÀNH / PHÂN TRANG:
 *    - Hạng 1: Invidious API (`https://yt.chocolatemoo53.com/api/v1`)
 *      -> Trending VN: ~769ms, Search: ~808ms, Page 2: ~1627ms, CORS: *
 *    - Hạng 2: Piped API (`https://api.piped.private.coffee`)
 *      -> Trending VN: ~1135ms, Search: ~1383ms, Nextpage: ~1858ms, CORS: *
 *    - Hạng 3 (Dự phòng): Piped API (`https://pipedapi.ducks.party`)
 *      -> Search: ~2399ms (đôi lúc timeout), CORS: *
 *    - Không dùng trực tiếp trên browser:
 *      + youtubei.js / InnerTube trực tiếp: bị 403 + không có CORS (chỉ dùng phía server/worker)
 *      + Cobalt API: v10+ yêu cầu JWT/Turnstile (400 error.api.auth.jwt.missing)
 *      + yt-dlp: công cụ CLI Python/binary, không chạy được trên trình duyệt/Cloudflare Worker
 *
 * 2. GỢI Ý TỪ KHÓA (AUTOCOMPLETE):
 *    - Hạng 1: Google Suggest JSONP (`suggestqueries.google.com`) -> ~204ms, không lỗi CORS
 *    - Hạng 2: Piped `/suggestions` (`api.piped.private.coffee`) -> ~1286ms, CORS: *
 *    - Hạng 3: Invidious `/search/suggestions` (`yt.chocolatemoo53.com`) -> ~4192ms, CORS: *
 *
 * 3. PHÁT ÂM THANH YOUTUBE TRÊN WEB:
 *    - Hạng 1: YouTube IFrame Player API (`YT.Player`) -> ~232ms, ổn định 100%, không 403/bot-block
 *    - Dự phòng DSP: Worker `/api/yt-audio/{videoId}` (cần JWT token, ~217ms)
 *    - Không dùng cho audio web trực tiếp: Piped `/streams` (500 SignInConfirmNotBotException),
 *      Invidious `/videos` (timeout/403), Cobalt (yêu cầu JWT), yt-dlp (CLI server-side).
 */
export const YOUTUBE_API_BENCHMARK = {
  search: [
    { rank: 1, name: "Invidious (yt.chocolatemoo53.com)", avgMs: 808, cors: true, status: "active" },
    { rank: 2, name: "Piped (api.piped.private.coffee)", avgMs: 1383, cors: true, status: "fallback" },
    { rank: 3, name: "Piped (pipedapi.ducks.party)", avgMs: 2399, cors: true, status: "fallback" },
  ],
  suggest: [
    { rank: 1, name: "Google Suggest (JSONP)", avgMs: 204, cors: true, status: "active" },
    { rank: 2, name: "Piped /suggestions", avgMs: 1286, cors: true, status: "fallback" },
    { rank: 3, name: "Invidious /search/suggestions", avgMs: 4192, cors: true, status: "fallback" },
  ],
  playback: [
    { rank: 1, name: "YouTube IFrame Player API (YT.Player)", avgMs: 232, stable: "100%", status: "active" },
    { rank: 2, name: "Worker /api/yt-audio/{videoId}", avgMs: 217, stable: "Auth required", status: "optional" },
  ],
};

// 9 Playlist Sẵn cố định khớp 100% với app Android / Desktop .exe
export const PRESET_CATEGORIES = [
  {
    name: "Nhạc Trẻ",
    apiKey: "nhactre",
    slug: "nhac-tre",
    desc: "Nhạc Việt Hot",
    img: "https://i.ibb.co/KcWRC4Xr/f8067e4d176cf42261c0b2789a1a1035.webp",
    gradient: "linear-gradient(135deg, #ec4899, #8b5cf6)",
  },
  {
    name: "Âu Mỹ",
    apiKey: "nhacusuk",
    slug: "usuk",
    desc: "US-UK Hot Hits",
    img: "https://i.ibb.co/V0Cc13KY/1a5d4aca0654d716f9ec965dbafc8bf2.webp",
    gradient: "linear-gradient(135deg, #3b82f6, #06b6d4)",
  },
  {
    name: "Nhạc Trung",
    apiKey: "nhactrungquoc",
    slug: "trung-quoc",
    desc: "Nhạc C-Pop đặc sắc",
    img: "https://i.ibb.co/20Jr4KNf/9cb9409ff6db5a3e70ca628f2be2b3ee.webp",
    gradient: "linear-gradient(135deg, #ef4444, #f97316)",
  },
  {
    name: "Remix",
    apiKey: "nhactreremix",
    slug: "nhactre-remix",
    desc: "Remix cực cháy",
    img: "https://i.ibb.co/nNXDCBDW/z6742344336920-1eae53132a29744632a92d96486d4a9c.webp",
    gradient: "linear-gradient(135deg, #a855f7, #ec4899)",
  },
  {
    name: "EDM",
    apiKey: "nhacedm",
    slug: "edm",
    desc: "Sôi động & Bùng nổ",
    img: "https://i.ibb.co/F4z8B0ST/6659861e5f2cb99d7a210d2b258ec8f5.webp",
    gradient: "linear-gradient(135deg, #0ea5e9, #6366f1)",
  },
  {
    name: "Phonk",
    apiKey: "nhacphonk",
    slug: "phonk",
    desc: "Đậm chất đường phố",
    img: "https://i.ibb.co/YBKJGt8X/z6731791091720-ce92821376e7f43bbbf76879ac9f07e3.webp",
    gradient: "linear-gradient(135deg, #f43f5e, #6d28d9)",
  },
  {
    name: "Nhạc Douyin",
    apiKey: "nhacdouyin",
    slug: "nhac-douyin",
    desc: "TikTok & viral trends",
    img: "https://i.ibb.co/XZBqqxPT/bb95fae35b14b87ed5d6d2d15791e3f2.webp",
    gradient: "linear-gradient(135deg, #14b8a6, #3b82f6)",
  },
  {
    name: "Lofi",
    apiKey: "nhac-lofi",
    slug: "nhac-lofi",
    desc: "Chill & Thư giãn",
    img: "https://i.ibb.co/rjFJn7H/z7604161484626-99ee66797819706db71be74a68b02785.webp",
    gradient: "linear-gradient(135deg, #6366f1, #8b5cf6)",
  },
  {
    name: "Không Lời",
    apiKey: "nhackhongloi",
    slug: "mood",
    desc: "Instrumental & ambient",
    img: "https://i.ibb.co/tpQF1yq5/85ea2a41bcba853ca1656f17b54d6a71.webp",
    gradient: "linear-gradient(135deg, #10b981, #059669)",
  },
];

export const DEFAULT_COVER =
  "https://i.ibb.co/tpQF1yq5/85ea2a41bcba853ca1656f17b54d6a71.webp";

// Hosts xếp hạng sẵn từ nhanh nhất -> dự phòng
const INVIDIOUS_HOSTS = ["https://yt.chocolatemoo53.com/api/v1"];
const PIPED_HOSTS = [
  "https://api.piped.private.coffee",
  "https://pipedapi.ducks.party",
];

// In-memory Caches (Map) để chuyển trang/tab không gọi API lặp lại
const categorySongsCache = new Map(); // apiKey -> { data, ts }
const searchCache = new Map(); // cacheKey -> { tracks, continuationToken, provider, ts }
const trendingCache = { data: null, ts: 0 };
const lyricsCache = new Map(); // key -> { lines, ts }
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 phút

/**
 * Nhận diện bài hát YouTube giống hệt Android / Desktop .exe
 */
export const isYouTubeSong = (song) => {
  if (!song) return false;
  if (song.isYouTube === true) return true;
  if (typeof song.category === "string" && song.category.toLowerCase() === "youtube") {
    return true;
  }
  const id = String(song.song_id || song._id || song.id || "").trim();
  const hasFile = Boolean(song.file && String(song.file).trim());
  return !hasFile && /^[a-zA-Z0-9_-]{11}$/.test(id);
};

export const getNormalizedSongId = (song) =>
  String(song?.song_id || song?._id || song?.id || "");

export const getStreamUrl = (song) => {
  if (!song) return "";
  if (song.file && typeof song.file === "string" && song.file.startsWith("http")) {
    return song.file;
  }
  const id = getNormalizedSongId(song);
  return id ? `${API_BASE}/api/songs/stream/${id}` : "";
};

export const extractYtVideoId = (urlOrId) => {
  if (!urlOrId) return "";
  const str = String(urlOrId).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str;
  const match = str.match(/(?:v=|\/watch\?v=|youtu\.be\/|\/embed\/|\/shorts\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : "";
};

export const normalizeServerSong = (raw, fallbackCategory = "nhactre") => {
  const id = String(raw.song_id || raw._id || raw.id || "");
  const isYt = isYouTubeSong({ ...raw, id });
  return {
    ...raw,
    id,
    _id: id,
    song_id: id,
    title: raw.title || "Bài hát không tên",
    artist: raw.artist || "Nhiều nghệ sĩ",
    image:
      raw.image ||
      (isYt && id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : DEFAULT_COVER),
    file: raw.file || "",
    category: raw.category || (isYt ? "youtube" : fallbackCategory),
    duration: Number(raw.duration) || 0,
    listens: Number(raw.listens) || 0,
    createdAt: raw.createdAt || raw.created_at || "",
    isYouTube: isYt,
  };
};

const normalizeInvidiousItem = (item) => {
  const videoId = item.videoId || extractYtVideoId(item.url);
  if (!videoId) return null;
  return {
    id: videoId,
    _id: videoId,
    song_id: videoId,
    title: item.title || "Video YouTube",
    artist: item.author || item.uploaderName || "YouTube Music",
    image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    file: "",
    category: "youtube",
    duration: Number(item.lengthSeconds) || 0,
    views: Number(item.viewCount) || 0,
    listens: Number(item.viewCount) || 0,
    isYouTube: true,
  };
};

const normalizePipedItem = (item) => {
  const videoId = extractYtVideoId(item.url || item.id);
  if (!videoId) return null;
  return {
    id: videoId,
    _id: videoId,
    song_id: videoId,
    title: item.title || "Video YouTube",
    artist: item.uploaderName || item.author || "YouTube Music",
    image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    file: "",
    category: "youtube",
    duration: Number(item.duration) || 0,
    views: Number(item.views) || 0,
    listens: Number(item.views) || 0,
    isYouTube: true,
  };
};

async function fetchJsonWithTimeout(url, timeoutMs = 5000, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: options.signal || controller.signal,
      headers: {
        Accept: "application/json",
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ============================================================================
 * 1. SERVER CATEGORY SONGS (với Map cache + sort giảm dần theo createdAt)
 * ============================================================================ */
export const fetchCategorySongs = async (apiKey, { force = false } = {}) => {
  if (!apiKey) return [];
  const cached = categorySongsCache.get(apiKey);
  if (!force && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data;
  }

  const data = await fetchJsonWithTimeout(
    `${API_BASE}/api/songs/category/${encodeURIComponent(apiKey)}`,
    10000
  );

  if (!Array.isArray(data)) return [];
  const normalized = data
    .map((s) => normalizeServerSong(s, apiKey))
    .sort((a, b) => {
      const ta = new Date(a.createdAt || a.created_at || 0).getTime() || 0;
      const tb = new Date(b.createdAt || b.created_at || 0).getTime() || 0;
      return tb - ta;
    });

  categorySongsCache.set(apiKey, { data: normalized, ts: Date.now() });
  return normalized;
};

/**
 * Lấy danh sách "Mới Phát Hành" tổng hợp từ các thể loại hot (dùng cache chung)
 */
export const fetchNewReleases = async () => {
  const keys = ["nhactre", "nhactreremix", "nhacusuk", "nhacdouyin"];
  const results = await Promise.allSettled(
    keys.map((k) => fetchCategorySongs(k))
  );

  const merged = [];
  const seen = new Set();
  results.forEach((r) => {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      r.value.slice(0, 8).forEach((song) => {
        const id = getNormalizedSongId(song);
        if (id && !seen.has(id)) {
          seen.add(id);
          merged.push(song);
        }
      });
    }
  });

  merged.sort((a, b) => {
    const ta = new Date(a.createdAt || a.created_at || 0).getTime() || 0;
    const tb = new Date(b.createdAt || b.created_at || 0).getTime() || 0;
    return tb - ta;
  });

  return merged.slice(0, 16);
};

/* ============================================================================
 * 2. GỢI Ý TỪ KHÓA YOUTUBE (Ranked: Google Suggest JSONP -> Piped -> Invidious)
 * ============================================================================ */
function fetchGoogleSuggestJsonp(query, timeoutMs = 2200) {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      reject(new Error("No DOM"));
      return;
    }

    const cbName = `__tecede_yt_suggest_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const script = document.createElement("script");
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      try {
        delete window[cbName];
      } catch {
        window[cbName] = undefined;
      }
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("JSONP timeout"));
    }, timeoutMs);

    window[cbName] = (payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      try {
        const rawList = Array.isArray(payload?.[1]) ? payload[1] : [];
        const items = rawList
          .map((entry) => (Array.isArray(entry) ? entry[0] : entry))
          .filter((s) => typeof s === "string" && s.trim().length > 0);
        resolve(items.slice(0, 8));
      } catch (e) {
        reject(e);
      }
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error("JSONP load error"));
    };

    script.src = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=vi&oe=utf-8&q=${encodeURIComponent(
      query
    )}&callback=${cbName}`;
    document.body.appendChild(script);
  });
}

export const fetchYouTubeSuggestions = async (query) => {
  const clean = (query || "").trim();
  if (!clean) return [];

  // Rank #1: Google Suggest JSONP (~200ms)
  try {
    const list = await fetchGoogleSuggestJsonp(clean, 2200);
    if (list.length > 0) return list;
  } catch {}

  // Rank #2: Piped /suggestions (~1280ms)
  for (const host of PIPED_HOSTS) {
    try {
      const data = await fetchJsonWithTimeout(
        `${host}/suggestions?query=${encodeURIComponent(clean)}`,
        3200
      );
      if (Array.isArray(data) && data.length > 0) {
        return data.slice(0, 8);
      }
    } catch {}
  }

  // Rank #3: Invidious /search/suggestions (~4190ms)
  for (const host of INVIDIOUS_HOSTS) {
    try {
      const data = await fetchJsonWithTimeout(
        `${host}/search/suggestions?q=${encodeURIComponent(clean)}`,
        4500
      );
      if (Array.isArray(data?.suggestions) && data.suggestions.length > 0) {
        return data.suggestions.slice(0, 8);
      }
    } catch {}
  }

  return [];
};

/* ============================================================================
 * 3. TÌM KIẾM YOUTUBE + PHÂN TRANG (Ranked: Invidious -> Piped #1 -> Piped #2)
 *    continuationToken format:
 *      - "inv:2" (Invidious page 2)
 *      - "piped:<host>|<encodedNextpage>"
 * ============================================================================ */
export const searchYouTubeMusic = async (query, continuationToken = null) => {
  const clean = (query || "").trim();
  if (!clean) return { tracks: [], continuationToken: null, provider: null };

  const cacheKey = `${clean.toLowerCase()}::${continuationToken || "p1"}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached;
  }

  // Nếu đang tải trang tiếp theo từ token
  if (continuationToken && continuationToken.startsWith("inv:")) {
    const nextPageNum = parseInt(continuationToken.replace("inv:", ""), 10) || 2;
    for (const host of INVIDIOUS_HOSTS) {
      try {
        const list = await fetchJsonWithTimeout(
          `${host}/search?q=${encodeURIComponent(clean)}&type=video&page=${nextPageNum}`,
          5500
        );
        if (Array.isArray(list)) {
          const tracks = list.map(normalizeInvidiousItem).filter(Boolean);
          const result = {
            tracks,
            continuationToken: tracks.length >= 10 ? `inv:${nextPageNum + 1}` : null,
            provider: "Invidious",
            ts: Date.now(),
          };
          searchCache.set(cacheKey, result);
          return result;
        }
      } catch {}
    }
    return { tracks: [], continuationToken: null, provider: "Invidious" };
  }

  if (continuationToken && continuationToken.startsWith("piped:")) {
    const raw = continuationToken.slice("piped:".length);
    const sepIdx = raw.indexOf("|");
    if (sepIdx > 0) {
      const host = raw.slice(0, sepIdx);
      const nextpage = raw.slice(sepIdx + 1);
      try {
        const data = await fetchJsonWithTimeout(
          `${host}/nextpage/search?nextpage=${encodeURIComponent(
            nextpage
          )}&q=${encodeURIComponent(clean)}&filter=videos`,
          5500
        );
        const items = Array.isArray(data?.items) ? data.items : [];
        const tracks = items.map(normalizePipedItem).filter(Boolean);
        const result = {
          tracks,
          continuationToken: data?.nextpage ? `piped:${host}|${data.nextpage}` : null,
          provider: "Piped",
          ts: Date.now(),
        };
        searchCache.set(cacheKey, result);
        return result;
      } catch {}
    }
    return { tracks: [], continuationToken: null, provider: "Piped" };
  }

  // Trang 1: Ưu tiên Hạng #1 Invidious (~808ms), fallback Piped (~1383ms -> ~2399ms)
  for (const host of INVIDIOUS_HOSTS) {
    try {
      const list = await fetchJsonWithTimeout(
        `${host}/search?q=${encodeURIComponent(clean)}&type=video&page=1`,
        4500
      );
      if (Array.isArray(list) && list.length > 0) {
        const tracks = list.map(normalizeInvidiousItem).filter(Boolean);
        if (tracks.length > 0) {
          const result = {
            tracks,
            continuationToken: tracks.length >= 10 ? "inv:2" : null,
            provider: "Invidious",
            ts: Date.now(),
          };
          searchCache.set(cacheKey, result);
          return result;
        }
      }
    } catch {}
  }

  for (const host of PIPED_HOSTS) {
    try {
      const data = await fetchJsonWithTimeout(
        `${host}/search?q=${encodeURIComponent(clean)}&filter=videos`,
        5500
      );
      const items = Array.isArray(data?.items) ? data.items : [];
      const tracks = items.map(normalizePipedItem).filter(Boolean);
      if (tracks.length > 0) {
        const result = {
          tracks,
          continuationToken: data?.nextpage ? `piped:${host}|${data.nextpage}` : null,
          provider: "Piped",
          ts: Date.now(),
        };
        searchCache.set(cacheKey, result);
        return result;
      }
    } catch {}
  }

  return { tracks: [], continuationToken: null, provider: null };
};

/* ============================================================================
 * 4. THỊNH HÀNH NHẠC VIỆT NAM / GỢI Ý BÀI HÁT (Ranked: Invidious -> Piped)
 * ============================================================================ */
export const fetchYouTubeTrendingMusic = async ({ force = false } = {}) => {
  if (!force && trendingCache.data && Date.now() - trendingCache.ts < CACHE_TTL_MS) {
    return trendingCache.data;
  }

  // Hạng #1: Invidious Search nhạc Việt thịnh hành + Trending VN (~770-810ms)
  try {
    const [searchRes, trendList] = await Promise.allSettled([
      searchYouTubeMusic("nhạc trẻ việt nam hot hit mv official"),
      fetchJsonWithTimeout(`${INVIDIOUS_HOSTS[0]}/trending?region=VN`, 4000),
    ]);

    const combined = [];
    const seen = new Set();

    if (searchRes.status === "fulfilled" && Array.isArray(searchRes.value?.tracks)) {
      searchRes.value.tracks.slice(0, 12).forEach((t) => {
        if (t.id && !seen.has(t.id) && (t.duration === 0 || (t.duration >= 60 && t.duration <= 900))) {
          seen.add(t.id);
          combined.push(t);
        }
      });
    }

    if (trendList.status === "fulfilled" && Array.isArray(trendList.value)) {
      trendList.value.forEach((item) => {
        const norm = normalizeInvidiousItem(item);
        if (norm && !seen.has(norm.id) && (norm.duration === 0 || (norm.duration >= 60 && norm.duration <= 900))) {
          seen.add(norm.id);
          combined.push(norm);
        }
      });
    }

    if (combined.length > 0) {
      const finalTracks = combined.slice(0, 16);
      trendingCache.data = finalTracks;
      trendingCache.ts = Date.now();
      return finalTracks;
    }
  } catch {}

  // Hạng #2: Piped /trending?region=VN (~1135ms)
  for (const host of PIPED_HOSTS) {
    try {
      const data = await fetchJsonWithTimeout(`${host}/trending?region=VN`, 5000);
      if (Array.isArray(data) && data.length > 0) {
        const tracks = data.map(normalizePipedItem).filter(Boolean).slice(0, 16);
        trendingCache.data = tracks;
        trendingCache.ts = Date.now();
        return tracks;
      }
    } catch {}
  }

  return [];
};

/* ============================================================================
 * 5. BÀI HÁT TƯƠNG TỰ (Similar Songs cho cả bài YouTube và bài Server)
 * ============================================================================ */
export const cleanSongQuery = (title = "", artist = "") => {
  const cleanedTitle = String(title)
    .replace(/\[.*?\]|\(.*?\)|【.*?】/g, " ")
    .replace(/\b(official|mv|music video|lyric|lyrics|audio|hd|4k|remix|ver|version|full|tiktok|hot)\b/gi, " ")
    .replace(/[|•\-–—_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const cleanedArtist = String(artist)
    .replace(/nhiều nghệ sĩ|unknown artist|youtube music|youtube creator|official|vevo|topic/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  return { cleanedTitle, cleanedArtist };
};

export const fetchSimilarSongs = async (song) => {
  if (!song) return [];
  const currentId = getNormalizedSongId(song);
  const { cleanedTitle, cleanedArtist } = cleanSongQuery(song.title, song.artist);
  const q = cleanedArtist
    ? `${cleanedArtist} ${cleanedTitle.split(" ").slice(0, 3).join(" ")} nhạc`
    : `${cleanedTitle} nhạc tương tự`;

  const res = await searchYouTubeMusic(q.trim());
  const tracks = (res?.tracks || []).filter((t) => {
    if (!t.id || t.id === currentId) return false;
    if (t.duration > 0 && (t.duration < 45 || t.duration > 1200)) return false;
    return true;
  });

  return tracks.slice(0, 14);
};

/* ============================================================================
 * 6. LỜI BÀI HÁT ĐỒNG BỘ (LRCLIB - đã mở CORS)
 * ============================================================================ */
export const parseLrcString = (lrc) => {
  if (!lrc || typeof lrc !== "string") return [];
  const result = [];
  const timeRegex = /\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g;

  lrc.split("\n").forEach((line) => {
    const matches = [...line.matchAll(timeRegex)];
    if (matches.length === 0) return;
    const text = line.replace(timeRegex, "").trim();
    if (!text) return;
    matches.forEach((m) => {
      const minutes = parseInt(m[1], 10);
      const seconds = parseFloat(m[2]);
      result.push({ time: minutes * 60 + seconds, text });
    });
  });

  return result.sort((a, b) => a.time - b.time);
};

export const fetchSyncedLyrics = async (title, artist) => {
  if (!title) return { synced: [], plain: "" };
  const { cleanedTitle, cleanedArtist } = cleanSongQuery(title, artist);
  const query = `${cleanedTitle} ${cleanedArtist}`.trim() || title;
  const cacheKey = query.toLowerCase();

  const cached = lyricsCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS * 3) {
    return cached.value;
  }

  try {
    const data = await fetchJsonWithTimeout(
      `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`,
      5000
    );
    if (Array.isArray(data) && data.length > 0) {
      const bestSynced = data.find((d) => d.syncedLyrics) || data[0];
      const synced = bestSynced?.syncedLyrics
        ? parseLrcString(bestSynced.syncedLyrics)
        : [];
      const plain = bestSynced?.plainLyrics || "";
      const value = { synced, plain };
      lyricsCache.set(cacheKey, { value, ts: Date.now() });
      return value;
    }
  } catch {}

  return { synced: [], plain: "" };
};
