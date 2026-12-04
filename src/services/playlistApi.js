// src/services/playlistApi.js
import { isYouTubeSong, getNormalizedSongId, DEFAULT_COVER } from "./youtubeMusicService";

const API_BASE =
  process.env.REACT_APP_API_URL ||
  "https://my-worker-backend.pqtmv2.workers.dev";

const PLAYLIST_ENDPOINT = `${API_BASE}/api/playlists`;

async function handlePlaylistResponse(res) {
  if (res.status === 401) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tecede:auth-expired"));
    }
    return {
      success: false,
      unauthorized: true,
      message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!",
    };
  }

  try {
    const data = await res.json();
    if (!res.ok && data && typeof data.success === "undefined") {
      return { success: false, ...data };
    }
    return data;
  } catch {
    return {
      success: false,
      message: `Lỗi máy chủ (HTTP ${res.status})`,
    };
  }
}

/**
 * 1. Tạo playlist mới
 * POST /api/playlists
 */
export const createPlaylist = async (
  token,
  { name, description = "", thumbnail = null }
) => {
  const payload = {
    name: name.trim(),
    description: (description || "").trim(),
  };
  if (thumbnail && typeof thumbnail === "string" && thumbnail.trim()) {
    payload.thumbnail = thumbnail.trim();
  }

  const res = await fetch(PLAYLIST_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  return handlePlaylistResponse(res);
};

/**
 * 2. Lấy danh sách playlist của user
 * GET /api/playlists
 */
export const getMyPlaylists = async (token) => {
  const res = await fetch(PLAYLIST_ENDPOINT, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  return handlePlaylistResponse(res);
};

/**
 * 3. Lấy chi tiết playlist & all bài hát trong playlist
 * GET /api/playlists/:id
 */
export const getPlaylistDetail = async (token, playlistId) => {
  const res = await fetch(`${PLAYLIST_ENDPOINT}/${encodeURIComponent(playlistId)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  return handlePlaylistResponse(res);
};

/**
 * 4. Thêm bài hát (Server MP3 hoặc YouTube) vào playlist
 * POST /api/playlists/:id/songs
 */
export const addSongToPlaylist = async (token, playlistId, song) => {
  const normalizedId = getNormalizedSongId(song);
  const isYt = isYouTubeSong(song);

  const bodyData = {
    song_id: normalizedId,
    title: song.title || "Bài hát không tên",
    artist: song.artist || (isYt ? "YouTube Music" : "Nhiều nghệ sĩ"),
    image:
      song.image ||
      (isYt && normalizedId
        ? `https://i.ytimg.com/vi/${normalizedId}/hqdefault.jpg`
        : DEFAULT_COVER),
    file: isYt ? "" : song.file || "",
    category: isYt ? "youtube" : song.category || song.dbType || "nhactre",
    duration: typeof song.duration === "number" ? song.duration : 0,
  };

  const res = await fetch(
    `${PLAYLIST_ENDPOINT}/${encodeURIComponent(playlistId)}/songs`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyData),
    }
  );
  return handlePlaylistResponse(res);
};

/**
 * 5. Xóa 1 bài hát khỏi playlist
 * DELETE /api/playlists/:id/songs/:song_id
 */
export const removeSongFromPlaylist = async (token, playlistId, songId) => {
  const res = await fetch(
    `${PLAYLIST_ENDPOINT}/${encodeURIComponent(playlistId)}/songs/${encodeURIComponent(
      songId
    )}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    }
  );
  return handlePlaylistResponse(res);
};

/**
 * 6. Xóa toàn bộ playlist
 * DELETE /api/playlists/:id
 */
export const deletePlaylist = async (token, playlistId) => {
  const res = await fetch(`${PLAYLIST_ENDPOINT}/${encodeURIComponent(playlistId)}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });
  return handlePlaylistResponse(res);
};
