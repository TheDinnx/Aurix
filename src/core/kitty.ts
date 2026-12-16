import * as zlib from "node:zlib";
import { put } from "./util";

function queryPixels(cols: number, rows: number): Promise<[number, number]> {
  return new Promise((resolve) => {
    const fallback: [number, number] = [cols * 10, rows * 20];
    if (!process.stdin.isTTY) {
      resolve(fallback);
      return;
    }
    let buf = "";
    const wasRaw = process.stdin.isRaw;
    const shared = process.stdin.listenerCount("data") > 0;
    const done = (v: [number, number]): void => {
      clearTimeout(timer);
      process.stdin.off("data", onData);
      process.stdin.setRawMode(wasRaw);
      if (!shared) process.stdin.pause();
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
export async function pixels(cols: number, rows: number): Promise<[number, number]> {
  const key = `${cols}x${rows}`;
  const hit = pixelCache.get(key);
  if (hit) return hit;
  const got = await queryPixels(cols, rows);
  pixelCache.set(key, got);
  return got;
}

export function clear(): void {
  put("\x1b_Ga=d,d=A,q=2\x1b\\\x1b[2J\x1b[H");
}

export function show(frame: Buffer, width: number, height: number): void {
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
