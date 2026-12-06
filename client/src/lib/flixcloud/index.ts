import { createDecipheriv, createHash, pbkdf2Sync } from "node:crypto";
import { runInNewContext } from "node:vm";

/**
 * Ekstraktor stream FlixCloud (server-side).
 *
 * Lapisan yang harus dibuka:
 * 1. Halaman embed menyimpan seed + data crypto ter-obfuscate + WASM kecil.
 * 2. /api/m3u8/{token} mengeluarkan ciphertext URL master + token key.
 *    Token ini sekali pakai dan JWT-nya terikat IP pemanggil.
 * 3. WASM mencampur fragmen key -> key PBKDF2 -> AES-256-CBC membuka URL master.
 * 4. Playlist master di-XOR dengan `__pk` (hls.js milik FlixCloud dipatch).
 * 5. Segmen AES-128 (key.bin) dan butuh Referer flixcloud.cc -> harus diproxy.
 */

const EMBED_ORIGIN = "https://flixcloud.cc";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export type FlixVariant = {
  name: string;
  bandwidth: number;
  resolution: string;
  url: string;
};

export type FlixAudio = {
  name: string;
  language: string;
  default: boolean;
  url: string;
};

export type FlixSubtitle = {
  url: string;
  language: string;
  format: string;
  default: boolean;
};

export type FlixStream = {
  variants: FlixVariant[];
  audio: FlixAudio[];
  subtitles: FlixSubtitle[];
  /** base64 32-byte XOR key untuk mendekripsi playlist (dipakai proxy). */
  playlistKey: string;
};

type EmbedData = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

type WasmExports = {
  memory: WebAssembly.Memory;
  _s(seed: number): void;
  _r(a: number, b: number, c: number, d: number, len: number): void;
  _c(): number;
};

const sha = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/**
 * CDN segmen berganti-ganti per episode (vault-91.lynxcdn.space,
 * vault-99.pyrecdn.space, vault-93.oasiscdn.space, ...). Semua di bawah
 * domain *.cdn.space dan menolak request tanpa Referer flixcloud.cc,
 * jadi harus lewat proxy kita.
 */
export function isSegmentHost(hostname: string) {
  return hostname.endsWith(".cdn.space") || hostname.endsWith("cdn.space");
}

async function fetchUpstream(
  url: string,
  extraHeaders: Record<string, string> = {},
) {
  return fetch(url, {
    headers: {
      "user-agent": UA,
      referer: `${EMBED_ORIGIN}/`,
      ...extraHeaders,
    },
    cache: "no-store",
  });
}

function parseEmbedData(html: string): EmbedData {
  const start = html.indexOf("data: [null,null,");
  const end = html.indexOf("form: null");
  if (start === -1 || end === -1) throw new Error("Embed data not found");

  const chunk = html
    .slice(start + "data: ".length, end)
    .trim()
    .replace(/,\s*$/, "");

  const parsed = runInNewContext(`(${chunk})`, undefined, {
    timeout: 200,
  }) as [null, null, { data: EmbedData }];

  return parsed[2].data;
}

function computeMapping(seed: string) {
  let e = seed;
  for (let i = 0; i < 3; i++) e = sha(e + i.toString());
  let r = e;
  for (let i = 0; i < 3; i++) r = sha(r + i.toString());

  return {
    keyField: `kf_${e.substring(8, 16)}`,
    ivField: `ivf_${e.substring(16, 24)}`,
    containerName: `cd_${e.substring(24, 32)}`,
    arrayName: `ad_${e.substring(32, 40)}`,
    objectName: `od_${e.substring(40, 48)}`,
    tokenField: `${e.substring(48, 64)}_${e.substring(56, 64)}`,
    keyFrag2Field: `${r.substring(0, 16)}_${r.substring(16, 24)}`,
  };
}

async function mixKeys(
  frag1: Buffer,
  frag2: Buffer,
  tokenKey: Buffer,
  seed: string,
  wasmPayload: string,
) {
  const wasmBytes = Buffer.from(wasmPayload, "base64");
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const wasm = instance.exports as unknown as WasmExports;

  const memory = wasm.memory;
  if (memory.buffer.byteLength === 0) memory.grow(1);

  const view = new Uint8Array(memory.buffer);
  const len = frag1.length;
  const frag1Offset = 1000;
  const frag2Offset = frag1Offset + len;
  const tokenOffset = frag2Offset + len;
  const outOffset = tokenOffset + len;

  view.set(frag1, frag1Offset);
  view.set(frag2, frag2Offset);
  view.set(tokenKey, tokenOffset);

  wasm._s(parseInt(seed.substring(0, 8), 16));
  wasm._r(frag1Offset, frag2Offset, tokenOffset, outOffset, len);

  const mixed = Buffer.from(view.subarray(outOffset, outOffset + len));

  const pkPtr = wasm._c();
  const pk = Buffer.from(
    new Uint8Array(memory.buffer).slice(pkPtr, pkPtr + 32),
  );

  return { mixed, pk };
}

function decryptMasterUrl(
  mixed: Buffer,
  seed: string,
  ivB64: string,
  cipherB64: string,
) {
  const derived = pbkdf2Sync(mixed, Buffer.from(seed), 1000, 32, "sha256");
  const g = Buffer.from(derived);
  for (let i = 0; i < 32; i++) g[i] ^= seed.charCodeAt(i % seed.length);

  const key = createHash("sha256").update(g).digest();
  const decipher = createDecipheriv(
    "aes-256-cbc",
    key,
    Buffer.from(ivB64, "base64"),
  );

  return Buffer.concat([
    decipher.update(Buffer.from(cipherB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

/** Playlist FlixCloud di-XOR dengan __pk (32 byte berulang). */
export function xorDecryptPlaylist(text: string, pk: Buffer): string {
  if (!text.trim() || text.startsWith("#EXTM3U")) return text;

  const cipher = Buffer.from(text.trim(), "base64");
  const plain = Buffer.alloc(cipher.length);
  for (let i = 0; i < cipher.length; i++)
    plain[i] = cipher[i] ^ pk[i % pk.length];

  return plain.toString("utf8");
}

function parseAttrs(line: string) {
  const attrs: Record<string, string> = {};
  const body = line.slice(line.indexOf(":") + 1);
  const re = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;

  let match: RegExpExecArray | null;
  while ((match = re.exec(body))) {
    attrs[match[1]] = match[2].replace(/^"|"$/g, "");
  }

  return attrs;
}

function parseMaster(master: string, masterUrl: string) {
  const variants: FlixVariant[] = [];
  const audio: FlixAudio[] = [];

  let pending: { bandwidth: number; resolution: string } | null = null;

  for (const line of master.split(/\r?\n/)) {
    if (line.startsWith("#EXT-X-MEDIA:") && line.includes("TYPE=AUDIO")) {
      const attrs = parseAttrs(line);
      if (!attrs.URI) continue;
      audio.push({
        name: attrs.NAME || "Audio",
        language: attrs.LANGUAGE || "",
        default: attrs.DEFAULT === "YES",
        url: new URL(attrs.URI, masterUrl).toString(),
      });
    } else if (line.startsWith("#EXT-X-STREAM-INF:")) {
      const attrs = parseAttrs(line);
      pending = {
        bandwidth: Number(attrs.BANDWIDTH || 0),
        resolution: attrs.RESOLUTION || "",
      };
    } else if (line.trim() && !line.startsWith("#") && pending) {
      const height = pending.resolution.split("x")[1];
      variants.push({
        ...pending,
        name: height ? `${height}p` : `${Math.round(pending.bandwidth / 1000)}k`,
        url: new URL(line.trim(), masterUrl).toString(),
      });
      pending = null;
    }
  }

  return { variants, audio };
}

export async function extractStream(embedUrl: string): Promise<FlixStream> {  const embedRes = await fetchUpstream(embedUrl);
  if (!embedRes.ok) throw new Error(`Embed HTTP ${embedRes.status}`);

  const data = parseEmbedData(await embedRes.text());
  const seed = String(data.obfuscation_seed || "");
  if (!/^[0-9a-f]+$/i.test(seed)) throw new Error("Obfuscation seed missing");

  const mapping = computeMapping(seed);
  const entry =
    data.obfuscated_crypto_data?.[mapping.containerName]?.[
      mapping.arrayName
    ]?.[0]?.[mapping.objectName];

  const frag1B64 = entry?.[mapping.keyField];
  const ivB64 = entry?.[mapping.ivField];
  const frag2B64 = data[mapping.keyFrag2Field];
  const token = data[mapping.tokenField];

  if (!frag1B64 || !ivB64 || !frag2B64 || !token)
    throw new Error("Crypto fields missing");

  const tokenRes = await fetchUpstream(`${EMBED_ORIGIN}/api/m3u8/${token}`);
  if (!tokenRes.ok) throw new Error(`Token HTTP ${tokenRes.status}`);

  const tokenJson = (await tokenRes.json()) as Record<string, string>;
  const cipherB64 = tokenJson[sha(token + "vid").substring(0, 10)];
  const tokenKeyB64 = tokenJson[sha(token + "key").substring(0, 10)];
  if (!cipherB64 || !tokenKeyB64)
    throw new Error("Token payload incomplete");

  const { mixed, pk } = await mixKeys(
    Buffer.from(frag1B64, "base64"),
    Buffer.from(frag2B64, "base64"),
    Buffer.from(tokenKeyB64, "base64"),
    seed,
    String(data.w_payload || ""),
  );

  const masterUrl = decryptMasterUrl(mixed, seed, ivB64, cipherB64);

  const masterRes = await fetchUpstream(masterUrl);
  if (!masterRes.ok) throw new Error(`Master HTTP ${masterRes.status}`);

  const master = xorDecryptPlaylist(await masterRes.text(), pk);
  const { variants, audio } = parseMaster(master, masterUrl);

  if (!variants.length) throw new Error("No playable variants");

  const subtitles: FlixSubtitle[] = Array.isArray(data.subtitles)
    ? data.subtitles
        .map((subtitle: any) => ({ // eslint-disable-line @typescript-eslint/no-explicit-any
          url: String(subtitle.url || ""),
          language: String(subtitle.language || ""),
          format: String(subtitle.format || ""),
          default: Boolean(subtitle.default),
        }))
        .filter((subtitle: FlixSubtitle) => subtitle.url)
    : [];

  return {
    variants,
    audio,
    subtitles,
    playlistKey: pk.toString("base64"),
  };
}

/**
 * Cek cepat apakah segmen pertama dari sebuah variant bisa diambil
 * (beberapa CDN memblokir IP datacenter dengan 403). Hanya mengambil
 * 1 byte, jadi murah.
 */
export async function probePlayable(
  variantUrl: string,
  pk: Buffer,
  proxyOrigin?: string,
) {
  try {
    const playlistRes = await fetchUpstream(variantUrl);
    if (!playlistRes.ok) return false;

    const playlist = xorDecryptPlaylist(await playlistRes.text(), pk);
    const firstSegment = playlist
      .split(/\r?\n/)
      .find((line) => line.trim() && !line.startsWith("#"));
    if (!firstSegment) return false;

    const segmentUrl = new URL(firstSegment, variantUrl).toString();

    // Kalau proxy eksternal dikonfigurasi, probe lewat proxy itu supaya
    // hasilnya mencerminkan jalur yang benar-benar dipakai player.
    const res = proxyOrigin
      ? await fetch(
          `${proxyOrigin}/segment?u=${encodeURIComponent(segmentUrl)}`,
          { headers: { range: "bytes=0-0" } },
        )
      : await fetchUpstream(segmentUrl, { range: "bytes=0-0" });

    return res.ok;
  } catch {
    return false;
  }
}
