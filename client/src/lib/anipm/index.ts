/**
 * ani.pm Player API (https://ani.pm/developers).
 *
 * Embed publik gratis tanpa key: ani.pm yang menghosting video, subtitle,
 * dan bandwidth. Halaman kita hanya menampilkan iframe-nya.
 */

const BASE = "https://ani.pm";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// Public key aplikasi ani.pm ("funroll"). Aman tampil di URL embed;
// secret key (sk_live_...) tidak pernah dipakai di client.
const PUBLIC_KEY =
  process.env.ANIPM_PUBLIC_KEY || "pk_live_DrNy1h3WxwG0aOZQ92A1iG8I";

type AniPmEpisode = {
  number: number;
  available?: { sub?: boolean; dub?: boolean };
  embed?: { sub?: string; dub?: string };
};

type AniPmSeries = {
  anilistId?: number;
  malId?: number;
  title?: string;
  episodeList?: AniPmEpisode[];
};

async function api<T>(pathname: string): Promise<T> {
  const res = await fetch(`${BASE}${pathname}`, {
    headers: {
      accept: "application/json",
      "user-agent": UA,
      referer: `${BASE}/`,
    },
    next: { revalidate: 3600 },
  });

  if (!res.ok) throw new Error(`ani.pm ${pathname}: HTTP ${res.status}`);

  const payload = (await res.json()) as { data?: T };
  if (!payload.data) throw new Error(`ani.pm ${pathname}: empty data`);

  return payload.data;
}

/**
 * Cari URL embed ani.pm untuk satu episode.
 * Mengembalikan null kalau judul atau episode tidak tersedia.
 */
export async function getAniPmEmbedUrl(options: {
  anilistId?: number;
  malId?: number;
  episode: number;
  lang?: "sub" | "dub";
}): Promise<string | null> {
  const { episode, lang = "sub" } = options;

  let anilistId = Number(options.anilistId || 0);

  if (!anilistId && options.malId) {
    const results = await api<
      { anilistId?: number; available?: boolean }[]
    >(`/api/partner/v1/lookup?mal=${Number(options.malId)}`);

    const match = results.find((item) => item.available && item.anilistId);
    anilistId = Number(match?.anilistId || 0);
  }

  if (!anilistId) return null;

  const series = await api<AniPmSeries>(
    `/api/partner/v1/series/${anilistId}`,
  );

  const current = (series.episodeList || []).find(
    (item) => item.number === episode,
  );
  if (!current?.embed) return null;

  const available = current.available || {};
  const resolvedLang: "sub" | "dub" | null = available[lang]
    ? lang
    : available.sub
      ? "sub"
      : available.dub
        ? "dub"
        : null;

  if (!resolvedLang) return null;

  const embedUrl = current.embed[resolvedLang];
  if (!embedUrl) return null;

  const url = new URL(embedUrl);
  if (PUBLIC_KEY) url.searchParams.set("key", PUBLIC_KEY);

  return url.toString();
}
