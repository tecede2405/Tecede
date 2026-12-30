const BLOCKED_KEYWORDS = [
  "18",
  "18+",
  "phim sex",
  "sex",
  "sexy",
  "adult",
  "xxx",
  "erotic",
  "porn",
  "hentai",
  "phim 18",
  "tinh duc",
  "khieu dam",
  "lam tinh",
  "cap 3",
  "nguoi lon",
  "nude",
  "nsfw",
  "jav",
];

export const normalizeSearchText = (text) => {
  if (!text || typeof text !== "string") return "";
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

export const isBlockedFilmKeyword = (text) => {
  if (!text || typeof text !== "string") return false;
  const rawLower = text.toLowerCase();
  const normalized = normalizeSearchText(text);
  return BLOCKED_KEYWORDS.some(
    (k) => rawLower.includes(k) || normalized.includes(k)
  );
};

const HIDDEN_RESULT_KEYWORDS = [
  "kim binh mai",
  "nhuc bo doan",
  "lieu trai chi di",
  "phan kim lien",
  "man thanh thap dai khoc hinh",
];

export const isHiddenFilmResult = (film) => {
  if (!film) return false;
  const fields = [film.name, film.origin_name, film.original_name, film.slug];
  return fields.some((field) => {
    const normalized = normalizeSearchText(field);
    return normalized && HIDDEN_RESULT_KEYWORDS.some((kw) => normalized.includes(kw));
  });
};
