// Lightweight in-memory LRU cache cho dữ liệu trang (tự giới hạn số mục & tự hết hạn)
// Giúp bấm Back / chuyển trang hiện kết quả tức thì (0ms) mà chỉ tốn vài trăm KB RAM.

const MAX_ENTRIES = 35;
const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 phút

const store = new Map();

export function getPageCache(key) {
  if (!key || !store.has(key)) return null;

  const entry = store.get(key);
  if (!entry || Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }

  // Làm mới vị trí LRU (đưa lên mới dùng nhất)
  store.delete(key);
  store.set(key, entry);
  return entry.value;
}

export function setPageCache(key, value, ttlMs = DEFAULT_TTL_MS) {
  if (!key) return;

  if (store.has(key)) {
    store.delete(key);
  } else if (store.size >= MAX_ENTRIES) {
    // Xóa mục cũ nhất để giữ RAM luôn gọn nhẹ
    const oldestKey = store.keys().next().value;
    if (oldestKey !== undefined) {
      store.delete(oldestKey);
    }
  }

  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

export function deletePageCache(key) {
  if (!key) return;
  store.delete(key);
}
