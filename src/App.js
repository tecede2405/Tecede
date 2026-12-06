import { lazy, Suspense, useState, useEffect } from "react";
import Layout from "./pages/layout";
import "./App.css";
import { Analytics } from "@vercel/analytics/react";
import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home/index";
import Loading from "./component/LoadingScreen/index";
import ScrollToTop from "./component/ScrollToTop/index";
import { TecedeYtPlayerProvider } from "./context/TecedeYtPlayerContext";
import TecedeYtMiniPlayer from "./pages/YouTubePremium/components/TecedeYtMiniPlayer";
import { subscribeUser } from "./utils/pushNotification";

// Lazy-loaded pages (tách chunk tự động giúp giảm mạnh dung lượng tải lần đầu)
// Music
const MusicCategory = lazy(() => import("./pages/Music/MusicCategory/index"));
const PlaylistList = lazy(() => import("./pages/Music/PlaylistList/index"));

// Admin (tách riêng toàn bộ antd, recharts, lamejs ra khỏi bundle người dùng thường)
const Admin = lazy(() => import("./pages/Admin/index"));
const RequireAuth = lazy(() => import("./component/RequireAuth/index"));
const OverView = lazy(() => import("./component/Overview/index"));
const AddSongs = lazy(() => import("./component/AddSongs/index"));
const ManageSongs = lazy(() => import("./component/ManageSongs/index"));
const EditSong = lazy(() => import("./pages/EditSong/index"));
const ManageUsers = lazy(() => import("./pages/ManageUsers/index"));
const AddFilms = lazy(() => import("./component/AddFilms/index"));
const AddDonate = lazy(() => import("./component/AddDonate/index"));
const MovieManager = lazy(() => import("./pages/MovieManager/index"));
const UploadFile = lazy(() => import("./pages/Storage/upload/index"));
const Gallery = lazy(() => import("./pages/Storage/gallery/index"));
const AdminTtsStudio = lazy(() => import("./pages/Admin/AdminTts/index"));

// Film & Watch Party
const WatchPartyPage = lazy(() => import("./pages/WatchParty/index"));
const FilmDetail = lazy(() => import("./pages/FilmDetail/index"));
const FilmInfo = lazy(() => import("./pages/FilmDetail/filmDetail"));
const FilmListBySlug = lazy(() => import("./pages/Film/index"));
const ListFilm = lazy(() => import("./pages/ListFilm/index"));
const GenrePage = lazy(() => import("./pages/genresFilm/index"));
const FilmListByCountry = lazy(() => import("./pages/FilmByCountry/index"));
const FilterFilm = lazy(() => import("./pages/FilterFilm/index"));
const HistoryFilm = lazy(() => import("./pages/HistoryFilm/index"));
const FavoritesPage = lazy(() => import("./pages/Favorites/index"));

// Manga
const Manga = lazy(() => import("./pages/Manga/index"));
const MangaDetail = lazy(() => import("./pages/Manga/mangaDetail"));
const MangaSearch = lazy(() => import("./pages/Manga/mangaSearch"));
const MangaReader = lazy(() => import("./pages/Manga/mangaReader"));

// YouTube Standalone
const YouTubePremium = lazy(() => import("./pages/YouTubePremium/index"));
const YouTubeWatch = lazy(() => import("./pages/YouTubePremium/YouTubeWatch/index"));
const YouTubeSearch = lazy(() => import("./pages/YouTubePremium/YouTubeSearch/index"));
const YouTubeChannel = lazy(() => import("./pages/YouTubePremium/YouTubeChannel/index"));
const YouTubePlaylist = lazy(() => import("./pages/YouTubePremium/YouTubePlaylist/index"));

// User & Other pages
const LoginPage = lazy(() => import("./pages/Login/index"));
const RegisterPage = lazy(() => import("./pages/Register/index"));
const ProfilePage = lazy(() => import("./pages/ProfilePage/index"));
const UserProfileView = lazy(() => import("./pages/UserProfileView/index"));
const Donates = lazy(() => import("./pages/Donate/index"));
const Support = lazy(() => import("./pages/Support/index"));
const NotFound = lazy(() => import("./pages/page404/index"));
const SellGeminiPro = lazy(() => import("./pages/SellGeminiPro/index"));
const DownloadApp = lazy(() => import("./pages/DownloadApp/index"));
const DownloadAppTV = lazy(() => import("./pages/DownloadAppTV/index"));
const DesignWeb = lazy(() => import("./pages/DesignWeb/index"));
const EventsCalendar = lazy(() => import("./pages/EventsCalendar/index"));
const ThemesPage = lazy(() => import("./pages/ThemesPage/index"));
const PremiumPage = lazy(() => import("./pages/Premium/index"));

const RouteFallback = () => (
  <div className="route-lazy-fallback" aria-label="Đang tải trang">
    <div className="spinner-border" role="status" />
  </div>
);

function App() {
  const [loading, setLoading] = useState(true);

  /* ================= LOADING + PUSH ================= */
  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
      subscribeUser();
    }, 3000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <TecedeYtPlayerProvider>
      {loading ? (
        <Loading />
      ) : (
        <div className="app-wrapper">
          <div className="app-content">
            <ScrollToTop />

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
