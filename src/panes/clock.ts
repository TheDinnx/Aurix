import { COLORS, Color, conf, save } from "../core/config";
import { controls } from "../core/controls";
import { clear, pixels, show } from "../core/kitty";
import { Glyph, glyphs } from "../core/pixelfont";
import { hourCycle } from "../core/system";
import { pad2, put, sleep } from "../core/util";

type Pt = [number, number];

const GLYPH_ROWS = 30;
const GLYPH_GAP = 4;
const DIM = 0.27;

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
  dimColon = false,
): void {
  const chars = [...text];
  const glyph = chars.map((c) => digit(c, tall));
  const gap = Math.trunc(tall * 0.13);
  let x = Math.max(
    Math.floor((width - glyph.reduce((s, g) => s + g[0], 0) - gap * (glyph.length - 1)) / 2),
    0,
  );
  glyph.forEach(([w, h, alpha], i) => {
    const level = dimColon && chars[i] === ":" ? Math.floor(strength * DIM) : strength;
    const cut = Math.max(Math.min(w, width - x), 0);
    for (let y = 0; y < Math.min(h, height - top); y++) {
      for (let c = 0; c < cut; c++) {
        const o = ((top + y) * width + x + c) * 4;
        canvas[o] = color[0];
        canvas[o + 1] = color[1];
        canvas[o + 2] = color[2];
        canvas[o + 3] = Math.floor((alpha[y * w + c] * level) / 255);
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
  dimColon: boolean,
): void {
  let x = x0;
  for (const ch of text) {
    const glyph = font.get(ch);
    if (!glyph) continue;
    const alpha = dimColon && ch === ":" ? Math.floor(255 * DIM) : 255;
    blit(canvas, width, height, glyph, x, y0, scale, color, alpha);
    x += (glyph[0] + GLYPH_GAP) * scale;
  }
}

interface Face {
  time: string;
  suffix: string;
  date: string;
  dated: boolean;
  dim: boolean;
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
  pixelText(canvas, width, height, font, face.time, left, top, px, face.color, face.dim);
  if (face.suffix) {
    const x = left + timeW + gap * px;
    pixelText(
      canvas,
      width,
      height,
      font,
      face.suffix,
      x,
      top + tall - GLYPH_ROWS * sp,
      sp,
      face.color,
      false,
    );
  }
  if (face.dated) write(canvas, width, height, face.date, dateTall, top + tall + dateGap, face.color, 170);
}

function paintRounded(canvas: Buffer, width: number, height: number, face: Face): void {
  const label = face.time;
  const tall = Math.max(Math.trunc(Math.min((width * 0.82) / (label.length * 0.82), height * 0.36)), 8);
  const small = Math.max(Math.trunc(tall * 0.2), 8);
  const total = tall + (face.dated ? Math.trunc(tall * 0.35) + small : 0);
  const top = Math.max(Math.floor((height - total) / 2) - Math.trunc(tall * 0.07), 0);
  write(canvas, width, height, label, tall, top, face.color, 255, face.dim);
  if (face.dated)
    write(canvas, width, height, face.date, small, top + Math.trunc(tall * 1.35), face.color, 170);
}

function cycleFont(): void {
  const values = conf();
  values.clock_font = values.clock_font === "pixel" ? "rounded" : "pixel";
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
    const suffix = twelve && o.clock_font === "pixel" ? (d.getHours() < 12 ? "AM" : "PM") : "";
    const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const dim = o.clock_blink === "on" && d.getSeconds() % 2 === 1;
    const state = JSON.stringify([
      time,
      suffix,
      date,
      cols,
      rows,
      o.clock_color,
      o.clock_date,
      o.clock_font,
      dim,
    ]);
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
        dim,
        color: COLORS[String(o.clock_color)],
      };
      const canvas = Buffer.alloc(width * height * 4);
      if (o.clock_font === "pixel") paintPixel(canvas, width, height, font, face);
      else paintRounded(canvas, width, height, face);
      show(canvas, width, height);
    }
    await sleep(200);
  }
}
