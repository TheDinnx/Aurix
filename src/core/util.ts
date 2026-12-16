import * as fs from "node:fs";
import * as path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { WIN } from "./platform";

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export const now = (): number => performance.now() / 1000;
export const pad2 = (n: number): string => String(n).padStart(2, "0");
export const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, i) => a + i);
export const quote = (s: string): string =>
  /^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;

export function which(cmd: string): string | null {
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const exts = WIN ? ["", ...(process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";").filter(Boolean)] : [""];
  for (const dir of dirs) {
    for (const ext of exts) {
      const file = path.join(dir, cmd + ext);
      try {
        fs.accessSync(file, WIN ? fs.constants.F_OK : fs.constants.X_OK);
        if (fs.statSync(file).isFile()) return file;
      } catch {
        continue;
      }
    }
  }
  return null;
}

export function has(cmd: string): boolean {
  return which(cmd) !== null;
}

export function put(text: string): void {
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

export function run(
  cmd: string,
  args: string[],
  input?: Buffer,
  env?: Record<string, string>,
): Promise<Buffer> {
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

export function capture(cmd: string, args: string[], timeout = 1500): string {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout, stdio: ["ignore", "pipe", "ignore"] });
  return r.status === 0 ? r.stdout : "";
}

export function json(cmd: string, args: string[]): any {
  try {
    return JSON.parse(capture(cmd, args));
  } catch {
    return null;
  }
}
