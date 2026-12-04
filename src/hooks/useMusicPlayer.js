import { useState, useRef, useEffect, useCallback } from "react";
import spatialEngine, {
  PRESETS,
  DEFAULT_CUSTOM_SETTINGS,
} from "../audio/SpatialAudioEngine";
import {
  isYouTubeSong,
  getNormalizedSongId,
  getStreamUrl,
  DEFAULT_COVER,
} from "../services/youtubeMusicService";

const STORAGE_KEY = "tecede_spatial_audio_settings";
const PLAYER_PREFS_KEY = "tecede_music_player_prefs";

function loadPlayerPrefs() {
  if (typeof window === "undefined") {
    return { volume: 1, shuffle: false, repeatMode: "all" };
  }
  try {
    const raw = localStorage.getItem(PLAYER_PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        volume:
          typeof p.volume === "number" && p.volume >= 0 && p.volume <= 1
            ? p.volume
            : 1,
        shuffle: Boolean(p.shuffle),
        repeatMode: ["off", "all", "one"].includes(p.repeatMode)
          ? p.repeatMode
          : "all",
      };
    }
  } catch {}
  return { volume: 1, shuffle: false, repeatMode: "all" };
}

function shuffleArray(arr) {
  const newArr = [...arr];
  for (let i = newArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
  }
  return newArr;
}

// 1. HTML5 Audio Engine (Server MP3 + SpatialAudioEngine DSP)
const globalAudio = new Audio();
globalAudio.preload = "auto";
globalAudio.crossOrigin = "anonymous";
globalAudio.playsInline = true;
if (typeof window !== "undefined") {
  globalAudio.setAttribute("playsinline", "true");
  globalAudio.setAttribute("webkit-playsinline", "true");
  globalAudio.setAttribute("x-webkit-airplay", "allow");
}

// 2. Singleton Loader cho YouTube IFrame Player API (khung ẩn 1x1px)
let ytApiPromise = null;
function loadYouTubeIframeApi() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("No DOM"));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === "function") {
        try {
          prevReady();
        } catch {}
      }
      resolve(window.YT);
    };

    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      tag.onerror = () => {
        ytApiPromise = null;
        reject(new Error("Không thể tải YouTube IFrame API"));
      };
      document.head.appendChild(tag);
    }

    // Fallback check nếu script đã tải xong trước khi gán callback
    const checkTimer = setInterval(() => {
      if (window.YT && window.YT.Player) {
        clearInterval(checkTimer);
        resolve(window.YT);
      }
    }, 150);

    setTimeout(() => {
      clearInterval(checkTimer);
      if (!window.YT || !window.YT.Player) {
        ytApiPromise = null;
        reject(new Error("Timeout tải YouTube IFrame API"));
      }
    }, 10000);
  });

  return ytApiPromise;
}

let consecutiveErrors = 0;

export default function useMusicPlayer(initialSongs) {
  const initialPrefs = useRef(loadPlayerPrefs()).current;

  const [originalPlaylist, setOriginalPlaylist] = useState(initialSongs);
  const [currentPlaylist, setCurrentPlaylist] = useState(initialSongs);
  const [currentIndex, setCurrentIndex] = useState(null);
  const [isShuffle, setIsShuffle] = useState(initialPrefs.shuffle);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [repeatMode, setRepeatMode] = useState(initialPrefs.repeatMode); // 'off' | 'all' | 'one'
  const [volume, setVolumeState] = useState(initialPrefs.volume);
  const [isMuted, setIsMutedState] = useState(false);
  const [isCurrentYouTube, setIsCurrentYouTube] = useState(false);

  const isRepeat = repeatMode === "one";

  // 🎛️ KHỞI TẠO SETTINGS HIỆU ỨNG TỪ LOCALSTORAGE
  const [audioEffectEnabled, setAudioEffectEnabled] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.enabled === "boolean") return parsed.enabled;
        }
      } catch (e) {}
      const isMobileOrTablet =
        /Android|iPhone|iPad|iPod|Windows Phone/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      return !isMobileOrTablet;
    }
    return false;
  });

  const [audioEffectPreset, setAudioEffectPreset] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.preset && PRESETS[parsed.preset]) return parsed.preset;
        }
      } catch (e) {}
    }
    return "tiktok";
  });

  const [audioEffectIntensity, setAudioEffectIntensity] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.intensity === "number") return parsed.intensity;
        }
      } catch (e) {}
    }
    return 80;
  });

  const [customAudioSettings, setCustomAudioSettings] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed.custom)
            return { ...DEFAULT_CUSTOM_SETTINGS, ...parsed.custom };
        }
      } catch (e) {}
    }
    return { ...DEFAULT_CUSTOM_SETTINGS };
  });

  // Refs quản lý 2 engine song song (HTML5 <audio> và YouTube YT.Player)
  const activeEngineRef = useRef("audio"); // 'audio' | 'youtube'
  const ytPlayerRef = useRef(null);
  const ytReadyRef = useRef(false);
  const ytPendingVideoRef = useRef(null);
  const ytCurrentVideoIdRef = useRef(null);
  const ytPollTimerRef = useRef(null);
  const listenedIdsRef = useRef(new Set());

  const stateRef = useRef({
    playlist: initialSongs,
    index: null,
    repeatMode: initialPrefs.repeatMode,
    volume: initialPrefs.volume,
    isMuted: false,
  });
  const actionsRef = useRef({ next: null, prev: null, seek: null });

  // Đồng bộ volume ban đầu cho globalAudio
  useEffect(() => {
    globalAudio.volume = initialPrefs.volume;
  }, [initialPrefs.volume]);

  // Lưu volume / shuffle / repeatMode vào localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        PLAYER_PREFS_KEY,
        JSON.stringify({
          volume,
          shuffle: isShuffle,
          repeatMode,
        })
      );
    } catch {}
  }, [volume, isShuffle, repeatMode]);

  useEffect(() => {
    stateRef.current.playlist = currentPlaylist;
    stateRef.current.index = currentIndex;
    stateRef.current.repeatMode = repeatMode;
    stateRef.current.volume = volume;
    stateRef.current.isMuted = isMuted;
  }, [currentPlaylist, currentIndex, repeatMode, volume, isMuted]);

  const stopYtPolling = useCallback(() => {
    if (ytPollTimerRef.current) {
      clearInterval(ytPollTimerRef.current);
      ytPollTimerRef.current = null;
    }
  }, []);

  const startYtPolling = useCallback(() => {
    stopYtPolling();
    ytPollTimerRef.current = setInterval(() => {
      if (
        activeEngineRef.current !== "youtube" ||
        !ytPlayerRef.current ||
        !ytReadyRef.current
      ) {
        return;
      }
      try {
        const cur = ytPlayerRef.current.getCurrentTime?.() || 0;
        const dur = ytPlayerRef.current.getDuration?.() || 0;
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
      } catch {}
    }, 250);
  }, [stopYtPolling]);

  // Dừng YouTube player khi chuyển sang bài MP3
  const pauseYouTubeEngine = useCallback(() => {
    stopYtPolling();
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.pauseVideo?.();
      } catch {}
    }
  }, [stopYtPolling]);

  // Khởi tạo YT.Player ẩn 1x1px một lần duy nhất
  const ensureYouTubePlayer = useCallback(async () => {
    if (ytPlayerRef.current && ytReadyRef.current) {
      return ytPlayerRef.current;
    }
    const YT = await loadYouTubeIframeApi();

    return new Promise((resolve) => {
      if (ytPlayerRef.current && ytReadyRef.current) {
        resolve(ytPlayerRef.current);
        return;
      }

      let host = document.getElementById("tecede-unified-yt-player-host");
      if (!host) {
        host = document.createElement("div");
        host.id = "tecede-unified-yt-player-host";
        host.setAttribute("aria-hidden", "true");
        Object.assign(host.style, {
          position: "fixed",
          bottom: "0px",
          left: "0px",
          width: "1px",
          height: "1px",
          opacity: "0.001",
          pointerEvents: "none",
          zIndex: "-1",
          overflow: "hidden",
        });
        const inner = document.createElement("div");
        inner.id = "tecede-unified-yt-iframe";
        host.appendChild(inner);
        document.body.appendChild(host);
      }

      const player = new YT.Player("tecede-unified-yt-iframe", {
        height: "1",
        width: "1",
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (ev) => {
            ytPlayerRef.current = ev.target;
            ytReadyRef.current = true;
            try {
              ev.target.setVolume(Math.round((stateRef.current.volume ?? 1) * 100));
              if (stateRef.current.isMuted) ev.target.mute();
              else ev.target.unMute();
            } catch {}
            if (ytPendingVideoRef.current) {
              const vid = ytPendingVideoRef.current;
              ytPendingVideoRef.current = null;
              ytCurrentVideoIdRef.current = vid;
              ev.target.loadVideoById(vid);
            }
            resolve(ev.target);
          },
          onStateChange: (ev) => {
            if (activeEngineRef.current !== "youtube") return;
            const YTState = window.YT?.PlayerState || {
              ENDED: 0,
              PLAYING: 1,
              PAUSED: 2,
              BUFFERING: 3,
            };

            if (ev.data === YTState.PLAYING) {
              setIsLoading(false);
              setIsPlaying(true);
              consecutiveErrors = 0;
              try {
                const dur = ev.target.getDuration?.() || 0;
                if (dur > 0) setDuration(dur);
              } catch {}
              startYtPolling();
              if ("mediaSession" in navigator) {
                navigator.mediaSession.playbackState = "playing";
              }
            } else if (ev.data === YTState.PAUSED) {
              setIsLoading(false);
              setIsPlaying(false);
              if ("mediaSession" in navigator) {
                navigator.mediaSession.playbackState = "paused";
              }
            } else if (ev.data === YTState.BUFFERING) {
              setIsLoading(true);
            } else if (ev.data === YTState.ENDED) {
              const mode = stateRef.current.repeatMode;
              if (mode === "one") {
                try {
                  ev.target.seekTo(0, true);
                  ev.target.playVideo();
                } catch {}
              } else {
                const list = stateRef.current.playlist || [];
                const idx = stateRef.current.index;
                if (mode === "off" && idx !== null && idx >= list.length - 1) {
                  setIsPlaying(false);
                } else if (actionsRef.current.next) {
                  actionsRef.current.next();
                }
              }
            }
          },
          onError: (ev) => {
            if (activeEngineRef.current !== "youtube") return;
            console.warn("[UnifiedPlayer YT] Lỗi phát video:", ev.data);
            setIsLoading(false);
            setIsPlaying(false);
            consecutiveErrors++;
            if (consecutiveErrors <= 3) {
              setTimeout(() => {
                if (
                  activeEngineRef.current === "youtube" &&
                  actionsRef.current.next
                ) {
                  actionsRef.current.next();
                }
              }, 1600);
            }
          },
        },
      });
      ytPlayerRef.current = player;
    });
  }, [startYtPolling]);

  // Unified Seek (dùng chung cho cả <audio> và YT.Player)
  const seekTo = useCallback((time) => {
    const safeTime = Math.max(0, Number(time) || 0);
    if (activeEngineRef.current === "youtube") {
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.seekTo(safeTime, true);
        } catch {}
      }
      setCurrentTime(safeTime);
      return safeTime;
    }

    if (spatialEngine.isInitialized) {
      spatialEngine.prepareTrackChange();
    }
    globalAudio.currentTime = safeTime;
    setCurrentTime(safeTime);
    return safeTime;
  }, []);

  const soundRef = useRef({
    seek: (time) => {
      if (time !== undefined) {
        return seekTo(time);
      }
      if (activeEngineRef.current === "youtube") {
        try {
          return ytPlayerRef.current?.getCurrentTime?.() || 0;
        } catch {
          return 0;
        }
      }
      return globalAudio.currentTime || 0;
    },
    duration: () => {
      if (activeEngineRef.current === "youtube") {
        try {
          return ytPlayerRef.current?.getDuration?.() || 0;
        } catch {
          return 0;
        }
      }
      return globalAudio.duration || 0;
    },
    pause: () => {
      if (activeEngineRef.current === "youtube") {
        try {
          ytPlayerRef.current?.pauseVideo?.();
        } catch {}
        return;
      }
      globalAudio.pause();
    },
    play: () => {
      if (activeEngineRef.current === "youtube") {
        try {
          ytPlayerRef.current?.playVideo?.();
        } catch {}
        return Promise.resolve();
      }
      if (spatialEngine.isInitialized) {
        spatialEngine.resumeContext();
      }
      return globalAudio.play();
    },
    rate: (speed) => {
      if (activeEngineRef.current === "youtube") {
        try {
          ytPlayerRef.current?.setPlaybackRate?.(speed);
        } catch {}
        return;
      }
      globalAudio.playbackRate = speed;
    },
  });

  // Cập nhật time & duration cho HTML5 <audio>
  useEffect(() => {
    const handleTimeUpdate = () => {
      if (activeEngineRef.current === "audio") {
        setCurrentTime(globalAudio.currentTime);
      }
    };
    const handleLoadedMetadata = () => {
      if (activeEngineRef.current === "audio") {
        setDuration(globalAudio.duration);
      }
    };

    globalAudio.addEventListener("timeupdate", handleTimeUpdate);
    globalAudio.addEventListener("loadedmetadata", handleLoadedMetadata);

    return () => {
      globalAudio.removeEventListener("timeupdate", handleTimeUpdate);
      globalAudio.removeEventListener("loadedmetadata", handleLoadedMetadata);
    };
  }, []);

  // ⚡ PREFETCH BÀI HÁT TIẾP THEO (Chỉ prefetch cho bài MP3 Server)
  const prefetchAudioRef = useRef(null);
  const prefetchedTrackIdRef = useRef(null);

  useEffect(() => {
    prefetchedTrackIdRef.current = null;
  }, [currentIndex]);

  useEffect(() => {
    if (!isPlaying || currentIndex === null) return;
    const list = stateRef.current.playlist;
    if (!Array.isArray(list) || list.length <= 1 || isRepeat) return;

    const remainingTime = duration > 0 ? duration - currentTime : 999;
    const shouldPrefetch = currentTime >= 10 || remainingTime <= 25;

    if (shouldPrefetch && !prefetchedTrackIdRef.current) {
      const nextIdx = (currentIndex + 1) % list.length;
      const nextSong = list[nextIdx];
      if (!nextSong || isYouTubeSong(nextSong)) return;

      const nextSongId = getNormalizedSongId(nextSong);
      if (nextSongId) {
        prefetchedTrackIdRef.current = nextSongId;
        const nextSrc = getStreamUrl(nextSong);

        try {
          if (!prefetchAudioRef.current) {
            prefetchAudioRef.current = new Audio();
            prefetchAudioRef.current.crossOrigin = "anonymous";
            prefetchAudioRef.current.preload = "auto";
            prefetchAudioRef.current.muted = true;
          }
          prefetchAudioRef.current.src = nextSrc;
          prefetchAudioRef.current.load();
        } catch (e) {
          console.warn("Lỗi prefetch bài tiếp theo:", e);
        }
      }
    }
  }, [currentTime, duration, isPlaying, currentIndex, isRepeat]);

  useEffect(() => {
    return () => {
      stopYtPolling();
      if (prefetchAudioRef.current) {
        prefetchAudioRef.current.src = "";
        prefetchAudioRef.current = null;
      }
    };
  }, [stopYtPolling]);

  // 🎛️ LƯU THIẾT LẬP DSP VÀO LOCALSTORAGE
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          enabled: audioEffectEnabled,
          preset: audioEffectPreset,
          intensity: audioEffectIntensity,
          custom: customAudioSettings,
        })
      );
    } catch (e) {}
  }, [
    audioEffectEnabled,
    audioEffectPreset,
    audioEffectIntensity,
    customAudioSettings,
  ]);

  const audioEffectRef = useRef({
    enabled: audioEffectEnabled,
    preset: audioEffectPreset,
    intensity: audioEffectIntensity,
    custom: customAudioSettings,
  });

  useEffect(() => {
    audioEffectRef.current = {
      enabled: audioEffectEnabled,
      preset: audioEffectPreset,
      intensity: audioEffectIntensity,
      custom: customAudioSettings,
    };
  }, [
    audioEffectEnabled,
    audioEffectPreset,
    audioEffectIntensity,
    customAudioSettings,
  ]);

  // 🎛️ KHỞI TẠO SPATIAL ENGINE
  const initAudioContext = useCallback(() => {
    try {
      if (!spatialEngine.isInitialized) {
        spatialEngine.init(globalAudio, audioEffectRef.current.enabled);
      }
      spatialEngine.resumeContext();
      if (audioEffectRef.current.enabled) {
        spatialEngine.applySettings({
          preset: audioEffectRef.current.preset,
          intensity: audioEffectRef.current.intensity,
          custom: audioEffectRef.current.custom,
        });
      }
    } catch (err) {
      console.warn("Lỗi Spatial Audio API:", err);
    }
  }, []);

  useEffect(() => {
    const handleFirstInteraction = () => {
      if (typeof navigator !== "undefined" && "audioSession" in navigator) {
        try {
          navigator.audioSession.type = "playback";
        } catch (e) {}
      }
      if (!spatialEngine.isInitialized) {
        initAudioContext();
      }
    };
    window.addEventListener("click", handleFirstInteraction, { once: true });
    window.addEventListener("touchstart", handleFirstInteraction, {
      once: true,
    });
    return () => {
      window.removeEventListener("click", handleFirstInteraction);
      window.removeEventListener("touchstart", handleFirstInteraction);
    };
  }, [initAudioContext]);

  useEffect(() => {
    const handleAppResume = () => {
      if (typeof navigator !== "undefined" && "audioSession" in navigator) {
        try {
          navigator.audioSession.type = "playback";
        } catch (e) {}
      }
      if (spatialEngine.isInitialized) {
        spatialEngine.resumeContext();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        handleAppResume();
      }
    };
    window.addEventListener("pageshow", handleAppResume);
    window.addEventListener("focus", handleAppResume);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pageshow", handleAppResume);
      window.removeEventListener("focus", handleAppResume);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // 🌟 ĐIỀU KHIỂN HIỆU ỨNG DSP
  const toggleAudioEffect = useCallback(() => {
    setAudioEffectEnabled((prev) => {
      const next = !prev;
      if (!spatialEngine.isInitialized) {
        spatialEngine.init(globalAudio, next);
      } else {
        spatialEngine.setEnabled(next);
      }
      if (next) {
        spatialEngine.resumeContext();
        spatialEngine.applySettings({
          preset: audioEffectRef.current.preset,
          intensity: audioEffectRef.current.intensity,
          custom: audioEffectRef.current.custom,
        });
      }
      return next;
    });
  }, []);

  const changeAudioEffectPreset = useCallback((presetId) => {
    setAudioEffectPreset(presetId);
    setAudioEffectEnabled(true);
    if (!spatialEngine.isInitialized) {
      spatialEngine.init(globalAudio, true);
    }
    spatialEngine.setEnabled(true);
    spatialEngine.resumeContext();
    spatialEngine.applySettings({
      preset: presetId,
      intensity: audioEffectRef.current.intensity,
      custom: audioEffectRef.current.custom,
    });
  }, []);

  const changeAudioEffectIntensity = useCallback((intensity) => {
    setAudioEffectIntensity(intensity);
    if (!spatialEngine.isInitialized) {
      spatialEngine.init(globalAudio, true);
    }
    spatialEngine.setEnabled(true);
    setAudioEffectEnabled(true);
    spatialEngine.resumeContext();
    spatialEngine.applySettings({ intensity });
  }, []);

  const updateCustomAudioSetting = useCallback((key, value) => {
    setCustomAudioSettings((prev) => {
      const updated = { ...prev, [key]: value };
      if (!spatialEngine.isInitialized) {
        spatialEngine.init(globalAudio, true);
      }
      spatialEngine.resumeContext();
      setAudioEffectEnabled((curEnabled) => {
        if (!curEnabled) {
          spatialEngine.setEnabled(true);
          return true;
        }
        return curEnabled;
      });
      setAudioEffectPreset("custom");
      spatialEngine.applySettings({ preset: "custom", custom: updated });
      return updated;
    });
  }, []);

  const resetCustomAudioSettings = useCallback(() => {
    const reset = { ...DEFAULT_CUSTOM_SETTINGS };
    setCustomAudioSettings(reset);
    if (!spatialEngine.isInitialized) {
      spatialEngine.init(globalAudio, true);
    }
    spatialEngine.resumeContext();
    setAudioEffectPreset("custom");
    spatialEngine.applySettings({ preset: "custom", custom: reset });
  }, []);

  const updatePlaylist = useCallback((songs) => {
    setOriginalPlaylist(songs);
    setCurrentPlaylist(songs);
    setCurrentIndex(null);
  }, []);

  // Cập nhật danh sách phát đang chạy mà KHÔNG làm gián đoạn bài hát hiện tại (dùng cho Hàng đợi theo phiên)
  const syncPlaylistKeepCurrent = useCallback((songs, keepIndex = null) => {
    const safeList = Array.isArray(songs) ? songs : [];
    setOriginalPlaylist(safeList);
    setCurrentPlaylist(safeList);
    if (keepIndex !== null && keepIndex >= 0 && keepIndex < safeList.length) {
      setCurrentIndex(keepIndex);
    } else if (safeList.length === 0) {
      setCurrentIndex(null);
    }
  }, []);

  // Đăng ký Web Media Session (hỗ trợ cả Server MP3 & YouTube + seekto)
  const registerMediaSession = useCallback((song) => {
    if (!("mediaSession" in navigator) || !song) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.title || "Unknown Title",
        artist: song.artist || "Unknown Artist",
        artwork: [
          {
            src: song.image || DEFAULT_COVER,
            sizes: "512x512",
            type: "image/jpeg",
          },
        ],
      });
      navigator.mediaSession.playbackState = "playing";
      navigator.mediaSession.setActionHandler("play", () => {
        soundRef.current.play();
        setIsPlaying(true);
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        soundRef.current.pause();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler(
        "previoustrack",
        () => actionsRef.current.prev && actionsRef.current.prev()
      );
      navigator.mediaSession.setActionHandler(
        "nexttrack",
        () => actionsRef.current.next && actionsRef.current.next()
      );
      navigator.mediaSession.setActionHandler("seekto", (details) => {
        if (details && typeof details.seekTime === "number") {
          actionsRef.current.seek && actionsRef.current.seek(details.seekTime);
        }
      });
    } catch {}
  }, []);

  const handlePlay = useCallback(
    (index, optionalPlaylist = null) => {
      const listToUse = optionalPlaylist || stateRef.current.playlist;
      if (!Array.isArray(listToUse) || listToUse.length === 0 || index === null)
        return;

      const song = listToUse[index];
      const songId = getNormalizedSongId(song);
      if (!songId) return;

      if (typeof navigator !== "undefined" && "audioSession" in navigator) {
        try {
          navigator.audioSession.type = "playback";
        } catch (e) {}
      }

      const isYt = isYouTubeSong(song);

      // Nếu phát lại chính bài đang chọn
      if (
        !optionalPlaylist &&
        index === stateRef.current.index &&
        ((isYt && activeEngineRef.current === "youtube") ||
          (!isYt && activeEngineRef.current === "audio"))
      ) {
        if (isYt) {
          try {
            ytPlayerRef.current?.playVideo?.();
          } catch {}
          setIsPlaying(true);
        } else if (globalAudio.paused) {
          if (spatialEngine.isInitialized) spatialEngine.resumeContext();
          globalAudio.play().catch(() => {});
        }
        return;
      }

      if (optionalPlaylist) {
        setOriginalPlaylist(optionalPlaylist);
        setCurrentPlaylist(optionalPlaylist);
      }
      setCurrentIndex(index);
      setCurrentTime(0);
      setDuration(Number(song.duration) || 0);
      setIsPlaying(true);
      setIsLoading(true);

      registerMediaSession(song);

      // ================================================================
      // NHÁNH A: BÀI HÁT YOUTUBE -> YouTube IFrame Player API (YT.Player)
      // ================================================================
      if (isYt) {
        globalAudio.pause();
        activeEngineRef.current = "youtube";
        setIsCurrentYouTube(true);

        if (ytPlayerRef.current && ytReadyRef.current) {
          try {
            ytCurrentVideoIdRef.current = songId;
            ytPlayerRef.current.loadVideoById(songId);
            ytPlayerRef.current.setVolume(
              Math.round((stateRef.current.volume ?? 1) * 100)
            );
            if (stateRef.current.isMuted) ytPlayerRef.current.mute();
            else ytPlayerRef.current.unMute();
            startYtPolling();
          } catch (err) {
            console.warn("Lỗi loadVideoById:", err);
            setIsLoading(false);
          }
        } else {
          ytPendingVideoRef.current = songId;
          ensureYouTubePlayer().catch((err) => {
            console.warn("Lỗi khởi tạo YouTube IFrame:", err);
            setIsLoading(false);
            setIsPlaying(false);
          });
        }
        return;
      }

      // ================================================================
      // NHÁNH B: BÀI HÁT SERVER MP3 -> HTML5 <audio> + SpatialAudioEngine
      // ================================================================
      pauseYouTubeEngine();
      activeEngineRef.current = "audio";
      setIsCurrentYouTube(false);

      if (!spatialEngine.isInitialized) {
        spatialEngine.init(globalAudio, audioEffectRef.current.enabled);
      }
      spatialEngine.resumeContext();
      spatialEngine.prepareTrackChange();

      const newSrc = getStreamUrl(song);

      globalAudio.onplay = null;
      globalAudio.onpause = null;
      globalAudio.onended = null;
      globalAudio.onerror = null;
      globalAudio.onwaiting = null;
      globalAudio.oncanplay = null;
      globalAudio.onplaying = null;

      const isSameSrc =
        globalAudio.src === newSrc ||
        (!song.file?.startsWith("http") &&
          globalAudio.src.endsWith(`/api/songs/stream/${songId}`));

      if (isSameSrc) {
        globalAudio.currentTime = 0;
      } else {
        globalAudio.src = newSrc;
        globalAudio.load();
      }

      globalAudio.onplay = () => {
        if (activeEngineRef.current !== "audio") return;
        setIsLoading(false);
        setIsPlaying(true);
        consecutiveErrors = 0;
        if (spatialEngine.isInitialized) {
          spatialEngine.resumeContext();
        }
        if ("mediaSession" in navigator) {
          navigator.mediaSession.playbackState = "playing";
        }
      };

      globalAudio.onwaiting = () => {
        if (activeEngineRef.current === "audio") setIsLoading(true);
      };

      globalAudio.oncanplay = () => {
        if (activeEngineRef.current === "audio") setIsLoading(false);
      };

      globalAudio.onplaying = () => {
        if (activeEngineRef.current !== "audio") return;
        setIsLoading(false);
        setIsPlaying(true);
      };

      globalAudio.onpause = () => {
        if (activeEngineRef.current === "audio") {
          setIsPlaying(false);
          if ("mediaSession" in navigator) {
            navigator.mediaSession.playbackState = "paused";
          }
        }
      };

      globalAudio.onended = () => {
        if (activeEngineRef.current !== "audio") return;
        const mode = stateRef.current.repeatMode;
        if (mode === "one") {
          globalAudio.currentTime = 0;
          globalAudio.play().catch(() => {});
        } else {
          const list = stateRef.current.playlist || [];
          const curIdx = stateRef.current.index;
          if (mode === "off" && curIdx !== null && curIdx >= list.length - 1) {
            setIsPlaying(false);
          } else if (actionsRef.current.next) {
            actionsRef.current.next();
          }
        }
      };

      globalAudio.onerror = (e) => {
        if (activeEngineRef.current !== "audio") return;
        console.warn("Lỗi nhạc:", e);
        setIsLoading(false);
        setIsPlaying(false);
        consecutiveErrors++;
        if (consecutiveErrors <= 3) {
          setTimeout(() => {
            if (actionsRef.current.next) actionsRef.current.next();
          }, 2000);
        } else {
          console.warn("Quá nhiều lỗi liên tiếp. Vòng lặp autoplay bị chặn.");
        }
      };

      globalAudio.play().catch((err) => {
        if (activeEngineRef.current !== "audio") return;
        setIsLoading(false);
        setIsPlaying(false);
        if (
          err.name === "NotAllowedError" ||
          (typeof document !== "undefined" && document.hidden)
        ) {
          consecutiveErrors = 99;
        }
      });

      // Tăng lượt nghe: CHỈ gọi 1 lần/bài trong phiên và KHÔNG gọi cho bài YouTube
      if (!listenedIdsRef.current.has(songId)) {
        listenedIdsRef.current.add(songId);
        const baseUrl =
          process.env.REACT_APP_API_URL ||
          "https://my-worker-backend.pqtmv2.workers.dev";
        let authToken = "";
        try {
          const savedUser = localStorage.getItem("user");
          if (savedUser) authToken = JSON.parse(savedUser)?.token || "";
        } catch (e) {}

        fetch(`${baseUrl}/api/songs/${encodeURIComponent(songId)}/listen`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          },
          body: JSON.stringify({}),
        }).catch(() => {});

        setCurrentPlaylist((prev) => {
          const baseList = optionalPlaylist || prev;
          const updated = [...baseList];
          if (updated[index]) {
            updated[index] = {
              ...updated[index],
              listens: (Number(updated[index].listens) || 0) + 1,
            };
          }
          return updated;
        });
      }
    },
    [
      ensureYouTubePlayer,
      pauseYouTubeEngine,
      registerMediaSession,
      startYtPolling,
    ]
  );

  const handlePrev = useCallback(() => {
    const list = stateRef.current.playlist;
    const cur = stateRef.current.index;
    if (!Array.isArray(list) || list.length === 0 || cur === null) return;
    const newIdx = cur - 1 < 0 ? list.length - 1 : cur - 1;
    handlePlay(newIdx);
  }, [handlePlay]);

  const handleNext = useCallback(() => {
    const list = stateRef.current.playlist;
    const cur = stateRef.current.index;
    if (!Array.isArray(list) || list.length === 0 || cur === null) return;
    const newIdx = cur + 1 >= list.length ? 0 : cur + 1;
    handlePlay(newIdx);
  }, [handlePlay]);

  useEffect(() => {
    actionsRef.current.next = handleNext;
    actionsRef.current.prev = handlePrev;
    actionsRef.current.seek = seekTo;
  }, [handleNext, handlePrev, seekTo]);

  const handleShufflePlaylist = useCallback(() => {
    const nextShuffle = !isShuffle;
    const newPlaylist = nextShuffle
      ? shuffleArray(originalPlaylist)
      : originalPlaylist;
    setIsShuffle(nextShuffle);
    if (Array.isArray(newPlaylist) && newPlaylist.length > 0) {
      handlePlay(0, newPlaylist);
    }
  }, [isShuffle, originalPlaylist, handlePlay]);

  const togglePlay = useCallback(() => {
    if (typeof navigator !== "undefined" && "audioSession" in navigator) {
      try {
        navigator.audioSession.type = "playback";
      } catch (e) {}
    }

    if (activeEngineRef.current === "youtube") {
      if (!ytPlayerRef.current || !ytReadyRef.current) return;
      try {
        const state = ytPlayerRef.current.getPlayerState?.();
        if (state === 1) {
          ytPlayerRef.current.pauseVideo();
          setIsPlaying(false);
        } else {
          ytPlayerRef.current.playVideo();
          setIsPlaying(true);
        }
      } catch {}
      return;
    }

    if (audioEffectRef.current.enabled) {
      if (!spatialEngine.isInitialized) {
        spatialEngine.init(globalAudio, true);
      }
      spatialEngine.resumeContext();
    }
    if (globalAudio.paused) {
      globalAudio.play().catch(() => {});
    } else {
      globalAudio.pause();
    }
  }, []);

  const setGlobalVolume = useCallback((vol) => {
    const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
    setVolumeState(clamped);
    setIsMutedState(clamped === 0);
    globalAudio.volume = clamped;
    globalAudio.muted = clamped === 0;
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.setVolume(Math.round(clamped * 100));
        if (clamped === 0) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
      } catch {}
    }
  }, []);

  const setGlobalMute = useCallback((muted) => {
    const nextMuted = Boolean(muted);
    setIsMutedState(nextMuted);
    globalAudio.muted = nextMuted;
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        if (nextMuted) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
      } catch {}
    }
  }, []);

  const toggleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === "one" ? "all" : "one"));
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) =>
      prev === "off" ? "all" : prev === "all" ? "one" : "off"
    );
  }, []);

  const currentSong =
    Array.isArray(currentPlaylist) && currentIndex !== null
      ? currentPlaylist[currentIndex] || null
      : null;

  return {
    playlist: currentPlaylist,
    currentIndex,
    currentSong,
    isCurrentYouTube,
    soundRef,
    seekTo,
    isPlaying,
    isLoading,
    isShuffle,
    currentTime,
    duration,
    volume,
    isMuted,
    togglePlay,
    handlePlay,
    handleShufflePlaylist,
    handlePrev,
    handleNext,
    updatePlaylist,
    syncPlaylistKeepCurrent,
    setGlobalVolume,
    setGlobalMute,

    // 🌌 Hiệu ứng âm thanh vòm & DSP (V-Shape, TikTok Boost, Dolby Atmos, 8D...)
    audioEffectEnabled,
    setAudioEffectEnabled,
    toggleAudioEffect,
    audioEffectPreset,
    changeAudioEffectPreset,
    audioEffectIntensity,
    changeAudioEffectIntensity,
    customAudioSettings,
    updateCustomAudioSetting,
    resetCustomAudioSettings,
    audioPresets: PRESETS,

    // Tương thích ngược
    isVibeEnabled: audioEffectEnabled,
    toggleVibe: toggleAudioEffect,

    isRepeat,
    repeatMode,
    setRepeatMode,
    toggleRepeat,
    cycleRepeatMode,
  };
}
