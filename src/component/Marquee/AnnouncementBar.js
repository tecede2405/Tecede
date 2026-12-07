import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  FaHeart,
  FaFeatherAlt,
  FaChevronRight,
  FaClock,
} from "react-icons/fa";
import {
  fetchFarewellMessages,
  getCachedFarewellMessages,
  getInitialChar,
  FAREWELL_UPDATED_EVENT,
} from "../../services/farewellApi";
import "./AnnouncementBar.scss";

function MarqueeAvatar({ avatar, name }) {
  const [failed, setFailed] = useState(false);

  if (avatar && !failed) {
    return (
      <span className="announcementItem__avatar-ring announcementItem__avatar-ring--img">
        <img
          src={avatar}
          alt={name}
          loading="lazy"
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
}

export default function AnnouncementBar() {
  const cached = getCachedFarewellMessages();
  const [items, setItems] = useState(cached.items);
  const [total, setTotal] = useState(cached.total);
  const [loading, setLoading] = useState(cached.fetchedAt === 0);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetchFarewellMessages();
        if (!cancelled) {
          setItems(res.items);
          setTotal(res.total);
        }
      } catch {
        // Giữ nguyên dữ liệu hiện có nếu lỗi mạng
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    const handleUpdated = () => {
      const latest = getCachedFarewellMessages();
      setItems(latest.items);
      setTotal(latest.total);
      setLoading(false);
    };

    window.addEventListener(FAREWELL_UPDATED_EVENT, handleUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(FAREWELL_UPDATED_EVENT, handleUpdated);
    };
  }, []);

  // Nhân bản mảng (số chẵn) để vòng lặp translateX(-50%) chạy vô tận mượt mà
  const loopList = useMemo(() => {
    if (items.length === 0) return [];
    let copies = 2;
    if (items.length === 1) copies = 6;
    else if (items.length <= 3) copies = 4;

    const result = [];
    for (let i = 0; i < copies; i += 1) {
      result.push(...items);
    }
    return result;
  }, [items]);

  const trackDuration = useMemo(() => {
    if (loopList.length === 0) return 30;
    return Math.min(180, Math.max(26, Math.round(loopList.length * 5.2)));
  }, [loopList.length]);

  const emptyLoopList = useMemo(() => Array.from({ length: 12 }), []);

  return (
    <div className="announcementBar announcementBar--gold">
      <div className="announcementBar__badge">
        <FaFeatherAlt className="announcementBar__badge-icon" />
        <span className="badge-text-full">
          Lời nhắn tạm biệt{total > 0 ? ` (${total})` : ""}
        </span>
        <span className="badge-text-short">
          Lời nhắn{total > 0 ? ` (${total})` : ""}
        </span>
      </div>

      <div className="announcementBar__viewport">
        {items.length === 0 ? (
          <div className="announcementTrack" style={{ animationDuration: "32s" }}>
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
                  {loading
                    ? "Đang tải lời nhắn tạm biệt từ cộng đồng..."
                    : "Chưa có lời nhắn nào — Hãy để lại lưu bút tạm biệt Admin nhé!"}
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
            {loopList.map((item, index) => {
              const authorName = item.display_name || "Thành viên";
              const singleLineMsg = String(item.message || "")
                .replace(/\s+/g, " ")
                .trim();

              return (
                <Link
                  to="/loi-nhan"
                  className="announcementItem"
                  key={`${item.id || authorName}-${index}`}
                >
                  <MarqueeAvatar avatar={item.avatar} name={authorName} />
                  <span className="announcementItem__name">{authorName}</span>
                  {item.known_since && (
                    <span className="announcementItem__since">
                      <FaClock className="announcementItem__since-icon" />
                      {item.known_since}
                    </span>
                  )}
                  {singleLineMsg && (
                    <span className="announcementItem__msg" title={item.message}>
                      "{singleLineMsg}"
                    </span>
                  )}
                  <span className="announcementItem__dot">•</span>
                </Link>
              );
            })}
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
