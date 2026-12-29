import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import FilmSearch from "../HomeFilm/FilmSearch";
import MovieSlide from "./MovieSlide";
import "swiper/css";
import "swiper/css/effect-fade";
import "swiper/css/effect-coverflow";
import { EffectFade, EffectCoverflow } from "swiper/modules";
import { useMovies } from "../../context/MoviesContext";
import { FaPlay, FaInfoCircle, FaClosedCaptioning, FaLayerGroup } from "react-icons/fa";
import { formatLangBadge } from "../../utils/formatLang";
import "./style.scss";

const MovieRow = () => {
  const { grouped, loading } = useMovies();
  const navigate = useNavigate();

  const [activeIndex, setActiveIndex] = useState(0);
  const [width, setWidth] = useState(window.innerWidth);
  const movies = grouped["phim-hot"] || [];

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const isMobile = width < 525;
  const isTablet = width >= 525 && width < 1024;
  
  // Lấy thông tin phim đang active (chỉ dùng cho mobile)
  const activeMovie = movies[activeIndex];

  return (
    <section className="cinemaHeroRow">
      <div
        style={{
          position: "absolute",
          top: isMobile ? "25px" : "7%",
          left: isMobile ? "0px" : isTablet ? "28px" : "60px",
          width: isMobile
            ? "100%"
            : isTablet
            ? "calc(100% - 56px)"
            : "600px",
          maxWidth: isTablet ? "520px" : undefined,
          padding: isMobile ? "0 10px" : "0",
          zIndex: 9999,
        }}
      >
        <FilmSearch fullWidth />
      </div>

      <div className="cinemaHeroRow__viewport">
        {loading ? (
          <div className="cinemaHeroSkeletonReal">
            {/* backdrop */}
            <div className="skeleton-backdrop" />

            <div className="skeleton-layout">
              <div className="skeleton-left">
                {/* poster (+ 2 poster 2 bên trên mobile coverflow) */}
                <div className="skeleton-poster-stage">
                  <div className="skeleton-poster skeleton-poster--side skeleton-poster--left shimmer" />
                  <div className="skeleton-poster shimmer" />
                  <div className="skeleton-poster skeleton-poster--side skeleton-poster--right shimmer" />
                </div>

                {/* content */}
                <div className="skeleton-content">
                  <div className="skeleton-title shimmer" />
                  <div className="skeleton-origin shimmer" />

                  <div className="skeleton-tags">
                    <div className="tag shimmer" />
                    <div className="tag shimmer" />
                  </div>

                  <div className="skeleton-desc">
                    <div className="line shimmer" />
                    <div className="line shimmer" />
                  </div>
                </div>
              </div>

              {/* actions bên phải trên PC/laptop, căn giữa bên dưới trên tablet/mobile */}
              <div className="skeleton-actions">
                <div className="skeleton-btn shimmer" />
                <div className="skeleton-btn skeleton-btn--secondary shimmer" />
              </div>
            </div>
          </div>
        ) : (
          <>
            {isMobile && activeMovie && (
              <div className="mobile-backdrop">
                <img 
                  src={activeMovie.thumb || activeMovie.image} 
                  alt="backdrop" 
                />
              </div>
            )}
            <Swiper
              key={isMobile ? "mobile" : "desktop"}
              className="cinemaHeroRow__swiper"
              modules={isMobile ? [EffectCoverflow] : [EffectFade]}
              slidesPerView={isMobile ? 1.6 : 1}
              centeredSlides={isMobile}
              effect={isMobile ? "coverflow" : "fade"}
              loop
              speed={400}
              grabCursor
              slideToClickedSlide={isMobile}
              observer={true}
              observeParents={true}
              coverflowEffect={{
                rotate: -28,
                stretch: 16,
                depth: 140,
                modifier: 1,
                scale: 0.85,
                slideShadows: false, 
              }}
              fadeEffect={{
                crossFade: true,
              }}
              onSlideChange={(swiper) => setActiveIndex(swiper.realIndex)}
            >
              {movies.map((movie, index) => (
                <SwiperSlide key={index}>
                {isMobile ? (
                  <div className="mobile-coverflow-card">
                    <img
                      src={movie.image}
                      alt={movie.title}
                    />
                  </div>
                ) : (
                  <MovieSlide movie={movie} />
                )}
              </SwiperSlide>
              ))}
            </Swiper>

            {/* HIỂN THỊ THÔNG TIN KHI Ở MOBILE (Nằm ngoài swiper) */}
            {isMobile && activeMovie && (
              <div className="mobile-active-info">
                {/* 1. Tên phim */}
                <h2 className="mobile-title">{activeMovie.title}</h2>
                {activeMovie.origin_name && (
                  <p className="mobile-origin">{activeMovie.origin_name}</p>
                )}

                {/* 2. Meta tags (TOP 8 + Episode | Lang) */}
                <div className="mobile-meta">
                  <span className="hero-top-badge">TOP 8</span>
                  {activeMovie.episode_current && (
                    <span className="hero-meta-item">
                      <FaLayerGroup className="hero-meta-ep-icon" />
                      <span>{activeMovie.episode_current}</span>
                    </span>
                  )}
                  {activeMovie.lang && (
                    <span className="hero-meta-item hero-meta-item--lang">
                      <FaClosedCaptioning className="hero-meta-cc-icon" />
                      <span>{formatLangBadge(activeMovie.lang)}</span>
                    </span>
                  )}
                </div>

                {/* 3. Nút hành động: Xem ngay & Thông tin */}
                <div className="mobile-actions">
                  <button
                    className="btn-play"
                    onClick={() => navigate(`/chi-tiet/${activeMovie.path}`)}
                  >
                    <span className="btn-inner">
                      <FaPlay />
                      <span>Xem ngay</span>
                    </span>
                  </button>
                  <button
                    className="btn-info"
                    onClick={() => navigate(`/chi-tiet/${activeMovie.path}`)}
                  >
                    <span className="btn-inner">
                      <FaInfoCircle />
                      <span>Thông tin</span>
                    </span>
                  </button>
                </div>
              </div>
            )}

            <div className="cinemaHeroRow__progress">
              {movies.map((_, index) => (
                <span
                  key={index}
                  className={`cinemaHeroRow__progressDot ${
                    index === activeIndex ? "active" : ""
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default MovieRow;