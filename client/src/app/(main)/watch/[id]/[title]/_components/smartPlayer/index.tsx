"use client";

import { useEffect, useRef, useState } from "react";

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

type StreamServer = {
  id: string;
  label: string;
  hint?: string;
  url: string;
};

function withEmbedParams(url: string) {
  const parsed = new URL(url);
  parsed.searchParams.set("key", ANIPM_KEY);
  // Samakan aksen player dengan tema kita + lanjut episode otomatis.
  parsed.searchParams.set("color", "ff640a");
  parsed.searchParams.set("autonext", "1");
  return parsed.toString();
}

/**
 * Player multi-server: ani.pm (video & bandwidth ditanggung ani.pm, dicari
 * dari browser karena Partner API-nya CORS-open) dan iframe FlixCloud sebagai
 * cadangan. Kedua sumber adalah iframe, jadi tidak ada video yang lewat server
 * kita.
 */
const SmartPlayer: React.FC<SmartPlayerProps> = ({
  anilistId,
  malId,
  episode,
  flixEmbedUrl,
  poster,
  title,
}) => {
  const initialServers: StreamServer[] = flixEmbedUrl
    ? [{ id: "flix", label: "FlixCloud", url: flixEmbedUrl }]
    : [];

  const [servers, setServers] = useState<StreamServer[]>(initialServers);
  const [activeId, setActiveId] = useState<string | null>(
    initialServers[0]?.id ?? null,
  );
  const [resolving, setResolving] = useState(true);

  // Hanya auto-pindah ke ani.pm sekali, selama user belum memilih server.
  const userPickedRef = useRef(false);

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

        const anipmServers: StreamServer[] = [];
        if (current?.available?.sub && current.embed?.sub)
          anipmServers.push({
            id: "anipm-sub",
            label: "ani.pm",
            hint: "Sub",
            url: withEmbedParams(current.embed.sub),
          });
        if (current?.available?.dub && current.embed?.dub)
          anipmServers.push({
            id: "anipm-dub",
            label: "ani.pm",
            hint: "Dub",
            url: withEmbedParams(current.embed.dub),
          });

        if (!cancelled && anipmServers.length) {
          setServers((prev) => [
            ...anipmServers,
            ...prev.filter((item) => item.id === "flix"),
          ]);
          if (!userPickedRef.current) setActiveId(anipmServers[0].id);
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

  const active =
    servers.find((server) => server.id === activeId) || servers[0];

  function pickServer(id: string) {
    userPickedRef.current = true;
    setActiveId(id);
  }

  if (!active) {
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
    <div className="w-full bg-black">
      <div
        className="relative aspect-video w-full"
        style={
          poster
            ? { backgroundImage: `url(${poster})`, backgroundSize: "cover" }
            : undefined
        }
      >
        <iframe
          key={active.id}
          src={active.url}
          title={title}
          className="size-full"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media; screen-wake-lock"
          allowFullScreen
          referrerPolicy="origin"
        />
      </div>

      {servers.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--app-border-primary)] bg-[var(--app-background-secondary)] px-4 py-2">
          <span className="mr-1 text-[0.65rem] font-black tracking-wider text-[var(--meta-color)] uppercase">
            Server
          </span>

          {servers.map((server) => (
            <button
              key={server.id}
              type="button"
              onClick={() => pickServer(server.id)}
              aria-pressed={server.id === active.id}
              className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                server.id === active.id
                  ? "border-[var(--app-background-crunchyroll-orange)] bg-[var(--app-background-crunchyroll-orange)] text-white"
                  : "border-[var(--app-border-primary)] bg-[var(--app-background-tertiary)] text-[var(--app-text-secondary)] hover:text-white"
              }`}
            >
              {server.label}
              {server.hint && (
                <em className="text-[0.6rem] font-black uppercase not-italic opacity-70">
                  {server.hint}
                </em>
              )}
            </button>
          ))}

          {resolving && <Loader className="size-4" />}
        </div>
      )}
    </div>
  );
};

export default SmartPlayer;
