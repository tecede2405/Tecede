const subCache = new Map();
const pendingSubRequests = new Map();
const globalAiAudioCache = new Map(); // key: `${engine}:${voice}:${text}` -> blobUrl (LRU tối đa 80 câu)
const MAX_GLOBAL_AI_AUDIO = 80;

function getGlobalAiAudio(key) {
  if (!globalAiAudioCache.has(key)) return null;
  const val = globalAiAudioCache.get(key);
  globalAiAudioCache.delete(key);
  globalAiAudioCache.set(key, val);
  return val;
}

function setGlobalAiAudio(key, url) {
  if (!key || !url) return;
  if (globalAiAudioCache.has(key)) {
    const old = globalAiAudioCache.get(key);
    if (old !== url) URL.revokeObjectURL(old);
    globalAiAudioCache.delete(key);
  }
  globalAiAudioCache.set(key, url);
  while (globalAiAudioCache.size > MAX_GLOBAL_AI_AUDIO) {
    const oldestKey = globalAiAudioCache.keys().next().value;
    const oldestUrl = globalAiAudioCache.get(oldestKey);
    globalAiAudioCache.delete(oldestKey);
    if (oldestUrl) URL.revokeObjectURL(oldestUrl);
  }
}

export const EDGE_TTS_VOICES = [
  { id: "vi-VN-HoaiMyNeural", label: "Hoài My (Nữ - AI Natural)" },
  { id: "vi-VN-NamMinhNeural", label: "Nam Minh (Nam - AI Natural)" },
];

export const SELF_HOSTED_TTS_VOICES = [
  { id: "vi-VN-HoaiMyNeural", label: "Hoài My (Nữ - Edge AI)" },
  { id: "vi-VN-NamMinhNeural", label: "Nam Minh (Nam - Edge AI)" },
  { id: "google-vi", label: "Google Tiếng Việt (Nữ - Nhanh)" },
  { id: "piper_vais", label: "Piper VAIS1000 (AI Offline)" },
  { id: "piper_25h", label: "Piper 25Hours (AI Offline)" },
  { id: "piper_vivos", label: "Piper VIVOS (AI Offline)" },
];

const getEdgeTtsBaseUrl = () =>
  (process.env.REACT_APP_TTS_API_URL || "").replace(/\/$/, "");

const getSelfHostedTtsBaseUrl = () =>
  (process.env.REACT_APP_SELF_HOSTED_TTS_URL || "").replace(/\/$/, "");

const getAiBaseUrlForEngine = (engine) => {
  if (engine === "self") return getSelfHostedTtsBaseUrl();
  if (engine === "edge") return getEdgeTtsBaseUrl();
  return "";
};

export const isEdgeTtsConfigured = () => Boolean(getEdgeTtsBaseUrl());
export const isSelfHostedTtsConfigured = () => Boolean(getSelfHostedTtsBaseUrl());

let sharedAudioCtx = null;
const mediaSourceMap = new WeakMap();
let persistentEdgeAudio = null;
let edgeAudioUnlocked = false;
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

function getSharedEdgeAudio() {
  if (typeof window === "undefined") return null;
  if (!persistentEdgeAudio) {
    persistentEdgeAudio = new Audio();
    persistentEdgeAudio.preload = "auto";
    persistentEdgeAudio.setAttribute("playsinline", "");
  }
  return persistentEdgeAudio;
}

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockTtsAudio() {
  if (typeof window === "undefined") return;
  getAudioContext();

  // Mở khóa thẻ <audio> dùng chung cho iOS Safari ngay trong thao tác chạm của người dùng
  const audio = getSharedEdgeAudio();
  if (audio && !edgeAudioUnlocked) {
    edgeAudioUnlocked = true;
    try {
      audio.muted = true;
      audio.src = SILENT_WAV_DATA_URI;
      const p = audio.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          audio.pause();
          audio.muted = false;
        }).catch(() => {
          edgeAudioUnlocked = false;
          audio.muted = false;
        });
      } else {
        audio.muted = false;
      }
    } catch {
      edgeAudioUnlocked = false;
      audio.muted = false;
    }
  }

  // Mở khóa Web Speech API trên iOS Safari khi đang rảnh
  if (
    "speechSynthesis" in window &&
    !window.speechSynthesis.speaking &&
    !window.speechSynthesis.pending
  ) {
    try {
      const warmup = new SpeechSynthesisUtterance(" ");
      warmup.volume = 0;
      warmup.rate = 10;
      window.speechSynthesis.speak(warmup);
    } catch {}
  }
}

export function updateLiveTtsPlaybackRate(rate, videoEl = null) {
  const audio = persistentEdgeAudio;
  if (audio && !audio.paused) {
    const baseRate = typeof rate === "number" ? rate : 1.25;
    const videoSpeed = Number(videoEl?.playbackRate) || 1;
    audio.playbackRate = Math.min(2.0, Math.max(0.75, baseRate * videoSpeed));
  }
}

function playAudioWithGain(audioEl, gainValue = 1.4) {
  const safeGain = Math.min(2, Math.max(0, Number(gainValue) || 0));
  const ctx = getAudioContext();
  const alreadyWrapped = mediaSourceMap.has(audioEl);
  // Trên iOS nếu AudioContext chưa chạy (suspended), không bọc MediaElementSource để tránh bị câm tiếng
  if (!ctx || (!alreadyWrapped && ctx.state !== "running" && safeGain <= 1)) {
    audioEl.volume = Math.min(1, safeGain);
    return;
  }
  try {
    let nodes = mediaSourceMap.get(audioEl);
    if (!nodes) {
      const source = ctx.createMediaElementSource(audioEl);
      const gainNode = ctx.createGain();
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      nodes = { source, gainNode };
      mediaSourceMap.set(audioEl, nodes);
    }
    audioEl.volume = 1;
    nodes.gainNode.gain.value = safeGain;
  } catch {
    audioEl.volume = Math.min(1, safeGain);
  }
}

function base64ToBlobUrl(base64, mime = "audio/mpeg") {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

async function fetchEdgeTtsBlobUrl(text, voice, signal, options = {}) {
  const baseUrl = options.baseUrl || getEdgeTtsBaseUrl();
  if (!baseUrl || !text) return null;
  const rateParam = options.rate ? `&rate=${encodeURIComponent(options.rate)}` : "";
  const url = `${baseUrl}/tts?text=${encodeURIComponent(
    text
  )}&voice=${encodeURIComponent(voice || EDGE_TTS_VOICES[0].id)}${rateParam}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) return null;
    try {
      const res = await fetch(url, { signal });
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.size > 0) {
          return URL.createObjectURL(blob);
        }
      }
    } catch (err) {
      if (err?.name === "AbortError" || signal?.aborted) return null;
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return null;
}

export const DEFAULT_TTS_PREFS = {
  engine: "self", // "self" (mặc định) | "web" | "edge"
  edgeVoice: "vi-VN-HoaiMyNeural",
  voiceURI: "",
  ttsVolume: 1.4, // 0..1 (Web Speech) | 0..2 (AI TTS GainNode tới 200%)
  movieBgVolume: 0.25, // 0..1 (Âm lượng phim giữa các câu khi bật TTS)
  duckVolume: 0.03, // 0..0.3 (3% tiếng gốc lúc đang đọc)
  rate: 1.25, // 0.8..1.8
  autoFitRate: true, // Tự tăng tốc câu dài để kịp thời lượng sub
  pitch: 1.0, // 0.7..1.3
};

const TTS_PREFS_KEY = "tecede_tts_prefs";

export function loadTtsPrefs() {
  if (typeof window === "undefined") return { ...DEFAULT_TTS_PREFS };
  try {
    const raw = localStorage.getItem(TTS_PREFS_KEY);
    if (!raw) return { ...DEFAULT_TTS_PREFS };
    const parsed = JSON.parse(raw);
    const engine =
      parsed.engine === "web" || parsed.engine === "edge"
        ? parsed.engine
        : "self";
    const isAi = engine === "edge" || engine === "self";
    const allowedVoices =
      engine === "self" ? SELF_HOSTED_TTS_VOICES : EDGE_TTS_VOICES;
    return {
      engine,
      edgeVoice: allowedVoices.some((v) => v.id === parsed.edgeVoice)
        ? parsed.edgeVoice
        : DEFAULT_TTS_PREFS.edgeVoice,
      voiceURI: typeof parsed.voiceURI === "string" ? parsed.voiceURI : "",
      ttsVolume:
        typeof parsed.ttsVolume === "number"
          ? Math.min(isAi ? 2 : 1, Math.max(0, parsed.ttsVolume))
          : DEFAULT_TTS_PREFS.ttsVolume,
      duckVolume:
        typeof parsed.duckVolume === "number"
          ? Math.min(0.3, Math.max(0, parsed.duckVolume))
          : DEFAULT_TTS_PREFS.duckVolume,
      movieBgVolume:
        typeof parsed.movieBgVolume === "number"
          ? Math.min(1, Math.max(0, parsed.movieBgVolume))
          : DEFAULT_TTS_PREFS.movieBgVolume,
      rate:
        typeof parsed.rate === "number"
          ? Math.min(1.8, Math.max(0.8, parsed.rate))
          : DEFAULT_TTS_PREFS.rate,
      autoFitRate:
        typeof parsed.autoFitRate === "boolean"
          ? parsed.autoFitRate
          : DEFAULT_TTS_PREFS.autoFitRate,
      pitch:
        typeof parsed.pitch === "number"
          ? Math.min(1.3, Math.max(0.7, parsed.pitch))
          : DEFAULT_TTS_PREFS.pitch,
    };
  } catch {
    return { ...DEFAULT_TTS_PREFS };
  }
}

export function saveTtsPrefs(prefs) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TTS_PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}

/**
 * Lấy danh sách giọng đọc tiếng Việt (ưu tiên giọng Natural của Edge lên đầu).
 */
export function getVietnameseVoices() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const all = window.speechSynthesis.getVoices() || [];
  const vi = all.filter((v) => /vi/i.test(v.lang));
  return [...vi].sort((a, b) => {
    const aNat = /Natural|HoaiMy|NamMinh/i.test(a.name) ? 0 : 1;
    const bNat = /Natural|HoaiMy|NamMinh/i.test(b.name) ? 0 : 1;
    return aNat - bNat;
  });
}

export function resolveVoiceByURI(voiceURI) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const all = window.speechSynthesis.getVoices() || [];
  if (voiceURI) {
    const matched = all.find(
      (v) => v.voiceURI === voiceURI || v.name === voiceURI
    );
    if (matched) return matched;
  }
  const viVoices = getVietnameseVoices();
  return viVoices[0] || null;
}

/**
 * Nghe thử giọng đọc với cấu hình hiện tại.
 */
let previewAudio = null;
let previewObjectUrl = null;
let previewAbortController = null;

export function stopPreviewTts() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (previewAbortController) {
    previewAbortController.abort();
    previewAbortController = null;
  }
  if (previewAudio) {
    previewAudio.pause();
    previewAudio.src = "";
    previewAudio = null;
  }
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
}

function speakWebPreview(text, prefs) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voice = resolveVoiceByURI(prefs.voiceURI);
  if (voice) utter.voice = voice;
  utter.lang = voice?.lang || "vi-VN";
  utter.volume = Math.min(
    1,
    typeof prefs.ttsVolume === "number" ? prefs.ttsVolume : 1
  );
  utter.rate = typeof prefs.rate === "number" ? prefs.rate : 1.25;
  utter.pitch = typeof prefs.pitch === "number" ? prefs.pitch : 1.0;
  window.speechSynthesis.speak(utter);
}

/**
 * Nghe thử giọng đọc với cấu hình hiện tại.
 */
export async function previewTtsVoice(prefs = DEFAULT_TTS_PREFS) {
  if (typeof window === "undefined") return;
  stopPreviewTts();
  const sampleText = "Xin chào, đây là giọng thuyết minh phim trên Tee xít.";

  const aiBaseUrl = getAiBaseUrlForEngine(prefs.engine);
  if (aiBaseUrl) {
    const controller = new AbortController();
    previewAbortController = controller;
    try {
      const blobUrl = await fetchEdgeTtsBlobUrl(
        sampleText,
        prefs.edgeVoice || DEFAULT_TTS_PREFS.edgeVoice,
        controller.signal,
        {
          baseUrl: aiBaseUrl,
          rate: prefs.engine === "self" ? "+10%" : undefined,
        }
      );
      if (controller.signal.aborted) {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        return;
      }
      if (blobUrl) {
        const audio = new Audio(blobUrl);
        previewAudio = audio;
        previewObjectUrl = blobUrl;
        audio.playbackRate = Math.min(
          2.0,
          Math.max(0.75, typeof prefs.rate === "number" ? prefs.rate : 1.25)
        );
        playAudioWithGain(
          audio,
          typeof prefs.ttsVolume === "number" ? prefs.ttsVolume : 1.4
        );
        audio.onended = () => {
          if (previewObjectUrl === blobUrl) {
            URL.revokeObjectURL(blobUrl);
            previewObjectUrl = null;
          }
          if (previewAudio === audio) previewAudio = null;
        };
        await audio.play();
        return;
      }
    } catch (err) {
      if (err?.name === "AbortError" || controller.signal.aborted) return;
    }
  }

  speakWebPreview(sampleText, prefs);
}

/**
 * Chuẩn hóa URL lấy phụ đề TTS từ biến môi trường REACT_APP_SERVER_API_URL
 * (không hardcode domain API trong mã nguồn).
 */
export function buildTtsSubtitleUrl(ttsBaseUrl, epNumber = null) {
  if (!ttsBaseUrl || typeof ttsBaseUrl !== "string") return null;

  const trimmed = ttsBaseUrl.trim();
  if (!trimmed) return null;

  const envBase = (process.env.REACT_APP_SERVER_API_URL || "").trim();

  try {
    let urlObj;
    if (/^https?:\/\//i.test(trimmed)) {
      urlObj = new URL(trimmed);
    } else if (envBase) {
      urlObj = new URL(trimmed, envBase.endsWith("/") ? envBase : `${envBase}/`);
    } else {
      return null;
    }

    if (epNumber !== null && epNumber !== undefined && epNumber !== "") {
      urlObj.searchParams.set("ep", String(epNumber));
    }

    return urlObj.toString();
  } catch {
    return null;
  }
}

/**
 * Parse file .vtt / .srt thành mảng [{ start, end, text }] để TTS đọc được
 * khi fallback sang phụ đề có sẵn của server (VC / VP...).
 */
export function parseVttToCues(vttText) {
  if (!vttText || typeof vttText !== "string") return [];
  const lines = vttText.replace(/\r\n/g, "\n").split("\n");
  const toSec = (s) => {
    const p = String(s || "")
      .trim()
      .replace(",", ".")
      .split(":")
      .map(parseFloat);
    if (p.length === 3 && p.every((n) => !Number.isNaN(n))) {
      return p[0] * 3600 + p[1] * 60 + p[2];
    }
    if (p.length === 2 && p.every((n) => !Number.isNaN(n))) {
      return p[0] * 60 + p[1];
    }
    const single = parseFloat(s);
    return Number.isFinite(single) ? single : 0;
  };

  const cues = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes("-->")) {
      const [s, e] = lines[i].split("-->");
      const start = toSec(s);
      const end = toSec((e || "").trim().split(/\s+/)[0]);
      const txt = [];
      i++;
      while (i < lines.length && lines[i].trim() !== "") {
        txt.push(lines[i].trim());
        i++;
      }
      const text = txt.join(" ").replace(/<[^>]+>/g, "").trim();
      if (text && end > start) {
        cues.push({ start, end, text });
      }
    }
  }
  return cues;
}

function buildNameFallbackUrl(movie, epNumber = null) {
  const envBase = (process.env.REACT_APP_SERVER_API_URL || "").trim();
  const originName = movie?.origin_name?.trim();
  if (!envBase || !originName) return null;

  try {
    const urlObj = new URL(
      "/subtitles",
      envBase.endsWith("/") ? envBase : `${envBase}/`
    );
    urlObj.searchParams.set("name", originName);
    if (movie?.type === "single") {
      urlObj.searchParams.set("type", "movie");
    } else if (epNumber !== null && epNumber !== undefined) {
      urlObj.searchParams.set("type", "tv");
    }
    if (epNumber !== null && epNumber !== undefined && epNumber !== "") {
      urlObj.searchParams.set("ep", String(epNumber));
    }
    return urlObj.toString();
  } catch {
    return null;
  }
}

function pickEpisodeVttUrl(currentEp, subSource = "auto") {
  if (!currentEp) return "";
  if (
    subSource &&
    subSource.startsWith("vtt_track:") &&
    Array.isArray(currentEp.subtitlesList)
  ) {
    const idx = parseInt(subSource.slice("vtt_track:".length), 10);
    const track = Number.isInteger(idx) ? currentEp.subtitlesList[idx] : null;
    if (track) {
      return track.url || track.file || track.src || "";
    }
  }
  if (currentEp.subtitleUrl && typeof currentEp.subtitleUrl === "string") {
    return currentEp.subtitleUrl;
  }
  if (currentEp.subtitle && typeof currentEp.subtitle === "string") {
    return currentEp.subtitle;
  }
  if (Array.isArray(currentEp.subtitlesList) && currentEp.subtitlesList.length > 0) {
    const viTrack =
      currentEp.subtitlesList.find((s) =>
        /vi|viet/i.test(`${s?.lang || ""} ${s?.label || ""} ${s?.name || ""}`)
      ) || currentEp.subtitlesList[0];
    return viTrack?.url || viTrack?.file || viTrack?.src || "";
  }
  return "";
}

function extractImdbId(movie) {
  if (movie?.imdb?.id && /^tt\d+/i.test(movie.imdb.id)) return movie.imdb.id;
  if (typeof movie?.imdb_id === "string" && /^tt\d+/i.test(movie.imdb_id)) {
    return movie.imdb_id;
  }
  if (movie?.tts_subtitle) {
    try {
      const u = new URL(movie.tts_subtitle);
      const imdb = u.searchParams.get("imdb");
      if (imdb && /^tt\d+/i.test(imdb)) return imdb;
    } catch {}
  }
  return "";
}

function extractSeasonNumber(movie) {
  if (movie?.tts_subtitle) {
    try {
      const u = new URL(movie.tts_subtitle);
      const s = u.searchParams.get("season");
      if (s && /^\d+$/.test(s)) return s;
    } catch {}
  }
  return "1";
}

async function fetchOpenSubtitlesStremio(movie, epNumber = null, signal) {
  const imdbId = extractImdbId(movie);
  if (!imdbId) return { cues: [], source: "" };
  const isSingle =
    movie?.type === "single" || /type=movie/i.test(movie?.tts_subtitle || "");
  const season = extractSeasonNumber(movie);
  const ep = epNumber || 1;
  const endpoint = isSingle
    ? `https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(
        imdbId
      )}.json`
    : `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(
        imdbId
      )}:${season}:${ep}.json`;

  const res = await fetch(endpoint, { signal });
  if (!res.ok) return { cues: [], source: "" };
  const json = await res.json();
  const list = Array.isArray(json?.subtitles) ? json.subtitles : [];
  const vieSubs = list.filter(
    (item) => item?.url && /^(vi|vie)$/i.test(item?.lang || "")
  );
  for (const sub of vieSubs) {
    try {
      const srtRes = await fetch(sub.url, { signal });
      if (!srtRes.ok) continue;
      const srtText = await srtRes.text();
      const cues = parseVttToCues(srtText);
      if (cues.length > 0) {
        return { cues, source: "opensubtitles-stremio" };
      }
    } catch (e) {
      if (e?.name === "AbortError") throw e;
    }
  }
  return { cues: [], source: "" };
}

const subTrackListCache = new Map();

/**
 * Gọi trực tiếp OpenSubtitles Stremio (và lấy danh sách track .vtt của server phim nếu có)
 * để liệt kê từng bản phụ đề tìm được cho dropdown chọn sub.
 */
function resolveVmSubtitleUrls(vmEp) {
  if (!vmEp) return { vmTtsUrl: "", vmVttUrl: "" };
  let vmTtsUrl = vmEp.ttsSubtitleUrl || vmEp.tts_subtitle || "";
  let vmVttUrl = vmEp.subtitleUrl || vmEp.subtitle || "";
  if (!vmTtsUrl && !vmVttUrl) {
    const embed = vmEp.embedUrl || vmEp.link_embed || vmEp.embed || "";
    const serverBase = (process.env.REACT_APP_SERVER_API_URL || "").replace(/\/$/, "");
    if (serverBase && /streamvsmov\.com/i.test(embed)) {
      vmVttUrl = `${serverBase}/vm-vtt?url=${encodeURIComponent(embed)}`;
      vmTtsUrl = `${vmVttUrl}&format=json`;
    }
  }
  return { vmTtsUrl, vmVttUrl };
}

export async function listExternalSubTracks({
  movie = null,
  currentEp = null,
  vmEp = null,
  epNumber = null,
  signal = undefined,
}) {
  const imdbId = extractImdbId(movie);
  const isSingle =
    movie?.type === "single" || /type=movie/i.test(movie?.tts_subtitle || "");
  const season = extractSeasonNumber(movie);
  const ep = epNumber || 1;
  const cacheKey = `${imdbId || "noimdb"}_${isSingle ? "m" : "s"}_${season}_${ep}`;

  let stremioTracks = subTrackListCache.get(cacheKey);
  if (!stremioTracks) {
    stremioTracks = [];
    if (imdbId) {
      const endpoint = isSingle
        ? `https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(
            imdbId
          )}.json`
        : `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(
            imdbId
          )}:${season}:${ep}.json`;
      try {
        const res = await fetch(endpoint, { signal });
        if (res.ok) {
          const json = await res.json();
          const list = Array.isArray(json?.subtitles) ? json.subtitles : [];
          const vieSubs = list.filter(
            (item) => item?.url && /^(vi|vie)$/i.test(item?.lang || "")
          );
          stremioTracks = vieSubs.map((item, i) => {
            const rawName =
              item.movieReleaseName || item.subtitleFileName || "";
            const shortName =
              rawName.length > 48 ? `${rawName.slice(0, 45)}...` : rawName;
            return {
              value: `url:${item.url}`,
              label: `Sub #${i + 1}${
                shortName ? ` • ${shortName}` : " (OpenSubtitles Stremio)"
              }`,
            };
          });
          subTrackListCache.set(cacheKey, stremioTracks);
        }
      } catch (e) {
        if (e?.name === "AbortError") throw e;
      }
    }
  }

  const serverTracks = [];
  const list = Array.isArray(currentEp?.subtitlesList)
    ? currentEp.subtitlesList
    : [];
  let addedListTrack = false;
  list.forEach((track, idx) => {
    const url = track?.url || track?.file || track?.src;
    if (!url) return;
    addedListTrack = true;
    const label =
      track?.label || track?.name || track?.lang || `Phụ đề #${idx + 1}`;
    serverTracks.push({
      value: `vtt_track:${idx}`,
      label: `Server phim: ${label}`,
    });
  });

  if (!addedListTrack && (currentEp?.subtitleUrl || currentEp?.subtitle)) {
    serverTracks.push({
      value: "server_vtt",
      label: "Server phim: Phụ đề có sẵn (.vtt)",
    });
  }

  const { vmTtsUrl, vmVttUrl } = resolveVmSubtitleUrls(vmEp);
  if (vmTtsUrl || vmVttUrl) {
    serverTracks.unshift({
      value: "vm_tts",
      label: "Server VM (Phụ đề .vtt tiếng Việt)",
    });
  }

  return [...stremioTracks, ...serverTracks];
}

/**
 * Liệt kê tất cả nguồn phụ đề khả dụng cho dropdown "Nguồn phụ đề (Source sub)".
 */
export function getAvailableTtsSubSources({
  movie = null,
  currentEp = null,
  loadedApiSource = "",
}) {
  const options = [
    { value: "auto", label: "Tự động (Ưu tiên API → Server phim)" },
  ];

  if (movie?.tts_subtitle) {
    const badge =
      loadedApiSource &&
      loadedApiSource !== "server-vtt" &&
      loadedApiSource !== "opensubtitles-stremio" &&
      !loadedApiSource.startsWith("vtt_track:")
        ? ` • ${loadedApiSource}`
        : "";
    options.push({
      value: "api_primary",
      label: `API /subtitles (TMDB/IMDB${badge})`,
    });
  }

  if (movie?.origin_name) {
    options.push({
      value: "api_name",
      label: `API /subtitles (Theo tên: ${movie.origin_name})`,
    });
  }

  if (extractImdbId(movie)) {
    options.push({
      value: "opensubtitles_stremio",
      label: "OpenSubtitles Stremio (Free • 0 request Worker)",
    });
  }

  const list = Array.isArray(currentEp?.subtitlesList)
    ? currentEp.subtitlesList
    : [];
  let addedListTrack = false;
  list.forEach((track, idx) => {
    const url = track?.url || track?.file || track?.src;
    if (!url) return;
    addedListTrack = true;
    const label =
      track?.label || track?.name || track?.lang || `Phụ đề #${idx + 1}`;
    options.push({
      value: `vtt_track:${idx}`,
      label: `Server phim: ${label}`,
    });
  });

  if (!addedListTrack && (currentEp?.subtitleUrl || currentEp?.subtitle)) {
    options.push({
      value: "server_vtt",
      label: "Server phim: Phụ đề có sẵn (.vtt)",
    });
  }

  return options;
}

async function fetchJsonSubtitles(url, signal) {
  if (!url) return { cues: [], source: "" };
  const res = await fetch(url, { signal });
  if (res.status === 404 || !res.ok) return { cues: [], source: "" };
  const json = await res.json();
  const cues = json?.success && Array.isArray(json.data) ? json.data : [];
  return {
    cues,
    source: cues.length > 0 ? json?.source || "api" : "",
  };
}

/**
 * Lấy mảng [{ start, end, text }] cho TTS với Fallback nhiều lớp:
 * 1) movie.tts_subtitle (Backend fallback SubDL -> SubSource -> OpenSubtitles)
 * 2) /subtitles?name=<origin_name> (nếu thiếu tts_subtitle hoặc bước 1 không thấy)
 * 3) Phụ đề .vtt có sẵn của tập phim (server VC / VP...)
 */
export async function getTtsCuesWithFallback({
  movie,
  currentEp = null,
  vmEp = null,
  epNumber = null,
  subSource = "auto",
  signal = undefined,
}) {
  const activeSource = subSource || "auto";
  const cacheKey = `tts_${movie?.slug || movie?.origin_name || "film"}_${
    epNumber || "full"
  }_${activeSource}`;

  if (subCache.has(cacheKey)) {
    return subCache.get(cacheKey);
  }

  try {
    const saved = sessionStorage.getItem(cacheKey);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && Array.isArray(parsed.cues) && parsed.cues.length > 0) {
        subCache.set(cacheKey, parsed);
        return parsed;
      }
    }
  } catch {}

  if (pendingSubRequests.has(cacheKey)) {
    return pendingSubRequests.get(cacheKey);
  }

  const workPromise = (async () => {
    let cues = [];
    let source = "";

    // Lớp 1: Gọi qua movie.tts_subtitle
    if (activeSource === "auto" || activeSource === "api_primary") {
      const primaryUrl = buildTtsSubtitleUrl(movie?.tts_subtitle, epNumber);
      if (primaryUrl) {
        try {
          const res1 = await fetchJsonSubtitles(primaryUrl, signal);
          if (res1.cues.length > 0) {
            cues = res1.cues;
            source = res1.source;
          }
        } catch (e) {
          if (e?.name === "AbortError") throw e;
        }
      }
    }

    // Lớp 2: Fallback theo origin_name nếu lớp 1 chưa có hoặc người dùng chọn api_name
    if (
      cues.length === 0 &&
      (activeSource === "auto" || activeSource === "api_name")
    ) {
      const nameUrl = buildNameFallbackUrl(movie, epNumber);
      if (nameUrl) {
        try {
          const res2 = await fetchJsonSubtitles(nameUrl, signal);
          if (res2.cues.length > 0) {
            cues = res2.cues;
            source = res2.source;
          }
        } catch (e) {
          if (e?.name === "AbortError") throw e;
        }
      }
    }

    // Nếu người dùng chọn 1 bản sub cụ thể từ OpenSubtitles Stremio (url:...)
    if (cues.length === 0 && activeSource.startsWith("url:")) {
      const targetUrl = activeSource.slice(4);
      if (targetUrl) {
        try {
          const srtRes = await fetch(targetUrl, { signal });
          if (srtRes.ok) {
            const srtText = await srtRes.text();
            const parsedSrt = parseVttToCues(srtText);
            if (parsedSrt.length > 0) {
              cues = parsedSrt;
              source = "opensubtitles-stremio";
            }
          }
        } catch (e) {
          if (e?.name === "AbortError") throw e;
        }
      }
    }

    // Nguồn OpenSubtitles Stremio trực tiếp từ Frontend (0 request Backend Worker)
    if (cues.length === 0 && activeSource === "opensubtitles_stremio") {
      try {
        const resStremio = await fetchOpenSubtitlesStremio(
          movie,
          epNumber,
          signal
        );
        if (resStremio.cues.length > 0) {
          cues = resStremio.cues;
          source = resStremio.source;
        }
      } catch (e) {
        if (e?.name === "AbortError") throw e;
      }
    }

    // Lớp 3: Fallback sang file .vtt có sẵn trên tập phim (server VC / VP...)
    if (
      cues.length === 0 &&
      (activeSource === "auto" ||
        activeSource === "server_vtt" ||
        activeSource.startsWith("vtt_track:"))
    ) {
      const vttUrl = pickEpisodeVttUrl(currentEp, activeSource);
      if (vttUrl) {
        try {
          const vttRes = await fetch(vttUrl, { signal });
          if (vttRes.ok) {
            const vttText = await vttRes.text();
            const parsedVtt = parseVttToCues(vttText);
            if (parsedVtt.length > 0) {
              cues = parsedVtt;
              source = "server-vtt";
            }
          }
        } catch (e) {
          if (e?.name === "AbortError") throw e;
        }
      }
    }

    // Lớp 4 (hoặc chọn trực tiếp "vm_tts"): Lấy phụ đề .vtt bóc tách từ server VM (/vm-vtt)
    if (
      cues.length === 0 &&
      (activeSource === "auto" || activeSource === "vm_tts") &&
      vmEp
    ) {
      const { vmTtsUrl, vmVttUrl } = resolveVmSubtitleUrls(vmEp);
      if (vmTtsUrl) {
        try {
          const resVm = await fetchJsonSubtitles(vmTtsUrl, signal);
          if (resVm.cues.length > 0) {
            cues = resVm.cues;
            source = "vm-vtt";
          }
        } catch (e) {
          if (e?.name === "AbortError") throw e;
        }
      }
      if (cues.length === 0 && vmVttUrl) {
        try {
          const vttRes = await fetch(vmVttUrl, { signal });
          if (vttRes.ok) {
            const vttText = await vttRes.text();
            const parsedVtt = parseVttToCues(vttText);
            if (parsedVtt.length > 0) {
              cues = parsedVtt;
              source = "vm-vtt";
            }
          }
        } catch (e) {
          if (e?.name === "AbortError") throw e;
        }
      }
    }

    const result = {
      cues,
      source,
      notFound: cues.length === 0,
    };

    if (cues.length > 0) {
      subCache.set(cacheKey, result);
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(result));
      } catch {}
    }

    return result;
  })().finally(() => {
    pendingSubRequests.delete(cacheKey);
  });

  pendingSubRequests.set(cacheKey, workPromise);
  return workPromise;
}

/**
 * Tải danh sách câu thoại [{ start, end, text }] cho đúng tập đang xem.
 * Ưu tiên cache RAM -> sessionStorage để tua hoặc bật/tắt không tốn quota API.
 */
export async function fetchTtsSubtitles(ttsBaseUrl, epNumber = null, signal = undefined) {
  const url = buildTtsSubtitleUrl(ttsBaseUrl, epNumber);
  if (!url) return { cues: [], notFound: true };

  if (subCache.has(url)) {
    return { cues: subCache.get(url), notFound: false };
  }

  try {
    const saved = sessionStorage.getItem(`tts_${url}`);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        subCache.set(url, parsed);
        return { cues: parsed, notFound: false };
      }
    }
  } catch {}

  if (pendingSubRequests.has(url)) {
    return pendingSubRequests.get(url);
  }

  const reqPromise = fetch(url, { signal })
    .then(async (res) => {
      if (res.status === 404) {
        return { cues: [], notFound: true };
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      const cues = json?.success && Array.isArray(json.data) ? json.data : [];
      if (cues.length > 0) {
        subCache.set(url, cues);
        try {
          sessionStorage.setItem(`tts_${url}`, JSON.stringify(cues));
        } catch {}
        return { cues, notFound: false };
      }
      return { cues: [], notFound: true };
    })
    .finally(() => {
      pendingSubRequests.delete(url);
    });

  pendingSubRequests.set(url, reqPromise);
  return reqPromise;
}

/**
 * Trích xuất số tập từ tên hoặc slug tập phim (VD: "Tập 05" / "tap-12" -> 5 / 12).
 */
export function extractEpisodeNumber(episode, fallbackIndex = 0) {
  const candidates = [episode?.name, episode?.slug];
  for (const val of candidates) {
    if (!val) continue;
    const match = String(val).match(/\d+/);
    if (match) {
      const parsed = parseInt(match[0], 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  return fallbackIndex + 1;
}

/**
 * Gắn Web Speech API (window.speechSynthesis) vào <video>:
 * - Đọc từng câu đúng thời điểm currentTime
 * - Audio Ducking: hạ nhỏ tiếng phim theo prefsRef.current.duckVolume khi đang đọc
 * - Tự nạp ngầm phụ đề tập kế tiếp khi xem > 80% thời lượng
 */
export function attachTtsToVideo(
  videoEl,
  {
    cues,
    movie = null,
    ttsBaseUrl,
    epNumber = null,
    nextEp = null,
    totalEps = 1,
    prefsRef = null,
    offsetRef = null,
    onProgress = null,
  }
) {
  if (
    !videoEl ||
    typeof window === "undefined" ||
    !Array.isArray(cues) ||
    cues.length === 0
  ) {
    return () => {};
  }

  const WINDOW_AHEAD = 25;
  let lastIdx = -1;
  let prefetchedNext = false;
  const initialUserVolume = typeof videoEl.volume === "number" ? videoEl.volume : 1;
  let destroyed = false;
  let playbackGeneration = 0;
  const edgeCache = new Map(); // idx -> { url, voice }
  const edgeControllers = new Map(); // idx -> AbortController
  const edgeInFlight = new Map(); // idx -> { voice, promise }

  const readPrefs = () => prefsRef?.current || DEFAULT_TTS_PREFS;

  const getVoiceLabel = (prefs) => {
    if (prefs.engine === "web") {
      const v = resolveVoiceByURI(prefs.voiceURI);
      return v ? v.name : "Trình duyệt (Web Speech)";
    }
    const list =
      prefs.engine === "self" ? SELF_HOSTED_TTS_VOICES : EDGE_TTS_VOICES;
    const found = list.find((item) => item.id === prefs.edgeVoice);
    return found ? found.label : prefs.edgeVoice || "AI TTS";
  };

  const emitProgress = (extra = {}) => {
    if (destroyed || typeof onProgress !== "function") return;
    const prefs = readPrefs();
    const engine = prefs.engine || "self";
    const voiceLabel = getVoiceLabel(prefs);

    if (!getAiBaseUrlForEngine(engine)) {
      onProgress({
        phase: "ready",
        engine: "web",
        voiceLabel,
        bufferedCount: cues.length,
        windowTotal: cues.length,
        percent: 100,
        message: `Đã sẵn sàng (${voiceLabel}) • 0ms`,
        ...extra,
      });
      return;
    }

    const voice = prefs.edgeVoice || DEFAULT_TTS_PREFS.edgeVoice;
    const voiceKey = `${engine}:${voice}`;
    const offsetSec = Number(offsetRef?.current) || 0;
    const syncedTime = (Number(videoEl.currentTime) || 0) - offsetSec;
    const rawUpcoming = cues.findIndex((c) => c.end >= syncedTime);
    const start = rawUpcoming >= 0 ? rawUpcoming : 0;
    const end = Math.min(cues.length - 1, start + WINDOW_AHEAD);
    const windowTotal = Math.max(1, end - start + 1);

    let bufferedCount = 0;
    let inFlightCount = 0;
    for (let i = start; i <= end; i++) {
      const cached = edgeCache.get(i);
      const globalKey = `${voiceKey}:${cues[i]?.text || ""}`;
      if ((cached && cached.voice === voiceKey) || getGlobalAiAudio(globalKey)) {
        bufferedCount++;
      } else {
        const inf = edgeInFlight.get(i);
        if (inf && inf.voice === voiceKey) inFlightCount++;
      }
    }

    const percent = Math.min(
      100,
      Math.round((bufferedCount / windowTotal) * 100)
    );
    const readyThreshold = Math.min(3, windowTotal);
    const isReady = bufferedCount >= readyThreshold;
    const phase =
      extra.phase ||
      (isReady ? "ready" : inFlightCount > 0 ? "warming" : "warming");

    const defaultMsg = isReady
      ? `Sẵn sàng ${voiceLabel} • Đã đệm ${bufferedCount}/${windowTotal} câu`
      : `Đang tải giọng ${voiceLabel}: ${bufferedCount}/${windowTotal} câu...`;

    onProgress({
      phase,
      engine,
      voiceLabel,
      bufferedCount,
      windowTotal,
      percent,
      message: extra.message || defaultMsg,
    });
  };

  const getIdleMovieVolume = () => {
    const { movieBgVolume } = readPrefs();
    const targetBg = typeof movieBgVolume === "number" ? movieBgVolume : 0.25;
    return Math.min(initialUserVolume, targetBg);
  };

  const restoreVolume = () => {
    if (videoEl && !destroyed) {
      videoEl.volume = getIdleMovieVolume();
    }
  };

  const applyDuck = () => {
    if (destroyed || !videoEl) return;
    const { duckVolume } = readPrefs();
    const targetDuck = typeof duckVolume === "number" ? duckVolume : 0.03;
    videoEl.volume = Math.min(getIdleMovieVolume(), targetDuck);
  };

  const cleanupEdgeWindow = (centerIdx, voice) => {
    edgeControllers.forEach((ctrl, k) => {
      if (k < centerIdx || k > centerIdx + WINDOW_AHEAD) {
        ctrl.abort();
        edgeControllers.delete(k);
        edgeInFlight.delete(k);
      }
    });
    edgeCache.forEach((entry, k) => {
      if (
        k < centerIdx - 1 ||
        k > centerIdx + WINDOW_AHEAD ||
        (voice && entry.voice !== voice)
      ) {
        edgeCache.delete(k);
      }
    });
  };

  const getOrFetchEdgeUrl = (idx, voice, engine = "edge") => {
    const voiceKey = `${engine}:${voice}`;
    const globalKey = `${voiceKey}:${cues[idx]?.text || ""}`;
    const globalUrl = getGlobalAiAudio(globalKey);
    if (globalUrl) {
      edgeCache.set(idx, { url: globalUrl, voice: voiceKey });
      return Promise.resolve(globalUrl);
    }

    const cached = edgeCache.get(idx);
    if (cached && cached.voice === voiceKey) {
      return Promise.resolve(cached.url);
    }
    if (cached && cached.voice !== voiceKey) {
      edgeCache.delete(idx);
    }

    const inFlight = edgeInFlight.get(idx);
    if (inFlight && inFlight.voice === voiceKey) {
      return inFlight.promise;
    }
    if (inFlight && inFlight.voice !== voiceKey) {
      const oldCtrl = edgeControllers.get(idx);
      if (oldCtrl) oldCtrl.abort();
      edgeControllers.delete(idx);
      edgeInFlight.delete(idx);
    }

    const baseUrl = getAiBaseUrlForEngine(engine);
    if (!baseUrl) return Promise.resolve(null);

    const controller = new AbortController();
    edgeControllers.set(idx, controller);

    const promise = (async () => {
      try {
        const url = await fetchEdgeTtsBlobUrl(
          cues[idx].text,
          voice,
          controller.signal,
          {
            baseUrl,
            rate: engine === "self" ? "+0%" : undefined,
          }
        );
        edgeControllers.delete(idx);
        edgeInFlight.delete(idx);
        if (!url || destroyed || controller.signal.aborted) {
          if (url) URL.revokeObjectURL(url);
          return null;
        }
        setGlobalAiAudio(globalKey, url);
        edgeCache.set(idx, { url, voice: voiceKey });
        emitProgress();
        return url;
      } catch {
        edgeControllers.delete(idx);
        edgeInFlight.delete(idx);
        return null;
      }
    })();

    edgeInFlight.set(idx, { voice: voiceKey, promise });
    return promise;
  };

  const BATCH_SIZE = 15;
  const FAST_BATCH_SIZE = 4;

  const fetchSelfHostedBatch = (indices, voice, baseUrl) => {
    if (!indices.length || !baseUrl || destroyed) return;
    const voiceKey = `self:${voice}`;
    const controller = new AbortController();

    const batchPromise = (async () => {
      let okCount = 0;
      try {
        const res = await fetch(`${baseUrl}/tts/batch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            voice,
            rate: "+0%",
            items: indices.map((idx) => ({
              id: idx,
              text: cues[idx]?.text || "",
            })),
          }),
        });
        if (!res.ok) return null;
        const json = await res.json();
        if (destroyed || controller.signal.aborted) return null;

        const results = Array.isArray(json?.results) ? json.results : [];
        for (const item of results) {
          if (!item?.ok || !item?.audio_base64) continue;
          const idx = Number(item.id);
          if (!Number.isInteger(idx) || idx < 0 || idx >= cues.length) continue;
          try {
            const url = base64ToBlobUrl(
              item.audio_base64,
              item.mime || "audio/mpeg"
            );
            const globalKey = `${voiceKey}:${cues[idx]?.text || ""}`;
            setGlobalAiAudio(globalKey, url);
            edgeCache.set(idx, { url, voice: voiceKey });
            okCount++;
          } catch {}
        }
        return okCount > 0;
      } catch {
        return null;
      } finally {
        for (const idx of indices) {
          if (edgeControllers.get(idx) === controller) {
            edgeControllers.delete(idx);
          }
          const inflight = edgeInFlight.get(idx);
          if (inflight && inflight.voice === voiceKey) {
            edgeInFlight.delete(idx);
          }
        }
        if (okCount === 0 && !controller.signal.aborted) {
          emitProgress({
            phase: "fallback",
            message: "Server TTS phản hồi chậm — đang dùng tạm giọng trình duyệt",
          });
        } else {
          emitProgress();
        }
      }
    })();

    for (const idx of indices) {
      edgeControllers.set(idx, controller);
      edgeInFlight.set(idx, { voice: voiceKey, promise: batchPromise });
    }
    emitProgress();
  };

  const prefetchEdgeWindow = (startIdx, voice, engine = "edge") => {
    const baseUrl = getAiBaseUrlForEngine(engine);
    if (!baseUrl || startIdx < 0) return;
    const voiceKey = `${engine}:${voice}`;
    const endIdx = Math.min(cues.length - 1, startIdx + WINDOW_AHEAD);
    const queue = [];
    for (let i = startIdx; i <= endIdx; i++) {
      const cached = edgeCache.get(i);
      if (cached && cached.voice === voiceKey) continue;
      const globalUrl = getGlobalAiAudio(`${voiceKey}:${cues[i]?.text || ""}`);
      if (globalUrl) {
        edgeCache.set(i, { url: globalUrl, voice: voiceKey });
        continue;
      }
      const inFlight = edgeInFlight.get(i);
      if (inFlight && inFlight.voice === voiceKey) {
        continue;
      }
      queue.push(i);
    }
    if (queue.length === 0) {
      emitProgress();
      return;
    }

    // Với Tecede TTS: tách 4 câu đầu tiên thành batch nhỏ để có tiếng AI ngay (~1-1.5s),
    // đồng thời bắn song song batch 15 câu tiếp theo
    if (engine === "self") {
      const firstMissing = queue[0];
      const needFastFirst = firstMissing <= startIdx + 3;
      if (needFastFirst) {
        const fastHead = queue.slice(0, FAST_BATCH_SIZE);
        const restTail = queue.slice(FAST_BATCH_SIZE, FAST_BATCH_SIZE + BATCH_SIZE);
        fetchSelfHostedBatch(fastHead, voice, baseUrl);
        if (restTail.length > 0) {
          fetchSelfHostedBatch(restTail, voice, baseUrl);
        }
      } else if (queue.length >= 8) {
        fetchSelfHostedBatch(queue.slice(0, BATCH_SIZE), voice, baseUrl);
      }
      return;
    }

    // Với Edge-TTS (HF Space): giới hạn 3 luồng tải song song
    let cursor = 0;
    const runWorker = async () => {
      while (cursor < queue.length && !destroyed) {
        const nextIdx = queue[cursor++];
        if (nextIdx === undefined) break;
        await getOrFetchEdgeUrl(nextIdx, voice, engine).catch(() => {});
      }
    };
    const workerCount = Math.min(3, queue.length);
    for (let w = 0; w < workerCount; w++) {
      runWorker();
    }
    emitProgress();
  };

  const warmEdgeFromCurrentTime = () => {
    const prefs = readPrefs();
    if (!getAiBaseUrlForEngine(prefs.engine) || destroyed) {
      emitProgress();
      return;
    }
    const voice = prefs.edgeVoice || DEFAULT_TTS_PREFS.edgeVoice;
    const voiceKey = `${prefs.engine}:${voice}`;
    const offsetSec = Number(offsetRef?.current) || 0;
    const syncedTime = (Number(videoEl.currentTime) || 0) - offsetSec;
    const upcomingIdx = cues.findIndex((c) => c.end >= syncedTime);
    if (upcomingIdx !== -1) {
      cleanupEdgeWindow(upcomingIdx, voiceKey);
      prefetchEdgeWindow(upcomingIdx, voice, prefs.engine);
    } else {
      emitProgress();
    }
  };

  const stopCurrentAudio = () => {
    const audio = getSharedEdgeAudio();
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
    }
  };

  // Hạ sẵn âm lượng nền phim ngay khi bật TTS để cân bằng với giọng đọc
  videoEl.volume = getIdleMovieVolume();

  let speakTimer = null;
  let edgeDelayTimer = null;
  let edgePending = false;
  let lastSpeakStartAt = 0;
  const EDGE_SYNC_DELAY_SEC = 0.75;

  const clearEdgeDelay = () => {
    edgePending = false;
    if (edgeDelayTimer) {
      clearTimeout(edgeDelayTimer);
      edgeDelayTimer = null;
    }
  };

  const cancelWebSpeechIfActive = () => {
    if (speakTimer) {
      clearTimeout(speakTimer);
      speakTimer = null;
    }
    if (
      "speechSynthesis" in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending)
    ) {
      window.speechSynthesis.cancel();
      return true;
    }
    return false;
  };

  const isCurrentlySpeaking = () => {
    const webSpeaking =
      "speechSynthesis" in window &&
      (window.speechSynthesis.speaking || window.speechSynthesis.pending);
    const edgeAudio = getSharedEdgeAudio();
    const edgeSpeaking =
      edgePending || Boolean(edgeAudio && !edgeAudio.paused);
    const active = webSpeaking || edgeSpeaking;
    // Watchdog cho iOS WebKit: nếu speaking bị kẹt quá 12 giây thì tự giải phóng
    if (active && lastSpeakStartAt > 0 && Date.now() - lastSpeakStartAt > 12000) {
      clearEdgeDelay();
      cancelWebSpeechIfActive();
      if (edgeAudio && !edgeAudio.paused) edgeAudio.pause();
      lastSpeakStartAt = 0;
      return false;
    }
    return active;
  };

  const computeFitRate = (idx, prefs) => {
    const baseRate = typeof prefs.rate === "number" ? prefs.rate : 1.25;
    const videoSpeed = Number(videoEl.playbackRate) || 1;
    if (!prefs.autoFitRate) {
      return Math.min(2.0, Math.max(0.75, baseRate * videoSpeed));
    }
    const cue = cues[idx];
    if (!cue) return Math.min(2.0, Math.max(0.75, baseRate * videoSpeed));
    const nextCue = cues[idx + 1];
    const slotEnd = nextCue
      ? Math.max(cue.end, Math.min(nextCue.start, cue.end + 0.4))
      : cue.end + 0.4;
    const offsetSec = Number(offsetRef?.current) || 0;
    const syncedTime = (Number(videoEl.currentTime) || 0) - offsetSec;
    const effectiveStart = Math.max(
      cue.start,
      Math.min(syncedTime, slotEnd - 0.5)
    );
    const slotDur = Math.max(0.5, slotEnd - effectiveStart);
    const est1x = Math.max(0.6, (cue.text || "").length * 0.068);
    const fitRate = Math.max(baseRate, est1x / slotDur);
    return Math.min(1.9, Math.max(0.75, fitRate * videoSpeed));
  };

  const stopSpeech = () => {
    playbackGeneration++;
    clearEdgeDelay();
    stopCurrentAudio();
    cancelWebSpeechIfActive();
    edgeControllers.forEach((ctrl) => ctrl.abort());
    edgeControllers.clear();
    edgeInFlight.clear();
    restoreVolume();
    lastIdx = -1;
  };

  const playWebSpeechCue = (idx, prefs, gen) => {
    if (!("speechSynthesis" in window)) {
      restoreVolume();
      return;
    }
    const text = cues[idx]?.text || "";
    const wasCancelled = cancelWebSpeechIfActive();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = resolveVoiceByURI(prefs.voiceURI);
    if (voice) utter.voice = voice;
    utter.lang = voice?.lang || "vi-VN";
    utter.volume = Math.min(
      1,
      typeof prefs.ttsVolume === "number" ? prefs.ttsVolume : 1
    );

    utter.rate = computeFitRate(idx, prefs);
    utter.pitch = typeof prefs.pitch === "number" ? prefs.pitch : 1.0;

    lastSpeakStartAt = Date.now();
    // Hạ tiếng phim ngay trước khi phát để câu đầu không bị tiếng gốc át
    applyDuck();
    utter.onstart = () => {
      if (gen === playbackGeneration) applyDuck();
    };
    utter.onend = () => {
      if (gen === playbackGeneration) {
        restoreVolume();
        onTimeUpdate();
      }
    };
    utter.onerror = () => {
      if (gen === playbackGeneration) restoreVolume();
    };

    if (wasCancelled) {
      // Tránh race condition của Chromium khi gọi cancel() và speak() cùng 1 tick
      speakTimer = setTimeout(() => {
        speakTimer = null;
        if (!destroyed && gen === playbackGeneration && !videoEl.paused) {
          window.speechSynthesis.speak(utter);
        }
      }, 25);
    } else {
      window.speechSynthesis.speak(utter);
    }
  };

  const playEdgeCue = async (idx, prefs, gen) => {
    const engine = prefs.engine === "self" ? "self" : "edge";
    const voice = prefs.edgeVoice || DEFAULT_TTS_PREFS.edgeVoice;
    const voiceKey = `${engine}:${voice}`;
    cleanupEdgeWindow(idx, voiceKey);
    prefetchEdgeWindow(idx + 1, voice, engine);

    // Chỉ dùng audio AI nếu đã được tải ngầm sẵn trong cache (0ms).
    // Nếu chưa kịp tải, đọc ngay bằng Web Speech API (0ms chờ) để không bao giờ miss sub.
    const cachedEntry = edgeCache.get(idx);
    const blobUrl =
      (cachedEntry && cachedEntry.voice === voiceKey ? cachedEntry.url : null) ||
      getGlobalAiAudio(`${voiceKey}:${cues[idx]?.text || ""}`);

    if (!blobUrl) {
      playWebSpeechCue(idx, readPrefs(), gen);
      return;
    }

    edgePending = true;

    // Bù ~0.75s so với Web Speech (vì audio blob phát tức thì 0ms còn Web Speech có độ trễ khởi tạo ~0.75s)
    const offsetSec = Number(offsetRef?.current) || 0;
    const nowSynced = videoEl.currentTime - offsetSec;
    const remainDelayMs = Math.round(
      (cues[idx].start + EDGE_SYNC_DELAY_SEC - nowSynced) * 1000
    );
    if (remainDelayMs > 20) {
      await new Promise((resolve) => {
        edgeDelayTimer = setTimeout(() => {
          edgeDelayTimer = null;
          resolve();
        }, Math.min(800, remainDelayMs));
      });
      if (destroyed || gen !== playbackGeneration || !videoEl || videoEl.paused) {
        if (gen === playbackGeneration) edgePending = false;
        return;
      }
    }

    edgePending = false;

    // Chỉ bỏ qua nếu đã trễ quá 3.0s so với câu thoại
    const afterDelaySynced = videoEl.currentTime - (Number(offsetRef?.current) || 0);
    if (afterDelaySynced > cues[idx].end + 3.0) {
      if (gen === playbackGeneration) restoreVolume();
      return;
    }

    stopCurrentAudio();
    const audio = getSharedEdgeAudio();
    if (!audio) {
      if (gen === playbackGeneration) restoreVolume();
      return;
    }
    audio.muted = false;
    audio.src = blobUrl;
    audio.currentTime = 0;
    lastSpeakStartAt = Date.now();

    const latestPrefs = readPrefs();
    audio.playbackRate = computeFitRate(idx, latestPrefs);
    playAudioWithGain(
      audio,
      typeof latestPrefs.ttsVolume === "number" ? latestPrefs.ttsVolume : 1
    );

    applyDuck();
    audio.onended = () => {
      if (gen === playbackGeneration) {
        restoreVolume();
        onTimeUpdate();
      }
    };
    audio.onerror = () => {
      if (gen === playbackGeneration) restoreVolume();
    };

    try {
      await audio.play();
    } catch {
      if (gen === playbackGeneration) restoreVolume();
    }
  };

  const onTimeUpdate = () => {
    if (destroyed || !videoEl || videoEl.paused) return;
    const t = videoEl.currentTime;

    // Nạp ngầm tập kế tiếp khi xem > 80% thời lượng (chỉ gọi 1 lần)
    if (
      !prefetchedNext &&
      epNumber &&
      totalEps &&
      epNumber < totalEps &&
      videoEl.duration > 0 &&
      t / videoEl.duration >= 0.8
    ) {
      prefetchedNext = true;
      if (movie) {
        getTtsCuesWithFallback({
          movie,
          currentEp: nextEp,
          epNumber: epNumber + 1,
        }).catch(() => {});
      } else if (ttsBaseUrl) {
        fetchTtsSubtitles(ttsBaseUrl, epNumber + 1).catch(() => {});
      }
    }

    const offsetSec = Number(offsetRef?.current) || 0;
    const syncedTime = t - offsetSec;

    // Không bao giờ cancel ngang câu đang đọc — để đọc hết trọn vẹn rồi mới sang câu hiện tại
    if (isCurrentlySpeaking()) {
      return;
    }

    let idx = -1;
    // Đọc nối tiếp câu kế (lastIdx + 1) nếu vừa trôi qua trong vòng 2.5s để không bỏ sót 1-2 đoạn ngắn
    if (
      lastIdx >= 0 &&
      lastIdx + 1 < cues.length &&
      syncedTime >= cues[lastIdx + 1].start &&
      syncedTime <= cues[lastIdx + 1].end + 2.5
    ) {
      idx = lastIdx + 1;
    } else {
      idx = cues.findIndex((c) => syncedTime >= c.start && syncedTime <= c.end);
    }
    if (idx === -1 || idx === lastIdx) return;

    lastIdx = idx;
    const gen = ++playbackGeneration;

    const prefs = readPrefs();
    if (getAiBaseUrlForEngine(prefs.engine)) {
      playEdgeCue(idx, prefs, gen);
    } else {
      playWebSpeechCue(idx, prefs, gen);
    }
  };

  const onSeeked = () => {
    warmEdgeFromCurrentTime();
  };

  warmEdgeFromCurrentTime();

  // Kiểm tra mỗi 100ms khi video đang phát để không bỏ sót các câu thoại ngắn
  const syncTicker = setInterval(onTimeUpdate, 100);

  videoEl.addEventListener("timeupdate", onTimeUpdate);
  videoEl.addEventListener("pause", stopSpeech);
  videoEl.addEventListener("seeking", stopSpeech);
  videoEl.addEventListener("seeked", onSeeked);
  videoEl.addEventListener("ended", stopSpeech);

  return () => {
    destroyed = true;
    clearInterval(syncTicker);
    stopSpeech();
    edgeCache.clear();
    if (videoEl) {
      videoEl.volume = initialUserVolume;
    }
    videoEl.removeEventListener("timeupdate", onTimeUpdate);
    videoEl.removeEventListener("pause", stopSpeech);
    videoEl.removeEventListener("seeking", stopSpeech);
    videoEl.removeEventListener("seeked", onSeeked);
    videoEl.removeEventListener("ended", stopSpeech);
  };
}
