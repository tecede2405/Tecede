import { getAudioContext, getSoundPreference, setSoundPreference } from "./soundEffects";

const THROTTLE_MS = 45;
let lastPlayedAt = 0;
let initialized = false;
let noiseBuffer = null;

export const isUiSoundEnabled = () => getSoundPreference();
export const setUiSoundEnabled = (enabled) => setSoundPreference(Boolean(enabled));

// Tạo 1 buffer nhiễu trắng tái sử dụng (~2KB RAM)
const getNoiseBuffer = (ctx) => {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.04);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
};

const playTone = (
  ctx,
  { freqStart, freqEnd, duration, type = "sine", gain = 0.14, delay = 0 }
) => {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd && freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + 0.003);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.006);
};

const playFilteredNoise = (
  ctx,
  { filterFreq = 2400, q = 1.6, duration = 0.016, gain = 0.11, delay = 0 }
) => {
  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(filterFreq, now);
  filter.Q.setValueAtTime(q, now);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);

  src.start(now);
  src.stop(now + duration + 0.006);
};

const SOUND_PROFILES = {
  // 1. Xem phim / Play: Hợp âm Do - Mi - Sol sáng rõ, hào hứng
  watch: (ctx) => {
    playTone(ctx, { freqStart: 523.25, freqEnd: 523.25, duration: 0.075, type: "triangle", gain: 0.15 });
    playTone(ctx, { freqStart: 659.25, freqEnd: 659.25, duration: 0.085, type: "sine", gain: 0.13, delay: 0.024 });
    playTone(ctx, { freqStart: 783.99, freqEnd: 783.99, duration: 0.11, type: "sine", gain: 0.11, delay: 0.048 });
  },

  // 2. Đổi tập / Chuyển chương: Tiếng phím cơ sắc nét, nảy rõ
  episode: (ctx) => {
    playFilteredNoise(ctx, { filterFreq: 2800, q: 1.8, duration: 0.012, gain: 0.12 });
    playTone(ctx, { freqStart: 1400, freqEnd: 130, duration: 0.034, type: "triangle", gain: 0.18 });
  },

  // 3. Đổi server / Chế độ phát / TTS: Tiếng chuyển nấc thủy tinh trong trẻo
  server: (ctx) => {
    playTone(ctx, { freqStart: 660, freqEnd: 660, duration: 0.024, type: "sine", gain: 0.14 });
    playTone(ctx, { freqStart: 990, freqEnd: 1020, duration: 0.04, type: "sine", gain: 0.13, delay: 0.022 });
  },

  // 4. Sidebar / Header / Menu: Tiếng gõ gỗ marimba tròn, êm tai
  sidebar: (ctx) => {
    playTone(ctx, { freqStart: 392, freqEnd: 294, duration: 0.042, type: "sine", gain: 0.16 });
    playTone(ctx, { freqStart: 784, freqEnd: 588, duration: 0.022, type: "sine", gain: 0.05 });
  },

  // 5. Thẻ phim / Truyện / Bình luận / Thể loại: Tiếng giọt nước bật lên rõ ràng
  card: (ctx) => {
    playTone(ctx, { freqStart: 340, freqEnd: 780, duration: 0.044, type: "sine", gain: 0.15 });
  },

  // 6. Yêu thích / Tim / Lưu: Tiếng chuông pha lê đôi sáng lấp lánh
  favorite: (ctx) => {
    playTone(ctx, { freqStart: 880, freqEnd: 900, duration: 0.065, type: "sine", gain: 0.13 });
    playTone(ctx, { freqStart: 1318.5, freqEnd: 1340, duration: 0.095, type: "sine", gain: 0.11, delay: 0.03 });
  },

  // 7. Trình phát nhạc / Đọc truyện: Tiếng nút bấm studio ấm áp
  music: (ctx) => {
    playFilteredNoise(ctx, { filterFreq: 1800, q: 1.3, duration: 0.01, gain: 0.07 });
    playTone(ctx, { freqStart: 523, freqEnd: 370, duration: 0.036, type: "triangle", gain: 0.14 });
  },

  // 8. Đóng modal / Hủy / Xóa: Tiếng hạ tông mềm mại
  close: (ctx) => {
    playFilteredNoise(ctx, { filterFreq: 1300, q: 1.0, duration: 0.022, gain: 0.07 });
    playTone(ctx, { freqStart: 380, freqEnd: 160, duration: 0.04, type: "sine", gain: 0.14 });
  },

  // 9. Tìm kiếm / Xác nhận / Xem thêm: 2 nốt sáng đi lên tích cực
  submit: (ctx) => {
    playTone(ctx, { freqStart: 523, freqEnd: 523, duration: 0.028, type: "triangle", gain: 0.13 });
    playTone(ctx, { freqStart: 659, freqEnd: 680, duration: 0.05, type: "sine", gain: 0.14, delay: 0.024 });
  },

  // 10. Mặc định cho các nút / link khác: tiếng chạm gọn, rõ
  default: (ctx) => {
    playTone(ctx, { freqStart: 1100, freqEnd: 220, duration: 0.028, type: "triangle", gain: 0.12 });
  },
};

const CLICKABLE_SELECTOR = [
  "button",
  "a",
  "[role='button']",
  "input[type='button']",
  "input[type='submit']",
  "input[type='checkbox']",
  "input[type='radio']",
  "select",
  ".film-card",
  ".filter-film-card",
  ".hero-card",
  ".mobile-coverflow-card",
  ".manga-card",
  ".latest-comment-card",
  ".toplist-item",
  ".genre-carousel__card-wrap",
  ".card-music",
  ".watch-more",
  ".server-pill",
  ".play-mode-pill",
  ".movie-page__episode",
  ".tab-link",
  ".tab-link-direct",
].join(",");

// Các vùng đã tự gọi soundEffects.js (tránh phát chồng 2 tiếng cùng lúc)
const SELF_MANAGED_SOUND_SELECTOR = [
  ".themes-page-container",
  ".events-page",
  ".events-calendar-page",
  ".calendar-grid",
  ".event-detail-modal",
  ".upcoming-events",
].join(",");

const detectSoundProfile = (el) => {
  if (
    el.closest(
      ".cinemaHeroCard__playBtn, .btn-play, .db-watch-btn, .watch-party-btn, a[href*='/xem-phim/']"
    )
  ) {
    return "watch";
  }

  if (
    el.closest(
      ".movie-page__episode, .db-episode-btn, .chapter-item, .chapter-nav-btn, .movie-page__nav button"
    )
  ) {
    return "episode";
  }

  if (
    el.closest(
      ".server-pill, .db-server-pill, .play-mode-pill, .tts-setting-pill, .tts-settings-panel button"
    )
  ) {
    return "server";
  }

  if (
    el.closest(
      ".cinemaHeroCard__favBtn, .db-fav-btn, [class*='fav'], [class*='heart'], [class*='like']"
    )
  ) {
    return "favorite";
  }

  if (
    el.closest(
      ".close, .modal-close, .btn-close, .swal2-cancel, [aria-label*='Đóng'], [aria-label*='Close']"
    )
  ) {
    return "close";
  }

  if (
    el.closest(
      ".tabbar, .tab-link, .tab-link-direct, .tab-parent, header, .header, .mobile-nav"
    )
  ) {
    return "sidebar";
  }

  if (
    el.closest(
      ".mini-player, .music-player, .full-player, .story-voice-player, .yt-mini-player, .card-music"
    )
  ) {
    return "music";
  }

  if (
    el.closest(
      ".film-card, .filter-film-card, .hero-card, .mobile-coverflow-card, .manga-card, .latest-comment-card, .toplist-item, .genre-carousel__card-wrap, .song-card, .playlist-card"
    )
  ) {
    return "card";
  }

  if (
    el.matches("button[type='submit'], input[type='submit']") ||
    el.closest(".search-btn, .swal2-confirm, .watch-more")
  ) {
    return "submit";
  }

  return "default";
};

export const playClickSound = (profile = "default") => {
  if (!isUiSoundEnabled()) return;
  const now = performance.now();
  if (now - lastPlayedAt < THROTTLE_MS) return;
  lastPlayedAt = now;

  const ctx = getAudioContext();
  if (!ctx) return;

  const fn = SOUND_PROFILES[profile] || SOUND_PROFILES.default;
  try {
    fn(ctx);
  } catch {}
};

export const initGlobalClickSound = () => {
  if (initialized || typeof document === "undefined") return () => {};
  initialized = true;

  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
    const rawTarget = e.target;
    if (!(rawTarget instanceof Element)) return;

    if (rawTarget.closest(SELF_MANAGED_SOUND_SELECTOR)) return;

    const clickable = rawTarget.closest(CLICKABLE_SELECTOR);
    if (!clickable) return;
    if (clickable.matches(":disabled, [aria-disabled='true'], .disabled")) return;

    const profile = detectSoundProfile(clickable);
    playClickSound(profile);
  };

  document.addEventListener("pointerdown", handlePointerDown, { passive: true, capture: true });

  return () => {
    document.removeEventListener("pointerdown", handlePointerDown, { capture: true });
    initialized = false;
  };
};
