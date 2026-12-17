import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { COLORS, Color, Value, conf, userFonts } from "../core/config";
import { controls } from "../core/controls";
import { dotted, matrix } from "../core/digits";
import { fontText, readPng } from "../core/fonts";
import { clear, pixels, show } from "../core/kitty";
import { Glyph, glyphs } from "../core/pixelfont";
import { now, put, run, sleep } from "../core/util";

type Song = [number, string][];

interface Item {
  x: number;
  y: number;
  w: number;
  rows: Buffer[];
}
interface Plan {
  px: number;
  items: Item[];
}

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/;
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

function latin(font: Map<string, Glyph>, line: string): string[] | null {
  const text = [
    ...line
      .toUpperCase()
      .replace(/\u2019/g, "'")
      .normalize("NFKD"),
  ].filter((c) => !/\p{M}/u.test(c));
  if (text.some((c) => !font.has(c) && !/[\p{P}\p{S}\p{Z}]/u.test(c))) return null;
  return text
    .filter((c) => font.has(c))
    .join("")
    .split(/\s+/)
    .filter(Boolean);
}

function pixelWord(font: Map<string, Glyph>, word: string): Buffer[] {
  const chars = [...word];
  const width = chars.reduce((s, c) => s + (font.get(c) as Glyph)[0] + 4, 0) - 4;
  const rows: Buffer[] = [];
  for (let r = 0; r < 36; r++) {
    const row = Buffer.alloc(width);
    let at = 0;
    for (const c of chars) {
      const [wide, bits] = font.get(c) as Glyph;
      const value = r < bits.length ? bits[r] : 0;
      for (let col = 0; col < wide; col++) {
        if (Math.floor(value / 2 ** col) % 2 === 1) row[at + col] = 255;
      }
      at += wide + 4;
    }
    rows.push(row);
  }
  return rows;
}

const wordCache = new Map<string, Buffer[] | null>();
const FAMILIES: Record<string, string> = { serif: "Serif", mono: "Monospace" };

function solid(rows: Buffer[]): Buffer[] {
  return rows.map((r) => Buffer.from(r.map((v) => (v > 100 ? 255 : 0))));
}

async function systemWord(word: string, style: string): Promise<Buffer[] | null> {
  const key = style + "\u0000" + word;
  if (wordCache.has(key)) return wordCache.get(key) ?? null;
  const custom = userFonts().get(style);
  if (custom) {
    const drawn = await fontText(custom, word, 34);
    if (drawn) {
      wordCache.set(key, solid(drawn));
      return solid(drawn);
    }
  }
  const family = FAMILIES[style] ?? "Sans";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurix-"));
  const file = path.join(dir, "w.png");
  const tools: string[][] = [
    [
      "pango-view",
      "--no-display",
      `--font=${family} Bold 34`,
      "--dpi=72",
      "--margin=0",
      "--background=#000000",
      "--foreground=#ffffff",
      "--output=" + file,
      "--text=" + word,
    ],
    [
      "magick",
      "-background",
      "black",
      "-fill",
      "white",
      "-pointsize",
      "34",
      "pango:" + word.replace(/&/g, "&amp;").replace(/</g, "&lt;"),
      "-depth",
      "8",
      "png24:" + file,
    ],
  ];
  let rows: Buffer[] | null = null;
  for (const t of tools) {
    await run(t[0], t.slice(1), undefined, { LC_ALL: "C.UTF-8" });
    const found = fs.existsSync(file) ? readPng(file) : null;
    if (found) rows = solid(found);
    if (rows && rows.length) break;
    rows = null;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  wordCache.set(key, rows);
  return rows;
}

function splitLine(line: string): string[] {
  const words: string[] = [];
  for (const word of line.split(/\s+/).filter(Boolean)) {
    const cs = [...word];
    if (cs.length > 4 && cs.some((c) => WIDE.test(c))) {
      for (let i = 0; i < cs.length; i += 3) words.push(cs.slice(i, i + 3).join(""));
    } else {
      words.push(word);
    }
  }
  return words;
}

function dotWords(line: string): string[] | null {
  const text = [
    ...line
      .toUpperCase()
      .replace(/\u2019/g, "'")
      .normalize("NFKD"),
  ].filter((c) => !/\p{M}/u.test(c));
  if (text.some((c) => !dotted(c) && !/[\p{P}\p{S}\p{Z}]/u.test(c))) return null;
  return text
    .filter((c) => dotted(c) || /\s/.test(c))
    .join("")
    .split(/\s+/)
    .filter(Boolean);
}

function dotWord(word: string): Buffer[] {
  const m = matrix(word, 5, true);
  return Array.from({ length: m.h }, (_, y) =>
    Buffer.from(m.alpha.subarray(y * m.w, (y + 1) * m.w).map((v) => (v > 100 ? 255 : 0))),
  );
}

async function layout(
  font: Map<string, Glyph>,
  line: string,
  width: number,
  height: number,
  style: string,
): Promise<Plan | null> {
  const drawn = style === "pixel" || style === "dots";
  let words = style === "dots" ? dotWords(line) : drawn ? latin(font, line) : null;
  let sprites: Buffer[][] = [];
  let gap = 14;
  if (words === null) {
    words = splitLine(line);
    for (const w of words) {
      const s = await systemWord(w, style);
      if (!s || !s.length) return null;
      sprites.push(s);
    }
    gap = 10;
  } else {
    sprites = words.map((w) => (style === "dots" ? dotWord(w) : pixelWord(font, w)));
  }
  if (!sprites.length) return null;
  const rtl = RTL.test(line);
  const tall = Math.max(...sprites.map((s) => s.length));
  let px = Math.max(Math.floor((width * 0.84) / 380), 1);
  let lines: number[][] = [[]];
  let total = 0;
  for (;;) {
    lines = [[]];
    let used = 0;
    sprites.forEach((s, i) => {
      const w = s[0].length;
      if (lines[lines.length - 1].length && (used + gap + w) * px > width * 0.9) lines.push([]);
      const last = lines[lines.length - 1];
      used = last.length ? used + gap + w : w;
      last.push(i);
    });
    const widest =
      Math.max(...lines.map((r) => r.reduce((s, i) => s + sprites[i][0].length, 0) + gap * (r.length - 1))) *
      px;
    total = (lines.length * (tall + 6) - 6) * px;
    if (px <= 1 || (widest <= width * 0.92 && total <= height * 0.9)) break;
    px--;
  }
  const items: Item[] = new Array(sprites.length);
  let y = Math.max(Math.floor((height - total) / 2), 0);
  for (const row of lines) {
    const span = (row.reduce((s, i) => s + sprites[i][0].length, 0) + gap * (row.length - 1)) * px;
    let x = Math.max(Math.floor((width - span) / 2), 0);
    for (const i of rtl ? [...row].reverse() : row) {
      const w = sprites[i][0].length * px;
      const scaled: Buffer[] = [];
      for (const src of sprites[i]) {
        const big = Buffer.alloc(src.length * px * 4);
        for (let k = 0; k < src.length; k++) big.fill(src[k], k * px * 4, (k + 1) * px * 4);
        for (let j = 0; j < px; j++) scaled.push(big);
      }
      items[i] = { x, y, w, rows: scaled };
      x += w + gap * px;
    }
    y += (tall + 6) * px;
  }
  return { px, items };
}

function ribbon(colors: Color[], width: number): Buffer {
  const out = Buffer.alloc(width * 4);
  const n = colors.length;
  for (let x = 0; x < width; x++) {
    const t = (x / width) * n;
    const i = Math.floor(t);
    const a = colors[i % n];
    const b = colors[(i + 1) % n];
    const f = t - i;
    const glow = Math.max(0, 1 - Math.abs(x / width - 0.5) * 16);
    for (let c = 0; c < 3; c++) {
      const v = a[c] + (b[c] - a[c]) * f;
      out[x * 4 + c] = Math.trunc(v + (255 - v) * glow);
    }
    out[x * 4 + 3] = 255;
  }
  return Buffer.concat([out, out]);
}

function draw(
  canvas: Buffer,
  width: number,
  height: number,
  rows: Buffer[],
  w: number,
  d: number,
  tint: Buffer | null,
  offset: number,
  alpha: number,
  x0: number,
  y0: number,
): void {
  const high = rows.length + d;
  const wide = w + d;
  const shadow = alpha >> 1;
  for (let r = 0; r < high; r++) {
    const y = y0 + r;
    if (y < 0 || y >= height) continue;
    const src = r < rows.length ? rows[r] : null;
    const back = r >= d ? rows[r - d] : null;
    for (let c = 0; c < wide; c++) {
      const x = x0 + c;
      if (x < 0 || x >= width) continue;
      const on = src !== null && c < w && src[c * 4] !== 0;
      const sh = back !== null && c >= d && c - d < w && back[(c - d) * 4] !== 0;
      const o = (y * width + x) * 4;
      if (on) {
        if (tint) {
          const s = offset + c * 4;
          canvas[o] = tint[s];
          canvas[o + 1] = tint[s + 1];
          canvas[o + 2] = tint[s + 2];
        } else {
          canvas[o] = 255;
          canvas[o + 1] = 255;
          canvas[o + 2] = 255;
        }
        canvas[o + 3] = alpha;
      } else if (sh) {
        canvas[o] = 0;
        canvas[o + 1] = 0;
        canvas[o + 2] = 0;
        canvas[o + 3] = shadow;
      }
    }
  }
}

function compose(
  items: Item[],
  px: number,
  starts: number[],
  at: number,
  clock: number,
  strip: Buffer | null,
  width: number,
  height: number,
  mode: string,
): Buffer {
  const canvas = Buffer.alloc(width * height * 4);
  const phase = (Math.floor((clock * width) / 4) % width) * 4;
  const live = starts.filter((t) => t <= at).length - 1;
  items.forEach((it, i) => {
    let ease = 1;
    let dy = 0;
    let tint = strip;
    if (mode === "wave") {
      dy = Math.trunc(Math.sin(clock * 4 + i * 1.6) * 3 * px);
    } else if (mode === "words") {
      if (i > live) return;
      ease = 1 - (1 - Math.min(Math.max((at - starts[i]) / 0.22, 0.15), 1)) ** 3;
      dy = Math.trunc((1 - ease) * 10 * px);
      tint = i === live ? strip : null;
    }
    draw(
      canvas,
      width,
      height,
      it.rows,
      it.w,
      px,
      tint,
      phase + it.x * 4,
      Math.floor(255 * ease),
      it.x,
      it.y + dy,
    );
  });
  return canvas;
}

export async function lyricsImage(
  o: Record<string, Value>,
  width: number,
  height: number,
): Promise<Buffer | null> {
  const plan = await layout(glyphs(), "Falling tears in the night", width, height, String(o.lyrics_font));
  if (!plan) return null;
  const chosen = String(o.lyrics_color);
  const colors = chosen === "album" ? [COLORS.pink, COLORS.teal, COLORS.gold] : [COLORS[chosen]];
  const starts = plan.items.map(() => 0);
  return compose(plan.items, plan.px, starts, 1, 0, ribbon(colors, width), width, height, "still");
}

function timing(count: number, words: string[], when: number, until: number): number[] {
  const weights = words.map((w) => w.length + 2).slice(0, count);
  while (weights.length < count) weights.push(3);
  const total = weights.reduce((a, b) => a + b, 0);
  const span = Math.min((until - when) * 0.85, total * 0.11);
  let acc = 0;
  return weights.map((w) => {
    const s = when + (span * acc) / total;
    acc += w;
    return s;
  });
}

interface Track {
  artist: string;
  title: string;
  pos: number;
  length: number;
  playing: boolean;
}

async function ctl(): Promise<Track> {
  const fmt = ["artist", "title", "position", "mpris:length", "status"].map((k) => `{{${k}}}`).join("\t");
  const out = (await run("playerctl", ["metadata", "--format", fmt]))
    .toString()
    .replace(/\n+$/, "")
    .split("\t");
  if (out.length !== 5) return { artist: "", title: "", pos: 0, length: 0, playing: false };
  const num = (v: string): number => (/^\d+(\.\d+)?$/.test(v) ? Number(v) / 1e6 : 0);
  return {
    artist: out[0],
    title: out[1],
    pos: num(out[2]),
    length: num(out[3]),
    playing: out[4] === "Playing",
  };
}

async function api(endpoint: string, q: Record<string, string>): Promise<any[] | null> {
  try {
    const r = await fetch("https://lrclib.net/api/" + endpoint + "?" + new URLSearchParams(q).toString(), {
      headers: { "User-Agent": "aurix" },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return null;
    return (await r.json()) as any[];
  } catch {
    return null;
  }
}

async function fetchLyrics(
  artist: string,
  title: string,
  length: number,
  key: string,
  store: Map<string, Song>,
): Promise<void> {
  let found = await api("search", { track_name: title, artist_name: artist });
  if (!found || !found.length) found = await api("search", { q: artist + " " + title });
  const synced = (found ?? []).filter((x) => x.syncedLyrics);
  let text = "";
  if (synced.length) {
    let best = synced[0];
    if (length) {
      for (const x of synced) {
        if (Math.abs((x.duration || 0) - length) < Math.abs((best.duration || 0) - length)) best = x;
      }
    }
    text = best.syncedLyrics as string;
  }
  const song: Song = [];
  for (const row of text.split(/\r?\n/)) {
    const m = /^\[(\d+):([\d.]+)\]\s*(.*)/.exec(row);
    if (m) song.push([Number(m[1]) * 60 + parseFloat(m[2]), m[3]]);
  }
  store.set(key, song);
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb(h: number, s: number, v: number): Color {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  const table: Color[] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ];
  return table[((i % 6) + 6) % 6];
}

async function artColors(url: string, store: Map<string, Color[]>): Promise<void> {
  let data: Buffer;
  try {
    if (url.startsWith("file://")) {
      data = fs.readFileSync(fileURLToPath(url));
    } else {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      data = Buffer.from(await r.arrayBuffer());
    }
  } catch {
    return;
  }
  const tools: string[][] = [
    [
      "ffmpeg",
      "-v",
      "error",
      "-i",
      "pipe:0",
      "-vf",
      "scale=24:24",
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "pipe:1",
    ],
    ["magick", "-", "-resize", "24x24!", "-depth", "8", "rgb:-"],
  ];
  let raw: Buffer = Buffer.alloc(0);
  for (const t of tools) {
    raw = (await run(t[0], t.slice(1), data)).subarray(0, 1728);
    if (raw.length) break;
  }
  const hues = new Map<number, number[]>();
  for (let i = 0; i + 2 < raw.length; i += 3) {
    const [h, s, v] = rgbToHsv(raw[i] / 255, raw[i + 1] / 255, raw[i + 2] / 255);
    if (s > 0.2 && v > 0.2) {
      const k = Math.floor(h * 12);
      const box = hues.get(k) ?? [0, 0, 0, 0];
      const weight = s * v;
      box[0] += weight;
      box[1] += h * weight;
      box[2] += s * weight;
      box[3] += v * weight;
      hues.set(k, box);
    }
  }
  const best = [...hues.values()].sort((a, b) => b[0] - a[0]).slice(0, 3);
  if (!best.length || best[0][0] < 8) return;
  const colors: Color[] = [];
  for (const [weight, h, s] of best) {
    if (weight >= best[0][0] * 0.25) {
      const rgb = hsvToRgb(h / weight, Math.min(Math.max(s / weight, 0.35), 0.7), 1);
      colors.push([Math.trunc(rgb[0] * 255), Math.trunc(rgb[1] * 255), Math.trunc(rgb[2] * 255)]);
    }
  }
  store.set(url, colors);
}

function center(s: string, width: number): string {
  return " ".repeat(Math.max(width - s.length, 0) >> 1) + s;
}

export async function lyricsPane(): Promise<void> {
  put("\x1b[?25l");
  controls();
  const font = glyphs();
  const store = new Map<string, Song>();
  const asked = new Set<string>();
  const seen = new Set<string>();
  const arts = new Map<string, Color[]>();
  let old = "";
  let plan: Plan | null = null;
  let last: Buffer | null = null;
  let url = "";
  let checked = 0;
  let polled = 0;
  let track: Track = { artist: "", title: "", pos: 0, length: 0, playing: false };
  let options = conf();
  let width = 0;
  let height = 0;
  let strip: Buffer | null = null;
  for (;;) {
    let clock = now();
    if (clock - polled > 0.3) {
      track = await ctl();
      options = conf();
      polled = now();
      clock = polled;
    }
    const key = track.artist + "\u0000" + track.title;
    if (track.title && !asked.has(key)) {
      asked.add(key);
      void fetchLyrics(track.artist, track.title, track.length, key, store);
    }
    if (clock - checked > 1) {
      checked = clock;
      url = (await run("playerctl", ["metadata", "mpris:artUrl"])).toString().trim();
      if (url && !seen.has(url)) {
        seen.add(url);
        void artColors(url, arts);
      }
    }
    clock = now();
    const chosen = String(options.lyrics_color);
    const colors: Color[] = chosen === "album" ? (arts.get(url) ?? [COLORS.white]) : [COLORS[chosen]];
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    const at = track.pos + (track.playing ? clock - polled + 0.15 : 0) + Number(options.lyrics_offset);
    const song = store.get(key) ?? [];
    const index = song.filter((x) => x[0] <= at).length - 1;
    let when = 0;
    let line = "";
    if (index >= 0) {
      when = song[index][0];
      line = song[index][1];
    }
    const until = index >= 0 && index < song.length - 1 ? song[index + 1][0] : when + 8;
    const music = line.replace(/^[ \u266a]+|[ \u266a]+$/g, "") === "" || at - when > 8;
    if (music) line = "\u266a MUSIC \u266a";
    const mode = music ? "wave" : options.lyrics_words === "on" ? "words" : "still";
    const state = JSON.stringify([key, line, when, cols, rows, colors, mode, options.lyrics_font]);
    if (state !== old) {
      old = state;
      last = null;
      [width, height] = await pixels(cols, rows);
      plan = await layout(font, line, width, height, String(options.lyrics_font));
      const plain = colors.length === 1 && colors[0].join() === COLORS.white.join();
      strip = plain ? null : ribbon(colors, width);
      clear();
      if (!plan) put("\n".repeat(Math.floor(rows / 2)) + center(line, cols));
    }
    if (plan) {
      const starts = timing(plan.items.length, line.split(/\s+/).filter(Boolean), when, until);
      const frame = compose(plan.items, plan.px, starts, at, clock, strip, width, height, mode);
      if (!last || !frame.equals(last)) {
        last = frame;
        show(frame, width, height);
      }
    }
    await sleep(30);
  }
}
