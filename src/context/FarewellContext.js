import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  fetchFarewellMessages,
  postFarewellMessage,
} from "../services/farewellApi";

const FarewellContext = createContext(null);

export function FarewellProvider({ children }) {
  const [state, setState] = useState({
    items: [],
    total: 0,
    warning: null,
    hasLoaded: false,
  });
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(null);
  const itemsCountRef = useRef(0);

  // Chỉ gọi API 1 lần duy nhất cho cả phiên; chuyển trang lấy trực tiếp từ Context
  const ensureLoaded = useCallback(async () => {
    if (hasLoadedRef.current) return;
    if (inFlightRef.current) return inFlightRef.current;

    setLoading(true);
    setError("");

    const promise = fetchFarewellMessages({ refresh: false })
      .then((res) => {
        itemsCountRef.current = res.items.length;
        hasLoadedRef.current = true;
        setState({
          items: res.items,
          total: res.total,
          warning: res.warning,
          hasLoaded: true,
        });
        return res;
      })
      .catch((err) => {
        setError(err?.message || "Không thể tải danh sách lời nhắn.");
        return null;
      })
      .finally(() => {
        inFlightRef.current = null;
        setLoading(false);
      });

    inFlightRef.current = promise;
    return promise;
  }, []);

  // Chỉ gọi lại server khi người dùng chủ động bấm Làm mới (?refresh=true)
  const refreshMessages = useCallback(async () => {
    setRefreshing(true);
    setError("");

    const prevCount = itemsCountRef.current;

    try {
      const res = await fetchFarewellMessages({ refresh: true });
      itemsCountRef.current = res.items.length;
      hasLoadedRef.current = true;
      setState({
        items: res.items,
        total: res.total,
        warning: res.warning,
        hasLoaded: true,
      });

      return {
        ...res,
        addedCount: res.items.length - prevCount,
      };
    } catch (err) {
      const msg = err?.message || "Không thể làm mới danh sách lời nhắn.";
      setError(msg);
      throw err;
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Gửi lời nhắn mới và cập nhật ngay vào Context (không gọi thừa GET)
  const submitMessage = useCallback(async ({ known_since, message, token }) => {
    const result = await postFarewellMessage({ known_since, message, token });
    const created = result?.data;

    if (created) {
      setState((prev) => {
        const exists = prev.items.some((item) => item.id === created.id);
        const nextItems = exists
          ? prev.items.map((item) => (item.id === created.id ? created : item))
          : [created, ...prev.items];
        itemsCountRef.current = nextItems.length;

        return {
          ...prev,
          items: nextItems,
          total: exists
            ? prev.total
            : Math.max(prev.total + 1, nextItems.length),
          warning: null,
        };
      });
    }

    return result;
  }, []);

  const value = useMemo(
    () => ({
      items: state.items,
      total: state.total,
      warning: state.warning,
      hasLoaded: state.hasLoaded,
      loading,
      refreshing,
      error,
      ensureLoaded,
      refreshMessages,
      submitMessage,
    }),
    [
      state.items,
      state.total,
      state.warning,
      state.hasLoaded,
      loading,
      refreshing,
      error,
      ensureLoaded,
      refreshMessages,
      submitMessage,
    ]
  );

  return (
    <FarewellContext.Provider value={value}>
      {children}
    </FarewellContext.Provider>
  );
}

export function useFarewell({ autoLoad = true } = {}) {
  const ctx = useContext(FarewellContext);
  const ensureLoaded = ctx?.ensureLoaded;

  useEffect(() => {
    if (autoLoad) {
      ensureLoaded?.();
    }
  }, [autoLoad, ensureLoaded]);

  return ctx;
}
