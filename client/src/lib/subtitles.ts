/** Konversi subtitle .srt / .ass ke WebVTT agar bisa dipakai <track>. */

function assTimeToVtt(time: string) {
  const match = time.trim().match(/(\d+):(\d{2}):(\d{2})[.:](\d{2})/);
  if (!match) return null;

  const [, hours, minutes, seconds, centis] = match;
  return `${hours.padStart(2, "0")}:${minutes}:${seconds}.${centis}0`;
}

export function srtToVtt(input: string) {
  const body = input
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    // nomor urut SRT tidak dipakai di VTT
    .replace(/^\s*\d+\s*\n(?=\d{2}:\d{2}:\d{2}\.\d{3} -->)/gm, "");

  return `WEBVTT\n\n${body}`;
}

export function assToVtt(input: string) {
  const lines = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const cues: string[] = [];

  let inEvents = false;
  let format: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith("[")) {
      inEvents = trimmed.toLowerCase() === "[events]";
      continue;
    }
    if (!inEvents || !trimmed) continue;

    if (trimmed.toLowerCase().startsWith("format:")) {
      format = trimmed
        .slice(7)
        .split(",")
        .map((field) => field.trim().toLowerCase());
      continue;
    }

    if (!trimmed.toLowerCase().startsWith("dialogue:")) continue;

    const payload = line.replace(/^dialogue:\s*/i, "");
    const parts: string[] = [];
    let rest = payload;

    for (let i = 0; i < format.length - 1; i++) {
      const comma = rest.indexOf(",");
      if (comma === -1) break;
      parts.push(rest.slice(0, comma));
      rest = rest.slice(comma + 1);
    }
    parts.push(rest);

    const field = (name: string) => parts[format.indexOf(name)] ?? "";

    const start = assTimeToVtt(field("start"));
    const end = assTimeToVtt(field("end"));

    const text = field("text")
      .replace(/\{[^}]*\}/g, "")
      .replace(/\\N/g, "\n")
      .replace(/\\n/g, "\n")
      .replace(/\\h/g, " ")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .trim();

    if (start && end && text) cues.push(`${start} --> ${end}\n${text}`);
  }

  return `WEBVTT\n\n${cues.join("\n\n")}`;
}
