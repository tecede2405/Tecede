// src/component/MusicFullPlayerModal/index.js
// Giao diện Thanh Controls đáy (custom-bottom-player spotify-style)
// & Trình phát toàn màn hình (full-screen-player: Danh sách phát, Màn hình phát + Ảnh & Lời, Lời bài hát, SC-Theme, Dolby Atmos Menu)
// đồng nhất 100% với trang /music/:category (MusicCategory).

import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaStepBackward,
  FaStepForward,
  FaPlay,
  FaPause,
  FaRandom,
  FaVolumeUp,
  FaVolumeMute,
  FaSpinner,
  FaChevronDown,
  FaChevronUp,
  FaMicrophone,
  FaSoundcloud,
  FaHeart,
  FaShareAlt,
  FaPlus,
  FaHeadphones,
  FaExpandAlt,
  FaRetweet,
  FaListUl,
  FaCompactDisc,
  FaSlidersH,
  FaUndo,
  FaTimes,
} from "react-icons/fa";
import { useMusic } from "../../context/MusicContext";
import { musicData } from "../HomeMusic/index";
import {
  PRESET_CATEGORIES,
  DEFAULT_COVER,
  fetchSyncedLyrics,
} from "../../services/youtubeMusicService";
import "../../pages/Music/MusicCategory/style.scss";

const CATEGORY_MAP = PRESET_CATEGORIES.reduce((acc, item) => {
  acc[item.slug] = { title: item.name, desc: item.desc, img: item.img };
  acc[item.apiKey] = { title: item.name, desc: item.desc, img: item.img };
  return acc;
}, {});

const getOptimizedAlbumArt = (url) => {
  if (!url || typeof url !== "string") return DEFAULT_COVER;
  let optimized = url;
  if (optimized.includes("mm.bing.net")) {
    optimized = optimized.replace(/[?&]h=\d+/g, "&h=600&w=600");
  }
  if (optimized.includes("zmp3") || optimized.includes("zadn.vn")) {
    optimized = optimized.replace(/w\d+_r/g, "w600_r");
  }
  if (
    optimized.includes("i.ytimg.com") &&
    optimized.includes("hqdefault.jpg")
  ) {
    optimized = optimized.replace("hqdefault.jpg", "maxresdefault.jpg");
  }
  return optimized;
};

const formatTime = (time) => {
  if (!time || isNaN(time)) return "0:00";
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
};

export default function MusicFullPlayerModal({ onAddToPlaylist }) {
  const navigate = useNavigate();
  const {
    playlist,
    currentIndex,
    soundRef,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    volume,
    isMuted,
    togglePlay,
    handlePlay,
    handleShufflePlaylist,
    handlePrev,
    handleNext,
    setGlobalVolume,
    setGlobalMute,
    audioEffectEnabled,
    toggleAudioEffect,
    audioEffectPreset,
    changeAudioEffectPreset,
    audioEffectIntensity,
    changeAudioEffectIntensity,
    customAudioSettings,
    updateCustomAudioSetting,
    resetCustomAudioSettings,
    audioPresets,
    isRepeat,
    toggleRepeat,
  } = useMusic();

  const [showFullPlayer, setShowFullPlayer] = useState(false);
  const [fspTab, setFspTab] = useState("karaoke"); // "playlist" | "karaoke" | "lyrics" | "soundcloud"
  const [showSplitLyrics, setShowSplitLyrics] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [isAtmosCollapsed, setIsAtmosCollapsed] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [sleepTimer, setSleepTimer] = useState(null);
  const [lyrics, setLyrics] = useState([]);
  const [isMobileScreen, setIsMobileScreen] = useState(
    typeof window !== "undefined" ? window.innerWidth <= 768 : false
  );

  const lyricsRef = useRef(null);
  const splitLyricsRef = useRef(null);
  const scTabRef = useRef(null);
  const sleepTimerRef = useRef(null);

  const currentSong =
    Array.isArray(playlist) && currentIndex !== null
      ? playlist[currentIndex] || null
      : null;

  useEffect(() => {
    const handleResize = () => setIsMobileScreen(window.innerWidth <= 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Đóng menu khi click ngoài
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        !event.target.closest(".custom-options-popup") &&
        !event.target.closest(".options-trigger-btn")
      ) {
        setShowMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Phím Space để phát / tạm dừng
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        document.activeElement?.isContentEditable
      )
        return;
      if (e.code === "Space" && currentSong) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, currentSong]);

  // Fetch Lyrics LRCLIB
  useEffect(() => {
    if (!currentSong) return;
    let mounted = true;
    setLyrics([]);

    fetchSyncedLyrics(currentSong.title, currentSong.artist)
      .then(({ synced }) => {
        if (mounted) setLyrics(Array.isArray(synced) ? synced : []);
      })
      .catch(() => {
        if (mounted) setLyrics([]);
      });

    return () => {
      mounted = false;
    };
  }, [currentSong]);

  // Tìm dòng lời bài hát đang chạy
  let activeLyricIndex = -1;
  if (lyrics.length > 0) {
    for (let i = 0; i < lyrics.length; i++) {
      if (currentTime >= lyrics[i].time) activeLyricIndex = i;
      else break;
    }
  }

  // Auto-scroll lyrics vào giữa container
  useEffect(() => {
    if (!showFullPlayer || activeLyricIndex === -1) return;

    const scrollContainerToActive = (container) => {
      if (!container) return;
      const activeEl = container.querySelector(".lyric-line.active");
      if (!activeEl) return;
      const containerRect = container.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      const relativeTop =
        activeRect.top - containerRect.top + container.scrollTop;
      const targetTop =
        relativeTop - container.clientHeight / 2 + activeEl.clientHeight / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    };

    if (fspTab === "lyrics" && lyricsRef.current) {
      scrollContainerToActive(lyricsRef.current);
    }
    if (fspTab === "karaoke" && showSplitLyrics && splitLyricsRef.current) {
      scrollContainerToActive(splitLyricsRef.current);
    }
  }, [activeLyricIndex, fspTab, showFullPlayer, showSplitLyrics]);

  // Auto-scroll bài đang phát trong tab Danh sách phát
  useEffect(() => {
    if (fspTab === "playlist" && showFullPlayer) {
      setTimeout(() => {
        const container = document.querySelector(".playlist-container");
        const activeEl = document.querySelector(".fsp-playlist-active");
        if (container && activeEl) {
          const containerRect = container.getBoundingClientRect();
          const activeRect = activeEl.getBoundingClientRect();
          const relativeTop =
            activeRect.top - containerRect.top + container.scrollTop;
          const targetTop =
            relativeTop -
            container.clientHeight / 2 +
            activeEl.clientHeight / 2;
          container.scrollTo({
            top: Math.max(0, targetTop),
            behavior: "smooth",
          });
        }
      }, 100);
    }
  }, [currentIndex, fspTab, showFullPlayer]);

  useEffect(() => {
    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, []);

  if (!currentSong) return null;

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const volPercent = (isMuted ? 0 : volume) * 100;

  const handleSeek = (e) => {
    const newTime = Number(e.target.value);
    if (soundRef.current) soundRef.current.seek(newTime);
  };

  const toggleMute = () => {
    setGlobalMute(!isMuted);
  };

  const handleVolumeChange = (e) => {
    const newVol = Number(e.target.value);
    setGlobalVolume(newVol);
  };

  const changeSpeed = (rate) => {
    setPlaybackRate(rate);
    if (soundRef.current) soundRef.current.rate(rate);
  };

  const handleSleepTimer = (minutes) => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    if (minutes === 0) {
      setSleepTimer(null);
    } else {
      setSleepTimer(minutes);
      sleepTimerRef.current = setTimeout(() => {
        if (soundRef.current) {
          soundRef.current.pause();
          setSleepTimer(null);
        }
      }, minutes * 60 * 1000);
    }
  };

  // MENU DOLBY ATMOS & CÀI ĐẶT (Y HỆT TRANG /music/:category)
  const renderMenuPopup = () => (
    <div className="custom-options-popup" onClick={(e) => e.stopPropagation()}>
      <div className="option-section atmos-section">
        <div className="d-flex align-items-center justify-content-between mb-2">
          <div className="d-flex align-items-center gap-2">
            <span className="dolby-title">DOLBY ATMOS</span>
            <span className="spatial-badge">3D SPATIAL</span>
          </div>
          <div className="d-flex align-items-center gap-2">
            <label
              className="atmos-toggle"
              title={
                audioEffectEnabled
                  ? "Tắt hiệu ứng Dolby Atmos"
                  : "Bật hiệu ứng Dolby Atmos"
              }
            >
              <input
                type="checkbox"
                checked={!!audioEffectEnabled}
                onChange={toggleAudioEffect}
              />
              <span className="atmos-slider"></span>
            </label>
            <button
              type="button"
              className="btn-close-atmos-menu"
              onClick={() => setShowMenu(false)}
              title="Đóng menu"
            >
              <FaTimes size={11} />
            </button>
          </div>
        </div>

        {audioEffectEnabled ? (
          isAtmosCollapsed ? (
            <div
              className="atmos-compact-bar"
              onClick={() => setIsAtmosCollapsed(false)}
              title="Bấm để mở rộng các chế độ âm thanh"
            >
              <div className="compact-left">
                <span className="compact-icon">
                  {audioPresets?.[audioEffectPreset]?.icon || "🌌"}
                </span>
                <span className="compact-name">
                  {audioPresets?.[audioEffectPreset]?.name || "Dolby Atmos"}
                </span>
                <span className="compact-sub">
                  •{" "}
                  {audioEffectPreset === "custom"
                    ? "Tùy chỉnh EQ"
                    : `${audioEffectIntensity}%`}
                </span>
              </div>
              <span className="compact-action">
                <FaChevronDown size={11} />
              </span>
            </div>
          ) : (
            <>
              <div className="active-preset-desc mb-2">
                <div
                  className="preset-desc-content"
                  onClick={() => setIsAtmosCollapsed(true)}
                  title="Thu gọn tùy chọn hiệu ứng"
                >
                  <span className="preset-pill-dot"></span>
                  <span className="preset-pill-text">
                    {audioPresets?.[audioEffectPreset]?.name || "Dolby Atmos"}
                    <span className="preset-pill-sub">
                      {" "}
                      •{" "}
                      {audioPresets?.[audioEffectPreset]?.desc ||
                        "Hiệu ứng 3D đang hoạt động"}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-collapse-atmos"
                  onClick={() => setIsAtmosCollapsed(true)}
                  title="Thu gọn tùy chọn hiệu ứng"
                >
                  <FaChevronUp size={11} />
                </button>
              </div>

              <div className="preset-grid mb-3">
                {audioPresets &&
                  Object.values(audioPresets).map((p) => {
                    const isActive = audioEffectPreset === p.id;
                    return (
                      <button
                        key={p.id}
                        className={`preset-card ${isActive ? "active" : ""}`}
                        onClick={() => changeAudioEffectPreset(p.id)}
                        title={p.desc}
                      >
                        <span className="preset-icon">{p.icon}</span>
                        <span className="preset-name">{p.name}</span>
                      </button>
                    );
                  })}
              </div>

              {audioEffectPreset !== "custom" ? (
                <div className="intensity-control mb-2">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <span className="control-label">
                      Độ sâu không gian & hiệu ứng
                    </span>
                    <span className="control-val">{audioEffectIntensity}%</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="100"
                    step="5"
                    value={audioEffectIntensity}
                    onChange={(e) =>
                      changeAudioEffectIntensity(Number(e.target.value))
                    }
                    className="atmos-range"
                    style={{
                      background: `linear-gradient(to right, #9b4de0 ${audioEffectIntensity}%, rgba(255,255,255,0.15) ${audioEffectIntensity}%)`,
                    }}
                  />
                </div>
              ) : (
                <div className="custom-dsp-panel mb-2">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="custom-panel-title">
                      Tinh chỉnh chi tiết
                    </span>
                    <button
                      className="custom-reset-btn"
                      onClick={resetCustomAudioSettings}
                      title="Khôi phục thiết lập mặc định"
                    >
                      <FaUndo size={11} className="me-1" />
                      Mặc định
                    </button>
                  </div>

                  <div className="custom-row mb-2">
                    <div className="d-flex justify-content-between align-items-center">
                      <span className="dsp-label">🔊 Âm trầm (Bass)</span>
                      <span className="dsp-value">
                        {customAudioSettings.bass > 0
                          ? `+${customAudioSettings.bass}`
                          : customAudioSettings.bass}{" "}
                        dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-8"
                      max="10"
                      step="0.5"
                      value={customAudioSettings.bass}
                      onChange={(e) =>
                        updateCustomAudioSetting("bass", Number(e.target.value))
                      }
                      className="atmos-range"
                      style={{
                        background: `linear-gradient(to right, #c084fc ${Math.min(
                          100,
                          Math.max(0, ((customAudioSettings.bass + 8) / 18) * 100)
                        )}%, rgba(255,255,255,0.15) ${Math.min(
                          100,
                          Math.max(0, ((customAudioSettings.bass + 8) / 18) * 100)
                        )}%)`,
                      }}
                    />
                  </div>

                  <div className="custom-row mb-2">
                    <div className="d-flex justify-content-between align-items-center">
                      <span className="dsp-label">🎤 Giọng hát & Mid</span>
                      <span className="dsp-value">
                        {customAudioSettings.mid > 0
                          ? `+${customAudioSettings.mid}`
                          : customAudioSettings.mid}{" "}
                        dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-6"
                      max="8"
                      step="0.5"
                      value={customAudioSettings.mid}
                      onChange={(e) =>
                        updateCustomAudioSetting("mid", Number(e.target.value))
                      }
                      className="atmos-range"
                      style={{
                        background: `linear-gradient(to right, #c084fc ${Math.min(
                          100,
                          Math.max(0, ((customAudioSettings.mid + 6) / 14) * 100)
                        )}%, rgba(255,255,255,0.15) ${Math.min(
                          100,
                          Math.max(0, ((customAudioSettings.mid + 6) / 14) * 100)
                        )}%)`,
                      }}
                    />
                  </div>

                  <div className="custom-row mb-2">
                    <div className="d-flex justify-content-between align-items-center">
                      <span className="dsp-label">✨ Âm cao (Treble)</span>
                      <span className="dsp-value">
                        {customAudioSettings.treble > 0
                          ? `+${customAudioSettings.treble}`
                          : customAudioSettings.treble}{" "}
                        dB
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-6"
                      max="8"
                      step="0.5"
                      value={customAudioSettings.treble}
                      onChange={(e) =>
                        updateCustomAudioSetting(
                          "treble",
                          Number(e.target.value)
                        )
                      }
                      className="atmos-range"
                      style={{
                        background: `linear-gradient(to right, #c084fc ${Math.min(
                          100,
                          Math.max(
                            0,
                            ((customAudioSettings.treble + 6) / 14) * 100
                          )
                        )}%, rgba(255,255,255,0.15) ${Math.min(
                          100,
                          Math.max(
                            0,
                            ((customAudioSettings.treble + 6) / 14) * 100
                          )
                        )}%)`,
                      }}
                    />
                  </div>

                  <div className="custom-row mb-2">
                    <div className="d-flex justify-content-between align-items-center">
                      <span className="dsp-label">🌐 Âm trường 3D</span>
                      <span className="dsp-value">
                        {customAudioSettings.spatial}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={customAudioSettings.spatial}
                      onChange={(e) =>
                        updateCustomAudioSetting(
                          "spatial",
                          Number(e.target.value)
                        )
                      }
                      className="atmos-range"
                      style={{
                        background: `linear-gradient(to right, #38bdf8 ${customAudioSettings.spatial}%, rgba(255,255,255,0.15) ${customAudioSettings.spatial}%)`,
                      }}
                    />
                  </div>

                  <div className="custom-row mb-1">
                    <div className="d-flex justify-content-between align-items-center">
                      <span className="dsp-label">🏛️ Vang phòng (Reverb)</span>
                      <span className="dsp-value">
                        {customAudioSettings.reverb}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={customAudioSettings.reverb}
                      onChange={(e) =>
                        updateCustomAudioSetting(
                          "reverb",
                          Number(e.target.value)
                        )
                      }
                      className="atmos-range"
                      style={{
                        background: `linear-gradient(to right, #38bdf8 ${customAudioSettings.reverb}%, rgba(255,255,255,0.15) ${customAudioSettings.reverb}%)`,
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          )
        ) : (
          <div className="atmos-disabled-notice">
            <p
              className="m-0 text-secondary"
              style={{ fontSize: "11.5px", lineHeight: "1.4" }}
            >
              Chế độ âm thanh gốc (Bypass). Bật công tắc để kích hoạt âm vòm
              Dolby Atmos đa chiều & tăng cường âm học.
            </p>
          </div>
        )}
      </div>

      <hr className="menu-divider" />
      <div className="option-section">
        <p className="option-title">Tốc độ phát ({playbackRate}x)</p>
        <div className="d-flex gap-2">
          {[0.75, 1, 1.25, 1.5].map((rate) => (
            <button
              key={rate}
              className={`option-btn ${playbackRate === rate ? "active" : ""}`}
              onClick={() => changeSpeed(rate)}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>

      <hr className="menu-divider" />
      <div className="option-section">
        <p className="option-title">
          Hẹn giờ tắt {sleepTimer ? `(${sleepTimer}p)` : ""}
        </p>
        <div className="d-flex gap-2 flex-wrap">
          {[0, 15, 30, 60, 180].map((mins) => (
            <button
              key={mins}
              className={`option-btn ${sleepTimer === mins ? "active" : ""}`}
              onClick={() => handleSleepTimer(mins)}
            >
              {mins === 0 ? "Tắt" : `${mins}p`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* 1. BOTTOM PLAYER SPOTIFY STYLE (Y HỆT /music/:category) */}
      <div
        className="custom-bottom-player spotify-style"
        onClick={() => setShowFullPlayer(true)}
      >
        {/* LEFT: Info */}
        <div className="player-left">
          <img
            src={currentSong.image || DEFAULT_COVER}
            alt={currentSong.title}
            className="player-thumb flex-shrink-0"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = DEFAULT_COVER;
            }}
          />
          <div className="song-info flex-grow-1 overflow-hidden ms-2 ms-md-3">
            <h6
              className="song-name m-0 text-white text-truncate"
              style={{ fontSize: "14px" }}
            >
              {currentSong.title}
            </h6>
            <p
              className="song-artist m-0 text-truncate"
              style={{ fontSize: "12px", color: "#b3b3b3" }}
            >
              {currentSong.artist}
            </p>
          </div>
        </div>

        {/* CENTER: Controls & Progress */}
        <div
          className="player-center"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="audio-controls d-flex align-items-center justify-content-center mb-0 mb-md-2">
            <button
              onClick={handleShufflePlaylist}
              className="ctrl-btn d-none d-md-block"
              title="Phát ngẫu nhiên"
            >
              <FaRandom size={14} />
            </button>
            <button
              onClick={handlePrev}
              className="ctrl-btn ms-3 d-none d-md-block"
              title="Bài trước"
            >
              <FaStepBackward size={16} />
            </button>

            <button
              onClick={togglePlay}
              className="ctrl-btn play-pause-btn ms-auto ms-md-3"
              title="Phát/Tạm dừng"
              disabled={isLoading}
            >
              {isLoading ? (
                <FaSpinner
                  size={14}
                  style={{ animation: "spin 1s linear infinite" }}
                />
              ) : isPlaying ? (
                <FaPause size={14} />
              ) : (
                <FaPlay size={14} style={{ marginLeft: "2px" }} />
              )}
            </button>

            <button
              onClick={handleNext}
              className="ctrl-btn ms-3"
              title="Bài tiếp theo"
            >
              <FaStepForward size={16} />
            </button>
            <button
              onClick={toggleRepeat}
              className={`ctrl-btn ms-3 d-none d-md-block ${
                isRepeat ? "text-primary" : ""
              }`}
              title="Lặp lại 1 bài"
            >
              <FaRetweet
                size={14}
                color={isRepeat ? "#c084fc" : "inherit"}
              />
            </button>
            <button
              className={`ctrl-btn ms-3 d-md-none options-trigger-btn ${
                showMenu ? "active-menu" : ""
              }`}
              title="Dolby Atmos & Cài đặt"
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu(!showMenu);
              }}
            >
              <FaSlidersH size={14} />
            </button>
          </div>

          <div className="progress-container w-100 d-none d-md-flex align-items-center gap-2">
            <span
              className="time-text"
              style={{ fontSize: "11px", color: "#a7a7a7" }}
            >
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              className="custom-range"
              min="0"
              max={duration || 0}
              value={currentTime}
              onChange={handleSeek}
              style={{
                background: `linear-gradient(to right, #fff ${progressPercent}%, rgba(255,255,255,0.1) ${progressPercent}%)`,
              }}
            />
            <span
              className="time-text"
              style={{ fontSize: "11px", color: "#a7a7a7" }}
            >
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* RIGHT: Lyrics, Volume, Fullscreen & Options */}
        <div
          className="player-right d-none d-md-flex justify-content-end align-items-center gap-3 pe-2"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className={`ctrl-btn ${fspTab === "lyrics" ? "text-primary" : ""}`}
            title="Lời bài hát"
            onClick={() => {
              setFspTab("lyrics");
              setShowFullPlayer(true);
            }}
          >
            <FaMicrophone size={14} />
          </button>

          <div
            className="volume-control d-flex justify-content-center align-items-center"
            style={{ width: "90px" }}
          >
            <button
              className="ctrl-btn me-2"
              onClick={toggleMute}
              title="Âm lượng"
            >
              {isMuted ? (
                <FaVolumeMute size={16} style={{ color: "#666" }} />
              ) : (
                <FaVolumeUp size={16} />
              )}
            </button>

            <input
              type="range"
              className="volume-slider"
              min="0"
              max="1"
              step="0.1"
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              style={{
                width: "100%",
                background: `linear-gradient(to right, #fff ${volPercent}%, rgba(255,255,255,0.3) ${volPercent}%)`,
              }}
            />
          </div>

          <button
            className="ctrl-btn"
            title="Toàn màn hình"
            onClick={() => setShowFullPlayer(true)}
          >
            <FaExpandAlt size={14} />
          </button>

          <div className="options-container position-relative">
            <button
              className={`ctrl-btn options-trigger-btn ${
                showMenu ? "active-menu" : ""
              }`}
              title="Dolby Atmos & Cài đặt"
              onClick={(e) => {
                e.stopPropagation();
                setShowMenu(!showMenu);
              }}
            >
              <FaSlidersH size={15} />
            </button>
          </div>
        </div>

        {/* POPUP OPTIONS CHO BOTTOM PLAYER */}
        {showMenu && !showFullPlayer && renderMenuPopup()}

        {/* MOBILE PROGRESS BAR */}
        <div
          className="mobile-progress-bar d-md-none position-absolute bottom-0 start-0 w-100"
          style={{ height: "2px", background: "rgba(255,255,255,0.1)" }}
        >
          <div
            className="mobile-progress-fill h-100 bg-white"
            style={{ width: `${progressPercent}%` }}
          ></div>
        </div>
      </div>

      {/* 2. FULL-SCREEN PLAYER OVERLAY (Y HỆT /music/:category) */}
      <div className={`full-screen-player ${showFullPlayer ? "active" : ""}`}>
        <>
          <div
            className="fsp-background"
            style={{
              backgroundImage: `url(${getOptimizedAlbumArt(currentSong.image)})`,
            }}
          />
          <div className="fsp-overlay" />

          <div className="fsp-content d-flex flex-column h-100">
            <div className="fsp-header d-flex justify-content-between align-items-center p-3 pt-4 position-relative">
              <button
                className="fsp-btn z-index-3"
                onClick={() => setShowFullPlayer(false)}
                style={{ zIndex: 10 }}
              >
                <FaChevronDown />
              </button>

              {/* SEGMENTED CONTROL TABS */}
              <div
                className="fsp-tabs-container position-absolute top-50 start-50 translate-middle w-100 d-flex justify-content-center px-5"
                style={{ zIndex: 5, pointerEvents: "none" }}
              >
                <div
                  className="d-flex align-items-center"
                  style={{
                    background: "rgba(255,255,255,0.1)",
                    borderRadius: "30px",
                    padding: "4px",
                    pointerEvents: "auto",
                  }}
                >
                  <button
                    className={`fsp-tab-btn ${
                      fspTab === "playlist" ? "active" : ""
                    }`}
                    onClick={() => setFspTab("playlist")}
                  >
                    <span className="d-none d-md-inline">Danh sách phát</span>
                    <FaListUl className="d-md-none" size={16} />
                  </button>
                  <button
                    className={`fsp-tab-btn ${
                      fspTab === "karaoke" ? "active" : ""
                    }`}
                    onClick={() => setFspTab("karaoke")}
                  >
                    <span className="d-none d-md-inline">Màn hình phát</span>
                    <FaCompactDisc className="d-md-none" size={16} />
                  </button>
                  <button
                    className={`fsp-tab-btn ${
                      fspTab === "lyrics" ? "active" : ""
                    }`}
                    onClick={() => setFspTab("lyrics")}
                  >
                    <span className="d-none d-md-inline">Lời bài hát</span>
                    <FaMicrophone className="d-md-none" size={16} />
                  </button>
                  <button
                    className={`fsp-tab-btn ${
                      fspTab === "soundcloud" ? "active" : ""
                    }`}
                    onClick={() => setFspTab("soundcloud")}
                    title="SC-Theme"
                  >
                    <span className="d-none d-md-inline">SC-Theme</span>
                    <FaSoundcloud className="d-md-none" size={16} />
                  </button>
                </div>
              </div>

              <div
                className="z-index-3 position-relative d-flex align-items-center gap-2"
                style={{ zIndex: 10 }}
              >
                {fspTab === "karaoke" && lyrics && lyrics.length > 0 && (
                  <button
                    className={`fsp-btn fsp-lyrics-toggle-btn d-inline-flex align-items-center gap-1 ${
                      showSplitLyrics ? "active text-primary" : ""
                    }`}
                    title={
                      showSplitLyrics ? "Ẩn lời bài hát" : "Hiện lời bài hát"
                    }
                    onClick={() => setShowSplitLyrics(!showSplitLyrics)}
                  >
                    <FaMicrophone size={15} />
                    <span
                      className="d-none d-md-inline"
                      style={{ fontSize: "13px", fontWeight: 500 }}
                    >
                      Ảnh + Lời
                    </span>
                  </button>
                )}

                <button
                  className={`fsp-btn options-trigger-btn ${
                    showMenu ? "text-primary" : ""
                  }`}
                  title="Dolby Atmos & Cài đặt"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowMenu(!showMenu);
                  }}
                >
                  <FaSlidersH size={18} />
                </button>
                {showMenu && showFullPlayer && renderMenuPopup()}
              </div>
            </div>

            <div
              className="fsp-body flex-grow-1 d-flex flex-column justify-content-center align-items-center px-0 px-md-4"
              style={{ overflowY: "hidden", position: "relative" }}
            >
              {/* 1. PLAYLIST */}
              {fspTab === "playlist" && (
                <div
                  className="playlist-container custom-scrollbar w-100 h-100"
                  style={{
                    overflowY: "auto",
                    padding: "10px 0",
                    maxWidth: "1200px",
                  }}
                >
                  <div className="d-flex flex-wrap w-100 m-0">
                    {playlist.map((song, idx) => (
                      <div className="col-12 col-sm-6 p-1" key={idx}>
                        <div
                          className={`d-flex align-items-center px-2 py-1 rounded ${
                            idx === currentIndex
                              ? "text-white fsp-playlist-active"
                              : "text-light"
                          }`}
                          style={{
                            cursor: "pointer",
                            background:
                              idx === currentIndex
                                ? "rgba(155, 77, 224, 0.4)"
                                : "rgba(255,255,255,0.05)",
                            transition: "background 0.2s",
                          }}
                          onClick={() => handlePlay(idx)}
                        >
                          <div
                            className="ms-1 me-2 opacity-50 text-end"
                            style={{ minWidth: "20px", fontSize: "13px" }}
                          >
                            {idx + 1}
                          </div>
                          <img
                            src={song.image || DEFAULT_COVER}
                            alt={song.title}
                            style={{
                              width: "42px",
                              height: "42px",
                              borderRadius: "4px",
                              objectFit: "cover",
                            }}
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = DEFAULT_COVER;
                            }}
                          />
                          <div className="ms-2 overflow-hidden text-start">
                            <p
                              className="m-0 fw-bold text-truncate"
                              style={{ fontSize: "14px" }}
                            >
                              {song.title}
                            </p>
                            <p
                              className="m-0 opacity-75 text-truncate"
                              style={{ fontSize: "12px" }}
                            >
                              {song.artist}
                            </p>
                          </div>
                          {idx === currentIndex && (
                            <div className="ms-auto pe-2">
                              <img
                                src="https://zmp3-static.zmdcdn.me/skins/zmp3-v6.1/images/icons/icon-playing.gif"
                                alt="playing"
                                style={{ width: "16px", height: "16px" }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. KARAOKE / MÀN HÌNH PHÁT */}
              {fspTab === "karaoke" && (
                <div
                  className={`fsp-karaoke-layout ${
                    showSplitLyrics && lyrics && lyrics.length > 0
                      ? isMobileScreen
                        ? "has-inline-lyrics"
                        : "has-split-lyrics"
                      : ""
                  }`}
                >
                  <div className="fsp-album-section">
                    <img
                      src={getOptimizedAlbumArt(currentSong.image)}
                      alt={currentSong.title}
                      className={`fsp-album-art ${
                        isPlaying && !isLoading
                          ? isMobileScreen
                            ? "spinning"
                            : "floating"
                          : ""
                      }`}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = currentSong.image || DEFAULT_COVER;
                      }}
                    />
                    <div className="fsp-song-info text-center mt-3 mb-2">
                      <h2 className="fsp-title m-0 fw-bold">
                        {currentSong.title}
                      </h2>
                      <p className="fsp-artist m-0 opacity-75 mt-1">
                        {currentSong.artist}
                      </p>
                    </div>

                    {isMobileScreen &&
                      showSplitLyrics &&
                      lyrics &&
                      lyrics.length > 0 && (
                        <div className="fsp-inline-lyrics-box">
                          {(() => {
                            const currentIdx =
                              activeLyricIndex >= 0 ? activeLyricIndex : 0;
                            const visibleLines = lyrics.filter(
                              (_, i) => Math.abs(i - currentIdx) <= 1
                            );
                            return (
                              <div className="fsp-inline-lyrics-content">
                                {visibleLines.map((line, idx) => {
                                  const isCurrent =
                                    line.time === lyrics[currentIdx]?.time;
                                  const isPast =
                                    line.time < lyrics[currentIdx]?.time;
                                  return (
                                    <p
                                      key={line.time || idx}
                                      className={`fsp-inline-line ${
                                        isCurrent
                                          ? "current"
                                          : isPast
                                          ? "past"
                                          : "future"
                                      }`}
                                      onClick={() => {
                                        if (soundRef.current)
                                          soundRef.current.seek(line.time);
                                      }}
                                    >
                                      {line.text}
                                    </p>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                  </div>

                  {!isMobileScreen &&
                    showSplitLyrics &&
                    lyrics &&
                    lyrics.length > 0 && (
                      <div
                        className="fsp-split-lyrics-section custom-scrollbar"
                        ref={splitLyricsRef}
                      >
                        {lyrics.map((line, idx) => (
                          <p
                            key={idx}
                            className={`lyric-line ${
                              idx === activeLyricIndex
                                ? "active fw-bold text-white fs-4"
                                : "text-secondary fs-5"
                            }`}
                            style={{
                              transition: "all 0.3s",
                              minHeight: "36px",
                              cursor: "pointer",
                              margin: "14px 0",
                              opacity: idx === activeLyricIndex ? 1 : 0.55,
                            }}
                            onClick={() => {
                              if (soundRef.current)
                                soundRef.current.seek(line.time);
                            }}
                          >
                            {line.text}
                          </p>
                        ))}
                      </div>
                    )}
                </div>
              )}

              {/* 3. SOUNDCLOUD WAVEFORM TAB (SC-THEME) */}
              {fspTab === "soundcloud" && (
                <div
                  ref={scTabRef}
                  className="fsp-soundcloud-tab-container custom-scrollbar w-100 h-100"
                >
                  <div className="sc-hero-banner">
                    <div className="sc-banner-top">
                      <div className="sc-header-row">
                        <button
                          className="sc-main-play-btn"
                          onClick={togglePlay}
                          title={isPlaying ? "Tạm dừng" : "Phát nhạc"}
                        >
                          {isPlaying ? (
                            <FaPause size={22} />
                          ) : (
                            <FaPlay size={22} className="ms-1" />
                          )}
                        </button>
                        <div className="sc-track-meta">
                          <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                            <span className="sc-private-badge">
                              TECEDE EXCLUSIVE
                            </span>
                            <span className="sc-timestamp-tag">#Track</span>
                          </div>
                          <h1 className="sc-track-title">
                            {currentSong.title}
                          </h1>
                          <p className="sc-track-artist">
                            {currentSong.artist}
                          </p>
                        </div>
                      </div>

                      <div className="sc-hero-right">
                        <img
                          src={getOptimizedAlbumArt(currentSong.image)}
                          alt={currentSong.title}
                          className="sc-hero-artwork"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = currentSong.image || DEFAULT_COVER;
                          }}
                        />
                      </div>
                    </div>

                    <div
                      className="sc-waveform-wrapper"
                      onClick={(e) => {
                        if (!duration || !soundRef.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const clickX = e.clientX - rect.left;
                        const percent = Math.max(
                          0,
                          Math.min(1, clickX / rect.width)
                        );
                        soundRef.current.seek(percent * duration);
                      }}
                    >
                      <div className="sc-waveform-bars">
                        {(() => {
                          const barCount = isMobileScreen ? 80 : 300;
                          return Array.from({ length: barCount }).map(
                            (_, idx) => {
                              const percentCurrent =
                                duration > 0
                                  ? (currentTime / duration) * 100
                                  : 0;
                              const barPercent = (idx / barCount) * 100;
                              const isPlayed = barPercent <= percentCurrent;

                              const titleStr = currentSong.title || "music";
                              const seed =
                                titleStr.charCodeAt(idx % titleStr.length) ||
                                55;
                              const waveEnvelope =
                                Math.sin((idx / barCount) * Math.PI) * 0.4 +
                                0.55;
                              const harmonic =
                                Math.sin(
                                  (idx / barCount) *
                                    Math.PI *
                                    (isMobileScreen ? 6 : 9)
                                ) * 0.16;
                              const pseudoNoise =
                                (((seed * (idx * 7 + 19)) % 100) / 100) * 0.42;
                              const barHeight = Math.max(
                                12,
                                Math.min(
                                  96,
                                  Math.floor(
                                    (waveEnvelope + harmonic + pseudoNoise) * 62
                                  )
                                )
                              );

                              return (
                                <div
                                  key={idx}
                                  className={`sc-wave-bar ${
                                    isPlayed ? "played" : ""
                                  }`}
                                  style={{ height: `${barHeight}%` }}
                                />
                              );
                            }
                          );
                        })()}
                      </div>

                      <div className="sc-time-badge sc-time-left">
                        {Math.floor(currentTime / 60)}:
                        {String(Math.floor(currentTime % 60)).padStart(2, "0")}
                      </div>
                      <div className="sc-time-badge sc-time-right">
                        -{Math.floor(Math.max(0, duration - currentTime) / 60)}:
                        {String(
                          Math.floor(Math.max(0, duration - currentTime) % 60)
                        ).padStart(2, "0")}
                      </div>
                    </div>
                  </div>

                  <div className="sc-action-bar">
                    <div className="sc-action-left">
                      <button
                        className="sc-btn-action active"
                        onClick={(e) =>
                          onAddToPlaylist && onAddToPlaylist(currentSong, e)
                        }
                      >
                        <FaHeart className="me-1 text-danger" /> Like
                      </button>
                      <button className="sc-btn-action">
                        <FaShareAlt className="me-1" /> Share
                      </button>
                      <button
                        className="sc-btn-action"
                        onClick={(e) =>
                          onAddToPlaylist && onAddToPlaylist(currentSong, e)
                        }
                      >
                        <FaPlus className="me-1" /> Add to Playlist
                      </button>
                    </div>
                    <div className="sc-action-right">
                      <span className="sc-stats-pill">
                        <FaHeadphones className="me-1" />{" "}
                        {currentSong.listens !== undefined &&
                        currentSong.listens !== null
                          ? currentSong.listens.toLocaleString()
                          : "0"}{" "}
                        lượt nghe
                      </span>
                    </div>
                  </div>

                  <div className="sc-two-columns">
                    <div className="sc-column-left">
                      <h4 className="sc-section-heading">Phát tiếp theo</h4>
                      <div className="sc-tracklist">
                        {playlist.slice(currentIndex + 1).length > 0 ? (
                          playlist
                            .slice(currentIndex + 1)
                            .map((song, sIdx) => {
                              const realIdx = currentIndex + 1 + sIdx;
                              return (
                                <div
                                  key={song.id || realIdx}
                                  className="sc-track-row"
                                  onClick={() => handlePlay(realIdx)}
                                >
                                  <span className="sc-row-num">
                                    {realIdx + 1}
                                  </span>
                                  <img
                                    src={song.image || DEFAULT_COVER}
                                    alt={song.title}
                                    className="sc-row-thumb"
                                  />
                                  <div className="sc-row-info">
                                    <span className="sc-row-title">
                                      {song.title}
                                    </span>
                                    <span className="sc-row-divider">-</span>
                                    <span className="sc-row-artist">
                                      {song.artist}
                                    </span>
                                  </div>
                                  <span className="sc-row-plays">
                                    <FaPlay
                                      size={10}
                                      className="me-1 opacity-75"
                                    />
                                    {song.listens !== undefined &&
                                    song.listens !== null
                                      ? song.listens.toLocaleString()
                                      : "0"}
                                  </span>
                                </div>
                              );
                            })
                        ) : (
                          <div
                            className="p-3 text-secondary"
                            style={{ fontSize: "13px" }}
                          >
                            Hết danh sách phát tiếp theo
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="sc-column-right">
                      <div className="sc-based-on-box mb-4">
                        <p className="sc-based-label">
                          {currentSong.artist} - {currentSong.title}
                        </p>
                        <div className="d-flex align-items-center gap-3">
                          <img
                            src={currentSong.image || DEFAULT_COVER}
                            alt={currentSong.artist}
                            className="sc-artist-avatar-round"
                          />
                          <div>
                            <p className="m-0 fw-bold text-white">
                              {currentSong.artist}
                            </p>
                            <span className="sc-sub-text">
                              Người tạo bản phối
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="sc-genres-feature-box">
                        <h4 className="sc-section-heading-sm">
                          THỂ LOẠI NỔI BẬT
                        </h4>
                        <div className="sc-genre-list">
                          {musicData.map((genre, gIdx) => {
                            const genreConfig =
                              CATEGORY_MAP[genre.path] || {};
                            const displayName =
                              genreConfig.title || genre.title;
                            return (
                              <div key={gIdx} className="sc-genre-item">
                                <div className="d-flex align-items-center gap-2 overflow-hidden">
                                  <img
                                    src={genre.image}
                                    alt={displayName}
                                    className="sc-genre-avatar"
                                    onError={(e) => {
                                      e.target.onerror = null;
                                      e.target.src = DEFAULT_COVER;
                                    }}
                                  />
                                  <div className="overflow-hidden">
                                    <p className="sc-genre-name text-truncate m-0">
                                      {displayName}
                                    </p>
                                    <span className="sc-genre-meta">
                                      {genreConfig.desc ||
                                        "Tuyển tập hay nhất"}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  className="sc-genre-btn-follow"
                                  onClick={() => {
                                    setShowFullPlayer(false);
                                    navigate(`/music/${genre.path}`);
                                  }}
                                >
                                  Khám phá
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. LYRICS FULL */}
              {fspTab === "lyrics" && (
                <div
                  className="lyrics-container w-100 h-100"
                  ref={lyricsRef}
                  style={{
                    overflowY: "auto",
                    overflowX: "hidden",
                    padding: "20vh 0 45vh 0",
                    maskImage:
                      "linear-gradient(to bottom, transparent, black 10%, black 90%, transparent)",
                  }}
                >
                  {lyrics.length > 0 ? (
                    lyrics.map((line, idx) => (
                      <p
                        key={idx}
                        className={`lyric-line ${
                          idx === activeLyricIndex
                            ? "active fw-bold text-white"
                            : "text-secondary"
                        } text-center`}
                        style={{
                          transition: "all 0.3s",
                          cursor: "pointer",
                          opacity: idx === activeLyricIndex ? 1 : 0.6,
                        }}
                        onClick={() => {
                          if (soundRef.current)
                            soundRef.current.seek(line.time);
                        }}
                      >
                        {line.text}
                      </p>
                    ))
                  ) : (
                    <div className="d-flex h-100 justify-content-center align-items-center text-center">
                      <p className="text-secondary fs-5 w-75">
                        Đang tải hoặc không tìm thấy lời cho bài hát này...
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {fspTab !== "soundcloud" && (
              <div className="fsp-footer p-4 pt-0">
                {fspTab === "lyrics" && (
                  <div className="fsp-song-info-small d-flex align-items-center mb-3">
                    <img
                      src={currentSong.image || DEFAULT_COVER}
                      alt="thumb"
                      style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "4px",
                        objectFit: "cover",
                      }}
                    />
                    <div className="ms-3 overflow-hidden text-start">
                      <p
                        className="m-0 fw-bold text-white text-truncate"
                        style={{ fontSize: "14px" }}
                      >
                        {currentSong.title}
                      </p>
                      <p
                        className="m-0 text-light opacity-75 text-truncate"
                        style={{ fontSize: "12px" }}
                      >
                        {currentSong.artist}
                      </p>
                    </div>
                  </div>
                )}

                <div className="fsp-progress-container mb-4 mt-2">
                  <div className="d-flex justify-content-between mb-2">
                    <span className="time-text">
                      {formatTime(currentTime)}
                    </span>
                    <span className="time-text">{formatTime(duration)}</span>
                  </div>
                  <input
                    type="range"
                    className="custom-range w-100"
                    min="0"
                    max={duration || 0}
                    value={currentTime}
                    onChange={handleSeek}
                    style={{
                      background: `linear-gradient(to right, #fff ${progressPercent}%, rgba(255,255,255,0.2) ${progressPercent}%)`,
                    }}
                  />
                </div>

                <div className="fsp-controls d-flex justify-content-center align-items-center gap-3 gap-md-5">
                  <button
                    onClick={handleShufflePlaylist}
                    className="fsp-btn opacity-75 hover-opacity-100"
                  >
                    <FaRandom className="fsp-icon-sm" />
                  </button>
                  <button onClick={handlePrev} className="fsp-btn">
                    <FaStepBackward className="fsp-icon-md" />
                  </button>

                  <button
                    onClick={togglePlay}
                    className="fsp-btn fsp-play-pause-btn"
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <FaSpinner
                        className="fsp-icon-lg"
                        style={{ animation: "spin 1s linear infinite" }}
                      />
                    ) : isPlaying ? (
                      <FaPause className="fsp-icon-lg" />
                    ) : (
                      <FaPlay className="fsp-icon-lg ms-1" />
                    )}
                  </button>

                  <button onClick={handleNext} className="fsp-btn">
                    <FaStepForward className="fsp-icon-md" />
                  </button>
                  <button
                    onClick={toggleRepeat}
                    className={`fsp-btn opacity-75 hover-opacity-100 ${
                      isRepeat ? "text-primary" : ""
                    }`}
                  >
                    <FaRetweet
                      className="fsp-icon-sm"
                      color={isRepeat ? "#c084fc" : "inherit"}
                    />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      </div>
    </>
  );
}
