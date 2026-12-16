import * as fs from "node:fs";
import * as path from "node:path";
import { HOME } from "../core/config";
import { range } from "../core/util";

export type KittyConf = Map<string, string>;

function dirs(): string[] {
  const list = [path.join(HOME, ".config", "kitty")];
  if (process.env.APPDATA) list.push(path.join(process.env.APPDATA, "kitty"));
  if (process.env.KITTY_CONFIG_DIRECTORY) list.unshift(process.env.KITTY_CONFIG_DIRECTORY);
  return list;
}

function read(file: string, seen: Set<string>, out: KittyConf): void {
  if (seen.has(file)) return;
  seen.add(file);
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return;
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const at = line.search(/\s/);
    if (at < 0) continue;
    const key = line.slice(0, at);
    const value = line.slice(at).trim();
    if (key === "include") read(path.resolve(path.dirname(file), value), seen, out);
    else if (key !== "map" && key !== "mouse_map" && key !== "globinclude" && key !== "envinclude")
      out.set(key, value);
  }
}

export function kittyConf(): KittyConf {
  const out: KittyConf = new Map();
  for (const dir of dirs()) {
    const file = path.join(dir, "kitty.conf");
    if (fs.existsSync(file)) {
      read(file, new Set(), out);
      break;
    }
  }
  return out;
}

function hex(conf: KittyConf, key: string): string | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((conf.get(key) ?? "").trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}
