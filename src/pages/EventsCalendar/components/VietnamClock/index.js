import { useState, useEffect } from "react";
import { 
  convertSolar2Lunar, 
  getCanChiYear, 
  getSolarTerm 
} from "../../utils/lunarCalendar";
import { FaClock, FaCalendarDay, FaCompass, FaStar } from "react-icons/fa";
import "./style.scss";

const VIETNAM_DAYS = [
  "Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"
];

export default function VietnamClock({ activeTheme = "default" }) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Đảm bảo lấy chính xác theo giờ Việt Nam (Asia/Ho_Chi_Minh)
  const vnTimeString = time.toLocaleTimeString("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });

  const [hours, minutes, seconds] = vnTimeString.split(":");

  // Ngày Dương lịch
  const day = time.getDate();
  const month = time.getMonth() + 1;
  const year = time.getFullYear();
  const dayOfWeek = VIETNAM_DAYS[time.getDay()];

  // Ngày Âm lịch
  const [lunarDay, lunarMonth, lunarYear, isLeap] = convertSolar2Lunar(day, month, year);
  const { canChi: canChiYear, conGiap } = getCanChiYear(lunarYear);
  const solarTerm = getSolarTerm(day, month, year);

  const formattedDay = String(day).padStart(2, "0");
  const formattedMonth = String(month).padStart(2, "0");
  const formattedLunarDay = String(lunarDay).padStart(2, "0");
  const formattedLunarMonth = String(lunarMonth).padStart(2, "0");

  return (
    <div className={`vn-clock-wrapper vn-clock-wrapper--${activeTheme}`}>
      <div className="vn-clock-card">
        
        {/* TOP STATUS PILL */}
        <div className="vn-clock-top">
          <div className="vn-timezone-pill">
            <span className="live-dot" />
            <FaClock className="icon" />
            <span>Múi Giờ Việt Nam (ICT • GMT+7)</span>
          </div>
          <div className="vn-solar-term-pill" title="Tiết khí thiên văn">
            <FaCompass className="icon" />
            <span>Tiết khí: <strong>{solarTerm}</strong></span>
          </div>
        </div>

        {/* MAIN DIGITAL CLOCK DISPLAY */}
        <div className="vn-digital-clock">
          <div className="digit-box hours">
            <span className="digit-number">{hours}</span>
            <span className="digit-label">GIỜ</span>
          </div>

          <div className="colon-separator">:</div>

          <div className="digit-box minutes">
            <span className="digit-number">{minutes}</span>
            <span className="digit-label">PHÚT</span>
          </div>

          <div className="colon-separator">:</div>

          <div className="digit-box seconds">
            <span className="digit-number">{seconds}</span>
            <span className="digit-label">GIÂY</span>
          </div>
        </div>

        {/* NGÀY DƯƠNG & ÂM LỊCH GỘP GỌN */}
        <div className="vn-date-dual-grid">
          <div className="date-tile combined-tile">
            <div className="combined-date-row solar-row">
              <FaCalendarDay className="row-icon" />
              <span className="row-text">
                Hôm nay là ngày <strong>{formattedDay}/{formattedMonth}/{year}</strong>{" "}
                <span className="row-sub">({dayOfWeek})</span>
              </span>
            </div>

            <div className="combined-date-divider" />

            <div className="combined-date-row lunar-row">
              <FaStar className="row-icon" />
              <span className="row-text">
                Âm lịch: <strong>{formattedLunarDay}/{formattedLunarMonth}{isLeap ? " (Nhuận)" : ""}</strong>{" "}
                <span className="row-sub">• Năm {canChiYear} ({conGiap})</span>
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
