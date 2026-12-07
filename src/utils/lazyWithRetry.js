import React, { lazy } from "react";

const RELOAD_GUARD_KEY = "tecede_chunk_reload_ts";
const RELOAD_COOLDOWN_MS = 30 * 1000; // Chỉ tự động reload tối đa 1 lần trong 30 giây để tránh vòng lặp

export function isChunkLoadError(err) {
  if (!err) return false;
  const name = String(err.name || "");
  const msg = String(err.message || err || "");
  return (
    name === "ChunkLoadError" ||
    /Loading (CSS )?chunk [\w-]+ failed/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Unexpected token ['"]?<['"]?/i.test(msg) ||
    /ERR_NETWORK_CHANGED/i.test(msg)
  );
}

function trySafeAutoReload() {
  if (typeof window === "undefined") return false;
  try {
    const lastTs = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
    if (Date.now() - lastTs < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Bọc React.lazy với cơ chế:
 * 1. Tự retry 2 lần khi mạng vừa chập chờn / ERR_NETWORK_CHANGED (không cần F5).
 * 2. Nếu vẫn lỗi ChunkLoadError (vd: web vừa deploy hash mới trên Netlify), tự reload 1 lần duy nhất.
 */
export function lazyWithRetry(importFn, retries = 2, baseDelayMs = 700) {
  return lazy(async () => {
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await importFn();
      } catch (err) {
        lastError = err;
        if (!isChunkLoadError(err)) {
          throw err;
        }
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, baseDelayMs * (attempt + 1)));
        }
      }
    }

    if (isChunkLoadError(lastError) && trySafeAutoReload()) {
      // Giữ Suspense ở trạng thái chờ trong lúc trình duyệt thực hiện reload
      return new Promise(() => {});
    }

    throw lastError;
  });
}

export class ChunkErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkErr: false };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkErr: isChunkLoadError(error),
    };
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, isChunkErr: false });
    }
  }

  componentDidCatch(error) {
    console.warn("[RouteBoundary] Bắt lỗi tải trang:", error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          minHeight: "65vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
        }}
      >
        <div
          style={{
            maxWidth: "440px",
            width: "100%",
            background: "rgba(18, 16, 28, 0.94)",
            border: "1px solid rgba(168, 85, 247, 0.28)",
            borderRadius: "16px",
            padding: "28px 24px",
            textAlign: "center",
            color: "#f4f4f5",
            boxShadow: "0 18px 46px rgba(0, 0, 0, 0.45)",
          }}
        >
          <div style={{ fontSize: "34px", marginBottom: "10px" }}>
            {this.state.isChunkErr ? "📡" : "⚠️"}
          </div>
          <h3 style={{ margin: "0 0 10px", fontSize: "19px", fontWeight: 700, color: "#fff" }}>
            {this.state.isChunkErr
              ? "Kết nối mạng vừa gián đoạn"
              : "Không thể hiển thị trang này"}
          </h3>
          <p style={{ margin: "0 0 20px", fontSize: "13.5px", color: "#a1a1aa", lineHeight: 1.6 }}>
            {this.state.isChunkErr
              ? "Mạng của bạn vừa thay đổi hoặc Tecede vừa cập nhật bản mới. Hãy bấm tải lại để đồng bộ ngay."
              : "Đã xảy ra sự cố bất ngờ khi mở trang. Bạn hãy thử tải lại trang nhé."}
          </p>
          <div style={{ display: "flex", gap: "10px", justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "10px 20px",
                borderRadius: "10px",
                border: "none",
                background: "linear-gradient(135deg, #9333ea, #c084fc)",
                color: "#fff",
                fontWeight: 700,
                fontSize: "13.5px",
                cursor: "pointer",
              }}
            >
              Tải lại trang
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              style={{
                padding: "10px 18px",
                borderRadius: "10px",
                border: "1px solid rgba(255, 255, 255, 0.16)",
                background: "rgba(255, 255, 255, 0.06)",
                color: "#e4e4e7",
                fontWeight: 600,
                fontSize: "13.5px",
                cursor: "pointer",
              }}
            >
              Về trang chủ
            </button>
          </div>
        </div>
      </div>
    );
  }
}
