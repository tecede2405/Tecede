import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import {
  FaTv,
  FaAndroid,
  FaWindows,
  FaDownload,
  FaArrowRight,
  FaShieldAlt,
  FaBolt,
  FaSyncAlt,
  FaCloudDownloadAlt,
} from "react-icons/fa";
import Swal from "sweetalert2";
import "./style.scss";

// Cấu hình đường dẫn tải ứng dụng
const APP_DOWNLOAD_LINKS = {
  tvRoute: "/tai-app-tv",
  androidMusicUrl:
    "https://github.com/tecede2405/tecede2405/releases/download/v2.0.0/TecedeMusic-V1.1.apk",
  windowsMusicUrl:
    "https://github.com/tecede2405/tecede2405/releases/download/v2.0.0/TecedeMusic-1.0.3-Setup.exe",
};

const APP_ITEMS = [
  {
    id: "tv",
    name: "App Tivi (TecedeTV)",
    category: "Xem phim • Màn hình lớn",
    platform: "Android TV / Google TV / TV Box",
    format: "APK • Mã Downloader • ~25 MB",
    size: "~25 MB",
    accent: "tv",
    icon: <FaTv />,
    buttonLabel: "Tải App TV",
    to: APP_DOWNLOAD_LINKS.tvRoute,
  },
  {
    id: "android-music",
    name: "App Nghe Nhạc Android",
    category: "Nghe nhạc • Di động",
    platform: "Hệ điều hành Android",
    format: "File APK • v1.1 • ~79 MB",
    size: "~79 MB",
    fileName: "TecedeMusic-V1.1.apk",
    accent: "android",
    icon: <FaAndroid />,
    buttonLabel: "Tải cho Android",
    downloadUrl: APP_DOWNLOAD_LINKS.androidMusicUrl,
  },
  {
    id: "windows-music",
    name: "App Nghe Nhạc Windows",
    category: "Nghe nhạc • Máy tính",
    platform: "Windows 10 / 11 (PC & Laptop)",
    format: "File cài đặt (.exe) • v1.0.3 • ~100 MB",
    size: "~100 MB",
    fileName: "TecedeMusic-1.0.3-Setup.exe",
    accent: "windows",
    icon: <FaWindows />,
    buttonLabel: "Tải cho Windows",
    downloadUrl: APP_DOWNLOAD_LINKS.windowsMusicUrl,
  },
];

function DownloadApp() {
  const handleExternalDownload = (app) => {
    if (!app.downloadUrl || !app.downloadUrl.trim()) {
      Swal.fire({
        title: "Link tải đang được cập nhật",
        html: `<p style="margin:0;color:#cbd5e1;font-size:14px;line-height:1.6;">Liên kết tải xuống cho <strong style="color:#fff;">${app.name}</strong> sẽ sớm được bổ sung. Vui lòng quay lại sau nhé!</p>`,
        icon: "info",
        confirmButtonText: "Đã hiểu",
        confirmButtonColor: "#6366f1",
        background: "#131722",
        color: "#fff",
        customClass: {
          popup: "swal-dark",
          title: "swal-title",
          htmlContainer: "swal-text",
          confirmButton: "swal-confirm",
        },
      });
      return;
    }

    Swal.fire({
      title: `Tải ${app.name}`,
      html: `
        <div style="font-size: 14px; color: #cbd5e1; line-height: 1.65;">
          <p style="margin: 0 0 10px;">Ứng dụng này đồng bộ tài khoản với web, bạn có muốn tải không?</p>
          ${
            app.fileName
              ? `<div style="display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:8px;background:rgba(59,130,246,0.12);border:1px solid rgba(96,165,250,0.28);font-size:12.5px;color:#93c5fd;font-family:monospace;"><span>${app.fileName}</span>${
                  app.size
                    ? `<span style="color:#64748b;">•</span><span style="color:#ffffff;font-family:inherit;font-weight:600;">${app.size}</span>`
                    : ""
                }</div>`
              : ""
          }
        </div>
      `,
      icon: "question",
      iconColor: "#60a5fa",
      showCancelButton: true,
      confirmButtonText: "Tải ngay",
      cancelButtonText: "Hủy",
      confirmButtonColor: "#2563eb",
      cancelButtonColor: "#1e293b",
      background: "#0f172a",
      color: "#f8fafc",
      customClass: {
        popup: "swal-dark",
        title: "swal-title",
        htmlContainer: "swal-text",
        confirmButton: "swal-confirm",
      },
    }).then((result) => {
      if (result.isConfirmed) {
        window.open(app.downloadUrl, "_blank", "noopener,noreferrer");
      }
    });
  };

  return (
    <div className="download-apps-page">
      <Helmet>
        <title>Kho Ứng Dụng Tecede - Ứng dụng TV, Nghe nhạc Android &amp; Windows</title>
        <meta
          name="description"
          content="Kho ứng dụng Tecede chính thức: App xem phim cho Android TV (TecedeTV), App nghe nhạc cho Android và App nghe nhạc cho PC/Laptop Windows."
        />
      </Helmet>

      {/* Ambient glows */}
      <div className="download-apps__glow download-apps__glow--top" />
      <div className="download-apps__glow download-apps__glow--bottom" />

      <div className="download-apps__container">
        {/* Hero */}
        <header className="download-apps-hero">
          <div className="download-apps-hero__pill">
            <span className="pill-dot" />
            <FaCloudDownloadAlt className="pill-icon" />
            <span>Trung tâm tải ứng dụng</span>
          </div>

          <h1 className="download-apps-hero__title">
            Kho Ứng Dụng <span className="title-accent">Tecede</span>
          </h1>

          <p className="download-apps-hero__note">
            <strong>Ghi chú:</strong> Sau khi tải{" "}
            <span className="note-highlight">app nghe nhạc</span>, bạn có thể đăng nhập
            bằng tài khoản đã tạo trên web để đồng bộ mà không cần phải tạo lại tài khoản mới.{" "}
            <span className="note-highlight">App nghe nhạc</span> có thể phát nền với chất
            lượng cực hay, hãy tải và khám phá ngay nhé.
          </p>
        </header>

        {/* Bảng 3 hàng chứa 3 app */}
        <section className="apps-table-section" aria-label="Danh sách ứng dụng Tecede">
          <div className="apps-table-card">
            <table className="apps-download-table">
              <thead>
                <tr>
                  <th className="col-app">Ứng dụng</th>
                  <th className="col-platform">Nền tảng hỗ trợ</th>
                  <th className="col-action">Tải xuống</th>
                </tr>
              </thead>
              <tbody>
                {APP_ITEMS.map((app) => (
                  <tr key={app.id} className={`app-row app-row--${app.accent}`}>
                    <td className="cell-app" data-label="Ứng dụng">
                      <div className="app-identity">
                        <div className={`app-icon-box app-icon-box--${app.accent}`}>
                          {app.icon}
                        </div>
                        <div className="app-meta">
                          <div className="app-name-line">
                            <h2 className="app-name">{app.name}</h2>
                          </div>
                          <span className="app-category">{app.category}</span>
                        </div>
                      </div>
                    </td>

                    <td className="cell-platform" data-label="Nền tảng">
                      <div className="platform-info">
                        <span className={`platform-chip platform-chip--${app.accent}`}>
                          {app.platform}
                        </span>
                        <span className="platform-format">{app.format}</span>
                      </div>
                    </td>

                    <td className="cell-action" data-label="Tải xuống">
                      {app.to ? (
                        <Link
                          to={app.to}
                          className={`app-download-btn app-download-btn--${app.accent}`}
                        >
                          <FaDownload className="btn-dl-icon" />
                          <span>{app.buttonLabel}</span>
                          <FaArrowRight className="btn-arrow-icon" />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleExternalDownload(app)}
                          className={`app-download-btn app-download-btn--${app.accent}`}
                        >
                          <FaDownload className="btn-dl-icon" />
                          <span>{app.buttonLabel}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Highlights strip */}
        <div className="download-apps-trust">
          <div className="trust-item">
            <FaBolt className="trust-icon" />
            <span>Miễn phí hoàn toàn</span>
          </div>
          <span className="trust-sep">•</span>
          <div className="trust-item">
            <FaShieldAlt className="trust-icon" />
            <span>An toàn, không mã độc</span>
          </div>
          <span className="trust-sep">•</span>
          <div className="trust-item">
            <FaSyncAlt className="trust-icon" />
            <span>Cập nhật thường xuyên</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DownloadApp;
