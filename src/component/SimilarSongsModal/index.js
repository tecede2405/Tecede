// src/component/SimilarSongsModal/index.js
import React, { useEffect, useState } from "react";
import { FaTimes, FaPlay, FaPlus, FaMagic, FaYoutube } from "react-icons/fa";
import {
  fetchSimilarSongs,
  DEFAULT_COVER,
  getNormalizedSongId,
} from "../../services/youtubeMusicService";
import "./style.scss";

const formatDuration = (sec) => {
  const s = Number(sec) || 0;
  if (s <= 0) return "";
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r < 10 ? "0" : ""}${r}`;
};

export default function SimilarSongsModal({
  isOpen,
  onClose,
  seedSong,
  onPlaySong,
  onAddToPlaylist,
}) {
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !seedSong) {
      setTracks([]);
      return;
    }
    let mounted = true;
    setLoading(true);
    fetchSimilarSongs(seedSong)
      .then((list) => {
        if (mounted) {
          setTracks(Array.isArray(list) ? list : []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setTracks([]);
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [isOpen, seedSong]);

  if (!isOpen || !seedSong) return null;

  return (
    <div className="tc-sim-backdrop" onClick={onClose}>
      <div className="tc-sim-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="tc-sim-header">
          <div className="tc-sim-header-left">
            <FaMagic className="tc-sim-icon" />
            <div>
              <h5 className="tc-sim-title">Bài hát tương tự</h5>
              <p className="tc-sim-sub">
                Gợi ý dựa trên: <strong>{seedSong.title}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            className="tc-sim-close"
            onClick={onClose}
            aria-label="Đóng"
          >
            <FaTimes />
          </button>
        </div>

        <div className="tc-sim-body">
          {loading ? (
            <div className="tc-sim-skeleton-list">
              {Array.from({ length: 6 }).map((_, i) => (
                <div className="tc-sim-skeleton-row" key={i}>
                  <div className="tc-skel-thumb" />
                  <div className="tc-skel-lines">
                    <div className="tc-skel-line w-75" />
                    <div className="tc-skel-line w-45" />
                  </div>
                </div>
              ))}
            </div>
          ) : tracks.length === 0 ? (
            <div className="tc-sim-empty">
              Chưa tìm thấy bài hát tương tự cho ca khúc này.
            </div>
          ) : (
            <div className="tc-sim-list">
              {tracks.map((track, idx) => (
                <div
                  key={getNormalizedSongId(track) || idx}
                  className="tc-sim-item"
                  onClick={() => {
                    onPlaySong && onPlaySong(idx, tracks);
                    onClose();
                  }}
                >
                  <div className="tc-sim-thumb-wrap">
                    <img
                      src={track.image || DEFAULT_COVER}
                      alt={track.title}
                      loading="lazy"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = DEFAULT_COVER;
                      }}
                    />
                    <span className="tc-sim-play-badge">
                      <FaPlay size={10} />
                    </span>
                  </div>

                  <div className="tc-sim-info">
                    <div className="tc-sim-track-title" title={track.title}>
                      {track.title}
                    </div>
                    <div className="tc-sim-track-meta">
                      <span className="tc-sim-yt-pill">
                        <FaYoutube size={10} /> YT
                      </span>
                      <span className="tc-sim-artist">{track.artist}</span>
                      {track.duration > 0 && (
                        <span className="tc-sim-dur">
                          • {formatDuration(track.duration)}
                        </span>
                      )}
                    </div>
                  </div>

                  {onAddToPlaylist && (
                    <button
                      type="button"
                      className="tc-sim-add-btn"
                      title="Thêm vào danh sách phát"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddToPlaylist(track, e);
                      }}
                    >
                      <FaPlus size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
