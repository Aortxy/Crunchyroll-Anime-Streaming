"use client";

import { useEffect, useMemo, useState } from "react";

import { Loader } from "@/assets/icons";

import { StreamSource } from "../../page.types";

import "./index.css";

type StreamPlayerProps = {
  sources: StreamSource[];
  poster: string;
  title: string;
  episodeNumber: string;
  seriesTitle: string;
};

const LOAD_TIMEOUT_MS = 30000;

const StreamPlayer: React.FC<StreamPlayerProps> = ({
  sources,
  poster,
  title,
  episodeNumber,
  seriesTitle,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [isIframeLoaded, setIframeLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  const source = sources[activeIndex] || sources[0];

  // Reset load state whenever the active source or reload attempt changes.
  useEffect(() => {
    setIframeLoaded(false);
    setHasError(false);
  }, [activeIndex, attempt]);

  // Timeout guard: if the embed has not reported a load, surface the retry UI.
  useEffect(() => {
    if (isIframeLoaded) return;

    const timer = setTimeout(() => setHasError(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isIframeLoaded, activeIndex, attempt]);

  const iframeSrc = useMemo(() => source?.url || "", [source]);
  const iframeKey = `${source?.id ?? "default"}-${attempt}`;

  return (
    <div className="stream-player">
      {/* ---------- Stage ---------- */}
      <div className="stream-player-stage">
        {poster && (
          <div
            className="stream-player-poster"
            style={{ backgroundImage: `url(${poster})` }}
            aria-hidden
          />
        )}

        <iframe
          key={iframeKey}
          src={iframeSrc}
          title={`${seriesTitle} - ${title}`}
          className="stream-player-iframe"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
          onLoad={() => {
            setIframeLoaded(true);
            setHasError(false);
          }}
        />

        {/* Loading overlay */}
        {!isIframeLoaded && !hasError && (
          <div className="stream-player-overlay">
            <Loader className="size-10" />
            <p>Loading stream…</p>
          </div>
        )}

        {/* Error overlay */}
        {hasError && (
          <div className="stream-player-overlay">
            <h3>Stream could not be loaded</h3>
            <p>
              The stream server may be slow or unavailable. Try another source
              or retry.
            </p>
            <div className="stream-player-overlay-actions">
              <button
                type="button"
                className="stream-player-button primary"
                onClick={() => setAttempt((v) => v + 1)}
              >
                Retry
              </button>
              {sources.length > 1 && (
                <button
                  type="button"
                  className="stream-player-button"
                  onClick={() =>
                    setActiveIndex((v) => (v + 1) % sources.length)
                  }
                >
                  Next Source
                </button>
              )}
              <a
                className="stream-player-button"
                href={iframeSrc}
                target="_blank"
                rel="noreferrer"
              >
                Open in FlixCloud
              </a>
            </div>
          </div>
        )}

        {/* Episode caption */}
        <div className="stream-player-caption">
          <span className="stream-player-caption-number">
            EP {episodeNumber}
          </span>
          <span className="stream-player-caption-title">{title}</span>
        </div>
      </div>

      {/* ---------- Control bar ---------- */}
      <div className="stream-player-controls">
        <span className="stream-player-controls-label">Source</span>
        <div className="stream-player-controls-group">
          {sources.map((s, index) => (
            <button
              key={s.id}
              type="button"
              className={`stream-player-source-chip${
                index === activeIndex ? " active" : ""
              }`}
              onClick={() => setActiveIndex(index)}
            >
              {s.name}
              <em>{s.type}</em>
            </button>
          ))}
          <button
            type="button"
            className="stream-player-source-chip"
            onClick={() => setAttempt((v) => v + 1)}
            aria-label="Reload stream"
            title="Reload stream"
          >
            ⟳
          </button>
        </div>
      </div>
    </div>
  );
};

export default StreamPlayer;
