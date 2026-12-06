import { NextRequest, NextResponse } from "next/server";

import { isSegmentHost, xorDecryptPlaylist } from "@/lib/flixcloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PLAYLIST_HOST_PATTERN = /^fetch\d+\.flixcloud\.cc$/;

/**
 * GET /api/stream/playlist?u=<playlist-url>&k=<__pk base64>
 *
 * Fetch playlist FlixCloud (variant/audio), dekripsi XOR dengan __pk,
 * lalu rewrite:
 * - segmen di host CDN -> /api/stream/segment (butuh Referer flixcloud)
 * - URI key.bin tetap absolut (CORS terbuka)
 */
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u");
  const k = req.nextUrl.searchParams.get("k");
  if (!u || !k) return new NextResponse("Missing params", { status: 400 });

  let target: URL;
  try {
    target = new URL(u);
  } catch {
    return new NextResponse("Invalid url", { status: 400 });
  }

  if (
    target.protocol !== "https:" ||
    !PLAYLIST_HOST_PATTERN.test(target.hostname)
  )
    return new NextResponse("Forbidden", { status: 403 });

  const pk = Buffer.from(k, "base64");
  if (pk.length !== 32) return new NextResponse("Invalid key", { status: 400 });

  const upstream = await fetch(target.toString(), {
    headers: { "user-agent": UA, referer: "https://flixcloud.cc/" },
    cache: "no-store",
  });

  if (!upstream.ok)
    return new NextResponse(`Upstream ${upstream.status}`, {
      status: upstream.status,
    });

  const playlist = xorDecryptPlaylist(await upstream.text(), pk);

  const rewritten = playlist
    .split(/\r?\n/)
    .map((line) => {
      if (!line.trim()) return line;

      if (line.startsWith("#EXT-X-KEY:") || line.startsWith("#EXT-X-MAP:")) {
        return line.replace(
          /URI="([^"]+)"/,
          (_match, uri: string) =>
            `URI="${new URL(uri, target).toString()}"`,
        );
      }

      if (line.startsWith("#")) return line;

      const absolute = new URL(line.trim(), target);
      if (!isSegmentHost(absolute.hostname))
        return absolute.toString();

      return `/api/stream/segment?u=${encodeURIComponent(absolute.toString())}`;
    })
    .join("\n");

  return new NextResponse(rewritten, {
    status: 200,
    headers: {
      "content-type": "application/vnd.apple.mpegurl",
      // Playlist deterministik per URL (kunci __pk ada di query),
      // jadi boleh di-cache CDN sebentar untuk mengurangi invocations.
      "cache-control": "public, max-age=60, s-maxage=60",
    },
  });
}
