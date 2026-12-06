import { NextRequest, NextResponse } from "next/server";

import { extractStream, probePlayable } from "@/lib/flixcloud";
import { getLocalStreamServers } from "@/lib/local-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/stream/[id]
 * id = `${animeSlug}~ep~${episodeNumber}` (id episode dari Re:ANIME).
 *
 * Mengambil embed FlixCloud dari Re:ANIME, mengekstrak URL stream asli,
 * lalu mengembalikan daftar variant (kualitas) + audio + subtitle.
 * URL variant/audio sudah diarahkan ke proxy playlist kita.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    const servers = await getLocalStreamServers(decodeURIComponent(id));
    const server =
      servers.find((item) => item.dataType === "sub" && item.dataLink) ||
      servers.find((item) => item.dataLink);

    if (!server?.dataLink)
      return NextResponse.json(
        { error: "No stream available for this episode" },
        { status: 404 },
      );

    const stream = await extractStream(String(server.dataLink));

    // Beban video (playlist + segmen) bisa dialihkan ke Cloudflare Worker
    // lewat STREAM_PROXY_ORIGIN supaya tidak memakan kuota bandwidth Vercel.
    const proxyOrigin = process.env.STREAM_PROXY_ORIGIN?.replace(/\/+$/, "");

    // Probe sekali: kalau CDN memblokir IP datacenter (403), langsung
    // suruh player memakai iframe tanpa mencoba HLS dulu.
    const lowestVariant = [...stream.variants].sort(
      (a, b) => a.bandwidth - b.bandwidth,
    )[0];
    const native = lowestVariant
      ? await probePlayable(
          lowestVariant.url,
          Buffer.from(stream.playlistKey, "base64"),
          proxyOrigin,
        )
      : false;

    const key = encodeURIComponent(stream.playlistKey);
    const playlistProxy = proxyOrigin
      ? (url: string) =>
          `${proxyOrigin}/playlist?u=${encodeURIComponent(url)}&k=${key}`
      : (url: string) =>
          `/api/stream/playlist?u=${encodeURIComponent(url)}&k=${key}`;

    return NextResponse.json(
      {
        native,
        variants: stream.variants.map((variant) => ({
          ...variant,
          url: playlistProxy(variant.url),
        })),
        audio: stream.audio.map((track) => ({
          ...track,
          url: playlistProxy(track.url),
        })),
        subtitles: stream.subtitles.map((subtitle) => ({
          ...subtitle,
          url: `/api/stream/subtitle?u=${encodeURIComponent(subtitle.url)}&format=${encodeURIComponent(subtitle.format)}`,
        })),
      },
      {
        // Deterministik per episode (tanpa token), aman di-cache CDN.
        headers: {
          "cache-control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to extract stream",
      },
      { status: 502 },
    );
  }
}
