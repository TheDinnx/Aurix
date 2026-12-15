import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { pkg, version } from "./core/meta";

type Color = [number, number, number];
type Value = string | number;
type Pt = [number, number];
type Glyph = [number, number[]];
type Song = [number, string][];

interface Option {
  key: string;
  name: string;
  choices: Value[];
}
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
interface Track {
  artist: string;
  title: string;
  pos: number;
  length: number;
  playing: boolean;
}

const HOME = os.homedir();
const CACHE = path.join(HOME, ".cache", "aurix");
const SETTINGS = path.join(HOME, ".config", "aurix", "settings.json");
const CLASS = "aurix";

const COLORS: Record<string, Color> = {
  teal: [110, 231, 216],
  white: [255, 255, 255],
  pink: [255, 121, 198],
  blue: [122, 162, 247],
  purple: [196, 167, 231],
  green: [139, 213, 160],
  gold: [229, 200, 144],
  red: [247, 118, 142],
};
const COLOR_NAMES = Object.keys(COLORS);
const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, i) => a + i);

const OPTIONS: Option[] = [
  { key: "clock_format", name: "Clock format", choices: ["24h", "12h"] },
  { key: "clock_seconds", name: "Clock seconds", choices: ["off", "on"] },
  { key: "clock_date", name: "Clock date", choices: ["on", "off"] },
  { key: "clock_color", name: "Clock color", choices: COLOR_NAMES },
  { key: "lyrics_color", name: "Lyrics color", choices: ["album", ...COLOR_NAMES] },
  { key: "lyrics_words", name: "Word by word", choices: ["on", "off"] },
  { key: "lyrics_offset", name: "Lyrics offset (s)", choices: range(-12, 13).map((x) => x / 4) },
  { key: "bubbles_color", name: "Bubbles color", choices: COLOR_NAMES },
  { key: "bubbles_count", name: "Bubbles count", choices: range(2, 15) },
  { key: "bubbles_speed", name: "Bubbles speed", choices: [0.25, 0.5, 1, 1.5, 2, 3] },
  { key: "cava_color", name: "Visualizer color", choices: COLOR_NAMES },
  { key: "font_size", name: "Font size", choices: range(7, 17) },
];

const DEFAULTS: Record<string, Value> = {
  clock_format: "24h",
  clock_seconds: "off",
  clock_date: "on",
  clock_color: "teal",
  lyrics_color: "album",
  lyrics_words: "on",
  lyrics_offset: 0,
  bubbles_color: "teal",
  bubbles_count: 7,
  bubbles_speed: 1,
  cava_color: "teal",
  font_size: 9,
};

const GLYPHS = [
  "c-q}rS#sMj484l-)gMIzm5$@&C)2t{wl-<Aw!K-e&|~!^i7m+jNN^J=Cew&|kTo%h2aq5Le`=SFLV(%;#1R$2SAnAdP(HE!3ljmI",
  "2?FR<eclnG%5#hyZ_CpZ!n<&#b?TC)oYOilCs8DPHJ;Fyo=`2oi2Wel7)(H#ko#2n_$F``n@n!0ZKfEYp1}p!D{qp<Ih1!buGqQN",
  "s?#EdLM{f-R<UblB%1o7kFnDxtFC{Mm>M2$FE@>E20(_}H3C=Y%07Qg0RU;DRK&dQ=1^}CNoe~rjcEkM1<O8>e<L_07IOw)cMR&O",
  "Ew4GhwVQrP4sMj>&X`Ca*gEt-pzQ&OMdx||@H}vn-1wu^erlOwZy&VAtZ;$B5ju48-DciY<`D6-_<Mo8(38Y#7_!0tD5rI1wz{t5",
  "utX3zR(J2rOSo18P+WtE+;{gmQ(hDO8+6X)^AJJC6|SVyb2i{AKPIJ;?>Lk_l_kcLB^>rJaG<>KWj8(d=>_<=;`tK+M;a29&Y0Pd",
  "JAdLP`RR4=RA&&E*lJeRZUSproXW4Hxhm1bfEku0e*8{9^|v_2W6RMB#H=7{<FfS5*}#99)pfDMdj3@c6x@M6X3J*gok4y(tCCC#",
  "r8J9<6AbC7Adm{B2_(X(GSE|Bd})75g@uzl%A81x$638sn%+AK{_(C_&YMc71i*MQ$9dP%TMABWmHX!;$HB6cvrdX|DjfL^H;wj6",
  "yCQ1H`c-{cvC<`WZM|)3*C76?PM3{cSE+>JDXjF})~hB?lK^H_vrOnzDgqrO6@&L(`i40x@oTV90g`g4m@MnxpTF&**}i8tS`cig",
  "e_y{*yT_(!^a9uO1q%",
].join("");

const B85 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~";
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/;
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

const HELP = `aurix ${version}  Your Hyprland desktop, alive: lyrics, clock, bubbles, spectrum and system info

COMMANDS
  aurix                  Show the dashboard, or hide it when it is already up
  aurix start            Open every pane
  aurix stop             Close the dashboard
  aurix restart          Close and reopen all panes
  aurix settings         Edit every option on one interactive screen
  aurix offset <sec>     Shift the lyrics timing (-3 to 3)
  aurix update           Update through your AUR helper
  aurix update --check   Only report whether a newer version exists
  aurix pane <name>      Run a single pane in the current terminal
  aurix --version        Print the version and license

PANES
  info      System summary through fastfetch
  lyrics    Time-synced lyrics from lrclib.net
  clock     Large clock with a date line
  bubbles   Floating bubbles
  cava      Live audio spectrum
`;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const now = (): number => performance.now() / 1000;
const pad2 = (n: number): string => String(n).padStart(2, "0");

function has(cmd: string): boolean {
  return (process.env.PATH ?? "").split(":").some((d) => {
    try {
      fs.accessSync(path.join(d, cmd), fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

function conf(): Record<string, Value> {
  let saved: Record<string, Value> = {};
  try {
    saved = (JSON.parse(fs.readFileSync(SETTINGS, "utf8")) as Record<string, Value>) || {};
  } catch {
    saved = {};
  }
  const out: Record<string, Value> = {};
  for (const o of OPTIONS) {
    const v = saved[o.key];
    out[o.key] = v !== undefined && o.choices.includes(v) ? v : DEFAULTS[o.key];
  }
  return out;
}

function save(values: Record<string, Value>): void {
  fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
  fs.writeFileSync(SETTINGS, JSON.stringify(values, null, 2));
}

function put(text: string): void {
  const buf = Buffer.from(text);
  let at = 0;
  while (at < buf.length) {
    try {
      at += fs.writeSync(1, buf, at, buf.length - at);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EAGAIN") throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2);
    }
  }
}

function run(cmd: string, args: string[], input?: Buffer, env?: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => chunks.push(d));
    child.on("error", () => resolve(Buffer.alloc(0)));
    child.on("close", () => resolve(Buffer.concat(chunks)));
    child.stdin.on("error", () => undefined);
    child.stdin.end(input);
  });
}

function queryPixels(cols: number, rows: number): Promise<[number, number]> {
  return new Promise((resolve) => {
    const fallback: [number, number] = [cols * 10, rows * 20];
    if (!process.stdin.isTTY) {
      resolve(fallback);
      return;
    }
    let buf = "";
    const done = (v: [number, number]): void => {
      clearTimeout(timer);
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      resolve(v);
    };
    const onData = (d: Buffer): void => {
      buf += d.toString("latin1");
      const m = /\x1b\[4;(\d+);(\d+)t/.exec(buf);
      if (m && Number(m[1]) > 0 && Number(m[2]) > 0) done([Number(m[2]), Number(m[1])]);
    };
    const timer = setTimeout(() => done(fallback), 500);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
    put("\x1b[14t");
  });
}

const pixelCache = new Map<string, [number, number]>();
async function pixels(cols: number, rows: number): Promise<[number, number]> {
  const key = `${cols}x${rows}`;
  const hit = pixelCache.get(key);
  if (hit) return hit;
  const got = await queryPixels(cols, rows);
  pixelCache.set(key, got);
  return got;
}

function clear(): void {
  put("\x1b_Ga=d,d=A,q=2\x1b\\\x1b[2J\x1b[H");
}

function show(frame: Buffer, width: number, height: number): void {
  const data = zlib.deflateSync(frame, { level: 1 }).toString("base64");
  let head = `a=T,i=7,p=1,f=32,o=z,s=${width},v=${height},q=2,C=1,`;
  let out = "";
  for (let i = 0; i < data.length; i += 4096) {
    const more = i + 4096 < data.length ? 1 : 0;
    out += `\x1b_G${head}m=${more};${data.slice(i, i + 4096)}\x1b\\`;
    head = "";
  }
  put(out);
}

function b85(s: string): Buffer {
  const fill = (5 - (s.length % 5)) % 5;
  const text = s + "~".repeat(fill);
  const out = Buffer.alloc((text.length / 5) * 4);
  for (let i = 0, o = 0; i < text.length; i += 5, o += 4) {
    let n = 0;
    for (let j = 0; j < 5; j++) n = n * 85 + B85.indexOf(text[i + j]);
    out.writeUInt32BE(n >>> 0, o);
  }
  return out.subarray(0, out.length - fill);
}

function glyphs(): Map<string, Glyph> {
  const raw = zlib.inflateSync(b85(GLYPHS)).toString("utf8");
  const font = new Map<string, Glyph>();
  for (const t of raw.split(" ")) {
    if (!t) continue;
    const [n, data] = t.slice(1).split(".");
    font.set(t[0], [parseInt(n, 16), data.split(",").map((v) => parseInt(v, 16))]);
  }
  font.set(" ", [10, []]);
  return font;
}

function latin(font: Map<string, Glyph>, line: string): string[] | null {
  const text = [...line.toUpperCase().replace(/\u2019/g, "'").normalize("NFKD")].filter((c) => !/\p{M}/u.test(c));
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

function readPng(file: string): Buffer[] | null {
  try {
    const data = fs.readFileSync(file);
    let at = 8;
    const parts: Buffer[] = [];
    let info: Buffer | null = null;
    while (at < data.length) {
      const size = data.readUInt32BE(at);
      const kind = data.toString("latin1", at + 4, at + 8);
      const chunk = data.subarray(at + 8, at + 8 + size);
      if (kind === "IHDR") info = chunk;
      else if (kind === "IDAT") parts.push(chunk);
      at += size + 12;
    }
    if (!info) return null;
    const w = info.readUInt32BE(0);
    const h = info.readUInt32BE(4);
    const depth = info[8];
    const mode = info[9];
    if (depth !== 8 || ![0, 2, 4, 6].includes(mode) || info[12]) return null;
    const step = [1, 0, 3, 0, 2, 0, 4][mode];
    const raw = zlib.inflateSync(Buffer.concat(parts));
    const stride = w * step;
    const rows: Buffer[] = [];
    let above = Buffer.alloc(stride);
    for (let y = 0; y < h; y++) {
      const kind = raw[y * (stride + 1)];
      const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
      for (let x = 0; x < stride; x++) {
        const a = x >= step ? row[x - step] : 0;
        const b = above[x];
        const c = x >= step ? above[x - step] : 0;
        if (kind === 1) row[x] = (row[x] + a) & 255;
        else if (kind === 2) row[x] = (row[x] + b) & 255;
        else if (kind === 3) row[x] = (row[x] + ((a + b) >> 1)) & 255;
        else if (kind === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          const near = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          row[x] = (row[x] + near) & 255;
        }
      }
      above = row;
      const out = Buffer.alloc(w);
      for (let x = 0; x < w; x++) out[x] = row[x * step] > 100 ? 255 : 0;
      rows.push(out);
    }
    return rows;
  } catch {
    return null;
  }
}

const wordCache = new Map<string, Buffer[] | null>();
async function systemWord(word: string): Promise<Buffer[] | null> {
  if (wordCache.has(word)) return wordCache.get(word) ?? null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurix-"));
  const file = path.join(dir, "w.png");
  const tools: string[][] = [
    [
      "pango-view",
      "--no-display",
      "--font=Sans Bold 34",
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
    if (fs.existsSync(file)) rows = readPng(file);
    if (rows && rows.length) break;
    rows = null;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  wordCache.set(word, rows);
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

async function layout(font: Map<string, Glyph>, line: string, width: number, height: number): Promise<Plan | null> {
  let words = latin(font, line);
  let sprites: Buffer[][] = [];
  let gap = 14;
  if (words === null) {
    words = splitLine(line);
    for (const w of words) {
      const s = await systemWord(w);
      if (!s || !s.length) return null;
      sprites.push(s);
    }
    gap = 10;
  } else {
    sprites = words.map((w) => pixelWord(font, w));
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
    const widest = Math.max(...lines.map((r) => r.reduce((s, i) => s + sprites[i][0].length, 0) + gap * (r.length - 1))) * px;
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
    draw(canvas, width, height, it.rows, it.w, px, tint, phase + it.x * 4, Math.floor(255 * ease), it.x, it.y + dy);
  });
  return canvas;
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

async function ctl(): Promise<Track> {
  const fmt = ["artist", "title", "position", "mpris:length", "status"].map((k) => `{{${k}}}`).join("\t");
  const out = (await run("playerctl", ["metadata", "--format", fmt])).toString().replace(/\n+$/, "").split("\t");
  if (out.length !== 5) return { artist: "", title: "", pos: 0, length: 0, playing: false };
  const num = (v: string): number => (/^\d+(\.\d+)?$/.test(v) ? Number(v) / 1e6 : 0);
  return { artist: out[0], title: out[1], pos: num(out[2]), length: num(out[3]), playing: out[4] === "Playing" };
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

async function fetchLyrics(artist: string, title: string, length: number, key: string, store: Map<string, Song>): Promise<void> {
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
    ["ffmpeg", "-v", "error", "-i", "pipe:0", "-vf", "scale=24:24", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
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

async function lyricsPane(): Promise<void> {
  put("\x1b[?25l");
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
    const colors: Color[] = chosen === "album" ? arts.get(url) ?? [COLORS.white] : [COLORS[chosen]];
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
    const state = JSON.stringify([key, line, when, cols, rows, colors, mode]);
    if (state !== old) {
      old = state;
      last = null;
      [width, height] = await pixels(cols, rows);
      plan = await layout(font, line, width, height);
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

function arc(cx: number, cy: number, rx: number, ry: number, start: number, end: number): Pt[] {
  return Array.from({ length: 25 }, (_, i) => {
    const a = ((start + ((end - start) * i) / 24) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as Pt;
  });
}

function strokes(ch: string): [Pt[][], number] {
  const six: Pt[][] = [arc(0.3, 0.68, 0.3, 0.32, 0, 360), arc(0.52, 0.68, 0.52, 0.68, 180, 270)];
  const shapes: Record<string, Pt[][]> = {
    "0": [[...arc(0.3, 0.3, 0.3, 0.3, 180, 360), ...arc(0.3, 0.7, 0.3, 0.3, 0, 180), [0, 0.3]]],
    "1": [[[0.1, 0.2], [0.36, 0], [0.36, 1]]],
    "2": [[...arc(0.3, 0.28, 0.3, 0.28, 180, 400), [0, 1], [0.6, 1]]],
    "3": [arc(0.3, 0.25, 0.28, 0.25, 205, 450), arc(0.3, 0.74, 0.3, 0.26, 270, 515)],
    "4": [[[0.46, 1], [0.46, 0], [0, 0.7], [0.6, 0.7]]],
    "5": [[[0.54, 0], [0.08, 0], [0.04, 0.47], ...arc(0.3, 0.68, 0.3, 0.32, 220, 515)]],
    "6": six,
    "7": [[[0, 0], [0.6, 0], [0.18, 1]]],
    "8": [arc(0.3, 0.25, 0.26, 0.25, 0, 360), arc(0.3, 0.74, 0.3, 0.26, 0, 360)],
    "9": six.map((p) => p.map(([x, y]) => [0.6 - x, 1 - y] as Pt)),
    ":": [[[0, 0.3], [0, 0.3]], [[0, 0.72], [0, 0.72]]],
    "-": [[[0.08, 0.54], [0.42, 0.54]]],
  };
  return [shapes[ch] ?? [], ch === ":" ? 0 : ch === "-" ? 0.5 : 0.6];
}

const digitCache = new Map<string, [number, number, Buffer]>();
function digit(ch: string, tall: number): [number, number, Buffer] {
  const k = ch + tall;
  const hit = digitCache.get(k);
  if (hit) return hit;
  const [parts, ratio] = strokes(ch);
  const thick = Math.max(tall * (ch === ":" ? 0.2 : 0.14), 1.5);
  const half = thick / 2;
  const w = Math.trunc(ratio * tall + thick) + 2;
  const h = Math.trunc(tall + thick) + 2;
  const alpha = Buffer.alloc(w * h);
  for (const part of parts) {
    const pts = part.map(([x, y]) => [x * tall + half + 1, y * tall + half + 1] as Pt);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const size = dx * dx + dy * dy || 1;
      const y1 = Math.min(Math.trunc(Math.max(ay, by) + half + 2), h);
      const x1 = Math.min(Math.trunc(Math.max(ax, bx) + half + 2), w);
      for (let y = Math.max(Math.trunc(Math.min(ay, by) - half - 1), 0); y < y1; y++) {
        for (let x = Math.max(Math.trunc(Math.min(ax, bx) - half - 1), 0); x < x1; x++) {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / size));
          const cover = half + 0.5 - Math.hypot(x - ax - t * dx, y - ay - t * dy);
          if (cover > 0) {
            const v = cover >= 1 ? 255 : Math.trunc(cover * 255);
            if (v > alpha[y * w + x]) alpha[y * w + x] = v;
          }
        }
      }
    }
  }
  const out: [number, number, Buffer] = [w, h, alpha];
  digitCache.set(k, out);
  return out;
}

function write(canvas: Buffer, width: number, height: number, text: string, tall: number, top: number, color: Color, strength: number): void {
  const glyph = [...text].map((c) => digit(c, tall));
  const gap = Math.trunc(tall * 0.13);
  let x = Math.max(Math.floor((width - glyph.reduce((s, g) => s + g[0], 0) - gap * (glyph.length - 1)) / 2), 0);
  for (const [w, h, alpha] of glyph) {
    const cut = Math.max(Math.min(w, width - x), 0);
    for (let y = 0; y < Math.min(h, height - top); y++) {
      for (let c = 0; c < cut; c++) {
        const o = ((top + y) * width + x + c) * 4;
        canvas[o] = color[0];
        canvas[o + 1] = color[1];
        canvas[o + 2] = color[2];
        canvas[o + 3] = Math.floor((alpha[y * w + c] * strength) / 255);
      }
    }
    x += w + gap;
  }
}

async function clockPane(): Promise<void> {
  put("\x1b[?25l");
  let old = "";
  let size = "";
  for (;;) {
    const o = conf();
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    const d = new Date();
    const hour = o.clock_format === "24h" ? d.getHours() : d.getHours() % 12 || 12;
    const time = `${pad2(hour)}:${pad2(d.getMinutes())}` + (o.clock_seconds === "on" ? `:${pad2(d.getSeconds())}` : "");
    const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const state = JSON.stringify([time, date, cols, rows, o.clock_color, o.clock_date]);
    if (state !== old) {
      old = state;
      const [width, height] = await pixels(cols, rows);
      if (size !== `${width}x${height}`) {
        size = `${width}x${height}`;
        clear();
      }
      const tall = Math.max(Math.trunc(Math.min((width * 0.82) / (time.length * 0.82), height * 0.36)), 8);
      const small = Math.max(Math.trunc(tall * 0.2), 8);
      const dated = o.clock_date === "on";
      const total = tall + (dated ? Math.trunc(tall * 0.35) + small : 0);
      const top = Math.max(Math.floor((height - total) / 2) - Math.trunc(tall * 0.07), 0);
      const color = COLORS[String(o.clock_color)];
      const canvas = Buffer.alloc(width * height * 4);
      write(canvas, width, height, time, tall, top, color, 255);
      if (dated) write(canvas, width, height, date, small, top + Math.trunc(tall * 1.35), color, 170);
      show(canvas, width, height);
    }
    await sleep(200);
  }
}

async function bubblesPane(): Promise<void> {
  put("\x1b[?25l\x1b[2J");
  const balls: number[][] = [];
  const sign = (): number => (Math.random() < 0.5 ? -1 : 1);
  const uni = (a: number, b: number): number => a + Math.random() * (b - a);
  const chars = " \u2580\u2584\u2588";
  for (;;) {
    const o = conf();
    const count = Number(o.bubbles_count);
    const speed = Number(o.bubbles_speed);
    while (balls.length < count) {
      balls.push([Math.random(), Math.random(), sign() * uni(0.003, 0.01), sign() * uni(0.003, 0.01), uni(0.09, 0.17)]);
    }
    balls.length = Math.min(balls.length, count);
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    const w = cols;
    const h = rows * 2;
    const pts = balls.map((b) => {
      for (const i of [0, 1]) {
        b[i] += b[i + 2] * speed;
        if (b[i] < 0 || b[i] > 1) {
          b[i + 2] *= -1;
          b[i] = Math.min(Math.max(b[i], 0), 1);
        }
      }
      return [b[0] * w, b[1] * h, (b[4] * Math.min(w, h)) ** 2];
    });
    const on = (x: number, y: number): number => {
      let s = 0;
      for (const [a, c, r] of pts) s += r / ((x - a) ** 2 + (y - c) ** 2 + 1);
      return s > 1.2 ? 1 : 0;
    };
    const lines: string[] = [];
    for (let y = 0; y < rows; y++) {
      let line = "";
      for (let x = 0; x < cols; x++) line += chars[on(x, 2 * y) + 2 * on(x, 2 * y + 1)];
      lines.push(line);
    }
    const c = COLORS[String(o.bubbles_color)].map((v) => Math.trunc(v * 0.8));
    put(`\x1b[H\x1b[38;2;${c[0]};${c[1]};${c[2]}m${lines.join("\n")}\x1b[0m`);
    await sleep(60);
  }
}

async function cavaPane(): Promise<void> {
  put("\x1b[?25l");
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, "cava.conf");
  const hex = (c: number[]): string => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  const writeConf = (name: string): void => {
    const c = COLORS[name];
    const light = hex(c.map((v) => v + Math.floor(((255 - v) * 2) / 3)));
    const dark = hex(c.map((v) => Math.floor((v * 2) / 3)));
    fs.writeFileSync(
      file,
      `[general]\nbar_width = 3\nbar_spacing = 1\n[color]\ngradient = 1\ngradient_count = 2\ngradient_color_1 = '${light}'\ngradient_color_2 = '${dark}'\n`,
    );
  };
  let current = String(conf().cava_color);
  writeConf(current);
  const child = spawn("cava", ["-p", file], { stdio: "inherit" });
  const timer = setInterval(() => {
    const wanted = String(conf().cava_color);
    if (wanted !== current) {
      current = wanted;
      writeConf(current);
      child.kill("SIGUSR1");
    }
  }, 1000);
  await new Promise<void>((resolve) => {
    child.on("exit", () => resolve());
    child.on("error", () => {
      put("cava is not installed\n");
      resolve();
    });
  });
  clearInterval(timer);
}

function fastfetchConfig(): object {
  const key = (label: string): string => `{#keys}{icon}  {#separator}${label}`;
  const mod = (type: string, label: string, format: string, extra: object = {}): object => ({ type, key: key(label), format, ...extra });
  return {
    logo: { type: "none" },
    display: {
      separator: "  ",
      brightColor: false,
      key: { width: 12 },
      size: { ndigits: 1 },
      color: { keys: "38;2;199;193;238", title: "38;2;229;185;225", separator: "38;2;173;169;181" },
    },
    modules: [
      { type: "title", key: " ", format: "{#1}{#keys}{user-name}{#0}{#separator} on {#1}{#title}{host-name}" },
      "break",
      mod("os", "os", "{name}"),
      mod("kernel", "kernel", "{release}"),
      mod("wm", "wm", "{pretty-name}"),
      mod("de", "de", "{pretty-name}"),
      { type: "custom", key: "{#keys}\uf489  {#separator}shell", format: path.basename(process.env.SHELL ?? "sh") },
      mod("terminal", "term", "{pretty-name}"),
      mod("packages", "pkgs", "{all}"),
      mod("uptime", "uptime", "{?days}{days}d {?}{hours}h {minutes}m"),
      "break",
      mod("host", "host", "{name}"),
      mod("cpu", "cpu", "{name}"),
      mod("gpu", "gpu", "{name}"),
      mod("memory", "memory", "{used} / {total}"),
      mod("swap", "swap", "{used} / {total}"),
      mod("disk", "disk", "{size-used} / {size-total}", { folders: "/home" }),
      mod("display", "display", "{width}x{height} @ {refresh-rate} Hz"),
      mod("battery", "battery", "{capacity} {status}"),
      mod("localip", "ip", "{ipv4}"),
      mod("media", "playing", "{artist} - {title}"),
      "break",
      { type: "colors", symbol: "circle" },
    ],
  };
}

async function infoPane(): Promise<void> {
  await sleep(1000);
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, "fastfetch.jsonc");
  fs.writeFileSync(file, JSON.stringify(fastfetchConfig(), null, 2));
  spawnSync("fastfetch", ["-c", file, "--logo-type", "none"], { stdio: "inherit" });
  put("\x1b[?25l");
  setInterval(() => undefined, 3600000);
  await new Promise<void>(() => undefined);
}

const SELF = fs.realpathSync(process.argv[1]);
const quote = (s: string): string => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
const ME = `${quote(process.execPath)} ${quote(SELF)}`;

function running(): boolean {
  return spawnSync("pgrep", ["-f", `kitty --class ${CLASS}`], { stdio: "ignore" }).status === 0;
}

function stop(): void {
  spawnSync("pkill", ["-f", `kitty --class ${CLASS}`], { stdio: "ignore" });
}

async function start(): Promise<void> {
  if (!has("kitty")) {
    console.error("missing tool: kitty");
    process.exit(1);
  }
  for (const tool of ["playerctl", "cava", "fastfetch"]) {
    if (!has(tool)) console.error(`warning: ${tool} is not installed, its pane will stay empty`);
  }
  stop();
  await sleep(300);
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, "session.conf");
  const steps = [
    "layout splits",
    `launch --var pane=info ${ME} pane info`,
    `launch --var pane=lyrics --location=vsplit --bias=54 ${ME} pane lyrics`,
    "focus_matching_window var:pane=info",
    `launch --var pane=clock --location=hsplit --bias=55 ${ME} pane clock`,
    `launch --location=vsplit --bias=50 ${ME} pane bubbles`,
    "focus_matching_window var:pane=lyrics",
    `launch --location=hsplit --bias=52 ${ME} pane cava`,
  ];
  fs.writeFileSync(file, steps.join("\n") + "\n");
  const args = ["-f", "kitty", "--class", CLASS, "--session", file];
  const settings = [
    `font_size=${conf().font_size}`,
    "enabled_layouts=splits",
    "window_margin_width=3",
    "window_border_width=1pt",
    "active_border_color=#2a3140",
    "inactive_border_color=#2a3140",
    "inactive_text_alpha=1",
    "mouse_hide_wait=0.01 60 1000 no",
    "cursor_trail=0",
  ];
  for (const s of settings) args.push("-o", s);
  const res = spawnSync("setsid", args, { stdio: "ignore" });
  if (res.error || res.status !== 0) {
    console.error("could not start kitty");
    process.exit(1);
  }
  console.log("aurix started");
}

function fmt(key: string, v: Value): string {
  if (typeof v === "number" && Number.isInteger(v) && (key === "lyrics_offset" || key === "bubbles_speed")) return v.toFixed(1);
  return String(v);
}

async function settingsMenu(): Promise<void> {
  if (!process.stdin.isTTY) return;
  const before = conf().font_size;
  let values = conf();
  let row = 0;
  const n = OPTIONS.length;
  const render = (): void => {
    const height = process.stdout.rows || 24;
    let out = "\x1b[2J\x1b[H\x1b[2;3H\x1b[1maurix settings\x1b[0m";
    const first = Math.max(row - (height - 6), 0);
    OPTIONS.slice(first).forEach((o, k) => {
      const y = 4 + k;
      if (y > height - 2) return;
      const text = ` ${o.name.padEnd(20)} \u2039 ${fmt(o.key, values[o.key]).padEnd(8)} \u203a `;
      out += `\x1b[${y};3H${first + k === row ? "\x1b[7m" : ""}${text}\x1b[0m`;
    });
    out += `\x1b[${height};3H\x1b[2m\u2191\u2193 select   \u2190\u2192 change   r reset   q quit\x1b[0m`;
    put(out);
  };
  const change = (step: number): void => {
    const o = OPTIONS[row];
    const idx = o.choices.indexOf(values[o.key]);
    values[o.key] = o.choices[(idx + step + o.choices.length) % o.choices.length];
    save(values);
  };
  process.stdin.setRawMode(true);
  process.stdin.resume();
  put("\x1b[?1049h\x1b[?25l");
  await new Promise<void>((resolve) => {
    const onKey = (d: Buffer): void => {
      const s = d.toString();
      if (s === "q" || s === "\x1b" || s === "\x03") {
        process.stdin.off("data", onKey);
        resolve();
        return;
      }
      if (s === "\x1b[A" || s === "k") row = (row - 1 + n) % n;
      else if (s === "\x1b[B" || s === "j") row = (row + 1) % n;
      else if (s === "\x1b[D" || s === "h") change(-1);
      else if (s === "\x1b[C" || s === "l" || s === "\r" || s === " ") change(1);
      else if (s === "r") {
        values = { ...DEFAULTS };
        save(values);
      }
      render();
    };
    process.stdin.on("data", onKey);
    render();
  });
  process.stdin.setRawMode(false);
  process.stdin.pause();
  put("\x1b[?25h\x1b[?1049l");
  if (running() && conf().font_size !== before) await start();
}

function offset(arg: string | undefined): void {
  const values = conf();
  const wanted = Number(arg);
  values.lyrics_offset = Math.max(-3, Math.min(3, Math.round((Number.isFinite(wanted) ? wanted : 0) * 4) / 4));
  save(values);
}

function newer(a: string, b: string): boolean {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

async function update(check: boolean): Promise<void> {
  let latest = "";
  try {
    const r = await fetch(`https://aur.archlinux.org/rpc/v5/info/${pkg}`, { signal: AbortSignal.timeout(8000) });
    const j = (await r.json()) as { results?: { Version: string }[] };
    latest = (j.results?.[0]?.Version ?? "").replace(/-\d+$/, "");
  } catch {
    latest = "";
  }
  if (!latest) {
    console.log(`${pkg} is not on the AUR yet`);
    return;
  }
  const fresh = newer(latest, version);
  if (check || !fresh) {
    console.log(fresh ? `update available: ${version} -> ${latest}` : `aurix ${version} is up to date`);
    return;
  }
  const helper = ["paru", "yay"].find(has);
  if (!helper) {
    console.error("no AUR helper found, install yay or paru");
    process.exit(1);
  }
  spawnSync(helper, ["-S", pkg], { stdio: "inherit" });
}

async function main(): Promise<void> {
  const [cmd = "toggle", ...rest] = process.argv.slice(2);
  switch (cmd) {
    case "toggle":
      if (running()) stop();
      else await start();
      break;
    case "start":
    case "restart":
      await start();
      break;
    case "stop":
      stop();
      break;
    case "settings":
      await settingsMenu();
      break;
    case "offset":
      offset(rest[0]);
      break;
    case "update":
      await update(rest[0] === "--check");
      break;
    case "pane": {
      const panes: Record<string, () => Promise<void>> = {
        info: infoPane,
        fastfetch: infoPane,
        lyrics: lyricsPane,
        clock: clockPane,
        bubbles: bubblesPane,
        cava: cavaPane,
      };
      const pane = panes[rest[0] ?? ""];
      if (!pane) {
        console.error("usage: aurix pane <info|lyrics|clock|bubbles|cava>");
        process.exit(1);
      }
      await pane();
      break;
    }
    case "-v":
    case "--version":
    case "version":
      console.log(`aurix ${version}\n\u00a9 2026 MX  \u00b7  MIT License\nhttps://github.com/TheDinnx/aurix`);
      break;
    case "-h":
    case "--help":
    case "help":
      console.log(HELP);
      break;
    default:
      console.error(HELP);
      process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
