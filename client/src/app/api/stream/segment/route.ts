import { NextRequest, NextResponse } from "next/server";

import { isSegmentHost } from "@/lib/flixcloud";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/**
 * GET /api/stream/segment?u=<segment-url>
 *
 * Proxy segmen video. CDN segmen menolak (403) request tanpa
 * Referer https://flixcloud.cc/, yang tidak bisa dipalsukan browser.
 * Response di-stream supaya tidak kena limit 4.5 MB Vercel.
 */
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u");
  if (!u) return new NextResponse("Missing url", { status: 400 });

  let target: URL;
  try {
    target = new URL(u);
  } catch {
    return new NextResponse("Invalid url", { status: 400 });
  }

  if (target.protocol !== "https:" || !isSegmentHost(target.hostname))
    return new NextResponse("Forbidden", { status: 403 });

  const range = req.headers.get("range");

  const upstream = await fetch(target.toString(), {
    headers: {
      "user-agent": UA,
      referer: "https://flixcloud.cc/",
      ...(range ? { range } : {}),
    },
    cache: "no-store",
  });

  if (!upstream.ok)
    return new NextResponse(`Upstream ${upstream.status}`, {
      status: upstream.status,
    });

  const headers = new Headers();
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  // Segmen tidak bergantung token/cookie: aman di-cache CDN selamanya
  // (URL-nya unik per episode+segmen). Range request tidak di-cache.
  headers.set(
    "cache-control",
    upstream.status === 206
      ? "no-store"
      : "public, max-age=31536000, s-maxage=31536000, immutable",
  );

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers,
  });
}
