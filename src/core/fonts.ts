import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { FONT_DIR, HOME } from "./config";
import { has, run } from "./util";

export function readPng(file: string): Buffer[] | null {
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
      for (let x = 0; x < w; x++) out[x] = row[x * step];
      rows.push(out);
    }
    return rows;
  } catch {
    return null;
  }
}

export async function fontText(file: string, text: string, size: number): Promise<Buffer[] | null> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurix-"));
  const out = path.join(dir, "t.png");
  const safe = text.replace(/\\/g, "\\\\").replace(/%/g, "%%").replace(/^@/, "\\@");
  await run("magick", [
    "-background",
    "black",
    "-fill",
    "white",
    "-font",
    file,
    "-pointsize",
    String(size),
    "label:" + safe,
    "-depth",
    "8",
    "png24:" + out,
  ]);
  const rows = fs.existsSync(out) ? readPng(out) : null;
  fs.rmSync(dir, { recursive: true, force: true });
  return rows && rows.length ? rows : null;
}

export function addFont(input: string): string {
  let file = input
    .trim()
    .replace(/^(['"])(.*)\1$/, "$2")
    .replace(/^file:[/]{2}/, "");
  if (file.startsWith("~")) file = path.join(HOME, file.slice(1));
  if (!/\.(ttf|otf|ttc)$/i.test(file)) return "only ttf, otf or ttc files";
  if (!fs.existsSync(file)) return "file not found";
  if (!has("magick")) return "install imagemagick first";
  fs.mkdirSync(FONT_DIR, { recursive: true });
  fs.copyFileSync(file, path.join(FONT_DIR, path.basename(file)));
  return "font added, pick it from Clock font or Lyrics font";
}
