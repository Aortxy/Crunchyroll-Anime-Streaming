import { notFound } from "next/navigation";

import type { BannerItem } from "@/app/(main)/_components/banner/index.types";
import type { DataFeedItem } from "@/app/(main)/_components/dataFeedRow/index.types";
import type { Series } from "@/app/(main)/series/[id]/[title]/page.types";
import type {
  Episode,
  EpisodeCardMini,
} from "@/app/(main)/watch/[id]/[title]/page.types";

import {
  episodes,
  episodesById,
  genres,
  genresById,
  metaTags,
  metaTagsById,
  seasons,
  seasonsById,
  series,
  seriesById,
} from "./seed";
import type { LocalEpisode, LocalSeason, LocalSeries } from "./seed";

/**
 * Mode lokal aktif kalau MONGODB_URI tidak diisi, atau DATA_SOURCE=local.
 * Dengan begitu repo asli tetap bisa memakai MongoDB hanya dengan mengisi env.
 */
export function isLocalData() {
  return !process.env.MONGODB_URI || process.env.DATA_SOURCE === "local";
}

function metaTagTitles(ids: string[]) {
  return ids
    .map((id) => metaTagsById.get(id)?.title)
    .filter((title): title is string => Boolean(title));
}

function genreTitles(ids: string[]) {
  return ids
    .map((id) => genresById.get(id)?.title)
    .filter((title): title is string => Boolean(title));
}

function seriesSeasons(seriesItem: LocalSeries) {
  return seriesItem.seasonIds
    .map((id) => seasonsById.get(id))
    .filter((season): season is LocalSeason => Boolean(season));
}

function seriesEpisodes(seriesItem: LocalSeries) {
  return seriesSeasons(seriesItem).flatMap((season) =>
    season.episodeIds
      .map((id) => episodesById.get(id))
      .filter((episode): episode is LocalEpisode => Boolean(episode)),
  );
}

function firstEpisode(seriesItem: LocalSeries) {
  return seriesEpisodes(seriesItem)[0];
}

function toBannerItem(seriesItem: LocalSeries): BannerItem {
  const episode = firstEpisode(seriesItem);

  return {
    id: seriesItem.id,
    title: seriesItem.title,
    banner: seriesItem.banner,
    metaTags: metaTagTitles(seriesItem.metaTagIds),
    genres: genreTitles(seriesItem.genreIds),
    description: seriesItem.description,
    totalSeasons: seriesItem.seasonIds.length,
    episodeId: episode?.id ?? "",
    episodeTitle: episode?.title ?? "",
  };
}

function toDataFeedItem(seriesItem: LocalSeries): DataFeedItem {
  const episode = firstEpisode(seriesItem);

  return {
    id: seriesItem.id,
    title: seriesItem.title,
    poster: { raw: seriesItem.poster.raw },
    metaTags: metaTagTitles(seriesItem.metaTagIds),
    averageRating: seriesItem.averageRating,
    totalRating: seriesItem.totalRating,
    description: seriesItem.description,
    totalSeasons: seriesItem.seasonIds.length,
    totalEpisodes: seriesEpisodes(seriesItem).length,
    episodeId: episode?.id ?? "",
    episodeTitle: episode?.title ?? "",
  };
}

export function getLocalBannerItems(size = 6): BannerItem[] {
  return series.slice(0, size).map(toBannerItem);
}

export function getLocalTopPicksForYou(size = 10): DataFeedItem[] {
  return series.slice(0, size).map(toDataFeedItem);
}

export function getLocalNewlyUpdatedSeries(limit = 21): DataFeedItem[] {
  return [...series]
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
    .slice(0, limit)
    .map(toDataFeedItem);
}

export function getLocalSeries(id: string): Series {
  const seriesItem = seriesById.get(id);
  if (!seriesItem) notFound();

  const episode = firstEpisode(seriesItem);

  return {
    poster: { tall: seriesItem.poster.tall, wide: seriesItem.poster.wide },
    title: seriesItem.title,
    metaTags: metaTagTitles(seriesItem.metaTagIds),
    genres: genreTitles(seriesItem.genreIds),
    averageRating: seriesItem.averageRating,
    totalRating: seriesItem.totalRating,
    description: seriesItem.description,
    details: seriesItem.details,
    licence: seriesItem.licence,
    seasons: seriesSeasons(seriesItem).map((season) => ({
      id: season.id,
      season: season.season,
      title: season.title,
      totalEpisodes: season.episodeIds.length,
    })),
    episodeId: episode?.id ?? "",
    episodeTitle: episode?.title ?? "",
  };
}

export function getLocalSeriesTitle(id: string): string {
  const seriesItem = seriesById.get(id);
  if (!seriesItem) notFound();

  return seriesItem.title;
}

function toEpisodeCardMini(
  episode: LocalEpisode,
  seasonNumber: number,
): EpisodeCardMini {
  return {
    id: episode.id,
    episode: episode.episode,
    title: episode.title,
    thumbnail: episode.thumbnail,
    duration: episode.duration,
    metaTags: metaTagTitles(episode.metaTagIds),
    season: seasonNumber,
  };
}

export function getLocalEpisode(id: string): Episode {
  const episode = episodesById.get(id);
  if (!episode) notFound();

  const seriesItem = seriesById.get(episode.seriesId);
  if (!seriesItem) notFound();

  const season = seasonsById.get(episode.seasonId);
  if (!season) notFound();

  const allEpisodes = seriesEpisodes(seriesItem);
  const currentIndex = allEpisodes.findIndex((item) => item.id === id);

  const prev = currentIndex > 0 ? allEpisodes[currentIndex - 1] : null;
  const next =
    currentIndex >= 0 && currentIndex < allEpisodes.length - 1
      ? allEpisodes[currentIndex + 1]
      : null;

  const prevSeason = prev ? seasonsById.get(prev.seasonId) : undefined;
  const nextSeason = next ? seasonsById.get(next.seasonId) : undefined;

  return {
    episode: episode.episode,
    title: episode.title,
    thumbnail: episode.thumbnail,
    duration: episode.duration,
    metaTags: metaTagTitles(episode.metaTagIds),
    releaseDate: episode.releaseDate,
    likes: episode.likes,
    dislikes: episode.dislikes,
    description: episode.description,
    details: episode.details,
    media: episode.media,
    series: {
      id: seriesItem.id,
      title: seriesItem.title,
      averageRating: seriesItem.averageRating,
      totalRating: seriesItem.totalRating,
    },
    prevEpisode: prev ? toEpisodeCardMini(prev, prevSeason?.season ?? 1) : null,
    nextEpisode: next ? toEpisodeCardMini(next, nextSeason?.season ?? 1) : null,
  };
}

export function getLocalEpisodeTitle(id: string) {
  const episode = episodesById.get(id);
  if (!episode) notFound();

  const seriesItem = seriesById.get(episode.seriesId);
  if (!seriesItem) notFound();

  return { seriesTitle: seriesItem.title, episodeTitle: episode.title };
}

export function getLocalSeasonEpisodes(options: {
  seriesId: string;
  seasonId: string;
  pageNumber: number;
  pageSize: number;
  sortOrder: "Newest" | "Oldest";
  showAll: boolean;
}) {
  const { seriesId, seasonId, pageNumber, pageSize, sortOrder, showAll } =
    options;

  const seriesItem = seriesById.get(seriesId);
  if (!seriesItem || !seriesItem.seasonIds.includes(seasonId)) {
    return {
      totalEpisodes: 0,
      episodes: [],
      totalPages: 0,
      pageNumber: 1,
      pageSize: 0,
      currentSortOrder: sortOrder,
    };
  }

  const season = seasonsById.get(seasonId);
  if (!season) {
    return {
      totalEpisodes: 0,
      episodes: [],
      totalPages: 0,
      pageNumber: 1,
      pageSize: 0,
      currentSortOrder: sortOrder,
    };
  }

  const sortedEpisodes = season.episodeIds
    .map((id) => episodesById.get(id))
    .filter((episode): episode is LocalEpisode => Boolean(episode))
    .sort((a, b) => {
      const difference =
        new Date(a.releaseDate).getTime() - new Date(b.releaseDate).getTime();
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
      id: episode.id,
      episode: episode.episode,
      title: episode.title,
      thumbnail: episode.thumbnail,
      duration: episode.duration,
      releaseDate: episode.releaseDate,
      description: episode.description,
      metaTags: metaTagTitles(episode.metaTagIds),
    })),
    totalPages: showAll ? 1 : Math.ceil(totalEpisodes / pageSize),
    pageNumber: showAll ? 1 : pageNumber,
    pageSize: showAll ? totalEpisodes : pageSize,
    currentSortOrder: sortOrder,
  };
}

export function getLocalGenres() {
  return genres.map((genre) => ({ id: genre.id, title: genre.title }));
}

export function getLocalMetaTags() {
  return metaTags.map((metaTag) => ({
    id: metaTag.id,
    title: metaTag.title,
  }));
}

export { episodes, seasons, series };
