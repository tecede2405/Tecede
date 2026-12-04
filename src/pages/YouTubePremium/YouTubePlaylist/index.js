import React, { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import YouTubeHeader from "../components/YouTubeHeader";
import { useTecedeYtPlayer } from "../../../context/TecedeYtPlayerContext";
import {
  fetchPlaylist,
  fetchNextPlaylistPage,
  updatePlaylistCache,
  fetchOEmbed,
  formatDuration,
  extractVideoId,
  saveWatchHistory,
  cleanImageUrl
} from "../../../services/pipedApi";
import {
  FaPlay,
  FaStepForward,
  FaStepBackward,
  FaListUl,
  FaUser,
  FaShareAlt,
  FaSpinner,
  FaExternalLinkAlt,
  FaSearch,
  FaTimes,
  FaClone,
  FaExpand
} from "react-icons/fa";
import Swal from "sweetalert2";
import "../style.scss";

export default function YouTubePlaylist() {
  const { playlistId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryVideoId = searchParams.get("v");

  const { isMini, setIsMini, setActiveVideo, maximizePlayer } = useTecedeYtPlayer();

  const [playlistData, setPlaylistData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [selectedVideoId, setSelectedVideoId] = useState(queryVideoId || null);
  const [filterKeyword, setFilterKeyword] = useState("");
  const [localizedTitleMap, setLocalizedTitleMap] = useState({});

  const activeItemRef = useRef(null);

  // Đảm bảo khi vào hoặc zoom về trang playlist, miniplayer luôn được dock vào khung phát chính
  useEffect(() => {
    setIsMini(false);
  }, [playlistId, setIsMini]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!playlistId) return;

    let isMounted = true;
    const initialQueryVid = new URLSearchParams(window.location.search).get("v");
    setIsLoading(true);
    setIsLoadingMore(false);
    setNextPageToken(null);
    setFilterKeyword("");
    setSelectedVideoId(initialQueryVid || null);

    fetchPlaylist(playlistId)
      .then(async (data) => {
        if (!isMounted) return;
        const initialStreams = Array.isArray(data?.relatedStreams)
          ? data.relatedStreams
          : [];
        setPlaylistData(data);
        setNextPageToken(data?.nextpage || null);
        setIsLoading(false);

        // Nếu chưa có video trên URL (?v=...), mặc định chọn video đầu tiên
        if (initialStreams.length > 0) {
          const firstVidId =
            initialStreams[0].id || extractVideoId(initialStreams[0].url);
          if (!initialQueryVid && firstVidId) {
            setSelectedVideoId(firstVidId);
          }
        }

        // Tự động tải ngầm toàn bộ các trang tiếp theo (cho playlist 300–1000+ tập như Naruto Shippuden 541 tập!)
        const seenIds = new Set(
          initialStreams
            .map((v) => v.id || extractVideoId(v.url))
            .filter(Boolean)
        );
        let accumulated = [...initialStreams];
        let cursor = data?.nextpage || null;
        let safetyPages = 0;

        while (cursor && isMounted && safetyPages < 12) {
          safetyPages++;
          setIsLoadingMore(true);
          const nextRes = await fetchNextPlaylistPage(playlistId, cursor);
          if (!isMounted) break;

          const incoming = Array.isArray(nextRes?.relatedStreams)
            ? nextRes.relatedStreams
            : [];
          if (incoming.length === 0) {
            cursor = null;
            setNextPageToken(null);
            break;
          }

          const fresh = [];
          for (const v of incoming) {
            const id = v.id || extractVideoId(v.url);
            if (!id || seenIds.has(id)) continue;
            seenIds.add(id);
            fresh.push({ ...v, id });
          }

          if (fresh.length === 0) {
            cursor = null;
            setNextPageToken(null);
            break;
          }

          accumulated = [...accumulated, ...fresh];
          const nextCursor = nextRes?.nextpage || null;
          const mergedStreams = accumulated;

          setPlaylistData((prev) => {
            if (!prev) return prev;
            const updated = {
              ...prev,
              relatedStreams: mergedStreams,
              nextpage: nextCursor,
            };
            updatePlaylistCache(playlistId, updated);
            return updated;
          });

          cursor = nextCursor;
          setNextPageToken(cursor);
        }
        if (isMounted) setIsLoadingMore(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn("Lỗi tải thông tin playlist:", err);
        setPlaylistData({
          name: "Danh sách phát YouTube",
          uploader: "YouTube Creator",
          relatedStreams: []
        });
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [playlistId]);

  // Đồng bộ query parameter khi query thay đổi
  useEffect(() => {
    if (queryVideoId && queryVideoId !== selectedVideoId) {
      setSelectedVideoId(queryVideoId);
    }
  }, [queryVideoId, selectedVideoId]);

  // Tự động cuộn đến video đang phát trong danh sách khi đổi bài
  useEffect(() => {
    if (activeItemRef.current) {
      activeItemRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest"
      });
    }
  }, [selectedVideoId]);

  const handleSharePlaylist = () => {
    const shareUrl = window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl);
      Swal.fire({
        toast: true,
        position: "bottom-end",
        icon: "success",
        title: "Đã sao chép liên kết danh sách phát!",
        showConfirmButton: false,
        timer: 2000,
        background: "#212121",
        color: "#fff"
      });
    }
  };

  const name = playlistData?.name || "Danh sách phát";
  const uploader = playlistData?.uploader || "YouTube Creator";
  const uploaderId = playlistData?.uploaderUrl ? playlistData.uploaderUrl.replace("/channel/", "") : null;
  const channelUrl = uploaderId ? `/tecede-yt/channel/${uploaderId}` : null;
  const videos = useMemo(() => {
    return Array.isArray(playlistData?.relatedStreams) ? playlistData.relatedStreams : [];
  }, [playlistData?.relatedStreams]);
  const videosCount = playlistData?.videos || videos.length;

  const videoIndexMap = useMemo(() => {
    const map = new Map();
    videos.forEach((v, i) => {
      const id = v.id || extractVideoId(v.url);
      if (id && !map.has(id)) map.set(id, i);
    });
    return map;
  }, [videos]);

  // Lọc video theo từ khóa tìm kiếm trong danh sách phát
  const filteredVideos = useMemo(() => {
    if (!filterKeyword.trim()) return videos;
    const lower = filterKeyword.toLowerCase();
    return videos.filter((v) => {
      const id = v.id || extractVideoId(v.url);
      const localTitle = id ? localizedTitleMap[id] : "";
      return (
        (v.title && v.title.toLowerCase().includes(lower)) ||
        (localTitle && localTitle.toLowerCase().includes(lower)) ||
        (v.uploaderName && v.uploaderName.toLowerCase().includes(lower))
      );
    });
  }, [videos, filterKeyword, localizedTitleMap]);

  // Xác định video hiện đang phát
  const activeIndex = videos.findIndex(
    (v) => (v.id || extractVideoId(v.url)) === selectedVideoId
  );
  const currentPlaying = activeIndex >= 0 ? videos[activeIndex] : (videos[0] || null);
  const currentVideoId = selectedVideoId || (currentPlaying?.id || extractVideoId(currentPlaying?.url));
  const displayPlayingTitle =
    (currentVideoId && localizedTitleMap[currentVideoId]) ||
    currentPlaying?.title ||
    name;

  // Tự động lấy tiêu đề tiếng Việt chính xác từ YouTube oEmbed (theo IP Việt Nam của trình duyệt)
  // khi server quốc tế trả về bản dịch tiếng Anh (vd: "Naruto Shippuden Episode 1 - ...")
  useEffect(() => {
    if (!currentVideoId || localizedTitleMap[currentVideoId]) return;
    let mounted = true;
    fetchOEmbed(currentVideoId)
      .then((oe) => {
        if (mounted && oe?.title) {
          setLocalizedTitleMap((prev) => ({
            ...prev,
            [currentVideoId]: oe.title
          }));
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [currentVideoId, localizedTitleMap]);

  // Đồng bộ phát đè lên Master Player & Lưu lịch sử xem khi video thay đổi
  // Hỗ trợ tự động phát trực tiếp YouTube Native Playlist (videoseries) cho playlist bản quyền VN bị ẩn trên server ngoại!
  useEffect(() => {
    if (currentVideoId && currentPlaying) {
      // 1. Ghi đè video lên Master Player (phát đè lên video đang phát, không phát 2 video cùng lúc)
      setActiveVideo((prev) => {
        if (
          prev?.videoId === currentVideoId &&
          prev?.playlistId === playlistId &&
          !prev?.isPlaylistEmbed
        ) {
          return prev;
        }
        return {
          videoId: currentVideoId,
          title: currentPlaying.title || name,
          uploader: currentPlaying.uploaderName || uploader,
          thumbnailUrl: currentPlaying.thumbnail || `https://i.ytimg.com/vi/${currentVideoId}/hqdefault.jpg`,
          playlistId: playlistId,
          isPlaylistEmbed: false,
          currentTime: 0
        };
      });
      setIsMini(false);

      // 2. Lưu vào lịch sử xem
      saveWatchHistory({
        id: currentVideoId,
        title: currentPlaying.title || name,
        uploader: currentPlaying.uploaderName || uploader,
        uploaderAvatar: playlistData?.uploaderAvatar,
        thumbnail: currentPlaying.thumbnail || `https://i.ytimg.com/vi/${currentVideoId}/hqdefault.jpg`,
        duration: currentPlaying.duration,
        views: currentPlaying.views || 0
      });
    } else if (!isLoading && playlistId && videos.length === 0) {
      // Playlist bản quyền lãnh thổ VN (VD: Naruto Shippuden 541 tập trên POPS Anime)
      // -> Phát trực tiếp bằng YouTube Native Playlist Embed từ IP Việt Nam của người dùng!
      setActiveVideo((prev) => {
        if (prev?.playlistId === playlistId && prev?.isPlaylistEmbed) {
          return prev;
        }
        return {
          videoId: null,
          playlistId: playlistId,
          isPlaylistEmbed: true,
          title: name,
          uploader: uploader,
          currentTime: 0
        };
      });
      setIsMini(false);
    }
  }, [currentVideoId, currentPlaying, isLoading, videos.length, playlistId, name, uploader, playlistData, setActiveVideo, setIsMini]);

  const handleSelectVideo = (vidId) => {
    if (!vidId) return;
    setSelectedVideoId(vidId);
    setSearchParams({ v: vidId }, { replace: true });

    // Cuộn mượt lên player trên điện thoại
    if (typeof window !== "undefined" && window.innerWidth <= 1024) {
      const playerBox = document.getElementById("yt-playlist-player-wrapper");
      if (playerBox) {
        playerBox.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  const handlePrevVideo = () => {
    if (activeIndex > 0) {
      const prevVid = videos[activeIndex - 1];
      const prevId = prevVid.id || extractVideoId(prevVid.url);
      handleSelectVideo(prevId);
    }
  };

  const handleNextVideo = () => {
    if (activeIndex >= 0 && activeIndex < videos.length - 1) {
      const nextVid = videos[activeIndex + 1];
      const nextId = nextVid.id || extractVideoId(nextVid.url);
      handleSelectVideo(nextId);
    }
  };

  return (
    <div className="yt-page yt-theme-dark yt-playlist-page">
      <Helmet>
        <title>
          {displayPlayingTitle && displayPlayingTitle !== name
            ? `${displayPlayingTitle} | ${name} - TecedeYT`
            : `${name} - Danh sách phát TecedeYT`}
        </title>
        <meta
          name="description"
          content={`Xem trọn bộ danh sách phát ${name} của ${uploader} không quảng cáo trên TecedeYT.`}
        />
      </Helmet>

      <YouTubeHeader />

      <main className="yt-playlist-main">
        <div className="yt-playlist-container">
          {/* CỘT TRÁI: KHUNG PHÁT VIDEO CHÍNH VÀ THÔNG TIN PLAYLIST */}
          <div className="yt-playlist-player-col" id="yt-playlist-player-wrapper">
            <div id="yt-playlist-slot" className="yt-playlist-embed-box yt-watch-slot">
              {isMini && (
                <div className="yt-player-minimized-placeholder">
                  <div className="placeholder-content">
                    <FaClone className="placeholder-icon" />
                    <div className="placeholder-text">
                      <h4>Video đang phát ở góc màn hình</h4>
                      <p>Bấm vào biểu tượng phóng to ở khung thu nhỏ để xem lại tại đây</p>
                    </div>
                    <button
                      type="button"
                      className="btn-restore-player"
                      onClick={maximizePlayer}
                    >
                      <FaExpand className="me-1" /> Phóng to lên đây
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* THANH ĐIỀU KHIỂN CHUYỂN VIDEO PLAYLIST */}
            {videos.length > 1 && (
              <div className="yt-playlist-controls-bar">
                <button
                  type="button"
                  className="btn-pl-nav"
                  onClick={handlePrevVideo}
                  disabled={activeIndex <= 0}
                  title="Video trước"
                >
                  <FaStepBackward className="me-1" /> Video trước
                </button>

                <div className="pl-now-playing-info">
                  <span className="now-label">Đang phát:</span>
                  <span className="now-title" title={displayPlayingTitle}>
                    {displayPlayingTitle || `Video #${activeIndex + 1}`}
                  </span>
                </div>

                <button
                  type="button"
                  className="btn-pl-nav"
                  onClick={handleNextVideo}
                  disabled={activeIndex >= videos.length - 1}
                  title="Video tiếp theo"
                >
                  Tiếp theo <FaStepForward className="ms-1" />
                </button>
              </div>
            )}

            {/* THÔNG TIN CHI TIẾT DANH SÁCH PHÁT & VIDEO */}
            <div className="yt-playlist-info-card">
              <div className="playlist-title-row">
                <div>
                  <h1 className="playlist-title">{name}</h1>
                  {currentPlaying?.title && (
                    <h2 className="current-video-subtitle">
                      <FaPlay className="me-2 text-danger" />
                      {displayPlayingTitle}
                    </h2>
                  )}
                </div>

                <div className="playlist-action-btns">
                  {currentVideoId && (
                    <Link
                      to={`/tecede-yt/watch/${currentVideoId}`}
                      className="btn-open-watch"
                      title="Mở xem riêng tại trang xem video đầy đủ"
                    >
                      <FaExternalLinkAlt className="me-1" /> Xem trang video
                    </Link>
                  )}
                  {currentVideoId && (
                    <a
                      href={`https://www.youtube.com/watch?v=${currentVideoId}&list=${playlistId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-open-watch btn-open-yt"
                      title="Mở trực tiếp trên YouTube"
                    >
                      <FaExternalLinkAlt className="me-1" /> YouTube
                    </a>
                  )}
                </div>
              </div>

              <div className="playlist-meta-row">
                {channelUrl ? (
                  <Link to={channelUrl} className="playlist-author-link">
                    <FaUser className="me-1" />
                    <span>{uploader}</span>
                  </Link>
                ) : (
                  <span className="playlist-author-text">
                    <FaUser className="me-1" />
                    <span>{uploader}</span>
                  </span>
                )}

                {videosCount > 0 && (
                  <>
                    <span className="dot">•</span>
                    <span className="videos-count">
                      <FaListUl className="me-1" />
                      {videosCount} video
                    </span>
                  </>
                )}

                <button
                  type="button"
                  className="btn-share-pl"
                  onClick={handleSharePlaylist}
                  title="Chia sẻ danh sách phát"
                >
                  <FaShareAlt className="me-1" /> Chia sẻ
                </button>
              </div>

              {playlistData?.description && (
                <p className="playlist-desc">{playlistData.description}</p>
              )}
            </div>
          </div>

          {/* CỘT PHẢI: DANH SÁCH TẤT CẢ VIDEO ĐỂ NGƯỜI DÙNG CHỌN */}
          <div className="yt-playlist-items-col">
            {isLoading ? (
              <div className="yt-playlist-loading">
                <FaSpinner className="yt-spin-icon" />
                <p>Đang tải danh sách phát...</p>
              </div>
            ) : (
              <>
                <div className="playlist-sidebar-header">
                  <div className="title-and-badge">
                    <h3 className="list-title">Danh sách video</h3>
                    <span className="count-pill">
                      {activeIndex >= 0 ? `${activeIndex + 1}/` : ""}
                      {videos.length || videosCount}
                      {videosCount > videos.length ? ` (Tổng ${videosCount})` : ""} video
                    </span>
                  </div>

                  {/* Tìm kiếm nhanh trong danh sách phát nếu có nhiều video */}
                  {videos.length > 5 && (
                    <div className="playlist-filter-bar">
                      <FaSearch className="filter-icon" />
                      <input
                        type="text"
                        placeholder="Tìm video trong danh sách..."
                        value={filterKeyword}
                        onChange={(e) => setFilterKeyword(e.target.value)}
                        className="filter-input"
                      />
                      {filterKeyword && (
                        <button
                          type="button"
                          className="btn-clear-filter"
                          onClick={() => setFilterKeyword("")}
                          title="Xoá tìm kiếm"
                        >
                          <FaTimes />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {filteredVideos.length === 0 ? (
                  <div className="empty-playlist-msg yt-native-playlist-notice">
                    {filterKeyword ? (
                      "Không tìm thấy video phù hợp."
                    ) : (
                      <>
                        <div className="native-badge">
                          <FaPlay size={11} /> Đang phát trực tiếp từ YouTube Việt Nam
                        </div>
                        <p className="mt-2 mb-2">
                          Danh sách phát này có giới hạn bản quyền khu vực Việt Nam ({videosCount > 0 ? `${videosCount} tập` : "trọn bộ"}) nên máy chủ quốc tế không đọc được danh sách tập lẻ.
                        </p>
                        <p className="mb-3 text-warning" style={{ fontSize: "13px" }}>
                          👉 Bạn hãy nhấn biểu tượng <b>Danh sách tập (☰) ở góc trên bên phải khung video</b> để chọn bất kỳ tập nào!
                        </p>
                        <div className="d-flex flex-wrap gap-2 justify-content-center">
                          <button
                            type="button"
                            className="yt-ts-btn"
                            onClick={() =>
                              window.dispatchEvent(new CustomEvent("tecede-yt:switch-embed"))
                            }
                          >
                            Đổi nguồn phát
                          </button>
                          <a
                            href={`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="yt-ts-btn highlight"
                          >
                            <FaExternalLinkAlt size={11} /> Mở trên YouTube
                          </a>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="yt-playlist-videos-list">
                    {filteredVideos.map((vid, idx) => {
                      const vidId = vid.id || extractVideoId(vid.url);
                      const isActive = vidId === currentVideoId;
                      const originalIndex = vidId && videoIndexMap.has(vidId) ? videoIndexMap.get(vidId) : -1;
                      const displayIndex = originalIndex >= 0 ? originalIndex + 1 : idx + 1;

                      return (
                        <div
                          key={vidId || idx}
                          ref={isActive ? activeItemRef : null}
                          className={`yt-playlist-video-row ${isActive ? "active" : ""}`}
                          onClick={() => handleSelectVideo(vidId)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              handleSelectVideo(vidId);
                            }
                          }}
                        >
                          <span className="row-index">
                            {isActive ? <FaPlay className="playing-pulse-icon" /> : displayIndex}
                          </span>

                          <div className="row-thumb-box">
                            <img
                              src={cleanImageUrl(vid.thumbnail, vidId)}
                              alt={vid.title}
                              className="row-thumb"
                              loading="lazy"
                              onError={(e) => {
                                e.target.onerror = null;
                                if (vidId) {
                                  e.target.src = `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg`;
                                }
                              }}
                            />
                            {vid.duration ? (
                              <span className="row-duration">
                                {formatDuration(vid.duration)}
                              </span>
                            ) : null}
                          </div>

                          <div className="row-details">
                            <h4 className="row-title" title={localizedTitleMap[vidId] || vid.title}>
                              {localizedTitleMap[vidId] || vid.title}
                            </h4>
                            <span className="row-author">{vid.uploaderName || uploader}</span>
                            {isActive && (
                              <span className="active-badge">
                                <span className="pulse-dot"></span> Đang phát
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {(isLoadingMore || nextPageToken) && (
                      <div className="text-center py-3">
                        {isLoadingMore ? (
                          <span style={{ fontSize: "12.5px", color: "#a1a1aa" }}>
                            <FaSpinner className="yt-spin-icon me-2" />
                            Đang tải thêm các tập tiếp theo ({videos.length}
                            {videosCount > videos.length ? `/${videosCount}` : ""} video)...
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="yt-ts-btn highlight"
                            onClick={async () => {
                              if (!nextPageToken || isLoadingMore) return;
                              setIsLoadingMore(true);
                              const nextRes = await fetchNextPlaylistPage(playlistId, nextPageToken);
                              const incoming = Array.isArray(nextRes?.relatedStreams) ? nextRes.relatedStreams : [];
                              setPlaylistData((prev) => {
                                if (!prev) return prev;
                                const existing = Array.isArray(prev.relatedStreams) ? prev.relatedStreams : [];
                                const seen = new Set(existing.map((v) => v.id || extractVideoId(v.url)));
                                const fresh = incoming.filter((v) => {
                                  const id = v.id || extractVideoId(v.url);
                                  if (!id || seen.has(id)) return false;
                                  seen.add(id);
                                  return true;
                                });
                                const updated = {
                                  ...prev,
                                  relatedStreams: [...existing, ...fresh],
                                  nextpage: nextRes?.nextpage || null,
                                };
                                updatePlaylistCache(playlistId, updated);
                                return updated;
                              });
                              setNextPageToken(nextRes?.nextpage || null);
                              setIsLoadingMore(false);
                            }}
                          >
                            Tải thêm tập tiếp theo
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
