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
  getCachedYouTubeAudioStream,
  fetchYouTubeAudioStream,
  preloadYouTubeAudioStream,
  invalidateYouTubeAudioStream,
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

// 1.5. HTML5 Audio Engine riêng cho YouTube Stream từ Invidious
// (KHÔNG đặt crossOrigin để phát mượt link googlevideo CORS:null + PHÁT NỀN TẮT MÀN HÌNH 100% trên Mobile)
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

const ytDirectAudio = new Audio();
ytDirectAudio.preload = "auto";
ytDirectAudio.playsInline = true;
if (typeof window !== "undefined") {
  ytDirectAudio.setAttribute("playsinline", "true");
  ytDirectAudio.setAttribute("webkit-playsinline", "true");
  ytDirectAudio.setAttribute("x-webkit-airplay", "allow");
}

function updateMediaSessionPosition(dur, pos = 0, playbackRate = 1) {
  if (
    typeof navigator === "undefined" ||
    !("mediaSession" in navigator) ||
    typeof navigator.mediaSession.setPositionState !== "function"
  ) {
    return;
  }
  const safeDur = Number(dur);
  if (!Number.isFinite(safeDur) || safeDur <= 0) return;
  const safePos = Math.min(safeDur, Math.max(0, Number(pos) || 0));
  try {
    navigator.mediaSession.setPositionState({
      duration: safeDur,
      playbackRate: Number(playbackRate) || 1,
      position: safePos,
    });
  } catch {}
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
  const [ytPlaybackMode, setYtPlaybackMode] = useState(null); // 'invidious' | 'iframe' | null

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

  // Refs quản lý 3 engine song song:
  // 'audio' (Server MP3 + DSP) | 'yt-audio' (Invidious HTML5 <audio> phát nền) | 'youtube' (YT.Player IFrame dự phòng)
  const activeEngineRef = useRef("audio");
  const playRequestIdRef = useRef(0);
  const ytDirectLoadedVideoIdRef = useRef(null);
  const ytDirectStallTimerRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const ytReadyRef = useRef(false);
  const ytInitPromiseRef = useRef(null);
  const ytPendingVideoRef = useRef(null);
  const ytCurrentVideoIdRef = useRef(null);
  const ytPollTimerRef = useRef(null);
  const ytWatchdogTimersRef = useRef([]);
  const listenedIdsRef = useRef(new Set());

  const stateRef = useRef({
    playlist: initialSongs,
    index: null,
    repeatMode: initialPrefs.repeatMode,
    volume: initialPrefs.volume,
    isMuted: false,
  });
  const actionsRef = useRef({ next: null, prev: null, seek: null });

  // Đồng bộ volume ban đầu cho cả globalAudio & ytDirectAudio
  useEffect(() => {
    globalAudio.volume = initialPrefs.volume;
    ytDirectAudio.volume = initialPrefs.volume;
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

  const clearYtWatchdog = useCallback(() => {
    if (ytWatchdogTimersRef.current.length > 0) {
      ytWatchdogTimersRef.current.forEach((t) => clearTimeout(t));
      ytWatchdogTimersRef.current = [];
    }
  }, []);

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
        const pState = ytPlayerRef.current.getPlayerState?.();
        if (pState === 1) {
          clearYtWatchdog();
          setIsLoading(false);
          setIsPlaying(true);
        }
        const cur = ytPlayerRef.current.getCurrentTime?.() || 0;
        const dur = ytPlayerRef.current.getDuration?.() || 0;
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
      } catch {}
    }, 250);
  }, [stopYtPolling, clearYtWatchdog]);

  // Watchdog chống treo xoay vô hạn ở lần khởi động YouTube IFrame đầu tiên
  const scheduleYtWatchdog = useCallback(
    (targetVid) => {
      clearYtWatchdog();
      if (!targetVid) return;

      const nudge = (attempt) => {
        if (
          activeEngineRef.current !== "youtube" ||
          ytCurrentVideoIdRef.current !== targetVid
        ) {
          return;
        }
        const player = ytPlayerRef.current;
        if (!player || !ytReadyRef.current) return;

        try {
          const st = player.getPlayerState?.();
          if (st === 1) {
            setIsLoading(false);
            setIsPlaying(true);
            clearYtWatchdog();
            return;
          }
          // Nếu bị kẹt ở UNSTARTED (-1), CUED (5), hoặc PAUSED (2) -> chủ động kích phát lại
          if (st === -1 || st === 5 || st === 2 || st === undefined) {
            if (attempt === 1) {
              player.loadVideoById(targetVid);
              player.playVideo?.();
              startYtPolling();
            } else if (attempt === 2) {
              player.playVideo?.();
            } else {
              // Hết lần thử (vd trình duyệt chặn autoplay khi chưa có tương tác trực tiếp) -> ngừng xoay
              setIsLoading(false);
              setIsPlaying(false);
            }
          } else if (st === 3 && attempt >= 3) {
            // Đứng BUFFERING quá lâu ở bài đầu -> loadVideoById lại 1 lần cuối
            player.loadVideoById(targetVid);
            player.playVideo?.();
          }
        } catch {}
      };

      const t1 = setTimeout(() => nudge(1), 1800);
      const t2 = setTimeout(() => nudge(2), 4200);
      const t3 = setTimeout(() => nudge(3), 7000);
      ytWatchdogTimersRef.current = [t1, t2, t3];
    },
    [clearYtWatchdog, startYtPolling]
  );

  const clearYtDirectStallTimer = useCallback(() => {
    if (ytDirectStallTimerRef.current) {
      clearTimeout(ytDirectStallTimerRef.current);
      ytDirectStallTimerRef.current = null;
    }
  }, []);

  // Dừng luồng HTML5 audio của Invidious
  const pauseYtDirectAudio = useCallback(() => {
    clearYtDirectStallTimer();
    ytDirectAudio.onplay = null;
    ytDirectAudio.onpause = null;
    ytDirectAudio.onended = null;
    ytDirectAudio.onerror = null;
    ytDirectAudio.onwaiting = null;
    ytDirectAudio.oncanplay = null;
    ytDirectAudio.onplaying = null;
    try {
      ytDirectAudio.pause();
    } catch {}
  }, [clearYtDirectStallTimer]);

  // Dừng cả 2 YouTube engine (Invidious HTML5 <audio> và YT.Player) khi chuyển sang bài MP3 Server
  const pauseYouTubeEngine = useCallback(() => {
    stopYtPolling();
    clearYtWatchdog();
    ytPendingVideoRef.current = null;
    pauseYtDirectAudio();
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.pauseVideo?.();
      } catch {}
    }
  }, [stopYtPolling, clearYtWatchdog, pauseYtDirectAudio]);

  // Khởi tạo YT.Player ẩn 200x200px off-screen một lần duy nhất (tránh Chrome/YouTube throttle khung 1x1px)
  const ensureYouTubePlayer = useCallback(
    async (initialVideoId = null) => {
      if (ytPlayerRef.current && ytReadyRef.current) {
        return ytPlayerRef.current;
      }
      if (ytInitPromiseRef.current) {
        return ytInitPromiseRef.current;
      }

      ytInitPromiseRef.current = (async () => {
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
              bottom: "-240px",
              right: "-240px",
              width: "200px",
              height: "200px",
              opacity: "0.01",
              pointerEvents: "none",
              overflow: "hidden",
            });
            const inner = document.createElement("div");
            inner.id = "tecede-unified-yt-iframe";
            host.appendChild(inner);
            document.body.appendChild(host);
          }

          const bootVid = initialVideoId || ytPendingVideoRef.current || undefined;
          if (bootVid) {
            ytCurrentVideoIdRef.current = bootVid;
          }

          const playerConfig = {
            height: "200",
            width: "200",
            ...(bootVid ? { videoId: bootVid } : {}),
            playerVars: {
              autoplay: bootVid ? 1 : 0,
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
                  const iframeEl = ev.target.getIframe?.();
                  if (iframeEl) {
                    iframeEl.setAttribute(
                      "allow",
                      "autoplay; encrypted-media; picture-in-picture"
                    );
                    iframeEl.referrerPolicy = "strict-origin-when-cross-origin";
                  }
                  ev.target.setVolume(
                    Math.round((stateRef.current.volume ?? 1) * 100)
                  );
                  if (stateRef.current.isMuted) ev.target.mute();
                  else ev.target.unMute();
                } catch {}

                const pendingVid = ytPendingVideoRef.current;
                ytPendingVideoRef.current = null;

                if (pendingVid && activeEngineRef.current === "youtube") {
                  ytCurrentVideoIdRef.current = pendingVid;
                  try {
                    if (bootVid && bootVid === pendingVid) {
                      ev.target.playVideo?.();
                      // Nếu vẫn chưa tự phát (state -1 / 5) -> gọi thêm loadVideoById
                      const st = ev.target.getPlayerState?.();
                      if (st !== 1 && st !== 3) {
                        ev.target.loadVideoById(pendingVid);
                      }
                    } else {
                      ev.target.loadVideoById(pendingVid);
                      ev.target.playVideo?.();
                    }
                    startYtPolling();
                    scheduleYtWatchdog(pendingVid);
                  } catch {}
                }
                resolve(ev.target);
              },
              onStateChange: (ev) => {
                if (activeEngineRef.current !== "youtube") return;
                const YTState = window.YT?.PlayerState || {
                  UNSTARTED: -1,
                  ENDED: 0,
                  PLAYING: 1,
                  PAUSED: 2,
                  BUFFERING: 3,
                  CUED: 5,
                };

                if (ev.data === YTState.PLAYING) {
                  clearYtWatchdog();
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
                  clearYtWatchdog();
                  setIsLoading(false);
                  setIsPlaying(false);
                  if ("mediaSession" in navigator) {
                    navigator.mediaSession.playbackState = "paused";
                  }
                } else if (ev.data === YTState.BUFFERING) {
                  setIsLoading(true);
                } else if (ev.data === YTState.CUED) {
                  // Khi video vừa được nạp sẵn ở lần đầu -> tự kích play ngay
                  try {
                    ev.target.playVideo?.();
                  } catch {}
                } else if (ev.data === YTState.ENDED) {
                  clearYtWatchdog();
                  const mode = stateRef.current.repeatMode;
                  if (mode === "one") {
                    try {
                      ev.target.seekTo(0, true);
                      ev.target.playVideo();
                    } catch {}
                  } else {
                    const list = stateRef.current.playlist || [];
                    const idx = stateRef.current.index;
                    if (
                      mode === "off" &&
                      idx !== null &&
                      idx >= list.length - 1
                    ) {
                      setIsPlaying(false);
                    } else if (actionsRef.current.next) {
                      actionsRef.current.next();
                    }
                  }
                }
              },
              onError: (ev) => {
                if (activeEngineRef.current !== "youtube") return;
                clearYtWatchdog();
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
          };

          const player = new YT.Player("tecede-unified-yt-iframe", playerConfig);
          ytPlayerRef.current = player;
          try {
            const iframeEl = player.getIframe?.();
            if (iframeEl) {
              iframeEl.setAttribute(
                "allow",
                "autoplay; encrypted-media; picture-in-picture"
              );
              iframeEl.referrerPolicy = "strict-origin-when-cross-origin";
            }
          } catch {}
        });
      })().catch((err) => {
        ytInitPromiseRef.current = null;
        throw err;
      });

      return ytInitPromiseRef.current;
    },
    [startYtPolling, clearYtWatchdog, scheduleYtWatchdog]
  );

  // Làm nóng sẵn YouTube IFrame Player ngay khi mở web để click bài YouTube đầu tiên phát TỨC THÌ
  useEffect(() => {
    if (typeof window === "undefined") return;
    const warmTimer = setTimeout(() => {
      ensureYouTubePlayer().catch(() => {});
    }, 450);
    return () => clearTimeout(warmTimer);
  }, [ensureYouTubePlayer]);

  // Unified Seek (dùng chung cho cả globalAudio, ytDirectAudio và YT.Player)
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

    if (activeEngineRef.current === "yt-audio") {
      if (ytDirectLoadedVideoIdRef.current) {
        try {
          ytDirectAudio.currentTime = safeTime;
          updateMediaSessionPosition(
            ytDirectAudio.duration,
            safeTime,
            ytDirectAudio.playbackRate
          );
        } catch {}
      }
      setCurrentTime(safeTime);
      return safeTime;
    }

    if (spatialEngine.isInitialized) {
      spatialEngine.prepareTrackChange();
    }
    globalAudio.currentTime = safeTime;
    updateMediaSessionPosition(
      globalAudio.duration,
      safeTime,
      globalAudio.playbackRate
    );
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
      if (activeEngineRef.current === "yt-audio") {
        return ytDirectLoadedVideoIdRef.current
          ? ytDirectAudio.currentTime || 0
          : 0;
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
      if (activeEngineRef.current === "yt-audio") {
        return ytDirectLoadedVideoIdRef.current
          ? ytDirectAudio.duration || 0
          : 0;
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
      if (activeEngineRef.current === "yt-audio") {
        try {
          ytDirectAudio.pause();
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
      if (activeEngineRef.current === "yt-audio") {
        return ytDirectAudio.play().catch(() => {});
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
      if (activeEngineRef.current === "yt-audio") {
        ytDirectAudio.playbackRate = speed;
        return;
      }
      globalAudio.playbackRate = speed;
    },
  });

  // Cập nhật time & duration cho cả globalAudio (Server MP3) & ytDirectAudio (YouTube Invidious)
  useEffect(() => {
    const handleTimeUpdate = () => {
      if (activeEngineRef.current === "audio") {
        setCurrentTime(globalAudio.currentTime);
      }
    };
    const handleLoadedMetadata = () => {
      if (activeEngineRef.current === "audio") {
        setDuration(globalAudio.duration);
        updateMediaSessionPosition(
          globalAudio.duration,
          globalAudio.currentTime,
          globalAudio.playbackRate
        );
      }
    };
    const handleYtDirectTimeUpdate = () => {
      if (
        activeEngineRef.current === "yt-audio" &&
        ytDirectLoadedVideoIdRef.current
      ) {
        setCurrentTime(ytDirectAudio.currentTime);
      }
    };
    const handleYtDirectLoadedMetadata = () => {
      if (
        activeEngineRef.current === "yt-audio" &&
        ytDirectLoadedVideoIdRef.current &&
        Number.isFinite(ytDirectAudio.duration) &&
        ytDirectAudio.duration > 0
      ) {
        setDuration(ytDirectAudio.duration);
        updateMediaSessionPosition(
          ytDirectAudio.duration,
          ytDirectAudio.currentTime,
          ytDirectAudio.playbackRate
        );
      }
    };

    globalAudio.addEventListener("timeupdate", handleTimeUpdate);
    globalAudio.addEventListener("loadedmetadata", handleLoadedMetadata);
    ytDirectAudio.addEventListener("timeupdate", handleYtDirectTimeUpdate);
    ytDirectAudio.addEventListener("loadedmetadata", handleYtDirectLoadedMetadata);

    return () => {
      globalAudio.removeEventListener("timeupdate", handleTimeUpdate);
      globalAudio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      ytDirectAudio.removeEventListener("timeupdate", handleYtDirectTimeUpdate);
      ytDirectAudio.removeEventListener("loadedmetadata", handleYtDirectLoadedMetadata);
    };
  }, []);

  // ⚡ PRELOAD BÀI HÁT TIẾP THEO (Hỗ trợ cả Server MP3 lẫn 2 bài YouTube tiếp theo qua Invidious!)
  const prefetchAudioRef = useRef(null);
  const prefetchYtAudioRef = useRef(null);
  const prefetchedTrackIdRef = useRef(null);

  useEffect(() => {
    prefetchedTrackIdRef.current = null;
  }, [currentIndex]);

  // 1. Preload ngay 2 bài YouTube kế tiếp mỗi khi đổi bài (để chuyển bài & phát nền khóa màn hình TỨC THÌ 0ms)
  useEffect(() => {
    if (currentIndex === null || isRepeat) return;
    const list = currentPlaylist;
    if (!Array.isArray(list) || list.length <= 1) return;

    let cancelled = false;
    const timers = [];

    const nextIdx1 = (currentIndex + 1) % list.length;
    const nextSong1 = list[nextIdx1];
    const nextIdx2 = list.length > 2 ? (currentIndex + 2) % list.length : null;
    const nextSong2 = nextIdx2 !== null ? list[nextIdx2] : null;

    if (nextSong1 && isYouTubeSong(nextSong1)) {
      const nextId1 = getNormalizedSongId(nextSong1);
      if (nextId1) {
        timers.push(
          setTimeout(() => {
            if (cancelled) return;
            fetchYouTubeAudioStream(nextId1, { timeout: 6500 })
              .then((info) => {
                if (cancelled || !info?.url) return;
                // Làm nóng sẵn buffer audio đầu tiên của bài kế tiếp (không đặt crossOrigin)
                try {
                  if (!prefetchYtAudioRef.current) {
                    prefetchYtAudioRef.current = new Audio();
                    prefetchYtAudioRef.current.preload = "auto";
                    prefetchYtAudioRef.current.muted = true;
                  }
                  if (prefetchYtAudioRef.current.src !== info.url) {
                    prefetchYtAudioRef.current.src = info.url;
                    prefetchYtAudioRef.current.load();
                  }
                } catch {}
              })
              .catch(() => {});
          }, 1200)
        );
      }
    }

    if (nextSong2 && isYouTubeSong(nextSong2)) {
      const nextId2 = getNormalizedSongId(nextSong2);
      if (nextId2) {
        timers.push(
          setTimeout(() => {
            if (!cancelled) preloadYouTubeAudioStream(nextId2);
          }, 3800)
        );
      }
    }

    return () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
    };
  }, [currentIndex, currentPlaylist, isRepeat]);

  // 2. Preload bài MP3 Server kế tiếp khi đang phát
  useEffect(() => {
    if (!isPlaying || currentIndex === null) return;
    const list = stateRef.current.playlist;
    if (!Array.isArray(list) || list.length <= 1 || isRepeat) return;

    const remainingTime = duration > 0 ? duration - currentTime : 999;
    const shouldPrefetch = currentTime >= 8 || remainingTime <= 25;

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
      clearYtWatchdog();
      clearYtDirectStallTimer();
      if (prefetchAudioRef.current) {
        prefetchAudioRef.current.src = "";
        prefetchAudioRef.current = null;
      }
      if (prefetchYtAudioRef.current) {
        prefetchYtAudioRef.current.src = "";
        prefetchYtAudioRef.current = null;
      }
    };
  }, [stopYtPolling, clearYtWatchdog, clearYtDirectStallTimer]);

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

  const updatePlaylist = useCallback(
    (songs) => {
      setOriginalPlaylist(songs);
      setCurrentPlaylist(songs);
      setCurrentIndex(null);
      setIsShuffle(false);
      if (Array.isArray(songs)) {
        const ytSongs = songs.filter((s) => isYouTubeSong(s));
        if (ytSongs.length > 0) {
          // Làm nóng song song cả YT.Player (dự phòng) và preload 2 bài YouTube đầu qua Invidious
          ensureYouTubePlayer().catch(() => {});
          const firstId = getNormalizedSongId(ytSongs[0]);
          if (firstId) preloadYouTubeAudioStream(firstId);
          if (ytSongs[1]) {
            const secondId = getNormalizedSongId(ytSongs[1]);
            if (secondId) {
              setTimeout(() => preloadYouTubeAudioStream(secondId), 800);
            }
          }
        }
      }
    },
    [ensureYouTubePlayer]
  );

  // Cập nhật danh sách phát đang chạy mà KHÔNG làm gián đoạn bài hát hiện tại (dùng cho Hàng đợi theo phiên)
  const syncPlaylistKeepCurrent = useCallback((songs, keepIndex = null) => {
    const safeList = Array.isArray(songs) ? songs : [];
    setOriginalPlaylist(safeList);
    setCurrentPlaylist(safeList);
    if (keepIndex !== null && keepIndex >= 0 && keepIndex < safeList.length) {
      setCurrentIndex(keepIndex);
      // Preload ngay bài YouTube tiếp theo trong hàng đợi vừa thêm
      const nextItem = safeList[(keepIndex + 1) % safeList.length];
      if (nextItem && isYouTubeSong(nextItem)) {
        const nextId = getNormalizedSongId(nextItem);
        if (nextId) preloadYouTubeAudioStream(nextId);
      }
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

  // Dự phòng: Phát bài YouTube qua YouTube IFrame Player API (khi Invidious lỗi/chậm/không có stream)
  const playViaYouTubeIframe = useCallback(
    (songId, reqId) => {
      if (playRequestIdRef.current !== reqId) return;
      globalAudio.pause();
      pauseYtDirectAudio();
      ytDirectLoadedVideoIdRef.current = null;
      activeEngineRef.current = "youtube";
      setIsCurrentYouTube(true);
      setYtPlaybackMode("iframe");
      setIsLoading(true);
      setIsPlaying(true);

      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPendingVideoRef.current = null;
          ytCurrentVideoIdRef.current = songId;
          ytPlayerRef.current.loadVideoById(songId);
          ytPlayerRef.current.playVideo?.();
          ytPlayerRef.current.setVolume(
            Math.round((stateRef.current.volume ?? 1) * 100)
          );
          if (stateRef.current.isMuted) ytPlayerRef.current.mute();
          else ytPlayerRef.current.unMute();
          startYtPolling();
          scheduleYtWatchdog(songId);
        } catch (err) {
          console.warn("[UnifiedPlayer] Lỗi loadVideoById:", err);
          setIsLoading(false);
        }
      } else {
        ytPendingVideoRef.current = songId;
        ensureYouTubePlayer(songId).catch((err) => {
          if (playRequestIdRef.current !== reqId) return;
          console.warn("[UnifiedPlayer] Lỗi khởi tạo YouTube IFrame:", err);
          setIsLoading(false);
          setIsPlaying(false);
        });
      }
    },
    [pauseYtDirectAudio, startYtPolling, scheduleYtWatchdog, ensureYouTubePlayer]
  );

  // Ưu tiên chính: Phát bài YouTube bằng HTML5 <audio> từ Invidious (hỗ trợ PHÁT NỀN TẮT MÀN HÌNH 100%)
  const startYtDirectPlayback = useCallback(
    (songId, streamInfo, reqId) => {
      if (playRequestIdRef.current !== reqId || !streamInfo?.url) return;

      globalAudio.pause();
      stopYtPolling();
      clearYtWatchdog();
      clearYtDirectStallTimer();
      ytPendingVideoRef.current = null;
      if (ytPlayerRef.current && ytReadyRef.current) {
        try {
          ytPlayerRef.current.pauseVideo?.();
        } catch {}
      }

      activeEngineRef.current = "yt-audio";
      ytCurrentVideoIdRef.current = songId;
      ytDirectLoadedVideoIdRef.current = songId;
      setIsCurrentYouTube(true);
      setYtPlaybackMode("invidious");
      if (streamInfo.duration > 0) {
        setDuration(streamInfo.duration);
      }

      ytDirectAudio.onplay = null;
      ytDirectAudio.onpause = null;
      ytDirectAudio.onended = null;
      ytDirectAudio.onerror = null;
      ytDirectAudio.onwaiting = null;
      ytDirectAudio.oncanplay = null;
      ytDirectAudio.onplaying = null;

      ytDirectAudio.volume = stateRef.current.volume ?? 1;
      ytDirectAudio.muted = Boolean(stateRef.current.isMuted);

      if (ytDirectAudio.src === streamInfo.url) {
        ytDirectAudio.currentTime = 0;
      } else {
        ytDirectAudio.src = streamInfo.url;
        ytDirectAudio.load();
      }

      // Chống treo buffering vô hạn nếu link googlevideo bị chậm/chặn âm thầm -> tự chuyển sang YT.Player
      ytDirectStallTimerRef.current = setTimeout(() => {
        if (
          activeEngineRef.current !== "yt-audio" ||
          playRequestIdRef.current !== reqId
        ) {
          return;
        }
        if (ytDirectAudio.readyState < 2 && !ytDirectAudio.paused) {
          console.warn(
            "[UnifiedPlayer] Invidious stream buffering quá lâu, chuyển dự phòng YouTube IFrame:",
            songId
          );
          invalidateYouTubeAudioStream(songId);
          playViaYouTubeIframe(songId, reqId);
        }
      }, 7500);

      ytDirectAudio.onplay = () => {
        if (activeEngineRef.current !== "yt-audio") return;
        setIsLoading(false);
        setIsPlaying(true);
        consecutiveErrors = 0;
        if ("mediaSession" in navigator) {
          navigator.mediaSession.playbackState = "playing";
        }
      };

      ytDirectAudio.onwaiting = () => {
        if (activeEngineRef.current === "yt-audio") setIsLoading(true);
      };

      ytDirectAudio.oncanplay = () => {
        if (activeEngineRef.current === "yt-audio") {
          clearYtDirectStallTimer();
          setIsLoading(false);
        }
      };

      ytDirectAudio.onplaying = () => {
        if (activeEngineRef.current !== "yt-audio") return;
        clearYtDirectStallTimer();
        setIsLoading(false);
        setIsPlaying(true);
        updateMediaSessionPosition(
          ytDirectAudio.duration || streamInfo.duration,
          ytDirectAudio.currentTime,
          ytDirectAudio.playbackRate
        );
      };

      ytDirectAudio.onpause = () => {
        if (activeEngineRef.current === "yt-audio") {
          clearYtDirectStallTimer();
          setIsPlaying(false);
          if ("mediaSession" in navigator) {
            navigator.mediaSession.playbackState = "paused";
          }
        }
      };

      ytDirectAudio.onended = () => {
        if (activeEngineRef.current !== "yt-audio") return;
        clearYtDirectStallTimer();
        const mode = stateRef.current.repeatMode;
        if (mode === "one") {
          ytDirectAudio.currentTime = 0;
          ytDirectAudio.play().catch(() => {});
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

      // Nếu link stream Invidious bị lỗi (403/hết hạn/mất mạng) -> tự động fallback mượt sang YouTube IFrame!
      ytDirectAudio.onerror = () => {
        clearYtDirectStallTimer();
        if (
          activeEngineRef.current !== "yt-audio" ||
          playRequestIdRef.current !== reqId
        ) {
          return;
        }
        console.warn(
          "[UnifiedPlayer] Invidious audio stream lỗi, tự chuyển sang YouTube IFrame:",
          songId
        );
        invalidateYouTubeAudioStream(songId);
        playViaYouTubeIframe(songId, reqId);
      };

      ytDirectAudio.play().catch((err) => {
        if (
          activeEngineRef.current !== "yt-audio" ||
          playRequestIdRef.current !== reqId
        ) {
          return;
        }
        if (err?.name === "AbortError") return;
        clearYtDirectStallTimer();
        if (err?.name === "NotAllowedError") {
          // Trình duyệt chặn autoplay sau thao tác bất đồng bộ -> ngừng xoay để user chạm Play là chạy luôn
          setIsLoading(false);
          setIsPlaying(false);
          return;
        }
        console.warn(
          "[UnifiedPlayer] Không thể play Invidious stream, fallback YouTube IFrame:",
          err?.message || err
        );
        invalidateYouTubeAudioStream(songId);
        playViaYouTubeIframe(songId, reqId);
      });
    },
    [stopYtPolling, clearYtWatchdog, clearYtDirectStallTimer, playViaYouTubeIframe]
  );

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
        ((isYt &&
          (activeEngineRef.current === "yt-audio" ||
            activeEngineRef.current === "youtube")) ||
          (!isYt && activeEngineRef.current === "audio"))
      ) {
        if (isYt) {
          if (activeEngineRef.current === "yt-audio") {
            if (ytDirectLoadedVideoIdRef.current === songId && ytDirectAudio.src) {
              ytDirectAudio.play().catch(() => {
                const reqId = ++playRequestIdRef.current;
                playViaYouTubeIframe(songId, reqId);
              });
              setIsPlaying(true);
            } else {
              const reqId = ++playRequestIdRef.current;
              const cached = getCachedYouTubeAudioStream(songId);
              if (cached) {
                startYtDirectPlayback(songId, cached, reqId);
              } else {
                setIsLoading(true);
                setIsPlaying(true);
                fetchYouTubeAudioStream(songId, { timeout: 5500 })
                  .then((streamInfo) => {
                    if (playRequestIdRef.current !== reqId) return;
                    if (streamInfo?.url) {
                      startYtDirectPlayback(songId, streamInfo, reqId);
                    } else {
                      playViaYouTubeIframe(songId, reqId);
                    }
                  })
                  .catch(() => {
                    if (playRequestIdRef.current !== reqId) return;
                    playViaYouTubeIframe(songId, reqId);
                  });
              }
            }
          } else if (ytPlayerRef.current && ytReadyRef.current) {
            try {
              const st = ytPlayerRef.current.getPlayerState?.();
              if (
                st === -1 ||
                st === 5 ||
                st === undefined ||
                ytCurrentVideoIdRef.current !== songId
              ) {
                ytCurrentVideoIdRef.current = songId;
                ytPlayerRef.current.loadVideoById(songId);
                ytPlayerRef.current.playVideo?.();
                setIsLoading(true);
                startYtPolling();
                scheduleYtWatchdog(songId);
              } else {
                ytPlayerRef.current.playVideo?.();
              }
            } catch {}
            setIsPlaying(true);
          } else {
            ytPendingVideoRef.current = songId;
            setIsLoading(true);
            setIsPlaying(true);
            ensureYouTubePlayer(songId).catch(() => {
              setIsLoading(false);
              setIsPlaying(false);
            });
          }
        } else if (globalAudio.paused) {
          if (spatialEngine.isInitialized) spatialEngine.resumeContext();
          globalAudio.play().catch(() => {});
        }
        return;
      }

      const reqId = ++playRequestIdRef.current;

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
      // NHÁNH A: BÀI HÁT YOUTUBE -> Ưu tiên Invidious HTML5 <audio> (phát nền)
      //          Song song dự phòng YouTube IFrame Player API (YT.Player)
      // ================================================================
      if (isYt) {
        globalAudio.pause();
        setIsCurrentYouTube(true);

        // 1. Fast path: Đã preload sẵn trong cache -> phát đồng bộ TỨC THÌ 0ms!
        const cachedStream = getCachedYouTubeAudioStream(songId);
        if (cachedStream?.url) {
          startYtDirectPlayback(songId, cachedStream, reqId);
          return;
        }

        // 2. Cold path: Dừng bài cũ, gọi Invidious lấy stream audio/mp4 (timeout 5.5s)
        //    Nếu Invidious lỗi/chậm/rỗng -> tự động fallback ngay sang YouTube IFrame!
        pauseYouTubeEngine();
        ytDirectLoadedVideoIdRef.current = null;
        activeEngineRef.current = "yt-audio";
        ytCurrentVideoIdRef.current = songId;

        // Mở khóa phiên audio trên iOS Safari / Android ngay trong cử chỉ click bằng 1-sample silent WAV
        // (Đồng thời xả bỏ src của bài cũ để không bao giờ phát nhầm bài trước đó khi đang tải)
        try {
          ytDirectAudio.src = SILENT_WAV_DATA_URI;
          ytDirectAudio.play().catch(() => {});
        } catch {}

        fetchYouTubeAudioStream(songId, { timeout: 5500 })
          .then((streamInfo) => {
            if (playRequestIdRef.current !== reqId) return;
            if (streamInfo?.url) {
              startYtDirectPlayback(songId, streamInfo, reqId);
            } else {
              playViaYouTubeIframe(songId, reqId);
            }
          })
          .catch(() => {
            if (playRequestIdRef.current !== reqId) return;
            playViaYouTubeIframe(songId, reqId);
          });
        return;
      }

      // ================================================================
      // NHÁNH B: BÀI HÁT SERVER MP3 -> HTML5 <audio> + SpatialAudioEngine
      // ================================================================
      pauseYouTubeEngine();
      ytDirectLoadedVideoIdRef.current = null;
      activeEngineRef.current = "audio";
      setIsCurrentYouTube(false);
      setYtPlaybackMode(null);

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
      playViaYouTubeIframe,
      startYtDirectPlayback,
      registerMediaSession,
      startYtPolling,
      scheduleYtWatchdog,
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

  const handleShufflePlaylist = useCallback(
    (forceShuffle = false) => {
      const nextShuffle = forceShuffle === true ? true : !isShuffle;
      const newPlaylist = nextShuffle
        ? shuffleArray(originalPlaylist)
        : originalPlaylist;
      setIsShuffle(nextShuffle);
      if (Array.isArray(newPlaylist) && newPlaylist.length > 0) {
        handlePlay(0, newPlaylist);
      }
    },
    [isShuffle, originalPlaylist, handlePlay]
  );

  const togglePlay = useCallback(() => {
    if (typeof navigator !== "undefined" && "audioSession" in navigator) {
      try {
        navigator.audioSession.type = "playback";
      } catch (e) {}
    }

    if (activeEngineRef.current === "yt-audio") {
      const targetVid = ytCurrentVideoIdRef.current;
      const isLoadedForCurrent =
        Boolean(targetVid) &&
        ytDirectLoadedVideoIdRef.current === targetVid &&
        Boolean(ytDirectAudio.src);

      if (!isLoadedForCurrent) {
        if (targetVid) {
          const reqId = ++playRequestIdRef.current;
          const cached = getCachedYouTubeAudioStream(targetVid);
          if (cached) {
            startYtDirectPlayback(targetVid, cached, reqId);
          } else {
            setIsLoading(true);
            setIsPlaying(true);
            fetchYouTubeAudioStream(targetVid, { timeout: 5500 })
              .then((streamInfo) => {
                if (playRequestIdRef.current !== reqId) return;
                if (streamInfo?.url) {
                  startYtDirectPlayback(targetVid, streamInfo, reqId);
                } else {
                  playViaYouTubeIframe(targetVid, reqId);
                }
              })
              .catch(() => {
                if (playRequestIdRef.current !== reqId) return;
                playViaYouTubeIframe(targetVid, reqId);
              });
          }
        }
        return;
      }

      if (ytDirectAudio.paused) {
        ytDirectAudio.play().catch(() => {
          if (targetVid) {
            const reqId = ++playRequestIdRef.current;
            playViaYouTubeIframe(targetVid, reqId);
          }
        });
      } else {
        ytDirectAudio.pause();
      }
      return;
    }

    if (activeEngineRef.current === "youtube") {
      if (!ytPlayerRef.current || !ytReadyRef.current) return;
      try {
        const state = ytPlayerRef.current.getPlayerState?.();
        if (state === 1) {
          ytPlayerRef.current.pauseVideo();
          setIsPlaying(false);
        } else {
          if (
            (state === -1 || state === 5 || state === undefined) &&
            ytCurrentVideoIdRef.current
          ) {
            ytPlayerRef.current.loadVideoById(ytCurrentVideoIdRef.current);
          }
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
  }, [playViaYouTubeIframe, startYtDirectPlayback]);

  const setGlobalVolume = useCallback((vol) => {
    const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
    setVolumeState(clamped);
    setIsMutedState(clamped === 0);
    globalAudio.volume = clamped;
    globalAudio.muted = clamped === 0;
    ytDirectAudio.volume = clamped;
    ytDirectAudio.muted = clamped === 0;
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
    ytDirectAudio.muted = nextMuted;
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
    ytPlaybackMode,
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
