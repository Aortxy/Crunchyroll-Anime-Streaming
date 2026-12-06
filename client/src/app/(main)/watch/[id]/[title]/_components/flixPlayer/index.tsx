"use client";

import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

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

type StreamPayload = {
  variants: FlixVariant[];
  audio: FlixAudio[];
};

const FlixPlayer: React.FC<{
  id: string;
  embedUrl: string;
  poster: string;
  title: string;
}> = ({ id, embedUrl, poster, title }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [levels, setLevels] = useState<{ index: number; label: string }[]>([]);
  const [selectedLevel, setSelectedLevel] = useState(-1);
  const [audioTracks, setAudioTracks] = useState<
    { id: number; name: string }[]
  >([]);
  const [selectedAudio, setSelectedAudio] = useState(-1);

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
          const hls = new Hls({
            maxBufferLength: 30,
            backBufferLength: 30,
          });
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

  function changeLevel(value: number) {
    setSelectedLevel(value);
    if (hlsRef.current) hlsRef.current.currentLevel = value;
  }

  function changeAudio(value: number) {
    setSelectedAudio(value);
    if (hlsRef.current) hlsRef.current.audioTrack = value;
  }

  if (status === "error") {
    return (
      <iframe
        src={embedUrl}
        title={title}
        className="video aspect-video w-full"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
        referrerPolicy="origin"
      />
    );
  }

  return (
    <div className="relative w-full bg-black">
      <video
        ref={videoRef}
        poster={poster}
        controls
        playsInline
        className="aspect-video w-full"
      />

      {status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70">
          <Loader className="size-10" />
        </div>
      )}

      {status === "ready" && (levels.length > 1 || audioTracks.length > 1) && (
        <div className="absolute top-3 right-3 z-10 flex gap-2">
          {levels.length > 1 && (
            <select
              value={selectedLevel}
              onChange={(event) => changeLevel(Number(event.target.value))}
              className="rounded bg-black/70 px-2 py-1 text-xs text-white"
              aria-label="Quality"
            >
              <option value={-1}>Auto</option>
              {levels.map((level) => (
                <option key={level.index} value={level.index}>
                  {level.label}
                </option>
              ))}
            </select>
          )}

          {audioTracks.length > 1 && (
            <select
              value={selectedAudio}
              onChange={(event) => changeAudio(Number(event.target.value))}
              className="rounded bg-black/70 px-2 py-1 text-xs text-white"
              aria-label="Audio"
            >
              {audioTracks.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
};

export default FlixPlayer;
