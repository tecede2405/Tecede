// src/pages/Music/PlaylistList/index.js
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  FaPlus,
  FaPlay,
  FaPause,
  FaTrash,
  FaMusic,
  FaSignInAlt,
  FaUserPlus,
  FaHeadphones,
  FaSpinner,
  FaSearch,
  FaTimes,
  FaFire,
  FaCompactDisc,
  FaMagic,
  FaYoutube,
  FaChevronLeft,
  FaChevronRight,
  FaListUl,
  FaCheck,
} from "react-icons/fa";
import { MdPlaylistPlay } from "react-icons/md";
import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode, Mousewheel, Navigation } from "swiper/modules";
import "swiper/css";
import "swiper/css/free-mode";
import "swiper/css/navigation";
import Swal from "sweetalert2";
import { useAuth } from "../../../context/AuthContext";
import { useMusicState } from "../../../context/MusicContext";
import { getMyPlaylists, deletePlaylist } from "../../../services/playlistApi";
import {
  PRESET_CATEGORIES,
  DEFAULT_COVER,
  fetchCategorySongs,
  fetchYouTubeSuggestions,
  searchYouTubeMusic,
  fetchYouTubeTrendingMusic,
  isYouTubeSong,
  getNormalizedSongId,
} from "../../../services/youtubeMusicService";
import PlaylistModal from "../../../component/PlaylistModal/index";
import SimilarSongsModal from "../../../component/SimilarSongsModal/index";
import MusicFullPlayerModal from "../../../component/MusicFullPlayerModal/index";
import Tabbar from "../../../component/tabar/index";
import "./style.scss";

const DarkSwal = Swal.mixin({
  background: "#181818",
  color: "#fff",
  confirmButtonColor: "#1db954",
  cancelButtonColor: "#333",
  customClass: {
    popup: "swal-dark",
    title: "swal-title",
    htmlContainer: "swal-text",
    confirmButton: "swal-confirm",
  },
});

const formatDur = (sec) => {
  const s = Number(sec) || 0;
  if (s <= 0) return "";
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r < 10 ? "0" : ""}${r}`;
};

export default function PlaylistList() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    currentSong,
    isPlaying,
    handlePlay,
    setCurrentCategory,
    sessionQueue,
    addToSessionQueue,
    removeFromSessionQueue,
    clearSessionQueue,
    playSessionQueue,
  } = useMusicState();

  // 1. Personal Playlists
  const [playlists, setPlaylists] = useState([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState(true);

  // 2. Modals (Create / Add to Playlist, Similar Songs)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [songForPlaylist, setSongForPlaylist] = useState(null);
  const [similarSeedSong, setSimilarSeedSong] = useState(null);

  // 3. YouTube Search + Debounce 280ms Suggestions + Pagination
  const [searchInput, setSearchInput] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSearchQuery, setActiveSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchToken, setSearchToken] = useState(null);
  const [searchProvider, setSearchProvider] = useState(null);
  const [searching, setSearching] = useState(false);
  const [loadingMoreSearch, setLoadingMoreSearch] = useState(false);
  const searchBoxRef = useRef(null);

  // 4. Discovery Sections (Gợi ý YouTube)
  const [ytSuggestionsTracks, setYtSuggestionsTracks] = useState([]);
  const [loadingYtSuggest, setLoadingYtSuggest] = useState(true);
  const [quickPlayingCat, setQuickPlayingCat] = useState(null);

  const fetchPlaylists = useCallback(async () => {
    if (!user?.token) {
      setPlaylists([]);
      setLoadingPlaylists(false);
      return;
    }
    setLoadingPlaylists(true);
    try {
      const res = await getMyPlaylists(user.token);
      if (res?.success && Array.isArray(res?.data)) {
        setPlaylists(res.data);
      } else {
        setPlaylists([]);
      }
    } catch (err) {
      console.error("Lỗi lấy danh sách playlist:", err);
      setPlaylists([]);
    } finally {
      setLoadingPlaylists(false);
    }
  }, [user?.token]);

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  // Tải Gợi Ý Bài Hát (YouTube)
  useEffect(() => {
    let mounted = true;

    setLoadingYtSuggest(true);
    fetchYouTubeTrendingMusic()
      .then((list) => {
        if (mounted) {
          setYtSuggestionsTracks(Array.isArray(list) ? list : []);
          setLoadingYtSuggest(false);
        }
      })
      .catch(() => {
        if (mounted) setLoadingYtSuggest(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Debounce 280ms gợi ý từ khóa tìm kiếm YouTube
  useEffect(() => {
    const q = searchInput.trim();
    if (!q) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const list = await fetchYouTubeSuggestions(q);
        if (!cancelled) {
          setSuggestions(list);
        }
      } catch {}
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchInput]);

  // Đóng dropdown gợi ý khi click ngoài ô tìm kiếm
  useEffect(() => {
    const handleOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const executeYouTubeSearch = async (rawQuery) => {
    const q = (rawQuery ?? searchInput).trim();
    if (!q) return;
    setSearchInput(q);
    setActiveSearchQuery(q);
    setShowSuggestions(false);
    setSearching(true);
    setSearchResults([]);
    setSearchToken(null);

    try {
      const res = await searchYouTubeMusic(q);
      setSearchResults(Array.isArray(res?.tracks) ? res.tracks : []);
      setSearchToken(res?.continuationToken || null);
      setSearchProvider(res?.provider || null);
    } catch {
      setSearchResults([]);
      setSearchToken(null);
    } finally {
      setSearching(false);
    }
  };

  const handleLoadMoreSearch = async () => {
    if (!activeSearchQuery || !searchToken || loadingMoreSearch) return;
    setLoadingMoreSearch(true);
    try {
      const res = await searchYouTubeMusic(activeSearchQuery, searchToken);
      const incoming = Array.isArray(res?.tracks) ? res.tracks : [];
      setSearchResults((prev) => {
        const seen = new Set(prev.map((t) => getNormalizedSongId(t)));
        const fresh = incoming.filter((t) => !seen.has(getNormalizedSongId(t)));
        return [...prev, ...fresh];
      });
      setSearchToken(res?.continuationToken || null);
    } catch {} finally {
      setLoadingMoreSearch(false);
    }
  };

  const clearSearch = () => {
    setSearchInput("");
    setActiveSearchQuery("");
    setSearchResults([]);
    setSearchToken(null);
    setSuggestions([]);
    setShowSuggestions(false);
  };

  // Mở modal thêm bài vào playlist (yêu cầu đăng nhập nếu chưa login)
  const handleAddSongClick = (song, e) => {
    e?.stopPropagation?.();
    if (!user?.token) {
      DarkSwal.fire({
        title: "Yêu cầu đăng nhập",
        text: "Đăng nhập hoặc tạo tài khoản để lưu bài hát vào danh sách phát cá nhân!",
        icon: "info",
        showCancelButton: true,
        confirmButtonText: "Đăng nhập ngay",
        cancelButtonText: "Đóng",
      }).then((res) => {
        if (res.isConfirmed) navigate("/login");
      });
      return;
    }
    setSongForPlaylist(song);
    setIsModalOpen(true);
  };

  const handleOpenCreateModal = () => {
    setSongForPlaylist(null);
    setIsModalOpen(true);
  };

  // Phát 1 bài hát từ danh sách (YouTube hoặc Server MP3) ngay trên Unified Player
  const playTrackFromList = (index, list, label = "Khám Phá Nhạc") => {
    if (!Array.isArray(list) || !list[index]) return;
    const chosen = list[index];
    setCurrentCategory({
      slug: "playlist",
      isDiscovery: true,
      title: label,
      img: chosen.image || DEFAULT_COVER,
    });
    handlePlay(index, list);
  };

  // Phát nhanh 1 trong 9 Playlist Sẵn ngay từ hàng thẻ ngang
  const handleQuickPlayCategory = async (e, cat) => {
    e.stopPropagation();
    if (quickPlayingCat === cat.apiKey) return;
    setQuickPlayingCat(cat.apiKey);
    try {
      const songs = await fetchCategorySongs(cat.apiKey);
      if (songs.length > 0) {
        setCurrentCategory({
          slug: cat.slug,
          dbType: cat.apiKey,
          title: cat.name,
          img: cat.img,
        });
        handlePlay(0, songs);
      } else {
        navigate(`/music/${cat.slug}`);
      }
    } catch {
      navigate(`/music/${cat.slug}`);
    } finally {
      setQuickPlayingCat(null);
    }
  };

  const handleDeletePlaylist = (e, playlist) => {
    e.stopPropagation();

    DarkSwal.fire({
      title: "Xóa danh sách phát?",
      text: `Bạn có chắc chắn muốn xóa playlist "${playlist.name}" không?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#333",
      confirmButtonText: "Xóa playlist",
      cancelButtonText: "Hủy",
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          const res = await deletePlaylist(user.token, playlist.id);
          if (res?.success) {
            DarkSwal.fire({
              icon: "success",
              title: "Đã xóa!",
              text: `Playlist "${playlist.name}" đã được xóa.`,
              timer: 1500,
              showConfirmButton: false,
            });
            setPlaylists((prev) => prev.filter((p) => p.id !== playlist.id));
          } else {
            DarkSwal.fire({
              icon: "error",
              title: "Lỗi",
              text: res?.message || "Không thể xóa playlist.",
            });
          }
        } catch (err) {
          console.error("Lỗi xóa playlist:", err);
          DarkSwal.fire({
            icon: "error",
            title: "Lỗi kết nối",
            text: "Không thể kết nối đến máy chủ.",
          });
        }
      }
    });
  };

  const currentSongId = getNormalizedSongId(currentSong);

  const sessionQueueIdSet = useMemo(() => {
    const s = new Set();
    (sessionQueue || []).forEach((item) => {
      const id = getNormalizedSongId(item);
      if (id) s.add(id);
    });
    return s;
  }, [sessionQueue]);

  const handlePlayNextClick = (song, e) => {
    e?.stopPropagation?.();
    const res = addToSessionQueue(song);
    if (!res?.success) return;

    const titleText = res.alreadyIn
      ? "Bài hát đã có trong danh sách phát theo phiên"
      : res.created && res.startedPlayback
      ? "Đã tạo danh sách phát theo phiên & đang phát bài đầu tiên!"
      : res.created
      ? "Đã tạo danh sách phát theo phiên & xếp phát tiếp theo!"
      : "Đã thêm vào danh sách phát theo phiên!";

    DarkSwal.fire({
      toast: true,
      position: "bottom-end",
      icon: res.alreadyIn ? "info" : "success",
      title: titleText,
      showConfirmButton: false,
      timer: 2000,
    });
  };

  const handleClearSessionQueueClick = () => {
    DarkSwal.fire({
      title: "Xóa danh sách phát theo phiên?",
      text: `Bạn có chắc chắn muốn xóa toàn bộ ${sessionQueue.length} bài hát trong phiên hiện tại không?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#333",
      confirmButtonText: "Xóa danh sách",
      cancelButtonText: "Hủy",
    }).then((result) => {
      if (result.isConfirmed) {
        clearSessionQueue();
        DarkSwal.fire({
          toast: true,
          position: "bottom-end",
          icon: "success",
          title: "Đã xóa danh sách phát theo phiên!",
          showConfirmButton: false,
          timer: 1800,
        });
      }
    });
  };

  const renderTrackRow = (song, idx, sourceList, sourceLabel, options = {}) => {
    const { showPlayNext = false } = options;
    const id = getNormalizedSongId(song);
    const active = currentSongId && id === currentSongId;
    const inSessionQueue = Boolean(id && sessionQueueIdSet.has(id));
    const yt = isYouTubeSong(song);

    return (
      <div
        key={`${id}-${idx}`}
        className={`tc-track-card ${active ? "active" : ""}`}
        onClick={() => playTrackFromList(idx, sourceList, sourceLabel)}
      >
        <div className="tc-track-thumb-wrap">
          <img
            src={song.image || DEFAULT_COVER}
            alt={song.title}
            loading="lazy"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = DEFAULT_COVER;
            }}
          />
          <div className="tc-track-play-overlay">
            {active && isPlaying ? <FaPause size={12} /> : <FaPlay size={12} />}
          </div>
        </div>

        <div className="tc-track-info">
          <div className="tc-track-title" title={song.title}>
            {song.title}
          </div>
          <div className="tc-track-meta">
            {yt && (
              <span className="tc-yt-badge">
                <FaYoutube size={10} /> YT
              </span>
            )}
            <span className="tc-track-artist">{song.artist || "Nhiều nghệ sĩ"}</span>
            {song.duration > 0 && (
              <span className="tc-track-dur">• {formatDur(song.duration)}</span>
            )}
          </div>
        </div>

        <div className="tc-track-actions" onClick={(e) => e.stopPropagation()}>
          {showPlayNext && (
            <button
              type="button"
              className={`tc-track-action-btn queue ${inSessionQueue ? "queued" : ""}`}
              title={
                inSessionQueue
                  ? "Đã nằm trong danh sách phát theo phiên"
                  : "Phát tiếp theo (thêm vào danh sách theo phiên)"
              }
              onClick={(e) => handlePlayNextClick(song, e)}
            >
              {inSessionQueue ? <FaCheck size={11} /> : <MdPlaylistPlay size={17} />}
            </button>
          )}
          <button
            type="button"
            className="tc-track-action-btn"
            title="Bài hát tương tự"
            onClick={() => setSimilarSeedSong(song)}
          >
            <FaMagic size={12} />
          </button>
          <button
            type="button"
            className="tc-track-action-btn primary"
            title="Thêm vào danh sách phát"
            onClick={(e) => handleAddSongClick(song, e)}
          >
            <FaPlus size={12} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="tc-pl-page-wrapper">
      <Tabbar />
      <div className="tc-pl-main-container">
        <div className="tc-pl-content-wrap">
          {/* 1. HERO BANNER + THANH TÌM KIẾM YOUTUBE (DEBOUNCE 280ms) */}
          <div className="tc-pl-hero-banner">
            <div className="tc-pl-hero-top">
              <div className="tc-pl-hero-body">
                <div className="tc-pl-hero-badge">
                  <FaHeadphones className="me-2" /> Tecede Music Hub
                </div>
                <h1 className="tc-pl-hero-title">Khám Phá Nhạc &amp; Playlist</h1>
              </div>

              {user && (
                <button
                  type="button"
                  className="tc-pl-hero-btn-create"
                  onClick={handleOpenCreateModal}
                >
                  <FaPlus className="me-2" /> Tạo playlist mới
                </button>
              )}
            </div>

            {/* THANH TÌM KIẾM YOUTUBE */}
            <div className="tc-yt-search-wrap" ref={searchBoxRef}>
              <form
                className="tc-yt-search-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  executeYouTubeSearch(searchInput);
                }}
              >
                <FaSearch className="tc-yt-search-icon" />
                <input
                  type="text"
                  className="tc-yt-search-input"
                  placeholder="Tìm bài hát, ca sĩ, remix trên YouTube (vd: Sơn Tùng, Jack, Lofi...)"
                  value={searchInput}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setShowSuggestions(true);
                  }}
                />
                {searchInput && (
                  <button
                    type="button"
                    className="tc-yt-search-clear"
                    onClick={clearSearch}
                    title="Xóa tìm kiếm"
                  >
                    <FaTimes size={13} />
                  </button>
                )}
                <button type="submit" className="tc-yt-search-submit">
                  Tìm kiếm
                </button>
              </form>

              {/* DROPDOWN GỢI Ý TỪ KHÓA (DEBOUNCE 280ms) */}
              {showSuggestions && suggestions.length > 0 && (
                <div className="tc-yt-suggest-dropdown">
                  {suggestions.map((sug, i) => (
                    <button
                      key={`${sug}-${i}`}
                      type="button"
                      className="tc-yt-suggest-item"
                      onClick={() => executeYouTubeSearch(sug)}
                    >
                      <FaSearch size={11} className="tc-yt-sug-icon" />
                      <span>{sug}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 2. KẾT QUẢ TÌM KIẾM YOUTUBE (HIỆN KHI USER TÌM KIẾM) */}
          {activeSearchQuery && (
            <section className="tc-music-section">
              <div className="tc-section-header">
                <div className="tc-section-title-group">
                  <FaYoutube className="tc-sec-icon yt" />
                  <h2>Kết quả cho &ldquo;{activeSearchQuery}&rdquo;</h2>
                  {searchProvider && (
                    <span className="tc-provider-pill">{searchProvider}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="tc-sec-clear-btn"
                  onClick={clearSearch}
                >
                  <FaTimes size={11} /> Đóng tìm kiếm
                </button>
              </div>

              {searching ? (
                <div className="tc-tracks-grid">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div className="tc-track-skeleton" key={i}>
                      <div className="tc-skel-box thumb" />
                      <div className="tc-skel-col">
                        <div className="tc-skel-box line w80" />
                        <div className="tc-skel-box line w50" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="tc-empty-box">
                  Không tìm thấy kết quả phù hợp. Thử từ khóa khác nhé!
                </div>
              ) : (
                <>
                  <div className="tc-tracks-grid">
                    {searchResults.map((song, idx) =>
                      renderTrackRow(
                        song,
                        idx,
                        searchResults,
                        `Tìm kiếm: ${activeSearchQuery}`,
                        { showPlayNext: true }
                      )
                    )}
                  </div>

                  {searchToken && (
                    <div className="tc-load-more-wrap">
                      <button
                        type="button"
                        className="tc-load-more-btn"
                        onClick={handleLoadMoreSearch}
                        disabled={loadingMoreSearch}
                      >
                        {loadingMoreSearch ? (
                          <>
                            <FaSpinner className="tc-pl-spinning-icon" /> Đang tải thêm...
                          </>
                        ) : (
                          "Xem thêm kết quả"
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* 2.5. DANH SÁCH PHÁT THEO PHIÊN (LƯU SESSION STORAGE GIỐNG YOUTUBE QUEUE) */}
          {sessionQueue.length > 0 && (
            <section className="tc-music-section tc-session-queue-section">
              <div className="tc-session-queue-card">
                <div className="tc-sq-header">
                  <div className="tc-sq-header-left">
                    <div className="tc-sq-icon-box">
                      <FaListUl size={14} />
                    </div>
                    <div className="tc-sq-title-col">
                      <div className="tc-sq-title-row">
                        <h2>Danh Sách Phát Theo Phiên</h2>
                        <span className="tc-sq-count-pill">
                          {sessionQueue.length} bài hát
                        </span>
                      </div>
                      <span className="tc-sq-subtitle">
                        Lưu tạm trong phiên làm việc hiện tại
                      </span>
                    </div>
                  </div>

                  <div className="tc-sq-actions">
                    <button
                      type="button"
                      className="tc-sq-btn-play"
                      onClick={() => playSessionQueue(0)}
                    >
                      <FaPlay size={11} /> Phát tất cả
                    </button>
                    <button
                      type="button"
                      className="tc-sq-btn-clear"
                      onClick={handleClearSessionQueueClick}
                      title="Xóa toàn bộ danh sách phát theo phiên"
                    >
                      <FaTrash size={11} /> Xóa
                    </button>
                  </div>
                </div>

                <div className="tc-sq-list">
                  {sessionQueue.map((song, idx) => {
                    const id = getNormalizedSongId(song);
                    const active = currentSongId && id === currentSongId;
                    const yt = isYouTubeSong(song);

                    return (
                      <div
                        key={`sq-${id}-${idx}`}
                        className={`tc-sq-row ${active ? "active" : ""}`}
                        onClick={() => playSessionQueue(idx)}
                      >
                        <span className="tc-sq-idx">
                          {active && isPlaying ? (
                            <FaPlay size={10} className="tc-sq-playing-icon" />
                          ) : (
                            idx + 1
                          )}
                        </span>

                        <div className="tc-sq-thumb">
                          <img
                            src={song.image || DEFAULT_COVER}
                            alt={song.title}
                            loading="lazy"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = DEFAULT_COVER;
                            }}
                          />
                        </div>

                        <div className="tc-sq-info">
                          <div className="tc-sq-song-title" title={song.title}>
                            {song.title}
                          </div>
                          <div className="tc-sq-song-meta">
                            {yt && (
                              <span className="tc-yt-badge">
                                <FaYoutube size={9} /> YT
                              </span>
                            )}
                            <span className="tc-sq-artist">
                              {song.artist || "Nhiều nghệ sĩ"}
                            </span>
                            {song.duration > 0 && (
                              <span className="tc-track-dur">
                                • {formatDur(song.duration)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          className="tc-sq-row-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className="tc-track-action-btn primary"
                            title="Lưu vào danh sách phát cá nhân"
                            onClick={(e) => handleAddSongClick(song, e)}
                          >
                            <FaPlus size={11} />
                          </button>
                          <button
                            type="button"
                            className="tc-track-action-btn danger"
                            title="Xóa khỏi danh sách phát theo phiên"
                            onClick={() => removeFromSessionQueue(id)}
                          >
                            <FaTimes size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* 3. HÀNG THẺ NGANG: DANH SÁCH PHÁT CỦA TÔI */}
          <section className="tc-music-section">
            <div className="tc-section-header">
              <div className="tc-section-title-group">
                <FaMusic className="tc-sec-icon" />
                <h2>Danh Sách Phát Của Tôi</h2>
              </div>
              {user && (
                <div className="tc-swiper-nav-group">
                  <button
                    type="button"
                    className="tc-sec-link-btn"
                    onClick={handleOpenCreateModal}
                  >
                    <FaPlus size={11} /> Tạo mới
                  </button>
                  <button
                    type="button"
                    className="tc-swiper-nav-btn tc-mypl-prev"
                    aria-label="Trước"
                  >
                    <FaChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    className="tc-swiper-nav-btn tc-mypl-next"
                    aria-label="Tiếp"
                  >
                    <FaChevronRight size={12} />
                  </button>
                </div>
              )}
            </div>

            {!user ? (
              <div className="tc-pl-guest-banner">
                <div className="tc-pl-guest-left">
                  <div className="tc-pl-guest-icon-sm">
                    <FaSignInAlt />
                  </div>
                  <div>
                    <h3>Đăng nhập để tạo &amp; đồng bộ Playlist cá nhân</h3>
                    <p>
                      Lưu bài hát từ Server lẫn YouTube, đồng bộ tự động giữa Web ↔ Android ↔ Desktop.
                    </p>
                  </div>
                </div>
                <div className="tc-pl-guest-actions">
                  <button
                    type="button"
                    className="tc-pl-btn-login"
                    onClick={() => navigate("/login")}
                  >
                    <FaSignInAlt className="me-1" /> Đăng nhập
                  </button>
                  <button
                    type="button"
                    className="tc-pl-btn-register"
                    onClick={() => navigate("/register")}
                  >
                    <FaUserPlus className="me-1" /> Đăng ký
                  </button>
                </div>
              </div>
            ) : loadingPlaylists ? (
              <Swiper
                modules={[FreeMode]}
                spaceBetween={14}
                slidesPerView="auto"
                freeMode={true}
                className="tc-preset-swiper"
              >
                {Array.from({ length: 5 }).map((_, i) => (
                  <SwiperSlide key={i} className="tc-preset-slide">
                    <div className="tc-card-skeleton">
                      <div className="tc-skel-box square" />
                      <div className="tc-skel-box line w80 mt-2" />
                      <div className="tc-skel-box line w50 mt-1" />
                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>
            ) : (
              <Swiper
                modules={[FreeMode, Mousewheel, Navigation]}
                spaceBetween={14}
                slidesPerView="auto"
                freeMode={{ enabled: true, momentumBounce: false }}
                mousewheel={{ forceToAxis: true }}
                grabCursor={true}
                navigation={{
                  prevEl: ".tc-mypl-prev",
                  nextEl: ".tc-mypl-next",
                }}
                className="tc-preset-swiper"
              >
                <SwiperSlide className="tc-preset-slide">
                  <div
                    className="tc-pl-card-create"
                    onClick={handleOpenCreateModal}
                  >
                    <div className="tc-pl-create-icon">
                      <FaPlus />
                    </div>
                    <div className="tc-pl-create-text">Tạo playlist mới</div>
                    <div className="tc-pl-create-subtext">
                      Lưu nhạc Server &amp; YouTube
                    </div>
                  </div>
                </SwiperSlide>

                {playlists.map((pl) => (
                  <SwiperSlide key={pl.id} className="tc-preset-slide">
                    <div
                      className="tc-pl-card"
                      onClick={() => navigate(`/music/playlist/${pl.id}`)}
                    >
                      <div className="tc-pl-cover-wrap">
                        {pl.thumbnail ? (
                          <img
                            src={pl.thumbnail}
                            alt={pl.name}
                            loading="lazy"
                            className="tc-pl-cover-img"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = DEFAULT_COVER;
                            }}
                          />
                        ) : (
                          <div className="tc-pl-cover-placeholder">
                            <FaMusic className="tc-pl-placeholder-icon" />
                          </div>
                        )}

                        <div className="tc-pl-play-overlay">
                          <div className="tc-pl-play-circle">
                            <FaPlay className="tc-pl-play-icon" />
                          </div>
                        </div>

                        <span className="tc-pl-song-count-badge">
                          {pl.song_count || 0} bài hát
                        </span>
                      </div>

                      <div className="tc-pl-card-body">
                        <div className="d-flex align-items-center justify-content-between gap-1">
                          <h4
                            className="tc-pl-card-title text-truncate"
                            title={pl.name}
                          >
                            {pl.name}
                          </h4>
                          <button
                            type="button"
                            className="tc-pl-btn-delete"
                            title="Xóa danh sách phát này"
                            onClick={(e) => handleDeletePlaylist(e, pl)}
                          >
                            <FaTrash />
                          </button>
                        </div>
                        <p
                          className="tc-pl-card-desc text-truncate"
                          title={pl.description || "Danh sách phát bài hát"}
                        >
                          {pl.description || "Danh sách phát bài hát"}
                        </p>
                      </div>
                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>
            )}
          </section>

          {/* 4. CAROUSEL SWIPER: 9 PLAYLIST SẴN (KHÔNG CẦN ĐĂNG NHẬP) */}
          <section className="tc-music-section">
            <div className="tc-section-header">
              <div className="tc-section-title-group">
                <FaCompactDisc className="tc-sec-icon" />
                <h2>9 Playlist Sẵn Theo Thể Loại</h2>
              </div>
              <div className="tc-swiper-nav-group">
                <button
                  type="button"
                  className="tc-swiper-nav-btn tc-preset-prev"
                  aria-label="Trước"
                >
                  <FaChevronLeft size={12} />
                </button>
                <button
                  type="button"
                  className="tc-swiper-nav-btn tc-preset-next"
                  aria-label="Tiếp"
                >
                  <FaChevronRight size={12} />
                </button>
              </div>
            </div>

            <Swiper
              modules={[FreeMode, Mousewheel, Navigation]}
              spaceBetween={14}
              slidesPerView="auto"
              freeMode={{ enabled: true, momentumBounce: false }}
              mousewheel={{ forceToAxis: true }}
              grabCursor={true}
              navigation={{
                prevEl: ".tc-preset-prev",
                nextEl: ".tc-preset-next",
              }}
              className="tc-preset-swiper"
            >
              {PRESET_CATEGORIES.map((cat) => (
                <SwiperSlide key={cat.apiKey} className="tc-preset-slide">
                  <div
                    className="tc-preset-card"
                    onClick={() => navigate(`/music/${cat.slug}`)}
                  >
                    <div className="tc-pl-cover-wrap">
                      <img
                        src={cat.img}
                        alt={cat.name}
                        loading="lazy"
                        className="tc-pl-cover-img"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = DEFAULT_COVER;
                        }}
                      />
                      <div
                        className="tc-preset-gradient-bar"
                        style={{ background: cat.gradient }}
                      />
                      <button
                        type="button"
                        className="tc-preset-quick-play"
                        title={`Phát ngay ${cat.name}`}
                        onClick={(e) => handleQuickPlayCategory(e, cat)}
                      >
                        {quickPlayingCat === cat.apiKey ? (
                          <FaSpinner className="tc-pl-spinning-icon" size={13} />
                        ) : (
                          <FaPlay size={12} style={{ marginLeft: 2 }} />
                        )}
                      </button>
                    </div>

                    <div className="tc-pl-card-body">
                      <div className="d-flex align-items-center justify-content-between">
                        <h4 className="tc-pl-card-title text-truncate">{cat.name}</h4>
                        <FaChevronRight size={11} style={{ color: "rgba(255,255,255,0.4)" }} />
                      </div>
                      <p className="tc-pl-card-desc text-truncate">{cat.desc}</p>
                    </div>
                  </div>
                </SwiperSlide>
              ))}
            </Swiper>
          </section>

          {/* 5. GỢI Ý BÀI HÁT (YOUTUBE THỊNH HÀNH VN - CÓ SKELETON SHIMMER) */}
          <section className="tc-music-section">
            <div className="tc-section-header">
              <div className="tc-section-title-group">
                <FaFire className="tc-sec-icon hot" />
                <h2>Gợi Ý Bài Hát</h2>
                <span className="tc-sub-pill">YouTube Thịnh Hành VN</span>
              </div>
            </div>

            {loadingYtSuggest ? (
              <div className="tc-tracks-grid">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div className="tc-track-skeleton" key={i}>
                    <div className="tc-skel-box thumb" />
                    <div className="tc-skel-col">
                      <div className="tc-skel-box line w80" />
                      <div className="tc-skel-box line w50" />
                    </div>
                  </div>
                ))}
              </div>
            ) : ytSuggestionsTracks.length === 0 ? (
              <div className="tc-empty-box">
                Tạm thời chưa tải được gợi ý YouTube. Bạn có thể tìm kiếm trực tiếp ở thanh trên.
              </div>
            ) : (
              <div className="tc-tracks-grid">
                {ytSuggestionsTracks.map((song, idx) =>
                  renderTrackRow(song, idx, ytSuggestionsTracks, "Gợi Ý Bài Hát")
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* THANH CONTROLS ĐÁY & TRÌNH PHÁT TOÀN MÀN HÌNH (Y HỆT /music/:category) */}
      <MusicFullPlayerModal onAddToPlaylist={handleAddSongClick} />

      {/* MODAL TẠO PLAYLIST / THÊM BÀI VÀO PLAYLIST */}
      <PlaylistModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSongForPlaylist(null);
        }}
        songToAdd={songForPlaylist}
        userToken={user?.token}
        onPlaylistCreated={() => fetchPlaylists()}
      />

      {/* MODAL BÀI HÁT TƯƠNG TỰ */}
      <SimilarSongsModal
        isOpen={Boolean(similarSeedSong)}
        onClose={() => setSimilarSeedSong(null)}
        seedSong={similarSeedSong}
        onPlaySong={(idx, list) => playTrackFromList(idx, list, "Bài Hát Tương Tự")}
        onAddToPlaylist={handleAddSongClick}
      />
    </div>
  );
}
