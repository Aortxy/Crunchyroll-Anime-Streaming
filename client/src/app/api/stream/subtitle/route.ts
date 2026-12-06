import { NextRequest, NextResponse } from "next/server";

import { assToVtt, srtToVtt } from "@/lib/subtitles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const SUBTITLE_HOST_SUFFIX = "subtites4you.com";

/**
 * GET /api/stream/subtitle?u=<url>&format=ass|srt
 * Proxy + konversi subtitle ke WebVTT.
 */
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u");
  const format = (req.nextUrl.searchParams.get("format") || "").toLowerCase();
  if (!u) return new NextResponse("Missing url", { status: 400 });

  let target: URL;
  try {
    target = new URL(u);
  } catch {
    return new NextResponse("Invalid url", { status: 400 });
  }

  if (
    target.protocol !== "https:" ||
    !target.hostname.endsWith(SUBTITLE_HOST_SUFFIX)
  )
    return new NextResponse("Forbidden", { status: 403 });

  const upstream = await fetch(target.toString(), {
    headers: { "user-agent": UA, referer: "https://flixcloud.cc/" },
    cache: "no-store",
  });

  if (!upstream.ok)
    return new NextResponse(`Upstream ${upstream.status}`, {
      status: upstream.status,
    });

  const raw = await upstream.text();
  const isSrt = format === "srt" || target.pathname.endsWith(".srt");

  return new NextResponse(isSrt ? srtToVtt(raw) : assToVtt(raw), {
    status: 200,
    headers: {
      "content-type": "text/vtt; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
