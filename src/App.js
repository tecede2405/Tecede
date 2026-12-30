import { Suspense, useState, useEffect } from "react";
import Layout from "./pages/layout";
import "./App.css";
import { Analytics } from "@vercel/analytics/react";
import { Route, Routes, useLocation } from "react-router-dom";
import Home from "./pages/Home/index";
import Loading from "./component/LoadingScreen/index";
import ScrollToTop from "./component/ScrollToTop/index";
import { TecedeYtPlayerProvider } from "./context/TecedeYtPlayerContext";
import TecedeYtMiniPlayer from "./pages/YouTubePremium/components/TecedeYtMiniPlayer";
import { subscribeUser } from "./utils/pushNotification";
import { initGlobalClickSound } from "./utils/clickSound";
import { lazyWithRetry, ChunkErrorBoundary } from "./utils/lazyWithRetry";

// Lazy-loaded pages với tự động retry & reload an toàn khi rớt mạng hoặc có bản deploy mới
// Music
const MusicCategory = lazyWithRetry(() => import("./pages/Music/MusicCategory/index"));
const PlaylistList = lazyWithRetry(() => import("./pages/Music/PlaylistList/index"));

// Admin (tách riêng toàn bộ antd, recharts, lamejs ra khỏi bundle người dùng thường)
const Admin = lazyWithRetry(() => import("./pages/Admin/index"));
const RequireAuth = lazyWithRetry(() => import("./component/RequireAuth/index"));
const OverView = lazyWithRetry(() => import("./component/Overview/index"));
const AddSongs = lazyWithRetry(() => import("./component/AddSongs/index"));
const ManageSongs = lazyWithRetry(() => import("./component/ManageSongs/index"));
const EditSong = lazyWithRetry(() => import("./pages/EditSong/index"));
const ManageUsers = lazyWithRetry(() => import("./pages/ManageUsers/index"));
const AddFilms = lazyWithRetry(() => import("./component/AddFilms/index"));
const AddDonate = lazyWithRetry(() => import("./component/AddDonate/index"));
const MovieManager = lazyWithRetry(() => import("./pages/MovieManager/index"));
const UploadFile = lazyWithRetry(() => import("./pages/Storage/upload/index"));
const Gallery = lazyWithRetry(() => import("./pages/Storage/gallery/index"));
const AdminTtsStudio = lazyWithRetry(() => import("./pages/Admin/AdminTts/index"));

// Các loader trang cốt lõi (dùng chung cho lazyWithRetry và preload ngầm lúc LoadingScreen)
const loadFilmDetail = () => import("./pages/FilmDetail/index");
const loadFilmInfo = () => import("./pages/FilmDetail/filmDetail");
const loadFilmListBySlug = () => import("./pages/Film/index");
const loadGenrePage = () => import("./pages/genresFilm/index");
const loadFilmListByCountry = () => import("./pages/FilmByCountry/index");
const loadManga = () => import("./pages/Manga/index");
const loadMangaDetail = () => import("./pages/Manga/mangaDetail");
const loadFarewellMessages = () => import("./pages/FarewellMessages/index");

const CORE_CHUNK_PRELOADERS = [
  loadFilmInfo,
  loadFilmDetail,
  loadFilmListBySlug,
  loadFilmListByCountry,
  loadGenrePage,
  loadManga,
  loadMangaDetail,
  loadFarewellMessages,
];

// Film & Watch Party
const WatchPartyPage = lazyWithRetry(() => import("./pages/WatchParty/index"));
const FilmDetail = lazyWithRetry(loadFilmDetail);
const FilmInfo = lazyWithRetry(loadFilmInfo);
const FilmListBySlug = lazyWithRetry(loadFilmListBySlug);
const ListFilm = lazyWithRetry(() => import("./pages/ListFilm/index"));
const GenrePage = lazyWithRetry(loadGenrePage);
const FilmListByCountry = lazyWithRetry(loadFilmListByCountry);
const FilterFilm = lazyWithRetry(() => import("./pages/FilterFilm/index"));
const HistoryFilm = lazyWithRetry(() => import("./pages/HistoryFilm/index"));
const FavoritesPage = lazyWithRetry(() => import("./pages/Favorites/index"));

// Manga
const Manga = lazyWithRetry(loadManga);
const MangaDetail = lazyWithRetry(loadMangaDetail);
const MangaSearch = lazyWithRetry(() => import("./pages/Manga/mangaSearch"));
const MangaReader = lazyWithRetry(() => import("./pages/Manga/mangaReader"));

// YouTube Standalone
const YouTubePremium = lazyWithRetry(() => import("./pages/YouTubePremium/index"));
const YouTubeWatch = lazyWithRetry(() => import("./pages/YouTubePremium/YouTubeWatch/index"));
const YouTubeSearch = lazyWithRetry(() => import("./pages/YouTubePremium/YouTubeSearch/index"));
const YouTubeChannel = lazyWithRetry(() => import("./pages/YouTubePremium/YouTubeChannel/index"));
const YouTubePlaylist = lazyWithRetry(() => import("./pages/YouTubePremium/YouTubePlaylist/index"));

// User & Other pages
const LoginPage = lazyWithRetry(() => import("./pages/Login/index"));
const RegisterPage = lazyWithRetry(() => import("./pages/Register/index"));
const ProfilePage = lazyWithRetry(() => import("./pages/ProfilePage/index"));
const UserProfileView = lazyWithRetry(() => import("./pages/UserProfileView/index"));
const Donates = lazyWithRetry(() => import("./pages/Donate/index"));
const Support = lazyWithRetry(() => import("./pages/Support/index"));
const NotFound = lazyWithRetry(() => import("./pages/page404/index"));
const SellGeminiPro = lazyWithRetry(() => import("./pages/SellGeminiPro/index"));
const DownloadApp = lazyWithRetry(() => import("./pages/DownloadApp/index"));
const DownloadAppTV = lazyWithRetry(() => import("./pages/DownloadAppTV/index"));
const DesignWeb = lazyWithRetry(() => import("./pages/DesignWeb/index"));
const EventsCalendar = lazyWithRetry(() => import("./pages/EventsCalendar/index"));
const ThemesPage = lazyWithRetry(() => import("./pages/ThemesPage/index"));
const PremiumPage = lazyWithRetry(() => import("./pages/Premium/index"));
const FarewellMessages = lazyWithRetry(loadFarewellMessages);

const RouteFallback = () => (
  <div className="route-lazy-fallback" aria-label="Đang tải trang">
    <div className="spinner-border" role="status" />
  </div>
);

function App() {
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  /* ================= LOADING + PUSH + PREFETCH CHUNK CỐT LÕI ================= */
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
      subscribeUser();
    }, 3000);

    // Tận dụng 3 giây màn hình Loading để tải trước ngầm các chunk hay dùng nhất
    // (giữ nguyên main.js nhẹ, nhưng bấm sang các trang phổ biến sẽ không bị delay spinner)
    const prefetchTimer = setTimeout(() => {
      if (navigator.connection?.saveData) return;
      const runPrefetch = () => {
        CORE_CHUNK_PRELOADERS.forEach((loader) => {
          try {
            loader().catch(() => {});
          } catch {}
        });
      };
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(runPrefetch, { timeout: 1500 });
      } else {
        runPrefetch();
      }
    }, 600);

    const cleanupClickSound = initGlobalClickSound();

    return () => {
      cleanupClickSound();
      clearTimeout(timer);
      clearTimeout(prefetchTimer);
    };
  }, []);

  return (
    <TecedeYtPlayerProvider>
      {loading ? (
        <Loading />
      ) : (
        <div className="app-wrapper">
          <div className="app-content">
            <ScrollToTop />

            <ChunkErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  {/* ── Standalone TecedeYT (Giao diện độc lập không Header / Footer web) ── */}
                  <Route path="/tecede-yt" element={<YouTubePremium />} />
                  <Route path="/tecede-yt/history" element={<YouTubePremium initialView="history" />} />
                  <Route path="/tecede-yt/watch/:videoId" element={<YouTubeWatch />} />
                  <Route path="/tecede-yt/search" element={<YouTubeSearch />} />
                  <Route path="/tecede-yt/channel/:channelId" element={<YouTubeChannel />} />
                  <Route path="/tecede-yt/playlist/:playlistId" element={<YouTubePlaylist />} />

                  <Route path="/" element={<Layout />}>
                    <Route index element={<Home />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/donates" element={<Donates />} />
                    <Route path="/ung-ho" element={<Support />} />
                    <Route path="/loi-nhan" element={<FarewellMessages />} />

                    {/* Film */}
                    <Route path="/xem-chung" element={<WatchPartyPage />} />
                    <Route path="/xem-chung/:roomId" element={<WatchPartyPage />} />
                    <Route path="xem-phim/:slug/:server/:episodeSlug" element={<FilmDetail />} />
                    <Route path="search/:filmSlug" element={<FilmListBySlug />} />
                    <Route path="/chi-tiet/:slug" element={<FilmInfo />} />
                    <Route path="/detail/:type" element={<ListFilm />} />
                    <Route path="/detail/:type/:page" element={<ListFilm />} />
                    <Route path="/the-loai/:slug" element={<GenrePage />} />
                    <Route path="/the-loai/:slug/:page" element={<GenrePage />} />
                    <Route path="/quoc-gia/:slug" element={<FilmListByCountry />} />
                    <Route path="/quoc-gia/:slug/:page" element={<FilmListByCountry />} />
                    <Route path="/loc-phim" element={<FilterFilm />} />

                    {/* Manga */}
                    <Route path="truyen" element={<Manga />} />
                    <Route path="truyen/chi-tiet/:slug" element={<MangaDetail />} />
                    <Route path="/truyen/tim-kiem/:slug" element={<MangaSearch />} />
                    <Route path="/truyen/doc" element={<MangaReader />} />
                    <Route path="/truyen/doc/:storySlug" element={<MangaReader />} />
                    <Route path="/truyen/doc/:storySlug/:chapterSlug" element={<MangaReader />} />
                    <Route path="/truyen/doc/:id" element={<MangaReader />} />

                    <Route path="/history" element={<HistoryFilm />} />
                    <Route path="/yeu-thich" element={<FavoritesPage />} />

                    {/* Music */}
                    <Route path="/music/playlist" element={<PlaylistList />} />
                    <Route path="/music/playlist/:playlistId" element={<MusicCategory isPlaylistView={true} />} />
                    <Route path="/music/:categorySlug" element={<MusicCategory />} />
                    <Route path="/404" element={<NotFound />} />

                    {/* Sell Gemini Pro (giữ lại theo yêu cầu) */}
                    <Route path="/ban-gemini-pro" element={<SellGeminiPro />} />

                    {/* Apps & Utilities */}
                    <Route path="/tai-app" element={<DownloadApp />} />
                    <Route path="/tai-app-tv" element={<DownloadAppTV />} />
                    <Route path="/lich-su-kien" element={<EventsCalendar />} />
                    <Route path="/chu-de" element={<ThemesPage />} />
                    <Route path="/premium" element={<PremiumPage />} />
                    <Route path="/design-web" element={<DesignWeb />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/profile/:id" element={<UserProfileView />} />

                    {/* Admin */}
                    <Route
                      path="admin"
                      element={
                        <RequireAuth>
                          <Admin />
                        </RequireAuth>
                      }
                    >
                      <Route index element={<OverView />} />
                      <Route path="add-song" element={<AddSongs />} />
                      <Route path="add-film" element={<AddFilms />} />
                      <Route path="manage" element={<ManageSongs />} />
                      <Route path="manage-song" element={<ManageSongs />} />
                      <Route path="manage-song/:category" element={<ManageSongs />} />
                      <Route path="manage-movie" element={<MovieManager />} />
                      <Route path="upload-file" element={<UploadFile />} />
                      <Route path="gallery" element={<Gallery />} />
                      <Route path="users" element={<ManageUsers />} />
                      <Route path="donate" element={<AddDonate />} />
                      <Route path="tts" element={<AdminTtsStudio />} />
                      <Route path="songs/edit/:id" element={<EditSong />} />
                    </Route>

                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Routes>
              </Suspense>
            </ChunkErrorBoundary>

            {/* Cửa sổ video TecedeYT Mini thu nhỏ nổi góc phải */}
            <TecedeYtMiniPlayer />
          </div>
        </div>
      )}

      <Analytics />
    </TecedeYtPlayerProvider>
  );
}

export default App;
