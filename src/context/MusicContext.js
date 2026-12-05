import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import useMusicPlayer from "../hooks/useMusicPlayer";
import {
  getNormalizedSongId,
  isYouTubeSong,
  preloadYouTubeAudioStream,
  DEFAULT_COVER,
} from "../services/youtubeMusicService";

const SESSION_QUEUE_KEY = "tecede_music_session_queue";

function loadSessionQueue() {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(SESSION_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSessionQueue(list) {
  if (typeof window === "undefined") return;
  try {
    if (!Array.isArray(list) || list.length === 0) {
      sessionStorage.removeItem(SESSION_QUEUE_KEY);
    } else {
      sessionStorage.setItem(SESSION_QUEUE_KEY, JSON.stringify(list));
    }
  } catch {}
}

const MusicContext = createContext(null);

export const MusicProvider = ({ children }) => {
  const music = useMusicPlayer([]);
  const [currentCategory, setCurrentCategory] = useState(null);
  const [isMiniPlayerVisible, setIsMiniPlayerVisible] = useState(true);
  const [sessionQueue, setSessionQueue] = useState(loadSessionQueue);
  const sessionQueueRef = useRef(sessionQueue);
  const wakeLockRef = useRef(null);

  useEffect(() => {
    sessionQueueRef.current = sessionQueue;
  }, [sessionQueue]);

  // Preload 2 bài YouTube đầu nếu có sẵn Hàng đợi theo phiên khôi phục từ sessionStorage
  useEffect(() => {
    const initial = sessionQueueRef.current || [];
    const ytItems = initial.filter((item) => isYouTubeSong(item));
    if (ytItems.length === 0) return;
    const t1 = setTimeout(() => {
      const id1 = getNormalizedSongId(ytItems[0]);
      if (id1) preloadYouTubeAudioStream(id1);
    }, 600);
    const t2 = ytItems[1]
      ? setTimeout(() => {
          const id2 = getNormalizedSongId(ytItems[1]);
          if (id2) preloadYouTubeAudioStream(id2);
        }, 1600)
      : null;
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, []);

  // Khi có bài hát mới được phát, tự động mở lại mini player nếu trước đó bị ẩn
  useEffect(() => {
    if (music.currentIndex !== null) {
      setIsMiniPlayerVisible(true);
    }
  }, [music.currentIndex]);

  // Phát danh sách phát theo phiên từ vị trí index
  const playSessionQueue = useCallback(
    (index = 0, customQueue = null) => {
      const list = Array.isArray(customQueue) ? customQueue : sessionQueueRef.current;
      if (!list || list.length === 0) return;
      const safeIdx = Math.min(Math.max(0, index), list.length - 1);
      const target = list[safeIdx];
      setCurrentCategory({
        slug: "playlist",
        isSessionQueue: true,
        title: "Danh sách phát theo phiên",
        img: target?.image || DEFAULT_COVER,
      });
      music.handlePlay(safeIdx, list);
    },
    [music]
  );

  /**
   * Thêm bài hát vào Danh sách phát theo phiên (lưu sessionStorage giống YouTube Queue):
   * - Nếu chưa có bài nào trong phiên:
   *   + Đang chưa phát bài nào -> Thêm làm bài đầu tiên, tạo danh sách phiên và phát luôn!
   *   + Đang phát 1 bài khác -> Tự đưa bài đang phát lên đầu + bài mới xếp kế tiếp (không làm ngắt bài đang nghe).
   * - Nếu đã có danh sách phiên -> Thêm nối tiếp vào cuối hàng đợi và đồng bộ trực tiếp vào trình phát nếu đang nghe theo phiên.
   */
  const addToSessionQueue = useCallback(
    (song) => {
      if (!song) return { success: false, alreadyIn: false, created: false };
      const targetId = getNormalizedSongId(song);
      if (!targetId) return { success: false, alreadyIn: false, created: false };

      const normalizedSong = {
        ...song,
        id: song.id || targetId,
        image: song.image || DEFAULT_COVER,
      };

      const prevQueue = sessionQueueRef.current || [];
      const exists = prevQueue.some((item) => getNormalizedSongId(item) === targetId);
      if (exists) {
        return { success: true, alreadyIn: true, created: false, queue: prevQueue };
      }

      const activeSong = music.currentSong;
      const activeSongId = activeSong ? getNormalizedSongId(activeSong) : null;

      // Trường hợp 1: Chưa có bài nào trong danh sách phát theo phiên
      if (prevQueue.length === 0) {
        if (activeSong && activeSongId && activeSongId !== targetId) {
          const nextQueue = [
            { ...activeSong, id: activeSong.id || activeSongId, image: activeSong.image || DEFAULT_COVER },
            normalizedSong,
          ];
          setSessionQueue(nextQueue);
          sessionQueueRef.current = nextQueue;
          persistSessionQueue(nextQueue);

          // Đồng bộ vào player hiện tại mà không làm gián đoạn bài đang phát (index 0)
          music.syncPlaylistKeepCurrent(nextQueue, 0);
          setCurrentCategory({
            slug: "playlist",
            isSessionQueue: true,
            title: "Danh sách phát theo phiên",
            img: activeSong.image || DEFAULT_COVER,
          });
          return { success: true, alreadyIn: false, created: true, startedPlayback: false, queue: nextQueue };
        }

        // Chưa có bài nào đang phát (hoặc trùng đúng bài đang phát) -> tạo danh sách phiên với bài đầu tiên & phát ngay
        const nextQueue = [normalizedSong];
        setSessionQueue(nextQueue);
        sessionQueueRef.current = nextQueue;
        persistSessionQueue(nextQueue);

        if (!activeSong) {
          setCurrentCategory({
            slug: "playlist",
            isSessionQueue: true,
            title: "Danh sách phát theo phiên",
            img: normalizedSong.image || DEFAULT_COVER,
          });
          music.handlePlay(0, nextQueue);
          return { success: true, alreadyIn: false, created: true, startedPlayback: true, queue: nextQueue };
        }

        music.syncPlaylistKeepCurrent(nextQueue, 0);
        setCurrentCategory({
          slug: "playlist",
          isSessionQueue: true,
          title: "Danh sách phát theo phiên",
          img: normalizedSong.image || DEFAULT_COVER,
        });
        return { success: true, alreadyIn: false, created: true, startedPlayback: false, queue: nextQueue };
      }

      // Trường hợp 2: Đã có danh sách phát theo phiên -> thêm tiếp vào hàng đợi
      const nextQueue = [...prevQueue, normalizedSong];
      setSessionQueue(nextQueue);
      sessionQueueRef.current = nextQueue;
      persistSessionQueue(nextQueue);

      // Nếu đang phát nhạc từ danh sách phiên -> đồng bộ ngay bài mới vào player mà giữ nguyên bài đang phát
      if (currentCategory?.isSessionQueue && activeSongId) {
        const curIdx = nextQueue.findIndex((item) => getNormalizedSongId(item) === activeSongId);
        if (curIdx >= 0) {
          music.syncPlaylistKeepCurrent(nextQueue, curIdx);
        }
      }

      return { success: true, alreadyIn: false, created: false, startedPlayback: false, queue: nextQueue };
    },
    [music, currentCategory]
  );

  const removeFromSessionQueue = useCallback(
    (songId) => {
      if (!songId) return;
      const prevQueue = sessionQueueRef.current || [];
      const nextQueue = prevQueue.filter((item) => getNormalizedSongId(item) !== songId);
      setSessionQueue(nextQueue);
      sessionQueueRef.current = nextQueue;
      persistSessionQueue(nextQueue);

      if (currentCategory?.isSessionQueue) {
        const activeSongId = music.currentSong ? getNormalizedSongId(music.currentSong) : null;
        if (nextQueue.length === 0) {
          return;
        }
        const newIdx = activeSongId
          ? nextQueue.findIndex((item) => getNormalizedSongId(item) === activeSongId)
          : -1;
        if (newIdx >= 0) {
          music.syncPlaylistKeepCurrent(nextQueue, newIdx);
        } else {
          music.syncPlaylistKeepCurrent(nextQueue, Math.min(music.currentIndex || 0, nextQueue.length - 1));
        }
      }
    },
    [music, currentCategory]
  );

  const clearSessionQueue = useCallback(() => {
    setSessionQueue([]);
    sessionQueueRef.current = [];
    persistSessionQueue([]);
  }, []);

  // CƠ CHẾ WAKE LOCK TOÀN CỤC: Giữ màn hình luôn sáng khi nhạc đang phát
  useEffect(() => {
    let isMounted = true;

    const requestWakeLock = async () => {
      if (!("wakeLock" in navigator)) {
        return;
      }
      if (document.visibilityState !== "visible") {
        return;
      }

      try {
        if (!wakeLockRef.current) {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
          wakeLockRef.current.addEventListener("release", () => {
            wakeLockRef.current = null;
          });
        }
      } catch (err) {
        console.warn("⚠️ [WakeLock] Lỗi khi xin Wake Lock:", err);
      }
    };

    const releaseWakeLock = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        } catch (err) {
          console.warn("⚠️ [WakeLock] Lỗi giải phóng:", err);
        }
      }
    };

    if (music.isPlaying) {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }

    const handleVisibilityChange = async () => {
      if (document.visibilityState === "visible" && music.isPlaying && isMounted) {
        await requestWakeLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isMounted = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [music.isPlaying]);

  const closeMiniPlayer = () => {
    setIsMiniPlayerVisible(false);
  };

  return (
    <MusicContext.Provider
      value={{
        ...music,
        currentCategory,
        setCurrentCategory,
        isMiniPlayerVisible,
        setIsMiniPlayerVisible,
        closeMiniPlayer,
        sessionQueue,
        addToSessionQueue,
        removeFromSessionQueue,
        clearSessionQueue,
        playSessionQueue,
      }}
    >
      {children}
    </MusicContext.Provider>
  );
};

export const useMusic = () => {
  const context = useContext(MusicContext);
  if (!context) {
    throw new Error("useMusic must be used within a MusicProvider");
  }
  return context;
};
