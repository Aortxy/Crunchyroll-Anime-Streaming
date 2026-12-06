"use client";

import { useEffect, useState } from "react";

import { Loader } from "@/assets/icons";

const ANIPM_BASE = "https://ani.pm";
// Public key aplikasi ani.pm; aman tampil di URL embed.
const ANIPM_KEY = "pk_live_DrNy1h3WxwG0aOZQ92A1iG8I";
const LOOKUP_TIMEOUT_MS = 4000;

type SmartPlayerProps = {
  anilistId?: number;
  malId?: number;
  episode: number;
  flixEmbedUrl?: string;
  poster?: string;
  title: string;
};

/**
 * Memilih sumber playback terbaik:
 * 1. ani.pm (video & bandwidth ditanggung ani.pm) - dicari dari browser,
 *    karena Partner API-nya mengizinkan CORS dan memakai IP penonton.
 * 2. iframe FlixCloud (langsung tampil selagi ani.pm dicek).
 */
const SmartPlayer: React.FC<SmartPlayerProps> = ({
  anilistId,
  malId,
  episode,
  flixEmbedUrl,
  poster,
  title,
}) => {
  const [anipmUrl, setAnipmUrl] = useState<string | null>(null);
  const [resolving, setResolving] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => controller.abort(),
      LOOKUP_TIMEOUT_MS,
    );

    async function resolve() {
      try {
        let resolvedAnilistId = Number(anilistId) || 0;

        if (!resolvedAnilistId && malId) {
          const res = await fetch(
            `${ANIPM_BASE}/api/partner/v1/lookup?mal=${malId}`,
            { signal: controller.signal },
          );
          const payload = await res.json();
          const match = (payload.data || []).find(
            (item: { available?: boolean; anilistId?: number }) =>
              item.available && item.anilistId,
          );
          resolvedAnilistId = Number(match?.anilistId || 0);
        }

        if (!resolvedAnilistId || cancelled) return;

        const res = await fetch(
          `${ANIPM_BASE}/api/partner/v1/series/${resolvedAnilistId}`,
          { signal: controller.signal },
        );
        const payload = await res.json();

        const current = (
          payload.data?.episodeList as
            | {
                number?: number;
                available?: { sub?: boolean; dub?: boolean };
                embed?: { sub?: string; dub?: string };
              }[]
            | undefined
        )?.find((item) => item.number === episode);

        const lang = current?.available?.sub
          ? "sub"
          : current?.available?.dub
            ? "dub"
            : null;
        const url = lang ? current?.embed?.[lang] : null;

        if (url && !cancelled) {
          const withKey = new URL(url);
          withKey.searchParams.set("key", ANIPM_KEY);
          // Samakan aksen player dengan tema kita + lanjut episode otomatis.
          withKey.searchParams.set("color", "ff640a");
          withKey.searchParams.set("autonext", "1");
          setAnipmUrl(withKey.toString());
        }
      } catch {
        // ani.pm lambat/offline: tetap pakai fallback.
      } finally {
        window.clearTimeout(timer);
        if (!cancelled) setResolving(false);
      }
    }

    resolve();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [anilistId, malId, episode]);

  const embedUrl = anipmUrl || flixEmbedUrl || "";

  if (!embedUrl) {
    return (
      <div className="grid aspect-video w-full place-items-center bg-black">
        {resolving ? (
          <Loader className="size-10" />
        ) : (
          <p className="px-6 text-center text-sm text-[var(--meta-color)]">
            Stream not available for this episode.
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className="relative aspect-video w-full bg-black"
      style={
        poster
          ? { backgroundImage: `url(${poster})`, backgroundSize: "cover" }
          : undefined
      }
    >
      <iframe
        key={embedUrl}
        src={embedUrl}
        title={title}
        className="size-full"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media; screen-wake-lock"
        allowFullScreen
        referrerPolicy="origin"
      />
    </div>
  );
};

export default SmartPlayer;
