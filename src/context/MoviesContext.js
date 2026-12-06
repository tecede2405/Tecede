import { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { fetchMovies, groupMoviesByCategory } from "../utils/groupMovies";

const MoviesContext = createContext();

let cachedGroupedMovies = null;
let pendingMoviesPromise = null;

export const MoviesProvider = ({ children }) => {
  const [grouped, setGrouped] = useState(() => cachedGroupedMovies || {});
  const [loading, setLoading] = useState(() => !cachedGroupedMovies);

  // Chỉ tải danh sách phim khi có component thực sự gọi useMovies() (tránh gọi thừa ở /music, /truyen, /tecede-yt...)
  const ensureLoaded = useCallback(() => {
    if (cachedGroupedMovies) {
      setGrouped(cachedGroupedMovies);
      setLoading(false);
      return;
    }

    if (!pendingMoviesPromise) {
      pendingMoviesPromise = fetchMovies()
        .then((data) => {
          const groupedData = groupMoviesByCategory(data);
          cachedGroupedMovies = groupedData;
          return groupedData;
        })
        .catch((err) => {
          console.warn("Lỗi tải danh sách phim:", err);
          return {};
        })
        .finally(() => {
          pendingMoviesPromise = null;
        });
    }

    setLoading(true);
    pendingMoviesPromise.then((groupedData) => {
      setGrouped(groupedData);
      setLoading(false);
    });
  }, []);

  const value = useMemo(
    () => ({ grouped, loading, ensureLoaded }),
    [grouped, loading, ensureLoaded]
  );

  return (
    <MoviesContext.Provider value={value}>
      {children}
    </MoviesContext.Provider>
  );
};

export const useMovies = () => {
  const ctx = useContext(MoviesContext);
  const ensureLoaded = ctx?.ensureLoaded;

  useEffect(() => {
    ensureLoaded?.();
  }, [ensureLoaded]);

  return ctx;
};
