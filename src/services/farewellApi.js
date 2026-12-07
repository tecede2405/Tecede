const API_BASE = (
  process.env.REACT_APP_SERVER_API_URL ||
  "https://movie1-api-worker.nguyengiaminh532.workers.dev"
).replace(/\/+$/, "");

export const FAREWELL_UPDATED_EVENT = "tecede:farewell-updated";

const CACHE_TTL_MS = 2 * 60 * 1000; // 2 phút

let cacheState = {
  items: [],
  total: 0,
  warning: null,
  fetchedAt: 0,
};

let inFlightFetch = null;

function getStoredToken() {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.token || null;
  } catch {
    return null;
  }
}

export function getCachedFarewellMessages() {
  return {
    items: cacheState.items,
    total: cacheState.total,
    warning: cacheState.warning,
    fetchedAt: cacheState.fetchedAt,
  };
}

/**
 * Lấy tất cả lời nhắn tạm biệt (GET /farewell-messages)
 * @param {{ refresh?: boolean }} options
 */
export async function fetchFarewellMessages({ refresh = false } = {}) {
  const now = Date.now();
  const isFresh =
    !refresh &&
    cacheState.fetchedAt > 0 &&
    now - cacheState.fetchedAt < CACHE_TTL_MS;

  if (isFresh) {
    return {
      items: cacheState.items,
      total: cacheState.total,
      warning: cacheState.warning,
      fromCache: true,
    };
  }

  if (!refresh && inFlightFetch) {
    return inFlightFetch;
  }

  const query = refresh ? "?refresh=true" : "";
  const requestPromise = (async () => {
    const res = await fetch(`${API_BASE}/farewell-messages${query}`, {
      method: "GET",
      cache: refresh ? "no-store" : "default",
    });

    let json = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }

    if (!res.ok || (json && json.success === false)) {
      throw new Error(
        json?.message ||
          json?.error ||
          `Không thể tải danh sách lời nhắn (HTTP ${res.status})`
      );
    }

    const items = Array.isArray(json?.data) ? json.data : [];
    const total = typeof json?.total === "number" ? json.total : items.length;
    const warning = json?.warning || null;

    cacheState = {
      items,
      total,
      warning,
      fetchedAt: Date.now(),
    };

    return {
      items,
      total,
      warning,
      fromCache: false,
    };
  })();

  if (!refresh) {
    inFlightFetch = requestPromise;
  }

  try {
    return await requestPromise;
  } finally {
    if (inFlightFetch === requestPromise) {
      inFlightFetch = null;
    }
  }
}

/**
 * Gửi lời nhắn tạm biệt mới (POST /farewell-messages)
 * @param {{ known_since: string, message: string, token?: string }} payload
 */
export async function postFarewellMessage({ known_since, message, token }) {
  const authToken = token || getStoredToken();
  if (!authToken) {
    throw new Error("Bạn cần đăng nhập để gửi lời nhắn tạm biệt.");
  }

  const knownSinceClean = String(known_since || "").trim();
  const messageClean = String(message || "").trim();

  if (!knownSinceClean) {
    throw new Error("Vui lòng nhập thời gian bạn biết đến trang web.");
  }
  if (knownSinceClean.length > 100) {
    throw new Error("Thời gian biết đến web tối đa 100 ký tự.");
  }
  if (!messageClean) {
    throw new Error("Vui lòng nhập lời nhắn gửi tạm biệt Admin.");
  }
  if (messageClean.length > 2000) {
    throw new Error("Lời nhắn tối đa 2000 ký tự.");
  }

  const res = await fetch(`${API_BASE}/farewell-messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({
      known_since: knownSinceClean,
      message: messageClean,
    }),
  });

  if (res.status === 401) {
    window.dispatchEvent(new Event("tecede:auth-expired"));
    throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok || (json && json.success === false)) {
    throw new Error(
      json?.message ||
        json?.error ||
        `Gửi lời nhắn thất bại (HTTP ${res.status})`
    );
  }

  const created = json?.data || null;

  if (created) {
    const exists = cacheState.items.some((item) => item.id === created.id);
    const nextItems = exists
      ? cacheState.items.map((item) => (item.id === created.id ? created : item))
      : [created, ...cacheState.items];

    cacheState = {
      items: nextItems,
      total: exists ? cacheState.total : Math.max(cacheState.total + 1, nextItems.length),
      warning: null,
      fetchedAt: Date.now(),
    };

    window.dispatchEvent(
      new CustomEvent(FAREWELL_UPDATED_EVENT, { detail: created })
    );
  }

  return {
    message: json?.message || "Gửi lời nhắn thành công",
    data: created,
  };
}

/**
 * Parse chuỗi thời gian UTC từ SQLite/D1 ("YYYY-MM-DD HH:mm:ss")
 */
export function parseUtcDate(dateInput) {
  if (!dateInput) return null;
  if (dateInput instanceof Date) {
    return isNaN(dateInput.getTime()) ? null : dateInput;
  }
  if (typeof dateInput === "number") {
    const d = new Date(dateInput);
    return isNaN(d.getTime()) ? null : d;
  }
  const raw = String(dateInput).trim();
  if (!raw) return null;

  const hasTz = raw.endsWith("Z") || /[+-]\d{2}(:?\d{2})?$/.test(raw);
  const normalized = hasTz ? raw : raw.replace(" ", "T") + "Z";
  let date = new Date(normalized);
  if (isNaN(date.getTime())) {
    date = new Date(raw.replace(" ", "T"));
  }
  return isNaN(date.getTime()) ? null : date;
}

export function formatVietnamDateTime(dateInput) {
  const date = parseUtcDate(dateInput);
  if (!date) return "";
  try {
    const time = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
    const day = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date);
    return `${time} • ${day}`;
  } catch {
    return "";
  }
}

export function formatVietnamDate(dateInput) {
  const date = parseUtcDate(dateInput);
  if (!date) return "";
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(date);
  } catch {
    return "";
  }
}

export function getInitialChar(name) {
  const clean = String(name || "").trim();
  return clean ? clean.charAt(0).toUpperCase() : "U";
}
