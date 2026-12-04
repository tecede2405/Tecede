/**
 * Piped & Invidious API Service - Speed-Ranked Multi-Source with Vietnam Licensed Resolver
 * - Ưu tiên host nhanh & sống thực tế (Invidious yt.chocolatemoo53.com ~800ms -> Piped api.piped.private.coffee ~1.3s)
 * - Google Suggest JSONP (~200ms) cho gợi ý tìm kiếm
 * - Tích hợp kho kênh bản quyền Việt Nam (POPS Anime, POPS Kids, Muse Việt Nam, Ani-One Vietnam)
 *   giúp tìm thấy ngay Naruto Shippuden, Naruto, Conan, Doraemon, Pokémon... vốn bị ẩn trên IP nước ngoài
 * - Đẩy xuống cuối các kênh nước ngoài khóa vùng VN (Crunchyroll, VIZ Media, Funimation...) để giảm lỗi chặn quốc gia
 */

const DEAD_HOSTS = new Set([
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://pipedapi.drgns.space",
  "https://pipedapi.leptons.xyz",
]);

const DEFAULT_INSTANCES = [
  process.env.REACT_APP_PIPED_API,
  process.env.PIPED_API,
  "https://api.piped.private.coffee",
  "https://pipedapi.ducks.party",
].filter((u) => Boolean(u) && !DEAD_HOSTS.has(u));

const UNIQUE_INSTANCES = [...new Set(DEFAULT_INSTANCES)];

const INVIDIOUS_HOSTS = ["https://yt.chocolatemoo53.com/api/v1"];

const STORAGE_INSTANCE_KEY = "tecede_piped_instance";

// Bộ nhớ đệm Map trong phiên (TTL 3 phút) giúp chuyển trang /tecede-yt gần như tức thì
const apiCache = new Map();
const CACHE_TTL_MS = 3 * 60 * 1000;

function getCache(key) {
  const hit = apiCache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.data;
  return null;
}

function setCache(key, data) {
  apiCache.set(key, { data, ts: Date.now() });
  return data;
}

// Danh sách kênh nước ngoài thường xuyên khóa bản quyền tại Việt Nam
const GEO_BLOCKED_FOREIGN_PATTERNS = [
  /\bcrunchyroll\b/i,
  /\bviz\s*media\b/i,
  /\bfunimation\b/i,
  /\baniplex\s*(usa|america)?\b/i,
  /\badult\s*swim\b/i,
  /\bhulu\b/i,
  /\bnetflix\s*anime\b/i,
  /\bshonen\s*jump\b/i,
  /\btms\s*official\b/i,
  /\bsentai\b/i,
  /\btubi\b/i,
];

export const isGeoRestrictedForeignChannel = (uploaderName = "", title = "") => {
  const combined = `${uploaderName || ""} ${title || ""}`;
  return GEO_BLOCKED_FOREIGN_PATTERNS.some((re) => re.test(combined));
};

// Danh mục kênh bản quyền Việt Nam (POPS Anime, POPS Kids, Muse Việt Nam, Ani-One Vietnam)
export const VN_LICENSED_CHANNELS = [
  {
    id: "UCkgdDBHO7zl3tWIjldQeK7g",
    name: "POPS Anime",
    handle: "@POPSAnime",
    description: "Kênh Anime bản quyền Việt Nam: Naruto Shippuden, Naruto, Boruto, Thám Tử Lừng Danh Conan, Movingtoon...",
    keywords: [
      "pops", "popsanime", "pops anime", "naruto", "shippuden", "boruto",
      "conan", "tham tu", "anime", "long tieng", "movingtoon", "lac troi",
      "khung long", "meow", "bad luck", "one piece", "hokage", "sasuke", "itachi",
    ],
    featuredPlaylists: [
      {
        playlistId: "PLKvoOwlacRoIpgyNNM5hZbhrduPangnH4",
        title: "Trọn Bộ Naruto Shippuden Lồng Tiếng Trên POPS Anime (541 Tập)",
        videoCount: 541,
        thumbnail: "https://i.ytimg.com/vi/OlJJ0Uh1XOk/hqdefault.jpg",
        keywords: ["naruto", "shippuden", "pops", "popsanime", "anime", "hokage", "sasuke", "itachi"],
      },
      {
        playlistId: "PLfnd8fcB_Wyk",
        title: "Naruto Shippuden | Tổng Hợp Trọn Bộ Bản Lồng Tiếng | POPS Anime",
        videoCount: 5,
        thumbnail: "https://i.ytimg.com/vi/UES113u4G0s/hqdefault.jpg",
        keywords: ["naruto", "shippuden", "pops", "popsanime", "anime", "tong hop", "tron bo"],
      },
      {
        playlistId: "PLKvoOwlacRoIX0Jp34PQAL7McZn4lga57",
        title: "Trọn Bộ Naruto Lồng Tiếng Trên POPS Anime (438 Tập)",
        videoCount: 438,
        thumbnail: "https://i.ytimg.com/vi/_9MwSAgsx7U/hqdefault.jpg",
        keywords: ["naruto", "pops", "popsanime", "anime", "hokage", "tron bo"],
      },
      {
        playlistId: "PLKvoOwlacRoLpcecQ0nUPgyHEaFpvTW_1",
        title: "Boruto Next Generations - Trọn Bộ Lồng Tiếng | POPS Anime",
        videoCount: 200,
        thumbnail: "https://i.ytimg.com/vi/ydG40nOkZh0/hqdefault.jpg",
        keywords: ["boruto", "naruto", "pops", "popsanime", "anime"],
      },
      {
        playlistId: "PLEdtuZKuv4pI",
        title: "Thám Tử Lừng Danh Conan #1071-1220 - Lồng Tiếng Mới Nhất | POPS Anime",
        videoCount: 62,
        thumbnail: "https://i.ytimg.com/vi/cMVm2bDr3mQ/hqdefault.jpg",
        keywords: ["conan", "tham tu", "pops", "popsanime", "anime"],
      },
      {
        playlistId: "PLKvoOwlacRoKgrfQoeroewbhlEOLYYfpi",
        title: "Tổng Hợp Những Vụ Án Hay Nhất Trong Conan | POPS Anime (325 Tập)",
        videoCount: 325,
        thumbnail: "https://i.ytimg.com/vi/cMVm2bDr3mQ/hqdefault.jpg",
        keywords: ["conan", "tham tu", "pops", "popsanime", "anime"],
      },
    ],
  },
  {
    id: "UC5ezaYrzZpyItPSRG27MLpg",
    name: "POPS Kids",
    handle: "@POPSKids",
    description: "Kênh hoạt hình & thiếu nhi bản quyền Việt Nam: Doraemon lồng tiếng, Pokémon, Mầm Chồi Lá...",
    keywords: [
      "pops", "popskid", "popskids", "pops kid", "pops kids", "doraemon",
      "doremon", "pokemon", "hoat hinh", "thieu nhi", "mam choi la", "meo may", "nobita",
    ],
    featuredPlaylists: [
      {
        playlistId: "PLdhrcCVXurgJqrccgbY57QQoY8WH-SjVd",
        title: "[S6] Hoạt Hình DORAEMON Mùa 6 - Bản Lồng Tiếng Hay Nhất | POPS Kids",
        videoCount: 146,
        thumbnail: "https://i.ytimg.com/vi/d5iQZPwd45E/hqdefault.jpg",
        keywords: ["doraemon", "doremon", "nobita", "meo may", "pops", "popskid", "popskids", "hoat hinh"],
      },
      {
        playlistId: "PLdhrcCVXurgIl9FXphz2WvwGQ1cWeFBTz",
        title: "[S9] Hoạt Hình DORAEMON Mùa 9 - Bản Lồng Tiếng Hay Nhất | POPS Kids",
        videoCount: 100,
        thumbnail: "https://i.ytimg.com/vi/3pyDsSjD_Nk/hqdefault.jpg",
        keywords: ["doraemon", "doremon", "nobita", "meo may", "pops", "popskid", "popskids", "hoat hinh"],
      },
      {
        playlistId: "PLYKTnfpO-99g",
        title: "DORAEMON - Chú Mèo Máy Đến Từ Tương Lai | Trọn Bộ Mùa 6 - Mùa 9 | POPS Kids",
        videoCount: 120,
        thumbnail: "https://i.ytimg.com/vi/d5iQZPwd45E/hqdefault.jpg",
        keywords: ["doraemon", "doremon", "nobita", "meo may", "pops", "popskid", "popskids", "hoat hinh"],
      },
      {
        playlistId: "PLHnMhWQQpOSs",
        title: "[S26] Pokémon: Chân Trời Mới | Bản Lồng Tiếng | POPS Kids",
        videoCount: 60,
        thumbnail: "https://i.ytimg.com/vi/4KkOHvumrXE/hqdefault.jpg",
        keywords: ["pokemon", "pikachu", "pops", "popskid", "popskids", "hoat hinh"],
      },
    ],
  },
  {
    id: "UCott96qGP5ADmsB_yNQMvDA",
    name: "Muse Việt Nam",
    handle: "@MuseVietNam",
    description: "Kênh Anime bản quyền Vietsub chính thức tại Việt Nam: Spy x Family, Frieren, Attack on Titan, JoJo...",
    keywords: [
      "muse", "muse viet nam", "muse vn", "anime", "vietsub",
      "spy x family", "frieren", "one punch man", "attack on titan", "slime", "dandadan",
    ],
    featuredPlaylists: [],
  },
  {
    id: "UC7HSkveUtUDfvHoqzAk4Qmg",
    name: "Ani-One Vietnam",
    handle: "@AniOneVietnam",
    description: "Kênh Anime bản quyền chính thức tại Việt Nam: Jujutsu Kaisen, Chainsaw Man, Bleach, Haikyuu...",
    keywords: [
      "ani-one", "anione", "ani one", "anime", "vietsub",
      "jujutsu", "bleach", "chainsaw", "haikyuu", "blue lock", "solo leveling",
    ],
    featuredPlaylists: [],
  },
];

// Tra cứu nhanh metadata playlist đã biết (dùng khi playlist bản quyền VN bị Invidious trả title rỗng)
const KNOWN_VN_PLAYLIST_MAP = new Map();
VN_LICENSED_CHANNELS.forEach((ch) => {
  (ch.featuredPlaylists || []).forEach((pl) => {
    KNOWN_VN_PLAYLIST_MAP.set(pl.playlistId, {
      ...pl,
      uploader: ch.name,
      uploaderId: ch.id,
      uploaderUrl: `/channel/${ch.id}`,
    });
  });
});

function removeVietnameseAccents(str = "") {
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export const getInstancesList = () => UNIQUE_INSTANCES;

export const getCurrentInstance = () => {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem(STORAGE_INSTANCE_KEY);
    if (saved && !DEAD_HOSTS.has(saved)) return saved;
    if (saved && DEAD_HOSTS.has(saved)) {
      localStorage.removeItem(STORAGE_INSTANCE_KEY);
    }
  }
  return UNIQUE_INSTANCES[0] || "https://api.piped.private.coffee";
};

export const setCustomInstance = (url) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_INSTANCE_KEY, url);
  }
};

/**
 * Fetch với cơ chế tự động chuyển sang server fallback (timeout gọn 4.5s)
 */
export async function pipedFetch(endpoint, options = {}) {
  const current = getCurrentInstance();
  const instancesToTry = [
    current,
    ...UNIQUE_INSTANCES.filter((i) => i !== current),
  ];

  let lastError = null;

  for (const baseUrl of instancesToTry) {
    try {
      const cleanBase = baseUrl.replace(/\/+$/, "");
      const cleanEndpoint = endpoint.startsWith("/")
        ? endpoint
        : `/${endpoint}`;
      const url = `${cleanBase}${cleanEndpoint}`;

      const controller = new AbortController();
      const timeoutMs = options.timeout || 4500;
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      const response = await fetch(url, {
        ...options,
        signal: options.signal || controller.signal,
        headers: {
          Accept: "application/json",
          ...(options.headers || {}),
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Instance ${baseUrl} returned HTTP ${response.status}`);
      }

      const data = await response.json();

      if (
        data &&
        (data.error ||
          (data.message && !data.title && !data.items && !Array.isArray(data)))
      ) {
        throw new Error(
          `Instance ${baseUrl} returned API error: ${data.message || data.error}`
        );
      }

      if (baseUrl !== current && typeof window !== "undefined") {
        localStorage.setItem(STORAGE_INSTANCE_KEY, baseUrl);
      }

      return data;
    } catch (err) {
      lastError = err;
      console.warn(`[PipedAPI] Thử instance ${baseUrl} thất bại:`, err.message);
    }
  }

  throw (
    lastError || new Error("Tất cả các Piped instances đều không phản hồi.")
  );
}

/* ==========================================================================
   API ENDPOINTS
   ========================================================================== */

// 1. Trending (Ưu tiên Hạng #1 Invidious ~769ms -> Fallback Piped ~1135ms)
export const fetchTrending = async (region = "VN") => {
  const cacheKey = `trending:${region}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  // Hạng #1: Invidious (~769ms)
  for (const host of INVIDIOUS_HOSTS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(
        `${host}/trending?region=${encodeURIComponent(region)}`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const list = await res.json();
      if (Array.isArray(list) && list.length > 0) {
        const mapped = list.map((item) => ({
          id: item.videoId,
          url: `/watch?v=${item.videoId}`,
          title: item.title,
          thumbnail: `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`,
          uploaderName: item.author,
          uploaderId: item.authorId,
          uploaderUrl: item.authorUrl || (item.authorId ? `/channel/${item.authorId}` : ""),
          uploaderAvatar:
            item.authorThumbnails?.[item.authorThumbnails.length - 1]?.url ||
            item.authorThumbnails?.[0]?.url,
          duration: item.lengthSeconds,
          views: item.viewCount !== undefined ? item.viewCount : item.viewCountText,
          uploadedDate: item.published
            ? new Date(item.published * 1000).toISOString()
            : item.publishedText || "",
        }));
        return setCache(cacheKey, mapped);
      }
    } catch {}
  }

  // Hạng #2: Piped (~1135ms)
  try {
    const data = await pipedFetch(
      `/trending?region=${encodeURIComponent(region)}`,
      { timeout: 4500 }
    );
    if (Array.isArray(data) && data.length > 0) {
      return setCache(cacheKey, data);
    }
  } catch (e) {
    console.warn("[PipedAPI] Piped trending failed:", e.message);
  }

  return [];
};

// 1.5 Lấy danh sách Playlist của 1 kênh (Invidious /channels/:id/playlists — hỗ trợ kênh POPS Anime / POPS Kids!)
export const fetchChannelPlaylists = async (channelId) => {
  if (!channelId) return [];
  const cleanId = decodeURIComponent(channelId)
    .trim()
    .replace(/^\/+/, "")
    .replace(/^channel\//, "");

  const cacheKey = `ch_playlists:${cleanId}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const knownChannel = VN_LICENSED_CHANNELS.find((c) => c.id === cleanId);

  for (const host of INVIDIOUS_HOSTS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(
        `${host}/channels/${encodeURIComponent(cleanId)}/playlists?hl=vi`,
        {
          signal: controller.signal,
          headers: {
            Accept: "application/json",
            "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
          },
        }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      const rawList = Array.isArray(data?.playlists)
        ? data.playlists
        : Array.isArray(data)
        ? data
        : [];
      if (rawList.length > 0) {
        const mapped = rawList
          .filter((p) => p && p.playlistId)
          .map((p) => {
            const known = KNOWN_VN_PLAYLIST_MAP.get(p.playlistId);
            return {
              id: p.playlistId,
              playlistId: p.playlistId,
              type: "playlist",
              url: `/playlist?list=${p.playlistId}`,
              name: p.title || known?.title || "Danh sách phát",
              title: p.title || known?.title || "Danh sách phát",
              thumbnail:
                p.playlistThumbnail ||
                known?.thumbnail ||
                (p.videos?.[0]?.videoId
                  ? `https://i.ytimg.com/vi/${p.videos[0].videoId}/hqdefault.jpg`
                  : ""),
              videos: p.videoCount > 0 ? p.videoCount : known?.videoCount || 0,
              videoCount: p.videoCount > 0 ? p.videoCount : known?.videoCount || 0,
              uploaderName: p.author || knownChannel?.name || "",
              uploaderId: p.authorId || cleanId,
              uploaderUrl: p.authorUrl || `/channel/${cleanId}`,
              uploaderVerified: Boolean(p.authorVerified || knownChannel),
              isVnLicensed: Boolean(knownChannel),
            };
          });
        return setCache(cacheKey, mapped);
      }
    } catch {}
  }

  // Fallback sang featuredPlaylists đã xác thực nếu là kênh VN bản quyền
  if (knownChannel && knownChannel.featuredPlaylists.length > 0) {
    const curated = knownChannel.featuredPlaylists.map((p) => ({
      id: p.playlistId,
      playlistId: p.playlistId,
      type: "playlist",
      url: `/playlist?list=${p.playlistId}`,
      name: p.title,
      title: p.title,
      thumbnail: p.thumbnail,
      videos: p.videoCount,
      videoCount: p.videoCount,
      uploaderName: knownChannel.name,
      uploaderId: knownChannel.id,
      uploaderUrl: `/channel/${knownChannel.id}`,
      uploaderVerified: true,
      isVnLicensed: true,
    }));
    return setCache(cacheKey, curated);
  }

  return [];
};

/**
 * Tìm nội dung bản quyền Việt Nam (POPS Anime, POPS Kids, Muse VN, Ani-One VN)
 * khi người dùng gõ từ khóa liên quan tới Naruto, Conan, Doraemon, Pokémon, POPS...
 */
async function resolveVnLicensedMatches(query, filter = "all") {
  const normQ = removeVietnameseAccents(query);
  if (!normQ || normQ.length < 2) return [];

  const tokens = normQ
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !["tap", "full", "hd", "sub", "viet", "cua", "tren"].includes(w));

  // Tìm kênh VN bản quyền khớp với từ khóa
  const matchedChannels = VN_LICENSED_CHANNELS.filter((ch) =>
    ch.keywords.some((kw) => normQ.includes(kw) || tokens.some((t) => kw.includes(t) && t.length >= 4))
  );

  if (matchedChannels.length === 0) return [];

  const boosted = [];
  const seenIds = new Set();

  const pushUnique = (item) => {
    const key = item.playlistId || item.id || item.url;
    if (!key || seenIds.has(key)) return;
    seenIds.add(key);
    boosted.push(item);
  };

  // 1. Đưa các playlist đã xác thực khớp từ khóa lên ngay lập tức (0ms!)
  if (filter === "all" || filter === "playlists" || filter === "videos") {
    matchedChannels.forEach((ch) => {
      (ch.featuredPlaylists || []).forEach((pl) => {
        const plText = removeVietnameseAccents(`${pl.title} ${(pl.keywords || []).join(" ")} ${ch.name}`);
        const score = tokens.reduce((acc, t) => (plText.includes(t) ? acc + 1 : acc), 0);
        if (score > 0 || normQ.includes(removeVietnameseAccents(ch.name).replace(/\s+/g, ""))) {
          pushUnique({
            id: pl.playlistId,
            playlistId: pl.playlistId,
            type: "playlist",
            url: `/playlist?list=${pl.playlistId}`,
            name: pl.title,
            title: pl.title,
            thumbnail: pl.thumbnail,
            videos: pl.videoCount,
            videoCount: pl.videoCount,
            uploaderName: ch.name,
            uploaderId: ch.id,
            uploaderUrl: `/channel/${ch.id}`,
            uploaderVerified: true,
            isVnLicensed: true,
            _matchScore: score + 5,
          });
        }
      });
    });
  }

  // 2. Gọi song song Invidious /channels/:id/playlists để tìm thêm các playlist bản quyền khác khớp từ khóa
  try {
    const channelPlaylistBatches = await Promise.allSettled(
      matchedChannels.slice(0, 2).map((ch) => fetchChannelPlaylists(ch.id))
    );
    channelPlaylistBatches.forEach((res) => {
      if (res.status !== "fulfilled" || !Array.isArray(res.value)) return;
      res.value.forEach((pl) => {
        const plText = removeVietnameseAccents(`${pl.title} ${pl.uploaderName}`);
        const score = tokens.reduce((acc, t) => (plText.includes(t) ? acc + 1 : acc), 0);
        if (score > 0) {
          pushUnique({ ...pl, isVnLicensed: true, _matchScore: score + 2 });
        }
      });
    });
  } catch {}

  // 3. Nếu user tìm đích danh tên kênh (vd: "popsanime", "pops kids", "muse") -> thêm thẻ Kênh chính chủ
  if (filter === "all" || filter === "channels") {
    matchedChannels.forEach((ch) => {
      const chNorm = removeVietnameseAccents(ch.name);
      const compactName = chNorm.replace(/\s+/g, "");
      if (
        normQ.includes(chNorm) ||
        normQ.includes(compactName) ||
        normQ.includes("pops") ||
        normQ.includes("muse") ||
        normQ.includes("anione") ||
        normQ.includes("ani-one")
      ) {
        pushUnique({
          id: ch.id,
          type: "channel",
          url: `/channel/${ch.id}`,
          name: ch.name,
          title: ch.name,
          uploaderName: ch.name,
          uploaderId: ch.id,
          description: ch.description,
          verified: true,
          uploaderVerified: true,
          thumbnail: ch.featuredPlaylists?.[0]?.thumbnail || "",
          isVnLicensed: true,
          _matchScore: 20,
        });
      }
    });
  }

  boosted.sort((a, b) => (b._matchScore || 0) - (a._matchScore || 0));
  return boosted.slice(0, 10);
}

// 2. Search (Ưu tiên Hạng #1 Invidious region=VN ~808ms -> Piped ~1383ms + VN Licensed Anime/Kids Resolver)
export const fetchSearch = async (query, filter = "all", region = "VN") => {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) return { items: [], nextpage: null };

  const cacheKey = `search:${cleanQuery.toLowerCase()}:${filter}:${region}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const q = encodeURIComponent(cleanQuery);
  const invType =
    filter === "videos"
      ? "video"
      : filter === "channels"
      ? "channel"
      : filter === "playlists"
      ? "playlist"
      : "all";

  // Chạy song song: 1) VN Licensed Booster (POPS Anime / POPS Kids / Muse VN)  2) Search chính
  const vnPromise =
    region === "VN"
      ? resolveVnLicensedMatches(cleanQuery, filter).catch(() => [])
      : Promise.resolve([]);

  const mainSearchPromise = (async () => {
    // Hạng #1: Invidious (~808ms, truyền kèm region=VN)
    for (const host of INVIDIOUS_HOSTS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        const res = await fetch(
          `${host}/search?q=${q}&type=${invType}&region=${encodeURIComponent(region)}&hl=vi`,
          {
            signal: controller.signal,
            headers: {
              Accept: "application/json",
              "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
            },
          }
        );
        clearTimeout(timer);
        if (!res.ok) continue;
        const list = await res.json();
        if (Array.isArray(list) && list.length > 0) {
          return {
            items: list.map((item) => {
              if (item.type === "playlist" || item.playlistId) {
                return {
                  id: item.playlistId,
                  playlistId: item.playlistId,
                  type: "playlist",
                  url: `/playlist?list=${item.playlistId}`,
                  name: item.title,
                  title: item.title,
                  thumbnail:
                    item.playlistThumbnail ||
                    (item.videos?.[0]?.videoId
                      ? `https://i.ytimg.com/vi/${item.videos[0].videoId}/hqdefault.jpg`
                      : ""),
                  videos: item.videoCount || 0,
                  videoCount: item.videoCount || 0,
                  uploaderName: item.author || "",
                  uploaderId: item.authorId || "",
                  uploaderUrl: item.authorUrl || "",
                  uploaderVerified: Boolean(item.authorVerified),
                };
              }
              if (item.type === "channel") {
                return {
                  id: item.authorId,
                  type: "channel",
                  url: `/channel/${item.authorId}`,
                  name: item.author,
                  title: item.author,
                  uploaderName: item.author,
                  uploaderId: item.authorId,
                  subscribers: item.subCount || 0,
                  verified: Boolean(item.authorVerified),
                  description: item.description || "",
                  thumbnail:
                    item.authorThumbnails?.[item.authorThumbnails.length - 1]?.url ||
                    item.authorThumbnails?.[0]?.url ||
                    "",
                };
              }
              return {
                id: item.videoId || item.authorId,
                url: item.videoId ? `/watch?v=${item.videoId}` : item.authorUrl,
                type: item.type || "stream",
                title: item.title || item.author,
                thumbnail: item.videoId
                  ? `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`
                  : item.authorThumbnails?.[0]?.url || "",
                uploaderName: item.author,
                uploaderId: item.authorId,
                uploaderUrl: item.authorUrl,
                uploaderVerified: Boolean(item.authorVerified),
                uploaderAvatar:
                  item.authorThumbnails?.[item.authorThumbnails.length - 1]?.url ||
                  item.authorThumbnails?.[0]?.url,
                duration: item.lengthSeconds,
                views:
                  item.viewCount !== undefined
                    ? item.viewCount
                    : item.viewCountText,
                uploadedDate: item.published
                  ? new Date(item.published * 1000).toISOString()
                  : item.publishedText || "",
              };
            }),
            nextpage: null,
          };
        }
      } catch {}
    }

    // Hạng #2: Piped (~1383ms)
    try {
      const data = await pipedFetch(
        `/search?q=${q}&filter=${encodeURIComponent(filter)}`,
        { timeout: 5000 }
      );
      if (data && (Array.isArray(data.items) || Array.isArray(data))) {
        return Array.isArray(data) ? { items: data, nextpage: null } : data;
      }
    } catch {}

    return { items: [], nextpage: null };
  })();

  const [vnMatches, mainRes] = await Promise.all([vnPromise, mainSearchPromise]);
  const rawItems = Array.isArray(mainRes?.items) ? mainRes.items : [];

  // Gộp kết quả: 1) Nội dung bản quyền VN lên đầu  2) Kết quả bình thường  3) Đẩy kênh ngoại khóa vùng VN xuống cuối
  const seen = new Set();
  const topVn = [];
  const normal = [];
  const geoDemoted = [];

  vnMatches.forEach((item) => {
    const key = item.playlistId || item.id || item.url;
    if (key && !seen.has(key)) {
      seen.add(key);
      topVn.push(item);
    }
  });

  rawItems.forEach((item) => {
    const key = item.playlistId || item.id || item.url;
    if (!key || seen.has(key)) return;
    seen.add(key);

    if (
      region === "VN" &&
      item.type !== "channel" &&
      isGeoRestrictedForeignChannel(item.uploaderName || item.author, item.title)
    ) {
      geoDemoted.push({ ...item, mayBeGeoRestricted: true });
    } else {
      normal.push(item);
    }
  });

  const finalResult = {
    items: [...topVn, ...normal, ...geoDemoted],
    nextpage: mainRes?.nextpage || null,
  };

  return setCache(cacheKey, finalResult);
};

// Helper Google Suggest JSONP (~204ms, không dính CORS trên trình duyệt)
function fetchGoogleSuggestJsonp(query, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      reject(new Error("No DOM"));
      return;
    }
    const cbName = `__tecede_piped_sug_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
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
        const raw = Array.isArray(payload?.[1]) ? payload[1] : [];
        const items = raw
          .map((e) => (Array.isArray(e) ? e[0] : e))
          .filter((s) => typeof s === "string" && s.trim().length > 0);
        resolve(items.slice(0, 8));
      } catch (err) {
        reject(err);
      }
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error("JSONP error"));
    };

    script.src = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=vi&oe=utf-8&q=${encodeURIComponent(
      query
    )}&callback=${cbName}`;
    document.body.appendChild(script);
  });
}

// 3. Search Suggestions (Hạng #1 Google Suggest JSONP ~204ms -> Piped ~1286ms -> Invidious)
export const fetchSuggestions = async (query) => {
  const clean = (query || "").trim();
  if (!clean) return [];

  try {
    const list = await fetchGoogleSuggestJsonp(clean, 2000);
    if (list.length > 0) return list;
  } catch {}

  try {
    const data = await pipedFetch(
      `/suggestions?query=${encodeURIComponent(clean)}`,
      { timeout: 3000 }
    );
    if (Array.isArray(data) && data.length > 0) return data.slice(0, 8);
  } catch {}

  for (const host of INVIDIOUS_HOSTS) {
    try {
      const res = await fetch(
        `${host}/search/suggestions?q=${encodeURIComponent(clean)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (res.ok) {
        const d = await res.json();
        if (Array.isArray(d?.suggestions) && d.suggestions.length > 0) {
          return d.suggestions.slice(0, 8);
        }
      }
    } catch {}
  }

  return [];
};

// 4. Video Metadata & Streams (Fast-first: oEmbed 111ms song song với Piped/Invidious timeout ngắn 2.5s)
export const fetchStreams = async (videoId) => {
  if (!videoId) throw new Error("Mã video không hợp lệ.");

  const cacheKey = `streams:${videoId}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  // Chạy song song oEmbed siêu nhanh (~111ms) và Piped/Invidious timeout ngắn (2.5s)
  const oembedPromise = fetchOEmbed(videoId).catch(() => null);

  const richMetaPromise = (async () => {
    try {
      const pipedData = await pipedFetch(
        `/streams/${encodeURIComponent(videoId)}`,
        { timeout: 2200 }
      );
      if (pipedData && (pipedData.title || pipedData.videoStreams)) {
        return pipedData;
      }
    } catch {}

    for (const host of INVIDIOUS_HOSTS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2800);
        const res = await fetch(
          `${host}/videos/${encodeURIComponent(videoId)}`,
          { signal: controller.signal }
        );
        clearTimeout(timer);
        if (!res.ok) continue;

        const d = await res.json();
        if (d && (d.title || d.author)) {
          const authorThumb =
            d.authorThumbnails?.[d.authorThumbnails.length - 1]?.url ||
            d.authorThumbnails?.[0]?.url ||
            "";
          const uploadDate = d.published
            ? new Date(d.published * 1000).toISOString()
            : "";

          return {
            id: videoId,
            title: d.title,
            description:
              d.description || d.descriptionHtml?.replace(/<[^>]*>/g, "") || "",
            uploadDate: uploadDate || d.publishedText || "",
            uploader: d.author || "YouTube Creator",
            uploaderUrl:
              d.authorUrl || (d.authorId ? `/channel/${d.authorId}` : ""),
            uploaderId: d.authorId || d.author,
            uploaderAvatar: authorThumb,
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            duration: d.lengthSeconds || 0,
            views: d.viewCount || 0,
            likes: d.likeCount || 0,
            relatedStreams: Array.isArray(d.recommendedVideos)
              ? d.recommendedVideos.map((r) => ({
                  id: r.videoId,
                  url: `/watch?v=${r.videoId}`,
                  title: r.title,
                  thumbnail: `https://i.ytimg.com/vi/${r.videoId}/hqdefault.jpg`,
                  uploaderName: r.author,
                  uploaderId: r.authorId,
                  uploaderUrl: r.authorUrl,
                  uploaderAvatar: r.authorThumbnails?.[0]?.url || "",
                  duration: r.lengthSeconds,
                  views:
                    r.viewCount !== undefined
                      ? r.viewCount
                      : r.viewCountText || r.views,
                  viewCountText: r.viewCountText,
                  uploadedDate: r.published
                    ? typeof r.published === "number"
                      ? new Date(r.published * 1000).toISOString()
                      : r.published
                    : r.publishedText || "",
                }))
              : [],
          };
        }
      } catch {}
    }
    return null;
  })();

  const rich = await richMetaPromise;
  if (rich) return setCache(cacheKey, rich);

  const oembed = await oembedPromise;
  if (oembed) {
    const rawAuthor = (oembed.author_url || "")
      .replace("https://www.youtube.com/", "")
      .replace("/channel/", "")
      .replace("/c/", "")
      .replace("/user/", "")
      .trim();

    return setCache(cacheKey, {
      id: videoId,
      title: oembed.title,
      uploader: oembed.author_name || "YouTube Creator",
      uploaderUrl: oembed.author_url || "",
      uploaderId: rawAuthor || oembed.author_name || "",
      uploaderAvatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(
        oembed.author_name || "Creator"
      )}&background=dc2626&color=ffffff&size=100`,
      thumbnailUrl:
        oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: 0,
      views: 0,
      likes: 0,
      description: "",
      relatedStreams: [],
      isOEmbedFallback: true,
    });
  }

  throw new Error("Không thể tải thông tin video.");
};

// 5. Comments
export const fetchComments = async (videoId) => {
  return pipedFetch(`/comments/${encodeURIComponent(videoId)}`, { timeout: 3500 });
};

// 6. Next Page Comments
export const fetchNextComments = async (videoId, nextpage) => {
  const enc = encodeURIComponent(nextpage);
  return pipedFetch(
    `/nextpage/comments/${encodeURIComponent(videoId)}?nextpage=${enc}`,
    { timeout: 3500 }
  );
};

// 7. Channel (Hỗ trợ Channel ID UC..., Handle @..., tên kênh & fallback Invidious)
export const fetchChannel = async (channelIdOrHandle) => {
  if (!channelIdOrHandle) throw new Error("Mã kênh không hợp lệ.");

  const clean = decodeURIComponent(channelIdOrHandle)
    .trim()
    .replace(/^\/+/, "")
    .replace(/^channel\//, "");

  const cacheKey = `channel:${clean}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const knownVn = VN_LICENSED_CHANNELS.find(
    (c) =>
      c.id === clean ||
      c.handle.toLowerCase() === clean.toLowerCase() ||
      removeVietnameseAccents(c.name) === removeVietnameseAccents(clean)
  );
  const targetId = knownVn ? knownVn.id : clean;

  // Nếu là UC... chuẩn 24 ký tự -> thử Invidious & Piped
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(targetId)) {
    for (const host of INVIDIOUS_HOSTS) {
      try {
        const res = await fetch(
          `${host}/channels/${encodeURIComponent(targetId)}`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (res.ok) {
          const d = await res.json();
          if (d && (d.author || d.authorId)) {
            const mapped = {
              id: d.authorId || targetId,
              name: d.author || knownVn?.name || targetId,
              avatarUrl:
                d.authorThumbnails?.[d.authorThumbnails.length - 1]?.url ||
                d.authorThumbnails?.[0]?.url ||
                "",
              bannerUrl:
                d.authorBanners?.[0]?.url || "",
              subscriberCount: d.subCount || 0,
              verified: Boolean(d.authorVerified || knownVn),
              description: d.description || knownVn?.description || "",
              relatedStreams: Array.isArray(d.latestVideos)
                ? d.latestVideos.map((v) => ({
                    id: v.videoId,
                    videoId: v.videoId,
                    url: `/watch?v=${v.videoId}`,
                    title: v.title,
                    thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
                    uploaderName: v.author || d.author,
                    uploaderId: v.authorId || targetId,
                    views: v.viewCount,
                    duration: v.lengthSeconds,
                    uploadedDate: v.published ? v.published * 1000 : v.publishedText || "",
                  }))
                : [],
              tabs: [],
            };
            return setCache(cacheKey, mapped);
          }
        }
      } catch {}
    }

    try {
      const data = await pipedFetch(`/channel/${encodeURIComponent(targetId)}`, {
        timeout: 4500,
      });
      if (data && (data.name || data.id)) return setCache(cacheKey, data);
    } catch {}
  }

  // Fallback sang thông tin kênh VN đã biết nếu có
  if (knownVn) {
    return setCache(cacheKey, {
      id: knownVn.id,
      name: knownVn.name,
      avatarUrl: knownVn.featuredPlaylists?.[0]?.thumbnail || "",
      subscriberCount: 0,
      verified: true,
      description: knownVn.description,
      relatedStreams: [],
      tabs: [],
    });
  }

  // Nếu là handle @... hoặc tên kênh -> tìm qua fetchSearch
  try {
    const searchRes = await fetchSearch(clean, "channels", "VN");
    if (searchRes && Array.isArray(searchRes.items) && searchRes.items.length > 0) {
      const match = searchRes.items[0];
      const realId =
        match.uploaderId ||
        match.id ||
        (match.url || "")
          .replace("/channel/", "")
          .replace("/c/", "")
          .replace("/user/", "")
          .trim();

      if (/^UC[a-zA-Z0-9_-]{22}$/.test(realId)) {
        try {
          const chData = await pipedFetch(
            `/channel/${encodeURIComponent(realId)}`,
            { timeout: 4000 }
          );
          if (chData && (chData.name || chData.id)) {
            return setCache(cacheKey, chData);
          }
        } catch {}
      }

      return setCache(cacheKey, {
        id: realId || clean,
        name: match.name || match.title || clean,
        avatarUrl: match.thumbnail,
        subscriberCount: match.subscribers || 0,
        verified: match.verified || false,
        description: match.description || "",
        relatedStreams: [],
      });
    }
  } catch {}

  return pipedFetch(`/channel/${encodeURIComponent(targetId)}`);
};

// 7.5 Channel Videos (Invidious + continuation)
export const fetchChannelVideos = async (channelId, continuation = null) => {
  if (!channelId) return { videos: [], continuation: null };
  const cleanId = decodeURIComponent(channelId)
    .trim()
    .replace(/^\/+/, "")
    .replace(/^channel\//, "");

  for (const host of INVIDIOUS_HOSTS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const url = continuation
        ? `${host}/channels/${encodeURIComponent(
            cleanId
          )}/videos?continuation=${encodeURIComponent(continuation)}`
        : `${host}/channels/${encodeURIComponent(cleanId)}/videos`;

      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
        },
      });
      clearTimeout(timer);
      if (!res.ok) continue;

      const data = await res.json();
      const rawVideos = data?.videos || (Array.isArray(data) ? data : []);
      if (rawVideos.length > 0) {
        return {
          videos: rawVideos.map((v) => ({
            id: v.videoId,
            videoId: v.videoId,
            title: v.title,
            thumbnail:
              v.videoThumbnails && v.videoThumbnails[0]?.url?.startsWith("http")
                ? v.videoThumbnails[0].url
                : `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
            uploaderName: v.author,
            uploaderId: v.authorId,
            views: v.viewCount,
            duration: v.lengthSeconds,
            uploadedDate: v.published ? v.published * 1000 : v.publishedText || "",
          })),
          continuation: data?.continuation || null,
        };
      }
    } catch {}
  }

  return { videos: [], continuation: null };
};

// 8. Channel Tab (Shorts, Playlists, Livestreams)
export const fetchChannelTab = async (tabData) => {
  if (!tabData) return { content: [] };
  const encoded = encodeURIComponent(tabData);
  return pipedFetch(`/channels/tabs?data=${encoded}`, { timeout: 4500 });
};

// 9. Playlist Details (Chạy song song Invidious & Piped để lấy đầy đủ 200–1000+ tập nhanh nhất + hỗ trợ Native Embed fallback)
const dedupePlaylistStreams = (streams = []) => {
  const seen = new Set();
  const out = [];
  for (const item of streams) {
    if (!item) continue;
    const id = item.id || extractVideoId(item.url);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ ...item, id });
  }
  return out;
};

export const updatePlaylistCache = (playlistId, data) => {
  if (!playlistId || !data) return;
  const cleanId = extractPlaylistId(String(playlistId).trim());
  setCache(`playlist:${cleanId}`, data);
};

export const fetchPlaylist = async (playlistId) => {
  if (!playlistId) throw new Error("Mã danh sách phát không hợp lệ.");
  const cleanId = extractPlaylistId(String(playlistId).trim());

  const cacheKey = `playlist:${cleanId}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const knownMeta = KNOWN_VN_PLAYLIST_MAP.get(cleanId) || null;

  // Nguồn A: Invidious (ưu tiên khi có video vì hỗ trợ tiêu đề tiếng Việt hl=vi & phân trang ?page=N)
  const fetchFromInvidious = async () => {
    let emptyMeta = null;
    for (const host of INVIDIOUS_HOSTS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6500);
        const res = await fetch(
          `${host}/playlists/${encodeURIComponent(cleanId)}?hl=vi`,
          {
            signal: controller.signal,
            headers: {
              Accept: "application/json",
              "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
            },
          }
        );
        clearTimeout(timer);
        if (!res.ok) continue;

        const data = await res.json();
        if (data && Array.isArray(data.videos) && data.videos.length > 0) {
          const relatedStreams = dedupePlaylistStreams(
            data.videos
              .filter((v) => v && v.videoId)
              .map((v, idx) => ({
                id: v.videoId,
                url: `/watch?v=${v.videoId}`,
                title: v.title || `Tập #${idx + 1}`,
                thumbnail:
                  v.videoThumbnails && v.videoThumbnails[0]?.url?.startsWith("http")
                    ? v.videoThumbnails[0].url
                    : `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
                uploaderName: v.author || data.author || knownMeta?.uploader || "",
                uploaderUrl: v.authorUrl || data.authorUrl || knownMeta?.uploaderUrl || "",
                uploaderAvatar:
                  (data.authorThumbnails && data.authorThumbnails[0]?.url) || "",
                duration: v.lengthSeconds || 0,
                views: v.viewCount,
                index: typeof v.index === "number" ? v.index : idx,
              }))
          );

          const totalCount = data.videoCount || knownMeta?.videoCount || relatedStreams.length;
          const hasMoreInv = totalCount > relatedStreams.length && relatedStreams.length >= 20;

          return {
            source: "invidious",
            hasVideos: relatedStreams.length > 0,
            payload: {
              id: cleanId,
              name: data.title || knownMeta?.title || "Danh sách phát",
              uploader: data.author || knownMeta?.uploader || "YouTube Creator",
              uploaderUrl:
                data.authorUrl ||
                (data.authorId ? `/channel/${data.authorId}` : knownMeta?.uploaderUrl || ""),
              uploaderAvatar:
                (data.authorThumbnails && data.authorThumbnails[0]?.url) || "",
              description: data.description || "",
              videos: totalCount,
              relatedStreams,
              nextpage: hasMoreInv ? "inv:2" : null,
              isNativeEmbedFallback: false,
            },
          };
        }

        if (data && (data.videoCount > 0 || data.title)) {
          emptyMeta = {
            name: data.title || knownMeta?.title || "",
            uploader: data.author || knownMeta?.uploader || "",
            uploaderUrl: data.authorUrl || knownMeta?.uploaderUrl || "",
            uploaderAvatar: (data.authorThumbnails && data.authorThumbnails[0]?.url) || "",
            description: data.description || "",
            videos: data.videoCount || knownMeta?.videoCount || 0,
          };
        }
      } catch {}
    }
    return { source: "invidious", hasVideos: false, meta: emptyMeta };
  };

  // Nguồn B: Piped (lấy được cả các playlist 500+ tập như Naruto Shippuden 541 tập có nextpage!)
  const fetchFromPiped = async () => {
    try {
      const pipedData = await pipedFetch(
        `/playlists/${encodeURIComponent(cleanId)}`,
        { timeout: 6000 }
      );
      if (pipedData && Array.isArray(pipedData.relatedStreams) && pipedData.relatedStreams.length > 0) {
        const relatedStreams = dedupePlaylistStreams(pipedData.relatedStreams);
        return {
          source: "piped",
          hasVideos: relatedStreams.length > 0,
          payload: {
            ...pipedData,
            id: cleanId,
            name: pipedData.name || knownMeta?.title || "Danh sách phát",
            uploader: pipedData.uploader || knownMeta?.uploader || "YouTube Creator",
            uploaderUrl: pipedData.uploaderUrl || knownMeta?.uploaderUrl || "",
            videos: pipedData.videos || knownMeta?.videoCount || relatedStreams.length,
            relatedStreams,
            nextpage: pipedData.nextpage || null,
            isNativeEmbedFallback: false,
          },
        };
      }
      if (pipedData && (pipedData.videos > 0 || pipedData.name)) {
        return {
          source: "piped",
          hasVideos: false,
          meta: {
            name: pipedData.name || knownMeta?.title || "",
            uploader: pipedData.uploader || knownMeta?.uploader || "",
            uploaderUrl: pipedData.uploaderUrl || knownMeta?.uploaderUrl || "",
            uploaderAvatar: pipedData.uploaderAvatar || "",
            description: pipedData.description || "",
            videos: pipedData.videos || knownMeta?.videoCount || 0,
          },
        };
      }
    } catch {}
    return { source: "piped", hasVideos: false, meta: null };
  };

  // Chạy song song cả 2 nguồn:
  // - Nếu Invidious có video trước -> dùng ngay (tiêu đề tiếng Việt)
  // - Nếu Piped có video trước -> chờ tối đa 1.4s xem Invidious có trả về tiếng Việt không, nếu không dùng Piped ngay!
  const invPromise = fetchFromInvidious();
  const pipedPromise = fetchFromPiped();

  const first = await Promise.race([
    invPromise.then((r) => ({ who: "inv", res: r })),
    pipedPromise.then((r) => ({ who: "piped", res: r })),
  ]);

  if (first.who === "inv" && first.res.hasVideos) {
    return setCache(cacheKey, first.res.payload);
  }

  if (first.who === "piped" && first.res.hasVideos) {
    const invQuick = await Promise.race([
      invPromise,
      new Promise((resolve) => setTimeout(() => resolve(null), 1400)),
    ]);
    if (invQuick && invQuick.hasVideos) {
      return setCache(cacheKey, invQuick.payload);
    }
    return setCache(cacheKey, first.res.payload);
  }

  // Nguồn về trước không có video (rỗng/lỗi) -> đợi nguồn còn lại
  const other = first.who === "inv" ? await pipedPromise : await invPromise;
  if (other && other.hasVideos) {
    return setCache(cacheKey, other.payload);
  }

  // Cả 2 nguồn đều không trả về danh sách tập -> fallback YouTube Native Playlist Embed (videoseries)
  const fallbackMeta = first.res?.meta || other?.meta || null;
  return setCache(cacheKey, {
    id: cleanId,
    name: fallbackMeta?.name || knownMeta?.title || "Danh sách phát YouTube",
    uploader: fallbackMeta?.uploader || knownMeta?.uploader || "YouTube",
    uploaderUrl: fallbackMeta?.uploaderUrl || knownMeta?.uploaderUrl || "",
    uploaderAvatar: fallbackMeta?.uploaderAvatar || "",
    description: fallbackMeta?.description || "",
    videos: fallbackMeta?.videos || knownMeta?.videoCount || 0,
    relatedStreams: [],
    nextpage: null,
    isNativeEmbedFallback: true,
  });
};

// 9.5 Tải trang tiếp theo của Playlist (hỗ trợ playlist 300–1000+ tập trên cả Piped & Invidious)
export const fetchNextPlaylistPage = async (playlistId, nextpage) => {
  if (!playlistId || !nextpage) return { relatedStreams: [], nextpage: null };
  const cleanId = extractPlaylistId(String(playlistId).trim());

  if (String(nextpage).startsWith("inv:")) {
    const pageNum = parseInt(String(nextpage).replace("inv:", ""), 10) || 2;
    for (const host of INVIDIOUS_HOSTS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7500);
        const res = await fetch(
          `${host}/playlists/${encodeURIComponent(cleanId)}?page=${pageNum}&hl=vi`,
          {
            signal: controller.signal,
            headers: {
              Accept: "application/json",
              "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
            },
          }
        );
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        const vids = Array.isArray(data?.videos) ? data.videos : [];
        if (vids.length > 0) {
          const relatedStreams = dedupePlaylistStreams(
            vids
              .filter((v) => v && v.videoId)
              .map((v, idx) => ({
                id: v.videoId,
                url: `/watch?v=${v.videoId}`,
                title: v.title || `Tập #${idx + 1}`,
                thumbnail:
                  v.videoThumbnails && v.videoThumbnails[0]?.url?.startsWith("http")
                    ? v.videoThumbnails[0].url
                    : `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
                uploaderName: v.author || data.author || "",
                uploaderUrl: v.authorUrl || data.authorUrl || "",
                duration: v.lengthSeconds || 0,
                views: v.viewCount,
              }))
          );
          return {
            relatedStreams,
            nextpage: relatedStreams.length >= 20 ? `inv:${pageNum + 1}` : null,
          };
        }
      } catch {}
    }
    return { relatedStreams: [], nextpage: null };
  }

  try {
    const data = await pipedFetch(
      `/nextpage/playlists/${encodeURIComponent(cleanId)}?nextpage=${encodeURIComponent(
        nextpage
      )}`,
      { timeout: 6500 }
    );
    return {
      relatedStreams: dedupePlaylistStreams(
        Array.isArray(data?.relatedStreams) ? data.relatedStreams : []
      ),
      nextpage: data?.nextpage || null,
    };
  } catch {
    return { relatedStreams: [], nextpage: null };
  }
};

// 10. SponsorBlock segments
export const fetchSponsors = async (videoId) => {
  try {
    const data = await pipedFetch(
      `/sponsors/${encodeURIComponent(videoId)}?category=%5B%22sponsor%22%5D`,
      { timeout: 3000 }
    );
    return data?.segments || [];
  } catch {
    return [];
  }
};

/* ==========================================================================
   FORMAT HELPER UTILITIES
   ========================================================================== */

export const extractPlaylistId = (input) => {
  if (!input || typeof input !== "string") return "";
  const str = input.trim();
  const listMatch = str.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
  if (listMatch) return listMatch[1];
  if (str.includes("/playlist/")) {
    return str.replace(/^.*\/playlist\//, "").split(/[?&]/)[0];
  }
  return str.replace(/^\/+/, "");
};

export const parseYouTubeInput = (input) => {
  if (!input || typeof input !== "string") return null;
  const str = input.trim();

  const playlistMatch = str.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
  if (playlistMatch && (str.includes("playlist") || !str.includes("v="))) {
    return { type: "playlist", id: playlistMatch[1] };
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) {
    return { type: "video", id: str };
  }

  const youtuBeMatch = str.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
  if (youtuBeMatch) {
    return { type: "video", id: youtuBeMatch[1] };
  }

  const watchMatch = str.match(/[?&]v=([a-zA-Z0-9_-]{11})/i);
  if (watchMatch) {
    const listId = playlistMatch ? playlistMatch[1] : null;
    return { type: "video", id: watchMatch[1], playlistId: listId };
  }

  const shortsMatch = str.match(/shorts\/([a-zA-Z0-9_-]{11})/i);
  if (shortsMatch) {
    return { type: "video", id: shortsMatch[1] };
  }

  const embedMatch = str.match(/embed\/([a-zA-Z0-9_-]{11})/i);
  if (embedMatch) {
    return { type: "video", id: embedMatch[1] };
  }

  if (/^(PL|OLAK5uy_|UU|FL|RD)[a-zA-Z0-9_-]{10,}$/i.test(str)) {
    return { type: "playlist", id: str };
  }

  return null;
};

export const extractVideoId = (url) => {
  if (!url) return "";
  const parsed = parseYouTubeInput(url);
  if (parsed && parsed.id) return parsed.id;
  if (url.includes("v=")) {
    return url.split("v=")[1].split("&")[0];
  }
  if (url.startsWith("/watch?v=")) {
    return url.replace("/watch?v=", "");
  }
  return url;
};

export const cleanImageUrl = (url, fallbackVideoId = null) => {
  if (!url || typeof url !== "string") {
    return fallbackVideoId
      ? `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg`
      : "";
  }
  const trimmed = url.trim();

  if (trimmed.includes("host=")) {
    try {
      const parsed = new URL(
        trimmed.startsWith("http") ? trimmed : `https://dummy.com${trimmed}`
      );
      const host = parsed.searchParams.get("host");
      if (host) {
        return `https://${host}${parsed.pathname}`;
      }
    } catch {}
  }

  if (trimmed.startsWith("/vi/")) {
    return `https://i.ytimg.com${trimmed}`;
  }

  const matchVi = trimmed.match(/\/vi\/([a-zA-Z0-9_-]{11})\//);
  if (matchVi) {
    return `https://i.ytimg.com/vi/${matchVi[1]}/hqdefault.jpg`;
  }

  return trimmed;
};

export const formatViews = (views) => {
  if (views === null || views === undefined) return "";

  if (typeof views === "string") {
    const trimmed = views.trim();
    if (!trimmed) return "";

    const matchSuffix = trimmed.match(/^([\d.,]+)\s*([bBmMkK]|tr|tỷ|n)?/i);
    if (matchSuffix && matchSuffix[2]) {
      const val = parseFloat(matchSuffix[1].replace(/,/g, "."));
      const suffix = matchSuffix[2].toUpperCase();
      if (!isNaN(val)) {
        if (suffix === "B" || suffix === "TỶ") return `${val} Tỷ lượt xem`;
        if (suffix === "M" || suffix === "TR") return `${val} Tr lượt xem`;
        if (suffix === "K" || suffix === "N") return `${val} N lượt xem`;
      }
    }

    const cleanNum = Number(trimmed.replace(/[^\d.-]/g, ""));
    if (!isNaN(cleanNum) && cleanNum > 0) {
      views = cleanNum;
    } else if (trimmed.includes("lượt xem") || trimmed.includes("views")) {
      return trimmed.replace(/views?/gi, "lượt xem");
    }
  }

  const num = Number(views);
  if (isNaN(num) || num < 0) return "";
  if (num === 0) return "0 lượt xem";
  if (num >= 1_000_000_000) {
    return (
      (num / 1_000_000_000)
        .toFixed(1)
        .replace(/\.0$/, "")
        .replace(".", ",") + " Tỷ lượt xem"
    );
  }
  if (num >= 1_000_000) {
    return (
      (num / 1_000_000).toFixed(1).replace(/\.0$/, "").replace(".", ",") +
      " Tr lượt xem"
    );
  }
  if (num >= 1_000) {
    return (
      (num / 1_000).toFixed(1).replace(/\.0$/, "").replace(".", ",") +
      " N lượt xem"
    );
  }
  return num.toLocaleString("vi-VN") + " lượt xem";
};

export const formatDuration = (seconds) => {
  const sec = Math.floor(Number(seconds) || 0);
  if (sec <= 0) return "0:00";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n) => (n < 10 ? `0${n}` : `${n}`);
  if (h > 0) {
    return `${h}:${pad(m)}:${pad(s)}`;
  }
  return `${m}:${pad(s)}`;
};

export const formatTimeAgo = (dateInput) => {
  if (!dateInput) return "";

  if (
    typeof dateInput === "number" ||
    (!isNaN(Number(dateInput)) &&
      !String(dateInput).includes("-") &&
      !String(dateInput).includes("/") &&
      !String(dateInput).includes(" "))
  ) {
    let num = Number(dateInput);
    if (num > 0) {
      if (num < 10_000_000_000) num = num * 1000;
      dateInput = new Date(num);
    }
  }

  try {
    let parseTarget = dateInput;
    if (typeof dateInput === "string") {
      let str = dateInput.trim();
      if (str.endsWith("Z")) {
        str = str.replace(/\.\d+Z$/, "").replace(/Z$/, "") + "+07:00";
      } else if (!str.includes("+") && !str.includes("-", 10)) {
        str = str.replace(" ", "T") + "+07:00";
      }
      parseTarget = str;
    }

    const date =
      parseTarget instanceof Date ? parseTarget : new Date(parseTarget);
    if (!isNaN(date.getTime())) {
      const now = new Date();
      const diffSec = Math.floor((now - date) / 1000);
      if (diffSec < 60) return "Vừa xong";
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin} phút trước`;
      const diffHour = Math.floor(diffMin / 60);
      if (diffHour < 24) return `${diffHour} giờ trước`;
      const diffDay = Math.floor(diffHour / 24);
      if (diffDay < 7) return `${diffDay} ngày trước`;
      const diffWeek = Math.floor(diffDay / 7);
      if (diffWeek < 4) return `${diffWeek} tuần trước`;
      const diffMonth = Math.floor(diffDay / 30);
      if (diffMonth < 12) return `${diffMonth} tháng trước`;
      const diffYear = Math.floor(diffDay / 365);
      return `${diffYear} năm trước`;
    }
  } catch {}

  if (typeof dateInput === "string") {
    let text = dateInput.trim();
    if (text.includes("trước") || text.includes("Vừa xong")) return text;

    const enMatch = text.match(
      /(\d+)\s*(second|sec|minute|min|hour|hr|day|week|month|year)s?\s*ago/i
    );
    if (enMatch) {
      const count = Number(enMatch[1]);
      const unit = enMatch[2].toLowerCase();
      if (unit.startsWith("sec")) return "Vừa xong";
      if (unit.startsWith("min")) return `${count} phút trước`;
      if (unit.startsWith("hour") || unit.startsWith("hr"))
        return `${count} giờ trước`;
      if (unit.startsWith("day")) return `${count} ngày trước`;
      if (unit.startsWith("week")) return `${count * 7} ngày trước`;
      if (unit.startsWith("month")) return `${count} tháng trước`;
      if (unit.startsWith("year")) return `${count} năm trước`;
    }

    if (
      text.includes("منذ") ||
      text.includes("شهر") ||
      text.includes("يوم") ||
      text.includes("ساعة")
    ) {
      const numMatch = text.match(/\d+/);
      const count = numMatch ? Number(numMatch[0]) : 1;
      if (text.includes("ثانية") || text.includes("لحظة")) return "Vừa xong";
      if (text.includes("دقيقة") || text.includes("دقائق"))
        return `${count} phút trước`;
      if (text.includes("ساعة") || text.includes("ساعات"))
        return `${count} giờ trước`;
      if (text.includes("يوم") || text.includes("أيام"))
        return `${count} ngày trước`;
      if (text.includes("أسبوع") || text.includes("أسابيع"))
        return `${count} tuần trước`;
      if (text.includes("شهر") || text.includes("أشهر"))
        return `${count} tháng trước`;
      if (text.includes("عام") || text.includes("سنة") || text.includes("سنوات"))
        return `${count} năm trước`;
    }

    if (/streamed|live/i.test(text)) {
      return text
        .replace(/streamed/i, "Đã phát trực tiếp")
        .replace(/ago/i, "trước");
    }

    return text;
  }

  return "";
};

// 11. YouTube oEmbed (Siêu nhanh ~111ms, ưu tiên YouTube oEmbed + NoEmbed)
export const fetchOEmbed = async (videoId) => {
  if (!videoId) return null;
  const cacheKey = `oembed:${videoId}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(
        videoId
      )}&format=json`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (res.ok) {
      const data = await res.json();
      if (data && data.title) {
        return setCache(cacheKey, {
          title: data.title,
          author_name: data.author_name || "YouTube Creator",
          author_url: data.author_url || "",
          thumbnail_url:
            data.thumbnail_url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
      }
    }
  } catch {}

  try {
    const res = await fetch(
      `https://noembed.com/embed?url=https://www.youtube.com/watch?v=${encodeURIComponent(
        videoId
      )}`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (res.ok) {
      const data = await res.json();
      if (data && data.title) {
        return setCache(cacheKey, {
          title: data.title,
          author_name: data.author_name || "YouTube Creator",
          author_url: data.author_url || "",
          thumbnail_url:
            data.thumbnail_url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
      }
    }
  } catch {}

  return null;
};

/* ==========================================================================
   WATCH HISTORY & RECOMMENDATION UTILITIES
   ========================================================================== */

const STORAGE_HISTORY_KEY = "tecede_yt_history";

export const getWatchHistory = () => {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveWatchHistory = (videoItem) => {
  if (typeof window === "undefined" || !videoItem) return;
  const id = videoItem.id || extractVideoId(videoItem.url);
  if (!id) return;

  try {
    let history = getWatchHistory();
    history = history.filter((item) => (item.id || item.videoId) !== id);
    history.unshift({
      id,
      title: videoItem.title || "Video",
      uploader:
        videoItem.uploader || videoItem.uploaderName || "YouTube Creator",
      uploaderAvatar: videoItem.uploaderAvatar,
      thumbnail:
        videoItem.thumbnail ||
        videoItem.thumbnailUrl ||
        `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      duration: videoItem.duration,
      views: videoItem.views,
      watchedAt: Date.now(),
    });
    if (history.length > 30) history = history.slice(0, 30);
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
  } catch {}
};

export const clearWatchHistory = () => {
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_HISTORY_KEY);
  }
};

export const getRecommendationKeywords = (customHistory = null) => {
  const history =
    Array.isArray(customHistory) && customHistory.length > 0
      ? customHistory
      : getWatchHistory();
  if (!history || history.length === 0) return [];

  const keywords = [];
  const seen = new Set();

  const isInvalidKeyword = (str) => {
    if (!str || typeof str !== "string") return true;
    const s = str.trim().toLowerCase();
    if (s.length < 2) return true;
    if (/^[\s\-_–—.,;:!?'"()[\]{}#@&*+=/\\|0-9]+$/.test(s)) return true;
    const banned = [
      "video",
      "youtube",
      "creator",
      "youtube creator",
      "undefined",
      "null",
      "chủ đề",
      "music video",
      "official",
      "official video",
      "official audio",
    ];
    return banned.includes(s);
  };

  history.slice(0, 5).forEach((h) => {
    const rawChannel = (
      h.uploader ||
      h.channel_title ||
      h.uploaderName ||
      ""
    ).trim();
    if (!isInvalidKeyword(rawChannel) && !seen.has(rawChannel.toLowerCase())) {
      seen.add(rawChannel.toLowerCase());
      keywords.push(rawChannel);
    }
  });

  history.slice(0, 5).forEach((h) => {
    if (h.title && typeof h.title === "string") {
      const cleanTitle = h.title
        .replace(/[[\]()|#\-_–—]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const words = cleanTitle
        .split(/\s+/)
        .filter((w) => w.length > 2 && !isInvalidKeyword(w));
      if (words.length >= 2) {
        const phrase = words.slice(0, 3).join(" ").trim();
        if (!isInvalidKeyword(phrase) && !seen.has(phrase.toLowerCase())) {
          seen.add(phrase.toLowerCase());
          keywords.push(phrase);
        }
      }
    }
  });

  return keywords
    .filter((k) => typeof k === "string" && k.trim().length >= 2)
    .slice(0, 6);
};
