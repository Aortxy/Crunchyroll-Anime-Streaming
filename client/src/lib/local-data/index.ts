import { notFound } from "next/navigation";

import { getAniPmEmbedUrl } from "@/lib/anipm";

import type { BannerItem } from "@/app/(main)/_components/banner/index.types";
import type { DataFeedItem } from "@/app/(main)/_components/dataFeedRow/index.types";
import type { Series } from "@/app/(main)/series/[id]/[title]/page.types";
import type {
  Episode,
  EpisodeCardMini,
} from "@/app/(main)/watch/[id]/[title]/page.types";

/**
 * Sumber data: API publik Re:ANIME (reanime.cz).
 * Dipakai saat MONGODB_URI tidak diisi atau DATA_SOURCE=local.
 */
export function isLocalData() {
  return !process.env.MONGODB_URI || process.env.DATA_SOURCE === "local";
}

/** Bangun path /watch untuk episode tertentu dari seriesId (slug Re:ANIME). */
export function watchPath(seriesId: string, episodeNumber = 1, title = "") {
 const slug = seriesId.split("~ep~")[0] || seriesId;
 const cleanTitle = title
 .replace(/[^a-z0-9 ]+/gi, "")
 .trim()
 .toLowerCase()
 .replace(/\s+/g, "-");
 return `/watch/${slug}~ep~${episodeNumber}${cleanTitle ? `/${cleanTitle}` : ""}`;
}


const BASE = process.env.REANIME_BASE_URL || "https://reanime.cz";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const EPISODE_MARKER = "~ep~";
const SEASON_MARKER = "~s";

type ReanimeTitle = {
  english?: string;
  native?: string;
  romaji?: string;
  user_preferred?: string;
};

type ReanimeCover = {
  extra_large?: string;
  large?: string;
  medium?: string;
};

type ReanimeEpisode = {
  episode_number: number;
  title?: string;
  thumbnail?: string;
  description?: string;
  aired?: string;
  duration?: number;
  subbed?: boolean;
  dubbed?: boolean;
  playable?: boolean;
};

type ReanimeAnime = {
  anime_id: string;
  anilist_id?: number;
  mal_id?: number;
  themoviedb_id?: number;
  external_seasons?: { tmdb?: number };
  title?: ReanimeTitle;
  cover_image?: ReanimeCover;
  banner_image?: string;
  description?: string;
  genres?: string[];
  studios?: { name?: string }[];
  format?: string;
  status?: string;
  season?: string;
  season_year?: number;
  episodes_total?: number;
  episodes?: number;
  subbed?: number;
  dubbed?: number;
  average_score?: number;
  mal_score?: number;
  popularity?: number;
  duration?: number;
  rating?: string;
  is_licensed?: boolean;
  last_episode?: number;
  episode?: ReanimeEpisode;
};

type ReanimeHome = {
  latest_aired?: ReanimeAnime[];
  new_on_site?: ReanimeAnime[];
  trending?: ReanimeAnime[];
  upcoming?: ReanimeAnime[];
};

type ReanimeEpisodesPayload = {
  data?: ReanimeEpisode[];
  total?: number;
};

type ReanimeStream = {
  success?: boolean;
  servers?: { serverName?: string; dataLink?: string; dataType?: string }[];
};

type ReanimeSearchResult = {
results?: ReanimeAnime[];
total?: number;
};


function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function api<T>(
  pathname: string,
  params: Record<string, string | number | boolean | undefined> = {},
  revalidate = 300,
): Promise<T> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  const url = `${BASE}${pathname}${query ? `?${query}` : ""}`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          accept: "application/json",
          "accept-language": "en-US,en;q=0.9",
          referer: `${BASE}/`,
          "user-agent": UA,
        },
        next: { revalidate },
      });

      if (!res.ok) {
        throw new Error(`${pathname}: HTTP ${res.status}`);
      }

      return (await res.json()) as T;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await sleep(300 * (attempt + 1));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`${pathname}: gagal mengambil data`);
}

function animeTitle(anime: ReanimeAnime | undefined, fallback = "Anime") {
  const title = anime?.title || {};
  return (
    title.english ||
    title.user_preferred ||
    title.romaji ||
    title.native ||
    fallback
  );
}

function coverOf(anime: ReanimeAnime | undefined) {
  const cover = anime?.cover_image || {};
  return cover.extra_large || cover.large || cover.medium || "";
}

function bannerOf(anime: ReanimeAnime | undefined) {
  return anime?.banner_image || coverOf(anime);
}

function stripHtml(value = "") {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function ratingOf(anime: ReanimeAnime | undefined) {
  const score = Number(anime?.average_score || anime?.mal_score || 0);
  return score > 10 ? Math.round((score / 10) * 10) / 10 : score;
}

function episodeIdOf(slug: string, episodeNumber: number) {
  return `${slug}${EPISODE_MARKER}${episodeNumber}`;
}

function seasonIdOf(slug: string, seasonNumber = 1) {
  return `${slug}${SEASON_MARKER}${seasonNumber}`;
}

function parseEpisodeId(id: string) {
  const index = id.lastIndexOf(EPISODE_MARKER);
  if (index === -1) return { slug: id, episodeNumber: 1 };
  return {
    slug: id.slice(0, index),
    episodeNumber: Number(id.slice(index + EPISODE_MARKER.length)) || 1,
  };
}

function seasonNumberFromId(seasonId: string, slug: string) {
  if (!seasonId.startsWith(slug)) return 1;
  const suffix = seasonId.slice(slug.length);
  if (!suffix.startsWith(SEASON_MARKER)) return 1;
  return Number(suffix.slice(SEASON_MARKER.length)) || 1;
}

function detailsOf(anime: ReanimeAnime): Record<string, string> {
  const studios = (anime.studios || [])
    .map((studio) => studio.name)
    .filter((name): name is string => Boolean(name));

  const details: Record<string, string> = {
    "Release Year": String(anime.season_year || "-"),
    Format: anime.format || "-",
    Status: anime.status || "-",
    Season: anime.season || "-",
    Studio: [...new Set(studios)].join(", ") || "-",
    Duration: anime.duration ? `${anime.duration} min` : "-",
  };

  if (anime.rating) details.Rating = anime.rating;

  return details;
}

function metaTagsOf(
  anime: ReanimeAnime,
  episode?: ReanimeEpisode,
): string[] {
  return [
    anime.format,
    anime.status,
    anime.season,
    episode?.subbed ? "SUB" : undefined,
    episode?.dubbed ? "DUB" : undefined,
  ].filter((tag): tag is string => Boolean(tag));
}

async function getHome() {
  return api<ReanimeHome>("/api/v1/home", {}, 120);
}

async function getAnime(slug: string) {
  return api<ReanimeAnime>(`/api/v1/anime/${encodeURIComponent(slug)}`, {}, 300);
}

async function getAnimeEpisodes(slug: string) {
  const payload = await api<ReanimeEpisodesPayload>(
    `/api/v1/anime/${encodeURIComponent(slug)}/episodes`,
    { limit: 2000, offset: 0 },
    300,
  );

  return (payload.data || [])
    .slice()
    .sort((a, b) => a.episode_number - b.episode_number);
}

async function getStream(slug: string, episodeNumber: number) {
  const info = await getAnime(slug);
  const anilist = Number(info.anilist_id || 0);
  const mal = Number(info.mal_id || 0);
  const tmdb = Number(info.themoviedb_id || 0);
  const season = Number(info.external_seasons?.tmdb ?? 1);

  const params: Record<string, string | number | undefined> = {};
  if (mal) params.mal = mal;
  if (!anilist && tmdb) {
    params.tmdb = tmdb;
    params.season = season;
  }

  const stream = await api<ReanimeStream>(
    `/api/flix/${anilist}/${episodeNumber}`,
    params,
    60,
  );

  return stream;
}

/**
 * Ambil daftar server embed (HD-1/HD-2 x sub/dub) untuk sebuah episode
 * dari Re:ANIME. Dipakai route /api/stream untuk ekstraksi FlixCloud.
 */
export async function getLocalStreamServers(id: string) {
  const { slug, episodeNumber } = parseEpisodeId(id);
  const stream = await getStream(slug, episodeNumber);
  return stream?.servers || [];
}

export type SearchItem = {
id: string;
title: string;
poster: { raw: string; color?: string };
metaTags: string[];
averageRating: number;
totalEpisodes: number;
canWatch: boolean;
};

export type SearchOptions = {
genre?: string;
tag?: string;
year?: number;
season?: string;
status?: string;
format?: string;
sort?: string;
page?: number;
limit?: number;
};

export async function searchAnime(
query = "",
options: SearchOptions = {},
): Promise<{
results: SearchItem[];
total: number;
page: number;
limit: number;
}> {
const page = Math.max(1, options.page || 1);
const limit = Math.min(50, options.limit || 24);

const params: Record<string, string | number | boolean | undefined> = {
q: query || undefined,
genre: options.genre || undefined,
tag: options.tag || undefined,
year: options.year || undefined,
season: options.season ? String(options.season).toUpperCase() : undefined,
status: options.status || undefined,
format: options.format ? String(options.format).toUpperCase() : undefined,
sort: options.sort || undefined,
limit,
offset: (page - 1) * limit,
};

try {
const payload = await api<ReanimeSearchResult>(
"/api/v1/search",
params,
300,
);
const results = (payload.results || []).map((anime) =>
toSearchItem(anime),
);
return { results, total: Number(payload.total || 0), page, limit };
} catch {
return { results: [], total: 0, page, limit };
}
}

function toSearchItem(anime: ReanimeAnime): SearchItem {
const metaTags = [
anime.format,
anime.status,
anime.season_year ? String(anime.season_year) : undefined,
].filter((tag): tag is string => Boolean(tag));

return {
id: anime.anime_id,
title: animeTitle(anime),
poster: {
raw: coverOf(anime),
color: (anime.cover_image as { color?: string } | undefined)?.color || "",
},
metaTags,
averageRating: ratingOf(anime),
totalEpisodes: Number(anime.episodes || anime.subbed || 0),
canWatch: Boolean((anime as { can_watch?: boolean }).can_watch),
};
}

export async function getReAnimeGenreList(): Promise<
{ id: string; title: string }[]
> {
try {
const payload = await api<{
facets?: { genres?: Record<string, unknown> };
}>("/api/v1/search", { facets: true, limit: 0 }, 86400);

return Object.keys(payload.facets?.genres || {}).map((title) => ({
id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
title,
}));
} catch {
return [];
}
}


function uniqueAnime(list: (ReanimeAnime | undefined)[]) {
  const seen = new Set<string>();
  const result: ReanimeAnime[] = [];

  for (const anime of list) {
    if (!anime?.anime_id || seen.has(anime.anime_id)) continue;
    seen.add(anime.anime_id);
    result.push(anime);
  }

  return result;
}

function toBannerItem(
  anime: ReanimeAnime,
  detail?: ReanimeAnime | null,
): BannerItem {
  const episode = anime.episode || detail?.episode;
  const episodeNumber = episode?.episode_number || anime.last_episode || 1;

  return {
    id: anime.anime_id,
    title: animeTitle(anime),
    banner: {
      name: animeTitle(anime),
      tall: coverOf(anime) || coverOf(detail || undefined),
      wide: bannerOf(detail || anime),
    },
    metaTags: metaTagsOf(detail || anime, episode),
    genres: (detail || anime).genres || [],
    description: stripHtml((detail || anime).description),
    totalSeasons: 1,
    episodeId: episodeIdOf(anime.anime_id, episodeNumber),
    episodeTitle: episode?.title || `Episode ${episodeNumber}`,
  };
}

function toDataFeedItem(anime: ReanimeAnime): DataFeedItem {
  const episode = anime.episode;
  const episodeNumber = episode?.episode_number || anime.last_episode || 1;

  return {
    id: anime.anime_id,
    title: animeTitle(anime),
    poster: { raw: coverOf(anime) },
    metaTags: metaTagsOf(anime, episode),
    averageRating: ratingOf(anime),
    totalRating: Number(anime.popularity || 0),
    description: stripHtml(anime.description),
    totalSeasons: 1,
    totalEpisodes: Number(anime.episodes || anime.subbed || 0),
    episodeId: episodeIdOf(anime.anime_id, episodeNumber),
    episodeTitle: episode?.title || `Episode ${episodeNumber}`,
  };
}

export async function getLocalBannerItems(size = 6): Promise<BannerItem[]> {
  let home: ReanimeHome;
  try {
    home = await getHome();
  } catch {
    return [];
  }
  const pool = uniqueAnime([
    ...(home.trending || []),
    ...(home.upcoming || []),
    ...(home.latest_aired || []),
    ...(home.new_on_site || []),
  ]).slice(0, size);

  const details = await Promise.all(
    pool.map((anime) => getAnime(anime.anime_id).catch(() => null)),
  );

  return pool.map((anime, index) => toBannerItem(anime, details[index]));
}

export async function getLocalTopPicksForYou(
  size = 10,
): Promise<DataFeedItem[]> {
  let home: ReanimeHome;
  try {
    home = await getHome();
  } catch {
    return [];
  }
  const pool = uniqueAnime([
    ...(home.latest_aired || []),
    ...(home.trending || []),
  ]);

  return pool.slice(0, size).map(toDataFeedItem);
}

export async function getLocalNewlyUpdatedSeries(
  limit = 21,
): Promise<DataFeedItem[]> {
  let home: ReanimeHome;
 try {
  home = await getHome();
 } catch {
  return [];
 }
 const pool = uniqueAnime([
  ...(home.new_on_site || []),
  ...(home.latest_aired || []),
 ]);

 return pool.slice(0, limit).map(toDataFeedItem);
}

export async function getLocalSeries(id: string): Promise<Series> {
  const slug = parseEpisodeId(id).slug;

  const [anime, episodes] = await Promise.all([
    getAnime(slug).catch(() => null),
    getAnimeEpisodes(slug).catch(() => [] as ReanimeEpisode[]),
  ]);

  if (!anime) notFound();

  const totalEpisodes = Number(anime.episodes_total || episodes.length || 0);
  const firstEpisode = episodes[0];
  const firstNumber = firstEpisode?.episode_number || 1;

  return {
    poster: {
      tall: coverOf(anime),
      wide: bannerOf(anime),
    },
    title: animeTitle(anime),
    metaTags: metaTagsOf(anime),
    genres: anime.genres || [],
    averageRating: ratingOf(anime),
    totalRating: Number(anime.popularity || 0),
    description: stripHtml(anime.description),
    details: detailsOf(anime),
    licence: anime.is_licensed ? "Licensed" : "Unlicensed",
    seasons: [
      {
        id: seasonIdOf(slug, 1),
        season: 1,
        title: "Season 1",
        totalEpisodes,
      },
    ],
    episodeId: episodeIdOf(slug, firstNumber),
    episodeTitle: firstEpisode?.title || `Episode ${firstNumber}`,
  };
}

export async function getLocalSeriesTitle(id: string): Promise<string> {
  const slug = parseEpisodeId(id).slug;
  const anime = await getAnime(slug).catch(() => null);

  if (!anime) notFound();

  return animeTitle(anime);
}

function toEpisodeCardMini(
  slug: string,
  episode: ReanimeEpisode,
  seasonNumber = 1,
): EpisodeCardMini {
  return {
    id: episodeIdOf(slug, episode.episode_number),
    episode: String(episode.episode_number),
    title: episode.title || `Episode ${episode.episode_number}`,
    thumbnail: episode.thumbnail || "",
    duration: Number(episode.duration || 0) * 60,
    metaTags: [],
    season: seasonNumber,
  };
}

export async function getLocalEpisode(id: string): Promise<Episode> {
  const { slug, episodeNumber } = parseEpisodeId(id);

  const [anime, episodes] = await Promise.all([
    getAnime(slug).catch(() => null),
    getAnimeEpisodes(slug).catch(() => [] as ReanimeEpisode[]),
  ]);

  if (!anime) notFound();

  const currentIndex = episodes.findIndex(
    (episode) => episode.episode_number === episodeNumber,
  );
  const current =
    currentIndex >= 0 ? episodes[currentIndex] : episodes[0] || null;

  const prev = currentIndex > 0 ? episodes[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < episodes.length - 1
      ? episodes[currentIndex + 1]
      : null;

  // ani.pm jadi sumber utama: video & bandwidth ditanggung ani.pm.
  // Kalau judul/episode tidak tersedia di sana, fallback ke FlixCloud.
  const anipmEmbedUrl = await getAniPmEmbedUrl({
    anilistId: anime.anilist_id,
    malId: anime.mal_id,
    episode: episodeNumber,
  }).catch(() => null);

  let stream: ReanimeStream | null = null;
  if (!anipmEmbedUrl) {
    try {
      stream = await getStream(slug, episodeNumber);
    } catch {
      stream = null;
    }
  }

  const servers = stream?.servers || [];
  const media =
    servers.find((server) => server.dataType === "sub" && server.dataLink)
      ?.dataLink ||
    servers.find((server) => server.dataLink)?.dataLink ||
    "";

  return {
    episode: String(current?.episode_number ?? episodeNumber),
    title: current?.title || `Episode ${episodeNumber}`,
    thumbnail: current?.thumbnail || bannerOf(anime) || coverOf(anime),
    duration: Number(current?.duration || anime.duration || 24) * 60,
    metaTags: metaTagsOf(anime, current || undefined),
    releaseDate: current?.aired || new Date().toISOString(),
    likes: 0,
    dislikes: 0,
    description:
      stripHtml(current?.description) || stripHtml(anime.description),
    details: detailsOf(anime),
    media,
    series: {
      id: slug,
      title: animeTitle(anime),
      averageRating: ratingOf(anime),
      totalRating: Number(anime.popularity || 0),
    },
    prevEpisode: prev ? toEpisodeCardMini(slug, prev) : null,
    nextEpisode: next ? toEpisodeCardMini(slug, next) : null,
  };
}

export async function getLocalEpisodeTitle(id: string) {
  const { slug, episodeNumber } = parseEpisodeId(id);

  const [anime, episodes] = await Promise.all([
    getAnime(slug).catch(() => null),
    getAnimeEpisodes(slug).catch(() => [] as ReanimeEpisode[]),
  ]);

  if (!anime) notFound();

  const current = episodes.find(
    (episode) => episode.episode_number === episodeNumber,
  );

  return {
    seriesTitle: animeTitle(anime),
    episodeTitle: current?.title || `Episode ${episodeNumber}`,
  };
}

export async function getLocalSeasonEpisodes(options: {
  seriesId: string;
  seasonId: string;
  pageNumber: number;
  pageSize: number;
  sortOrder: "Newest" | "Oldest";
  showAll: boolean;
}) {
  const { seriesId, seasonId, pageNumber, pageSize, sortOrder, showAll } =
    options;

  const slug = parseEpisodeId(seriesId).slug;
  const seasonNumber = seasonNumberFromId(seasonId, slug);

  if (seasonNumber !== 1) {
    return {
      totalEpisodes: 0,
      episodes: [],
      totalPages: 0,
      pageNumber: 1,
      pageSize: 0,
      currentSortOrder: sortOrder,
    };
  }

  const episodes = await getAnimeEpisodes(slug).catch(
    () => [] as ReanimeEpisode[],
  );

  const sortedEpisodes = episodes.slice().sort((a, b) => {
    const difference = a.episode_number - b.episode_number;
    return sortOrder === "Newest" ? -difference : difference;
  });

  const totalEpisodes = sortedEpisodes.length;
  const pagedEpisodes = showAll
    ? sortedEpisodes
    : sortedEpisodes.slice(
        (pageNumber - 1) * pageSize,
        (pageNumber - 1) * pageSize + pageSize,
      );

  return {
    totalEpisodes,
    episodes: pagedEpisodes.map((episode) => ({
      id: episodeIdOf(slug, episode.episode_number),
      episode: String(episode.episode_number),
      title: episode.title || `Episode ${episode.episode_number}`,
      thumbnail: episode.thumbnail || "",
      duration: Number(episode.duration || 0) * 60,
      releaseDate: episode.aired || "",
      description: stripHtml(episode.description),
      metaTags: [],
    })),
    totalPages: showAll ? 1 : Math.ceil(totalEpisodes / pageSize),
    pageNumber: showAll ? 1 : pageNumber,
    pageSize: showAll ? totalEpisodes : pageSize,
    currentSortOrder: sortOrder,
  };
}

export async function getLocalGenres() {
  try {
    const payload = await api<{
      facets?: { genres?: Record<string, unknown> };
    }>("/api/v1/search", { facets: true, limit: 0 }, 86400);

    return Object.keys(payload.facets?.genres || {}).map((title) => ({
      id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
    }));
  } catch {
    return [];
  }
}

const META_TAGS = [
  "TV",
  "Movie",
  "OVA",
  "ONA",
  "Special",
  "Music",
  "Releasing",
  "Finished",
  "Not Yet Released",
  "Cancelled",
];

export async function getLocalMetaTags() {
  return META_TAGS.map((title) => ({
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    title,
  }));
}
