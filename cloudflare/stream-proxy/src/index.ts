/**
 * Cloudflare Worker: proxy playlist & segmen video FlixCloud.
 *
 * Kenapa di sini:
 * - Segmen video = traffic terbesar. Di Cloudflare kuota dihitung per request
 *   (Workers free: 100k/hari, paid $5: 10M/bulan), bukan per GB seperti Vercel.
 * - Subrequest keluar dari jaringan Cloudflare, jadi CDN yang memblokir IP
 *   datacenter lain bisa saja tetap melayani.
 *
 * Endpoint:
 * - GET /playlist?u=<playlist-url>&k=<__pk base64>
 * - GET /segment?u=<segment-url>
 */

const REFERER = "https://flixcloud.cc/";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PLAYLIST_HOST = /^fetch\d+\.flixcloud\.cc$/;

/** CDN segmen berganti-ganti per episode (vault-91.lynxcdn.space, ...). */
function isSegmentHost(hostname: string) {
  return hostname.endsWith(".cdn.space") || hostname.endsWith("cdn.space");
}

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, OPTIONS",
  "access-control-allow-headers": "Range",
  "access-control-expose-headers": "Content-Length, Content-Range",
};

function base64ToBytes(value: string): Uint8Array {
  // Samakan dengan Buffer.from(x, "base64") di Node: buang whitespace,
  // terima base64url, dan lengkapi padding yang hilang.
  let normalized = value
    .replace(/\s+/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const remainder = normalized.length % 4;
  if (remainder) normalized += "=".repeat(4 - remainder);

  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Playlist FlixCloud di-XOR dengan __pk (32 byte berulang). */
function xorDecryptPlaylist(text: string, pk: Uint8Array): string {
  if (!text.trim() || text.startsWith("#EXTM3U")) return text;

  const cipher = base64ToBytes(text.trim());
  const plain = new Uint8Array(cipher.length);
  for (let i = 0; i < cipher.length; i++)
    plain[i] = cipher[i] ^ pk[i % pk.length];

  return new TextDecoder().decode(plain);
}

async function handlePlaylist(url: URL): Promise<Response> {
  const u = url.searchParams.get("u");
  const k = url.searchParams.get("k");
  if (!u || !k)
    return new Response("Missing params", { status: 400, headers: CORS_HEADERS });

  const target = new URL(u);
  if (target.protocol !== "https:" || !PLAYLIST_HOST.test(target.hostname))
    return new Response("Forbidden", { status: 403, headers: CORS_HEADERS });

  const pk = base64ToBytes(k);
  if (pk.length !== 32)
    return new Response("Invalid key", { status: 400, headers: CORS_HEADERS });

  const upstream = await fetch(target.toString(), {
    headers: { "user-agent": UA, referer: REFERER },
  });
  if (!upstream.ok)
    return new Response(`Upstream ${upstream.status}`, {
      status: upstream.status,
      headers: CORS_HEADERS,
    });

  const playlist = xorDecryptPlaylist(await upstream.text(), pk);
  const origin = url.origin;

  const rewritten = playlist
    .split(/\r?\n/)
    .map((line) => {
      if (!line.trim()) return line;

      if (line.startsWith("#EXT-X-KEY:") || line.startsWith("#EXT-X-MAP:"))
        return line.replace(
          /URI="([^"]+)"/,
          (_match, uri: string) => `URI="${new URL(uri, target).toString()}"`,
        );

      if (line.startsWith("#")) return line;

      const absolute = new URL(line.trim(), target);
      if (!isSegmentHost(absolute.hostname)) return absolute.toString();

      return `${origin}/segment?u=${encodeURIComponent(absolute.toString())}`;
    })
    .join("\n");

  return new Response(rewritten, {
    headers: {
      ...CORS_HEADERS,
      "content-type": "application/vnd.apple.mpegurl",
      "cache-control": "public, max-age=60",
    },
  });
}

async function handleSegment(request: Request, url: URL): Promise<Response> {
  const u = url.searchParams.get("u");
  if (!u)
    return new Response("Missing url", { status: 400, headers: CORS_HEADERS });

  const target = new URL(u);
  if (target.protocol !== "https:" || !isSegmentHost(target.hostname))
    return new Response("Forbidden", { status: 403, headers: CORS_HEADERS });

  const range = request.headers.get("range");

  const upstream = await fetch(target.toString(), {
    headers: {
      "user-agent": UA,
      referer: REFERER,
      ...(range ? { range } : {}),
    },
    // Cache segmen di edge Cloudflare: request berulang tidak ke origin.
    cf: { cacheEverything: true, cacheTtl: 86400 },
  } as RequestInit);

  if (!upstream.ok)
    return new Response(`Upstream ${upstream.status}`, {
      status: upstream.status,
      headers: CORS_HEADERS,
    });

  const headers = new Headers(CORS_HEADERS);
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set(
    "cache-control",
    upstream.status === 206 ? "no-store" : "public, max-age=86400",
  );

  return new Response(upstream.body, { status: upstream.status, headers });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: CORS_HEADERS });

    const url = new URL(request.url);

    try {
      if (url.pathname === "/playlist") return await handlePlaylist(url);
      if (url.pathname === "/segment")
        return await handleSegment(request, url);
    } catch (error) {
      return new Response(
        `Proxy error: ${error instanceof Error ? error.message : "unknown"}`,
        { status: 502, headers: CORS_HEADERS },
      );
    }

    return new Response("FlixCloud stream proxy", {
      headers: { ...CORS_HEADERS, "content-type": "text/plain" },
    });
  },
};
