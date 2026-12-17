import { COLORS, Color, OPTIONS, Value, conf, save, userFonts } from "../core/config";
import { controls } from "../core/controls";
import { Mask, blocks, blocksWidth, matrix, segments } from "../core/digits";
import { fontText } from "../core/fonts";
import { clear, pixels, show } from "../core/kitty";
import { Glyph, glyphs } from "../core/pixelfont";
import { hourCycle } from "../core/system";
import { pad2, put, sleep } from "../core/util";

type Pt = [number, number];

const GLYPH_ROWS = 30;
const GLYPH_GAP = 4;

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
    "1": [
      [
        [0.1, 0.2],
        [0.36, 0],
        [0.36, 1],
      ],
    ],
    "2": [[...arc(0.3, 0.28, 0.3, 0.28, 180, 400), [0, 1], [0.6, 1]]],
    "3": [arc(0.3, 0.25, 0.28, 0.25, 205, 450), arc(0.3, 0.74, 0.3, 0.26, 270, 515)],
    "4": [
      [
        [0.46, 1],
        [0.46, 0],
        [0, 0.7],
        [0.6, 0.7],
      ],
    ],
    "5": [[[0.54, 0], [0.08, 0], [0.04, 0.47], ...arc(0.3, 0.68, 0.3, 0.32, 220, 515)]],
    "6": six,
    "7": [
      [
        [0, 0],
        [0.6, 0],
        [0.18, 1],
      ],
    ],
    "8": [arc(0.3, 0.25, 0.26, 0.25, 0, 360), arc(0.3, 0.74, 0.3, 0.26, 0, 360)],
    "9": six.map((p) => p.map(([x, y]) => [0.6 - x, 1 - y] as Pt)),
    ":": [
      [
        [0, 0.3],
        [0, 0.3],
      ],
      [
        [0, 0.72],
        [0, 0.72],
      ],
    ],
    "-": [
      [
        [0.08, 0.54],
        [0.42, 0.54],
      ],
    ],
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

function write(
  canvas: Buffer,
  width: number,
  height: number,
  text: string,
  tall: number,
  top: number,
  color: Color,
  strength: number,
): void {
  const glyph = [...text].map((c) => digit(c, tall));
  const gap = Math.trunc(tall * 0.13);
  let x = Math.max(
    Math.floor((width - glyph.reduce((s, g) => s + g[0], 0) - gap * (glyph.length - 1)) / 2),
    0,
  );
  glyph.forEach(([w, h, alpha]) => {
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
  });
}

function span(font: Map<string, Glyph>, text: string): number {
  return [...text].reduce((s, c) => s + (font.get(c)?.[0] ?? 0) + GLYPH_GAP, 0) - GLYPH_GAP;
}

function blit(
  canvas: Buffer,
  width: number,
  height: number,
  glyph: Glyph,
  x0: number,
  y0: number,
  scale: number,
  color: Color,
  alpha: number,
): void {
  const [w, bits] = glyph;
  for (let r = 0; r < GLYPH_ROWS; r++) {
    const value = bits[r] ?? 0;
    if (!value) continue;
    for (let c = 0; c < w; c++) {
      if (Math.floor(value / 2 ** c) % 2 !== 1) continue;
      for (let dy = 0; dy < scale; dy++) {
        const y = y0 + r * scale + dy;
        if (y < 0 || y >= height) continue;
        for (let dx = 0; dx < scale; dx++) {
          const x = x0 + c * scale + dx;
          if (x < 0 || x >= width) continue;
          const o = (y * width + x) * 4;
          canvas[o] = color[0];
          canvas[o + 1] = color[1];
          canvas[o + 2] = color[2];
          canvas[o + 3] = alpha;
        }
      }
    }
  }
}

function pixelText(
  canvas: Buffer,
  width: number,
  height: number,
  font: Map<string, Glyph>,
  text: string,
  x0: number,
  y0: number,
  scale: number,
  color: Color,
): void {
  let x = x0;
  for (const ch of text) {
    const glyph = font.get(ch);
    if (!glyph) continue;
    blit(canvas, width, height, glyph, x, y0, scale, color, 255);
    x += (glyph[0] + GLYPH_GAP) * scale;
  }
}

interface Face {
  time: string;
  suffix: string;
  date: string;
  dated: boolean;
  color: Color;
}

function paintPixel(
  canvas: Buffer,
  width: number,
  height: number,
  font: Map<string, Glyph>,
  face: Face,
): void {
  const ratio = 0.3;
  const units = span(font, face.time);
  const small = face.suffix ? span(font, face.suffix) : 0;
  const gap = face.suffix ? 5 : 0;
  const fit = (width * 0.86) / (units + (face.suffix ? gap + small * ratio : 0));
  const px = Math.max(Math.floor(Math.min(fit, (height * 0.5) / GLYPH_ROWS)), 1);
  const sp = Math.max(Math.floor(px * ratio), 1);
  const timeW = units * px;
  const sufW = small * sp;
  const total = timeW + (face.suffix ? gap * px + sufW : 0);
  const tall = GLYPH_ROWS * px;
  const dateTall = Math.max(Math.trunc(tall * 0.2), 8);
  const dateGap = Math.trunc(tall * 0.35);
  const block = tall + (face.dated ? dateGap + dateTall : 0);
  const top = Math.max(Math.floor((height - block) / 2), 0);
  const left = Math.max(Math.floor((width - total) / 2), 0);
  pixelText(canvas, width, height, font, face.time, left, top, px, face.color);
  if (face.suffix) {
    const x = left + timeW + gap * px;
    pixelText(canvas, width, height, font, face.suffix, x, top + tall - GLYPH_ROWS * sp, sp, face.color);
  }
  if (face.dated) write(canvas, width, height, face.date, dateTall, top + tall + dateGap, face.color, 170);
}

function rounded(text: string, tall: number): Mask {
  const glyphs = [...text].map((ch) => digit(ch, tall));
  const gap = Math.trunc(tall * 0.13);
  const w = glyphs.reduce((s, g) => s + g[0] + gap, -gap);
  const h = Math.max(...glyphs.map((g) => g[1]));
  const alpha = Buffer.alloc(w * h);
  let at = 0;
  for (const [wide, high, bits] of glyphs) {
    for (let y = 0; y < high; y++) bits.copy(alpha, y * w + at, y * wide, (y + 1) * wide);
    at += wide + gap;
  }
  return { w, h, alpha };
}

function stamp(
  canvas: Buffer,
  width: number,
  height: number,
  mask: Mask,
  left: number,
  top: number,
  color: Color,
): void {
  for (let y = Math.max(-top, 0); y < Math.min(mask.h, height - top); y++) {
    for (let x = Math.max(-left, 0); x < Math.min(mask.w, width - left); x++) {
      const a = mask.alpha[y * mask.w + x];
      if (!a) continue;
      const o = ((top + y) * width + left + x) * 4;
      canvas[o] = color[0];
      canvas[o + 1] = color[1];
      canvas[o + 2] = color[2];
      canvas[o + 3] = a;
    }
  }
}

function fromRows(rows: Buffer[]): Mask {
  return { w: rows[0].length, h: rows.length, alpha: Buffer.concat(rows) };
}

async function customMask(file: string, text: string, width: number, height: number): Promise<Mask | null> {
  const probe = await fontText(file, text, 100);
  if (!probe) return null;
  const size = Math.floor(100 * Math.min((width * 0.76) / probe[0].length, (height * 0.36) / probe.length));
  const rows = await fontText(file, text, Math.max(size, 8));
  return rows ? fromRows(rows) : null;
}

async function paintStyled(
  canvas: Buffer,
  width: number,
  height: number,
  style: string,
  face: Face,
): Promise<void> {
  const file = userFonts().get(style);
  let time = file ? await customMask(file, face.time, width, height) : null;
  const custom = time !== null;
  const room = width * (face.suffix ? 0.6 : 0.66);
  const count = face.time.length;
  if (!time && style === "rounded") {
    const tall = Math.floor(Math.min(room / (count * 0.82), height * 0.3));
    time = rounded(face.time, Math.max(tall, 12));
  }
  if (!time && style === "nothing") {
    const units = matrix(face.time, 1, false).w;
    const cell = Math.max(Math.floor(Math.min((width * 0.74) / units, (height * 0.3) / 7)), 2);
    time = matrix(face.time, cell, true);
  }
  if (!time && style === "segment") {
    const tall = Math.floor(Math.min((room / count) * 1.55, height * 0.28));
    time = segments(face.time, Math.max(tall, 12));
  }
  if (!time) {
    const row = Math.floor(Math.min(room / (blocksWidth(face.time) * 0.91), (height * 0.22) / 5));
    time = blocks(face.time, Math.max(row, 2));
  }
  const small = Math.max(Math.round(time.h / 30), 1);
  const suffix = face.suffix ? matrix(face.suffix, small, false) : null;
  const gap = Math.round(time.h * 0.24);
  let date: Mask | null = null;
  if (face.dated) {
    const rows =
      custom && file ? await fontText(file, face.date, Math.max(Math.round(time.h * 0.24), 9)) : null;
    const dot = Math.max(Math.round(time.h / 36), 2);
    date = rows ? fromRows(rows) : matrix(face.date, dot, dot > 2);
  }
  const extra = suffix ? suffix.w + small * 2 : 0;
  const top = Math.max(Math.floor((height - time.h - (date ? gap + date.h : 0)) / 2), 0);
  const left = Math.floor((width - time.w - extra) / 2);
  stamp(canvas, width, height, time, left, top, face.color);
  if (suffix)
    stamp(canvas, width, height, suffix, left + time.w + small * 2, top + time.h - suffix.h, face.color);
  if (date) {
    const soft = face.color.map((c) => Math.round(c + (255 - c) * 0.55)) as Color;
    stamp(canvas, width, height, date, Math.floor((width - date.w) / 2), top + time.h + gap, soft);
  }
}

export async function clockImage(o: Record<string, Value>, width: number, height: number): Promise<Buffer> {
  const d = new Date();
  const twelve = (o.clock_format === "auto" ? hourCycle() : String(o.clock_format)) === "12h";
  const hour = twelve ? d.getHours() % 12 || 12 : d.getHours();
  const seconds = o.clock_seconds === "on" ? `:${pad2(d.getSeconds())}` : "";
  const face: Face = {
    time: `${pad2(hour)}:${pad2(d.getMinutes())}${seconds}`,
    suffix: twelve && o.clock_ampm === "on" ? (d.getHours() < 12 ? "AM" : "PM") : "",
    date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    dated: o.clock_date === "on",
    color: COLORS[String(o.clock_color)],
  };
  const canvas = Buffer.alloc(width * height * 4);
  if (o.clock_font === "classic") paintPixel(canvas, width, height, glyphs(), face);
  else await paintStyled(canvas, width, height, String(o.clock_font), face);
  return canvas;
}

function cycleFont(): void {
  const values = conf();
  const choices = OPTIONS.find((o) => o.key === "clock_font")?.choices ?? [];
  values.clock_font = choices[(choices.indexOf(values.clock_font) + 1) % choices.length];
  save(values);
}

export async function clockPane(): Promise<void> {
  put("\x1b[?25l");
  controls({ f: cycleFont });
  const font = glyphs();
  const auto = hourCycle();
  let old = "";
  let size = "";
  for (;;) {
    const o = conf();
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    const d = new Date();
    const twelve = (o.clock_format === "auto" ? auto : String(o.clock_format)) === "12h";
    const hour = twelve ? d.getHours() % 12 || 12 : d.getHours();
    const time =
      `${pad2(hour)}:${pad2(d.getMinutes())}` + (o.clock_seconds === "on" ? `:${pad2(d.getSeconds())}` : "");
    const suffix = twelve && o.clock_ampm === "on" ? (d.getHours() < 12 ? "AM" : "PM") : "";
    const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const state = JSON.stringify([time, suffix, date, cols, rows, o.clock_color, o.clock_date, o.clock_font]);
    if (state !== old) {
      old = state;
      const [width, height] = await pixels(cols, rows);
      if (size !== `${width}x${height}`) {
        size = `${width}x${height}`;
        clear();
      }
      const face: Face = {
        time,
        suffix,
        date,
        dated: o.clock_date === "on",
        color: COLORS[String(o.clock_color)],
      };
      const canvas = Buffer.alloc(width * height * 4);
      if (o.clock_font === "classic") paintPixel(canvas, width, height, font, face);
      else await paintStyled(canvas, width, height, String(o.clock_font), face);
      show(canvas, width, height);
    }
    await sleep(200);
  }
}
