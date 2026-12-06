import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";

const DonateContext = createContext();

let cachedDonates = null;
let pendingDonatesPromise = null;

export const DonateProvider = ({ children }) => {
  const [donates, setDonates] = useState(() => cachedDonates || []);
  const [loading, setLoading] = useState(() => !cachedDonates);

  // Chỉ gọi API /donates khi có component thực sự cần (tránh gọi thừa ở các trang không dùng)
  const ensureLoaded = useCallback(() => {
    if (cachedDonates) {
      setDonates(cachedDonates);
      setLoading(false);
      return;
    }

    if (!pendingDonatesPromise) {
      pendingDonatesPromise = fetch(
        `${process.env.REACT_APP_SERVER_API_URL}/donates`
      )
        .then((res) => res.json())
        .then((data) => {
          const sorted = Array.isArray(data)
            ? [...data].sort((a, b) => b.amount - a.amount)
            : [];
          cachedDonates = sorted;
          return sorted;
        })
        .catch((err) => {
          console.warn("Lỗi tải danh sách donate:", err);
          return [];
        })
        .finally(() => {
          pendingDonatesPromise = null;
        });
    }

    setLoading(true);
    pendingDonatesPromise.then((sorted) => {
      setDonates(sorted);
      setLoading(false);
    });
  }, []);

  const value = useMemo(
    () => ({ donates, loading, ensureLoaded }),
    [donates, loading, ensureLoaded]
  );

  return (
    <DonateContext.Provider value={value}>
      {children}
    </DonateContext.Provider>
  );
};

export const useDonates = () => {
  const ctx = useContext(DonateContext);
  const ensureLoaded = ctx?.ensureLoaded;

  useEffect(() => {
    ensureLoaded?.();
  }, [ensureLoaded]);

  return ctx;
};
