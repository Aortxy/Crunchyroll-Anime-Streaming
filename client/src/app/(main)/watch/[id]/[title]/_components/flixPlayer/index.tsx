"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import {
  FaBackward,
  FaCompress,
  FaExpand,
  FaForward,
  FaGear,
  FaPause,
  FaPlay,
  FaVolumeHigh,
  FaVolumeXmark,
} from "react-icons/fa6";

import { Loader } from "@/assets/icons";

type FlixVariant = {
  name: string;
  bandwidth: number;
  resolution: string;
  url: string;
};

type FlixAudio = {
  name: string;
  language: string;
  default: boolean;
  url: string;
};

type FlixSubtitle = {
  url: string;
  language: string;
  format: string;
  default: boolean;
};

type StreamPayload = {
  native?: boolean;
  variants: FlixVariant[];
  audio: FlixAudio[];
  subtitles: FlixSubtitle[];
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");

  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function subtitleLangCode(subtitle: FlixSubtitle) {
  const match = subtitle.url.match(/_([a-z]{3})_/i);
  return (match?.[1] || "und").toLowerCase();
}

type Cue = { start: number; end: number; text: string };

function parseTimestamp(value: string) {
  const parts = value.trim().split(":").map(Number);
  if (parts.length === 3)
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return parts[0] * 60 + parts[1];
}

function parseVtt(input: string): Cue[] {
  return input
    .replace(/\r\n/g, "\n")
    .split(/\n\n+/)
    .map((block) => {
      const lines = block.split("\n");
      const timeIndex = lines.findIndex((line) => line.includes("-->"));
      if (timeIndex === -1) return null;

      const [start, end] = lines[timeIndex].split("-->").map(parseTimestamp);
      const text = lines
        .slice(timeIndex + 1)
        .join("\n")
        .trim();
      if (!text) return null;

      return { start, end, text };
    })
    .filter((cue): cue is Cue => Boolean(cue));
}

const FlixPlayer: React.FC<{
  id: string;
  embedUrl: string;
  poster: string;
  title: string;
}> = ({ id, embedUrl, poster, title }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [levels, setLevels] = useState<{ index: number; label: string }[]>([]);
  const [selectedLevel, setSelectedLevel] = useState(-1);

  const [audioTracks, setAudioTracks] = useState<
    { id: number; name: string }[]
  >([]);
  const [selectedAudio, setSelectedAudio] = useState(-1);

  const [subtitles, setSubtitles] = useState<FlixSubtitle[]>([]);
  const [selectedSubtitle, setSelectedSubtitle] = useState(-1);

  // ---- Overlay subtitle di atas iframe fallback ----
  // Iframe FlixCloud menerima postMessage tanpa validasi origin; getTime
  // mengembalikan currentTime ke parent, jadi subtitle kita bisa disinkronkan.
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [embedTime, setEmbedTime] = useState(0);
  const [cues, setCues] = useState<Cue[]>([]);

  useEffect(() => {
    let cancelled = false;
    let blobUrl: string | null = null;

    async function setup() {
      try {
        const response = await fetch(
          `/api/stream/${encodeURIComponent(id)}`,
        );
        if (!response.ok) throw new Error("Stream extraction failed");

        const data = (await response.json()) as StreamPayload;
        if (!data.variants?.length) throw new Error("No variants");
        if (cancelled) return;

        setSubtitles(data.subtitles || []);
        // Mode iframe: overlay subtitle default mati (embed punya sendiri).
        const defaultSubtitle =
          data.native === false
            ? -1
            : (data.subtitles || []).findIndex((subtitle) => subtitle.default);
        setSelectedSubtitle(defaultSubtitle);

        if (data.native === false) throw new Error("CDN blocked");

        const origin = window.location.origin;
        const master: string[] = ["#EXTM3U", "#EXT-X-VERSION:3"];
        const hasAudio = data.audio.length > 0;

        data.audio.forEach((track, index) => {
          master.push(
            `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="${track.name}",LANGUAGE="${track.language}",DEFAULT=${track.default || index === 0 ? "YES" : "NO"},AUTOSELECT=YES,URI="${origin}${track.url}"`,
          );
        });

        data.variants.forEach((variant) => {
          master.push(
            `#EXT-X-STREAM-INF:BANDWIDTH=${variant.bandwidth || 1000000}${variant.resolution ? `,RESOLUTION=${variant.resolution}` : ""}${hasAudio ? ',AUDIO="audio"' : ""}`,
          );
          master.push(`${origin}${variant.url}`);
        });

        const blob = new Blob([master.join("\n")], {
          type: "application/vnd.apple.mpegurl",
        });
        blobUrl = URL.createObjectURL(blob);

        const video = videoRef.current;
        if (!video) return;

        if (Hls.isSupported()) {
          const hls = new Hls({ maxBufferLength: 30, backBufferLength: 30 });
          hlsRef.current = hls;

          hls.loadSource(blobUrl);
          hls.attachMedia(video);

          hls.on(Hls.Events.MANIFEST_PARSED, (_, payload) => {
            setLevels(
              payload.levels.map((level, index) => ({
                index,
                label: level.height
                  ? `${level.height}p`
                  : `${Math.round(level.bitrate / 1000)}k`,
              })),
            );
            setStatus("ready");
            video.play().catch(() => {});
          });

          hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
            setAudioTracks(
              hls.audioTracks.map((track, index) => ({
                id: index,
                name: track.name || track.lang || `Track ${index + 1}`,
              })),
            );
            setSelectedAudio(hls.audioTrack);
          });

          hls.on(Hls.Events.ERROR, (_, payload) => {
            if (payload.fatal) setStatus("error");
          });
        } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = blobUrl;
          video.addEventListener(
            "loadedmetadata",
            () => {
              setStatus("ready");
              video.play().catch(() => {});
            },
            { once: true },
          );
        } else {
          setStatus("error");
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    }

    setup();

    return () => {
      cancelled = true;
      hlsRef.current?.destroy();
      hlsRef.current = null;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [id]);

  // Terapkan pilihan subtitle ke text tracks video.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const apply = () => {
      const tracks = video.textTracks;
      for (let i = 0; i < tracks.length; i++)
        tracks[i].mode = i === selectedSubtitle ? "showing" : "disabled";
    };

    apply();
    const timer = window.setTimeout(apply, 300);

    return () => window.clearTimeout(timer);
  }, [selectedSubtitle, subtitles]);

  // Kontrol auto-hide saat memutar.
  function showControls() {
    setControlsVisible(true);

    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      const video = videoRef.current;
      if (video && !video.paused && !settingsOpen) setControlsVisible(false);
    }, 3000);
  }

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  // Keyboard shortcuts (Space, arrows, F, M).
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const tag = (event.target as HTMLElement)?.tagName;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(tag)) return;

      const video = videoRef.current;
      if (!video) return;

      switch (event.key) {
        case " ":
          event.preventDefault();
          if (video.paused) video.play().catch(() => {});
          else video.pause();
          break;
        case "ArrowLeft":
          video.currentTime = Math.max(0, video.currentTime - 10);
          break;
        case "ArrowRight":
          video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
          break;
        case "f":
          toggleFullscreen();
          break;
        case "m":
          video.muted = !video.muted;
          break;
      }

      showControls();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    function onFullscreenChange() {
      setFullscreen(document.fullscreenElement === containerRef.current);
    }

    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Sinkronisasi overlay dengan iframe fallback: minta currentTime berkala.
  useEffect(() => {
    if (status !== "error") return;

    const interval = window.setInterval(() => {
      iframeRef.current?.contentWindow?.postMessage({ command: "getTime" }, "*");
    }, 500);

    function onMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return;

      const data = event.data as { currentTime?: number };
      if (typeof data?.currentTime === "number") setEmbedTime(data.currentTime);
    }

    window.addEventListener("message", onMessage);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("message", onMessage);
    };
  }, [status]);

  // Muat cue subtitle terpilih untuk overlay iframe.
  useEffect(() => {
    const subtitle = subtitles[selectedSubtitle];
    if (status !== "error" || !subtitle) {
      setCues([]);
      return;
    }

    let cancelled = false;
    fetch(subtitle.url)
      .then((res) => res.text())
      .then((text) => {
        if (!cancelled) setCues(parseVtt(text));
      })
      .catch(() => {
        if (!cancelled) setCues([]);
      });

    return () => {
      cancelled = true;
    };
  }, [status, selectedSubtitle, subtitles]);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }

  function skip(seconds: number) {
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = Math.min(
      Math.max(0, video.currentTime + seconds),
      video.duration || 0,
    );
  }

  function seek(value: number) {
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = value;
    setCurrentTime(value);
  }

  function changeVolume(value: number) {
    const video = videoRef.current;
    if (!video) return;

    video.volume = value;
    video.muted = value === 0;
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;

    video.muted = !video.muted;
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else containerRef.current?.requestFullscreen?.();
  }

  function changeLevel(value: number) {
    setSelectedLevel(value);
    if (hlsRef.current) hlsRef.current.currentLevel = value;
  }

  function changeAudio(value: number) {
    setSelectedAudio(value);
    if (hlsRef.current) hlsRef.current.audioTrack = value;
  }

  if (status === "error") {
    const activeCue = cues.find(
      (cue) => embedTime >= cue.start && embedTime <= cue.end,
    );

    return (
      <div className="relative aspect-video w-full overflow-hidden bg-black">
        <iframe
          ref={iframeRef}
          src={embedUrl}
          title={title}
          className="size-full"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
        />

        {/* Overlay subtitle tersinkron (dari postMessage getTime iframe). */}
        {activeCue && (
          <div className="pointer-events-none absolute inset-x-0 bottom-14 z-10 flex justify-center px-8">
            <span className="max-w-[90%] rounded bg-black/70 px-2 py-0.5 text-center text-sm font-semibold whitespace-pre-line text-white [text-shadow:_0_1px_2px_black]">
              {activeCue.text}
            </span>
          </div>
        )}

        {subtitles.length > 0 && (
          <div className="absolute top-2 right-2 z-10">
            <select
              value={selectedSubtitle}
              onChange={(event) =>
                setSelectedSubtitle(Number(event.target.value))
              }
              aria-label="Subtitle"
              className="max-w-40 rounded bg-black/70 px-2 py-1 text-xs text-white"
            >
              <option value={-1}>Subtitle: Off</option>
              {subtitles.map((subtitle, index) => (
                <option key={index} value={index}>
                  {subtitle.language}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="group relative aspect-video w-full overflow-hidden bg-black"
      onMouseMove={showControls}
      onTouchStart={showControls}
    >
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        className="size-full"
        onClick={togglePlay}
        onPlay={() => {
          setPlaying(true);
          showControls();
        }}
        onPause={() => {
          setPlaying(false);
          setControlsVisible(true);
        }}
        onTimeUpdate={(event) =>
          setCurrentTime(event.currentTarget.currentTime)
        }
        onLoadedMetadata={(event) =>
          setDuration(event.currentTarget.duration)
        }
        onVolumeChange={(event) => {
          setVolume(event.currentTarget.volume);
          setMuted(event.currentTarget.muted);
        }}
        onEnded={() => setControlsVisible(true)}
      >
        {subtitles.map((subtitle, index) => (
          <track
            key={index}
            kind="subtitles"
            src={subtitle.url}
            srcLang={subtitleLangCode(subtitle)}
            label={subtitle.language}
          />
        ))}
      </video>

      {status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70">
          <Loader className="size-10" />
        </div>
      )}

      {status === "ready" && !playing && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play"
          className="absolute top-1/2 left-1/2 z-10 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-[var(--app-background-crunchyroll-orange)]"
        >
          <FaPlay className="ml-1 size-6" />
        </button>
      )}

      {status === "ready" && (
        <div
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pt-10 pb-2 transition-opacity duration-200 ${
            controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Seek"
            className="h-1 w-full cursor-pointer accent-[var(--app-background-crunchyroll-orange)]"
          />

          <div className="mt-1 flex items-center gap-2 text-white">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pause" : "Play"}
              className="p-1.5 hover:text-[var(--app-background-crunchyroll-orange)]"
            >
              {playing ? (
                <FaPause className="size-4" />
              ) : (
                <FaPlay className="size-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => skip(-10)}
              aria-label="Back 10 seconds"
              className="p-1.5 hover:text-[var(--app-background-crunchyroll-orange)]"
            >
              <FaBackward className="size-4" />
            </button>

            <button
              type="button"
              onClick={() => skip(10)}
              aria-label="Forward 10 seconds"
              className="p-1.5 hover:text-[var(--app-background-crunchyroll-orange)]"
            >
              <FaForward className="size-4" />
            </button>

            <span className="ml-1 text-xs font-medium tabular-nums">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>

            <div className="flex-1" />

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"}
              className="p-1.5 hover:text-[var(--app-background-crunchyroll-orange)]"
            >
              {muted || volume === 0 ? (
                <FaVolumeXmark className="size-4" />
              ) : (
                <FaVolumeHigh className="size-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(event) => changeVolume(Number(event.target.value))}
              aria-label="Volume"
              className="hidden h-1 w-20 cursor-pointer accent-[var(--app-background-crunchyroll-orange)] sm:block"
            />

            <button
              type="button"
              onClick={() => setSettingsOpen((open) => !open)}
              aria-label="Settings"
              className={`p-1.5 hover:text-[var(--app-background-crunchyroll-orange)] ${settingsOpen ? "text-[var(--app-background-crunchyroll-orange)]" : ""}`}
            >
              <FaGear className="size-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="p-1.5 hover:text-[var(--app-background-crunchyroll-orange)]"
            >
              {fullscreen ? (
                <FaCompress className="size-4" />
              ) : (
                <FaExpand className="size-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {settingsOpen && status === "ready" && (
        <div className="absolute right-3 bottom-16 z-30 flex w-56 flex-col gap-2 rounded-md bg-black/90 p-3 text-white">
          <h4 className="text-xs font-bold uppercase tracking-wide text-white/60">
            Settings
          </h4>

          {levels.length > 1 && (
            <label className="flex items-center justify-between gap-2 text-xs">
              Quality
              <select
                value={selectedLevel}
                onChange={(event) => changeLevel(Number(event.target.value))}
                className="rounded bg-white/10 px-2 py-1 text-xs text-white"
              >
                <option value={-1}>Auto</option>
                {levels.map((level) => (
                  <option key={level.index} value={level.index}>
                    {level.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {audioTracks.length > 1 && (
            <label className="flex items-center justify-between gap-2 text-xs">
              Audio
              <select
                value={selectedAudio}
                onChange={(event) => changeAudio(Number(event.target.value))}
                className="rounded bg-white/10 px-2 py-1 text-xs text-white"
              >
                {audioTracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {subtitles.length > 0 && (
            <label className="flex items-center justify-between gap-2 text-xs">
              Subtitle
              <select
                value={selectedSubtitle}
                onChange={(event) =>
                  setSelectedSubtitle(Number(event.target.value))
                }
                className="max-w-32 rounded bg-white/10 px-2 py-1 text-xs text-white"
              >
                <option value={-1}>Off</option>
                {subtitles.map((subtitle, index) => (
                  <option key={index} value={index}>
                    {subtitle.language}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
};

export default FlixPlayer;
