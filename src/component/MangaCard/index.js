import { useNavigate } from "react-router-dom";
import { FaBookOpen, FaFeatherAlt, FaStar, FaEye, FaImage } from "react-icons/fa";
import { getCoverUrl } from "../../utils/truyenApi";
import "./style.scss";

export default function ComicCard({ comic, rank = null }) {
  const navigate = useNavigate();
  if (!comic) return null;

  const title = comic.title || comic.name || "Không có tiêu đề";
  const coverUrl = getCoverUrl(comic.cover || comic.thumb_url);
  const hasImageChapters = Array.isArray(comic.chapters) && comic.chapters.some((c) => c.mediaType === "image");
  const isNovel = !hasImageChapters && (comic.type === "novel" || comic.sync?.contentType === "novel");
  const latestChap = Array.isArray(comic.chapters) && comic.chapters.length > 0 ? comic.chapters[0] : null;
  const chapterText =
    latestChap?.numberText ||
    (latestChap?.num !== undefined
      ? `Ch. ${latestChap.num}`
      : comic.chaptersLatest?.[0]?.chapter_name
      ? `Ch. ${comic.chaptersLatest[0].chapter_name}`
      : null);
  const status = comic.status || "";
  const isFull = status.toLowerCase().includes("hoàn");

  const formatViews = (num) => {
    if (!num) return "";
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}k`;
    return String(num);
  };

  return (
    <div
      className={`manga-card ${rank ? "manga-card--ranked" : ""}`}
      onClick={() => navigate(`/truyen/chi-tiet/${comic.slug}`)}
      title={title}
    >
      <div className="manga-card__thumb">
        <img
          src={coverUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          draggable="false"
          onError={(e) => {
            e.target.onerror = null;
            e.target.src =
              "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=500&auto=format&fit=crop&q=60";
          }}
        />
        <div className="manga-card__vignette" />
        <div className="manga-card__overlay">
          <span className="read-pill">
            <FaBookOpen className="read-icon" />
            <span>Đọc</span>
          </span>
        </div>

        {/* Huy hiệu xếp hạng Top Thịnh Hành */}
        {rank ? (
          <span
            className={`manga-rank-badge ${
              rank === 1 ? "rank-1" : rank === 2 ? "rank-2" : rank === 3 ? "rank-3" : ""
            }`}
          >
            #{rank}
          </span>
        ) : (
          /* Badge Phân Loại: Truyện Chữ vs Truyện Tranh */
          <span className={`manga-badge manga-badge--type ${isNovel ? "novel" : "manga"}`}>
            {isNovel ? (
              <>
                <FaFeatherAlt /> Chữ
              </>
            ) : (
              <>
                <FaImage /> Tranh
              </>
            )}
          </span>
        )}

        {/* Badge Hoàn thành */}
        {isFull && <span className="manga-badge manga-badge--status">Full</span>}

        {/* Rating nếu có */}
        {comic.rating > 0 && (
          <span className="manga-badge manga-badge--rating">
            <FaStar /> {Number(comic.rating).toFixed(1)}
          </span>
        )}

        {/* Chương mới nhất ghim đáy ảnh gọn gàng */}
        {chapterText && (
          <span className="manga-thumb-chapter text-truncate">{chapterText}</span>
        )}
      </div>

      <div className="manga-card__info">
        <h4 className="manga-title">{title}</h4>
        <div className="manga-meta">
          <span className="manga-meta-type">
            {isNovel ? "Truyện chữ" : "Truyện tranh"}
          </span>
          {comic.views > 0 && (
            <span className="manga-views" title={`${comic.views.toLocaleString()} lượt xem`}>
              <FaEye />
              {formatViews(comic.views)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
