import React, { memo, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  FaHeart,
  FaFeatherAlt,
  FaChevronRight,
  FaClock,
} from "react-icons/fa";
import { useFarewell } from "../../context/FarewellContext";
import { getInitialChar } from "../../services/farewellApi";
import "./AnnouncementBar.scss";

// Giới hạn số lời nhắn mới nhất chạy trên thanh marquee để tránh layer GPU quá dài gây lag
// (Badge vẫn hiển thị tổng số thực tế, bấm "Xem tất cả" để xem toàn bộ)
const MAX_MARQUEE_ITEMS = 15;

const MarqueeAvatar = memo(function MarqueeAvatar({ avatar, name }) {
  const [failed, setFailed] = useState(false);

  if (avatar && !failed) {
    return (
      <span className="announcementItem__avatar-ring announcementItem__avatar-ring--img">
        <img
          src={avatar}
          alt={name}
          width="20"
          height="20"
          decoding="async"
          onError={() => setFailed(true)}
        />
      </span>
    );
  }

  return (
    <span className="announcementItem__avatar-ring">
      <span className="announcementItem__avatar-initial">
        {getInitialChar(name)}
      </span>
    </span>
  );
});

function AnnouncementBar() {
  const { items, total, loading, hasLoaded } = useFarewell();
  const isInitialLoading = loading && !hasLoaded;

  const recentItems = useMemo(() => {
    if (!Array.isArray(items) || items.length === 0) return [];
    return items.slice(0, MAX_MARQUEE_ITEMS).map((item) => ({
      id: item.id,
      avatar: item.avatar,
      authorName: item.display_name || "Thành viên",
      knownSince: item.known_since || "",
      rawMessage: item.message || "",
      singleLineMsg: String(item.message || "")
        .replace(/\s+/g, " ")
        .trim(),
    }));
  }, [items]);

  // Nhân bản mảng (số chẵn) để vòng lặp translate3d(-50%, 0, 0) chạy vô tận mượt mà
  const loopList = useMemo(() => {
    if (recentItems.length === 0) return [];
    let copies = 2;
    if (recentItems.length === 1) copies = 6;
    else if (recentItems.length <= 3) copies = 4;

    const result = [];
    for (let i = 0; i < copies; i += 1) {
      result.push(...recentItems);
    }
    return result;
  }, [recentItems]);

  const trackDuration = useMemo(() => {
    if (loopList.length === 0) return 30;
    return Math.max(28, Math.round(loopList.length * 4.2));
  }, [loopList.length]);

  const emptyLoopList = useMemo(() => Array.from({ length: 8 }), []);

  return (
    <div className="announcementBar announcementBar--gold">
      <div className="announcementBar__badge">
        <FaFeatherAlt className="announcementBar__badge-icon" />
        <span className="badge-text-full">
          Lời nhắn{total > 0 ? ` (${total})` : ""}
        </span>
        <span className="badge-text-short">
          Lời nhắn{total > 0 ? ` (${total})` : ""}
        </span>
      </div>

      <div className="announcementBar__viewport">
        {recentItems.length === 0 ? (
          <div className="announcementTrack" style={{ animationDuration: "30s" }}>
            {emptyLoopList.map((_, index) => (
              <Link
                to="/loi-nhan"
                className="announcementItem announcementItem--empty"
                key={`empty-${index}`}
              >
                <span className="announcementItem__avatar-ring">
                  <FaHeart className="announcementItem__heart" />
                </span>
                <span className="announcementItem__name">
                  {isInitialLoading
                    ? "Đang tải lời nhắn từ cộng đồng..."
                    : "Chưa có lời nhắn nào — Hãy để lại lời nhắn gửi Admin nhé!"}
                </span>
                <span className="announcementItem__dot">•</span>
              </Link>
            ))}
          </div>
        ) : (
          <div
            className="announcementTrack"
            style={{ animationDuration: `${trackDuration}s` }}
          >
            {loopList.map((item, index) => (
              <Link
                to="/loi-nhan"
                className="announcementItem"
                key={`${item.id || item.authorName}-${index}`}
              >
                <MarqueeAvatar avatar={item.avatar} name={item.authorName} />
                <span className="announcementItem__name">{item.authorName}</span>
                {item.knownSince && (
                  <span className="announcementItem__since">
                    <FaClock className="announcementItem__since-icon" />
                    {item.knownSince}
                  </span>
                )}
                {item.singleLineMsg && (
                  <span className="announcementItem__msg" title={item.rawMessage}>
                    "{item.singleLineMsg}"
                  </span>
                )}
                <span className="announcementItem__dot">•</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Link to="/loi-nhan" className="announcementBar__action">
        <span>Xem tất cả</span>
        <FaChevronRight />
      </Link>
    </div>
  );
}

export default memo(AnnouncementBar);
