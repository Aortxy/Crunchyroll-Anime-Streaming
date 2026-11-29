/**
 * Seed data lokal untuk menjalankan UI tanpa MongoDB.
 * Semua id memakai format 24 karakter hex agar mirip ObjectId MongoDB.
 */

export type LocalGenre = { id: string; title: string };
export type LocalMetaTag = { id: string; title: string };

export type LocalSeason = {
  id: string;
  seriesId: string;
  season: number;
  title: string;
  episodeIds: string[];
};

export type LocalEpisode = {
  id: string;
  seriesId: string;
  seasonId: string;
  episode: string;
  title: string;
  thumbnail: string;
  duration: number;
  metaTagIds: string[];
  releaseDate: string;
  likes: number;
  dislikes: number;
  description: string;
  details: Record<string, string>;
  media: string;
};

export type LocalSeries = {
  id: string;
  title: string;
  description: string;
  banner: { name: string; tall: string; wide: string };
  poster: { raw: string; tall: string; wide: string };
  metaTagIds: string[];
  genreIds: string[];
  averageRating: number;
  totalRating: number;
  details: Record<string, string>;
  licence: string;
  updatedAt: string;
  seasonIds: string[];
};

const GENRE_TITLES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Fantasy",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Supernatural",
  "Thriller",
  "Shonen",
  "Seinen",
];

const META_TAG_TITLES = ["14+", "16+", "Sub", "Dub", "2024", "2025"];

function oid(n: number) {
  return `64b${n.toString(16).padStart(21, "0")}`;
}

export const genres: LocalGenre[] = GENRE_TITLES.map((title, index) => ({
  id: oid(1000 + index),
  title,
}));

export const metaTags: LocalMetaTag[] = META_TAG_TITLES.map(
  (title, index) => ({
    id: oid(2000 + index),
    title,
  }),
);

const genreId = (title: string) =>
  genres.find((genre) => genre.title === title)?.id ?? genres[0].id;
const metaTagId = (title: string) =>
  metaTags.find((metaTag) => metaTag.title === title)?.id ?? metaTags[0].id;

const BANNERS = [
  {
    tall: "/images/banner/mobile1.webp",
    wide: "/images/banner/desktop1.webp",
    name: "/images/banner/nameOne.avif",
  },
  {
    tall: "/images/banner/mobile2.webp",
    wide: "/images/banner/desktop2.webp",
    name: "/images/banner/nameTwo.avif",
  },
  {
    tall: "/images/banner/4.webp",
    wide: "/images/banner/1.jpg",
    name: "/images/banner/01.webp",
  },
  {
    tall: "/images/banner/mobile1.webp",
    wide: "/images/banner/2.jpg",
    name: "/images/banner/02.webp",
  },
  {
    tall: "/images/banner/mobile2.webp",
    wide: "/images/banner/3.jpg",
    name: "/images/banner/03.webp",
  },
  {
    tall: "/images/banner/4.webp",
    wide: "/images/banner/4.webp",
    name: "/images/banner/04.webp",
  },
];

const POSTERS = [
  "/images/dataFeed/0.avif",
  "/images/dataFeed/1.avif",
  "/images/dataFeed/2.avif",
  "/images/dataFeed/3.avif",
  "/images/dataFeed/4.avif",
  "/images/dataFeed/5.avif",
  "/images/dataFeed/6.avif",
];

const THUMBNAILS = [
  "/images/episodeList/0.avif",
  "/images/episodeList/1.jpg",
  "/images/episodeList/2.jpg",
];

const SERIES_META = [
  {
    title: "Solo Leveling",
    genres: ["Action", "Fantasy", "Adventure"],
    rating: 4.9,
    totalRating: 18234,
    description:
      "Di dunia tempat para pemburu bertarung melawan monster, Sung Jinwoo adalah pemburu terlemah. Setelah nyaris tewas, ia mendapat kekuatan misterius yang membawanya naik ke level tertinggi.",
    licence: "TV-14",
  },
  {
    title: "Frieren: Beyond Journey's End",
    genres: ["Adventure", "Drama", "Fantasy"],
    rating: 4.9,
    totalRating: 15402,
    description:
      "Setelah perjalanan bersama para pahlawan berakhir, penyihir elf Frieren memulai perjalanan baru untuk memahami manusia dan mengenang teman-temannya.",
    licence: "TV-14",
  },
  {
    title: "SPY x FAMILY",
    genres: ["Action", "Comedy", "Slice of Life"],
    rating: 4.8,
    totalRating: 21988,
    description:
      "Seorang mata-mata, seorang pembunuh bayaran, dan seorang anak yang bisa membaca pikiran membentuk keluarga palsu untuk menjalankan misi rahasia.",
    licence: "TV-14",
  },
  {
    title: "Chainsaw Man",
    genres: ["Action", "Supernatural", "Thriller"],
    rating: 4.7,
    totalRating: 16731,
    description:
      "Denji, pemuda miskin yang berutang besar, bergabung dengan organisasi pemburu iblis setelah menyatu dengan iblis gergaji bernama Pochita.",
    licence: "TV-MA",
  },
  {
    title: "Jujutsu Kaisen",
    genres: ["Action", "Supernatural", "Shonen"],
    rating: 4.8,
    totalRating: 20117,
    description:
      "Yuji Itadori menelan jari terkutuk dan menjadi wadah bagi Sukuna, raja kutukan. Ia pun masuk sekolah jujutsu untuk melindungi dunia.",
    licence: "TV-MA",
  },
  {
    title: "One Piece",
    genres: ["Action", "Adventure", "Comedy"],
    rating: 4.9,
    totalRating: 30455,
    description:
      "Monkey D. Luffy dan kru Bajak Laut Topi Jerami berlayar mencari harta karun legendaris One Piece untuk menjadi Raja Bajak Laut.",
    licence: "TV-14",
  },
  {
    title: "Attack on Titan",
    genres: ["Action", "Drama", "Thriller"],
    rating: 4.9,
    totalRating: 28764,
    description:
      "Setelah tembok pelindung mereka dihancurkan Titan, Eren Yeager bersumpah membalas dendam dan mengungkap kebenaran di balik keberadaan Titan.",
    licence: "TV-MA",
  },
  {
    title: "Demon Slayer: Kimetsu no Yaiba",
    genres: ["Action", "Supernatural", "Shonen"],
    rating: 4.8,
    totalRating: 24390,
    description:
      "Tanjiro Kamado menjadi pemburu iblis setelah keluarganya dibantai dan adiknya berubah menjadi iblis. Ia berjuang mencari obat untuk adiknya.",
    licence: "TV-MA",
  },
  {
    title: "My Hero Academia",
    genres: ["Action", "Adventure", "Shonen"],
    rating: 4.7,
    totalRating: 19880,
    description:
      "Di dunia tempat hampir semua orang memiliki kekuatan super, Izuku Midoriya yang tidak punya quirk berjuang menjadi pahlawan sejati.",
    licence: "TV-14",
  },
  {
    title: "Fairy Tail",
    genres: ["Action", "Adventure", "Fantasy", "Comedy"],
    rating: 4.6,
    totalRating: 14210,
    description:
      "Lucy Heartfilia bergabung dengan guild penyihir Fairy Tail dan menjalani berbagai misi seru bersama Natsu, Happy, dan anggota lainnya.",
    licence: "TV-14",
  },
];

const EPISODE_TITLES = [
  "The Beginning of Everything",
  "A New Journey",
  "Shadows in the Night",
  "The Promise",
  "Beyond the Horizon",
  "Turning Point",
  "Echoes of the Past",
  "The Final Test",
];

const STUDIOS = [
  "A-1 Pictures",
  "Madhouse",
  "MAPPA",
  "ufotable",
  "Wit Studio",
  "Toei Animation",
];

export const series: LocalSeries[] = SERIES_META.map((meta, index) => {
  const banner = BANNERS[index % BANNERS.length];
  const poster = POSTERS[index % POSTERS.length];
  const year = 2020 + (index % 5);
  const seriesId = oid(index + 1);

  return {
    id: seriesId,
    title: meta.title,
    description: meta.description,
    banner: {
      name: banner.name,
      tall: banner.tall,
      wide: banner.wide,
    },
    poster: {
      raw: poster,
      tall: index % 2 === 0 ? BANNERS[0].tall : BANNERS[1].tall,
      wide: index % 2 === 0 ? BANNERS[0].wide : BANNERS[1].wide,
    },
    metaTagIds: [
      metaTagId(meta.licence === "TV-MA" ? "16+" : "14+"),
      metaTagId("Sub"),
      metaTagId("Dub"),
      metaTagId(year >= 2024 ? "2024" : "2025"),
    ],
    genreIds: meta.genres.map(genreId),
    averageRating: meta.rating,
    totalRating: meta.totalRating,
    details: {
      "Release Year": String(year),
      Studio: STUDIOS[index % STUDIOS.length],
      Country: "Japan",
      Audio: "Japanese, English",
      Subtitles: "English, Spanish, Portuguese",
    },
    licence: meta.licence,
    updatedAt: new Date(Date.UTC(2026, 10, 28 - index)).toISOString(),
    seasonIds: [],
  };
});

export const seasons: LocalSeason[] = [];
export const episodes: LocalEpisode[] = [];

series.forEach((seriesItem, seriesIndex) => {
  const totalSeasons = seriesIndex % 3 === 0 ? 2 : 1;

  for (let seasonNumber = 1; seasonNumber <= totalSeasons; seasonNumber++) {
    const seasonId = oid(5000 + seriesIndex * 10 + seasonNumber);
    const season: LocalSeason = {
      id: seasonId,
      seriesId: seriesItem.id,
      season: seasonNumber,
      title:
        seasonNumber === 1
          ? `${seriesItem.title} Season 1`
          : `${seriesItem.title} Season ${seasonNumber}`,
      episodeIds: [],
    };

    const totalEpisodes = 6;

    for (let episodeNumber = 1; episodeNumber <= totalEpisodes; episodeNumber++) {
      const episodeId = oid(
        10000 + seriesIndex * 100 + seasonNumber * 20 + episodeNumber,
      );

      const episode: LocalEpisode = {
        id: episodeId,
        seriesId: seriesItem.id,
        seasonId,
        episode: String(episodeNumber),
        title:
          EPISODE_TITLES[
            (episodeNumber - 1 + seriesIndex + seasonNumber) %
              EPISODE_TITLES.length
          ],
        thumbnail: THUMBNAILS[(episodeNumber + seriesIndex) % THUMBNAILS.length],
        duration: 1380 + ((episodeNumber * 37) % 180),
        metaTagIds: [metaTagId("Sub"), metaTagId("Dub")],
        releaseDate: new Date(
          Date.UTC(2024, seasonNumber - 1, 5 + episodeNumber * 7),
        ).toISOString(),
        likes: 1200 + seriesIndex * 91 + episodeNumber * 17,
        dislikes: 40 + episodeNumber * 3,
        description:
          "Episode ini melanjutkan perjalanan para karakter utama menghadapi tantangan baru, mengungkap rahasia masa lalu, dan membawa cerita menuju titik balik yang menegangkan.",
        details: {
          "Release Year": String(2024),
          Audio: "Japanese",
          Subtitles: "English, Spanish, Portuguese",
        },
        media: "/media/sample.mp4",
      };

      episodes.push(episode);
      season.episodeIds.push(episodeId);
    }

    seasons.push(season);
    seriesItem.seasonIds.push(seasonId);
  }
});

export const seasonsById = new Map(seasons.map((season) => [season.id, season]));
export const episodesById = new Map(
  episodes.map((episode) => [episode.id, episode]),
);
export const seriesById = new Map(series.map((item) => [item.id, item]));
export const genresById = new Map(genres.map((genre) => [genre.id, genre]));
export const metaTagsById = new Map(
  metaTags.map((metaTag) => [metaTag.id, metaTag]),
);
