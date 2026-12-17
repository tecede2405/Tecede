import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode, Mousewheel } from "swiper/modules";

import "swiper/css";
import "swiper/css/free-mode";

import "./index.scss";

export default function FilmCarousel({ items = [], renderItem }) {
  if (!items.length) return null;

  return (
    <div className="film-carousel">
      <Swiper
        slidesPerView={3.2}
        spaceBetween={12}
        speed={450}
        freeMode={{
          enabled: true,
          momentum: true,
          momentumRatio: 1,
          momentumVelocityRatio: 1.05,
          momentumBounce: true,
          momentumBounceRatio: 0.65,
          minimumVelocity: 0.02,
        }}
        mousewheel={{
          forceToAxis: true,
          releaseOnEdges: true,
        }}
        touchRatio={1}
        threshold={4}
        resistanceRatio={0.75}
        longSwipes={true}
        longSwipesRatio={0.35}
        grabCursor={true}
        watchSlidesProgress={false}
        breakpoints={{
          480: {
            slidesPerView: 3.5,
            spaceBetween: 14,
          },
          640: {
            slidesPerView: 4.2,
            spaceBetween: 16,
          },
          768: {
            slidesPerView: 4,
            spaceBetween: 20,
          },
          1024: {
            slidesPerView: 5,
            spaceBetween: 24,
          },
          1280: {
            slidesPerView: 6,
            spaceBetween: 28,
          },
        }}
        modules={[FreeMode, Mousewheel]}
      >
        {items.map((item, index) => (
          <SwiperSlide key={item?.path || index}>
            {renderItem(item)}
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}
