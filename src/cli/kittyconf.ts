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

function lua(text: string): string {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function hex(conf: KittyConf, key: string): string | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((conf.get(key) ?? "").trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}

export function weztermPadding(conf: KittyConf): number {
  const pad = Number(conf.get("window_padding_width"));
  return Number.isFinite(pad) && pad >= 0 && conf.has("window_padding_width") ? Math.round(pad) : 6;
}

export function weztermStyle(conf: KittyConf): string[] {
  const lines: string[] = [];
  const family = conf.get("font_family");
  if (family && !/^(auto|monospace)$/i.test(family) && !family.includes("=")) {
    lines.push(`  font = wezterm.font(${lua(family)}),`);
  }
  const opacity = Number(conf.get("background_opacity"));
  if (conf.has("background_opacity") && Number.isFinite(opacity) && opacity >= 0 && opacity < 1) {
    lines.push(`  window_background_opacity = ${opacity},`, "  win32_system_backdrop = 'Acrylic',");
  }
  if (/^(yes|true|1)$/i.test(conf.get("hide_window_decorations") ?? ""))
    lines.push("  window_decorations = 'RESIZE',");
  const parts: string[] = [];
  const single: [string, string][] = [
    ["foreground", "foreground"],
    ["background", "background"],
    ["cursor", "cursor_bg"],
    ["cursor", "cursor_border"],
    ["cursor_text_color", "cursor_fg"],
    ["selection_foreground", "selection_fg"],
    ["selection_background", "selection_bg"],
  ];
  for (const [from, to] of single) {
    const c = hex(conf, from);
    if (c) parts.push(`    ${to} = '${c}',`);
  }
  const ansi = range(0, 8).map((i) => hex(conf, `color${i}`));
  const brights = range(8, 16).map((i) => hex(conf, `color${i}`));
  if (ansi.every(Boolean)) parts.push(`    ansi = { ${ansi.map((c) => `'${c}'`).join(", ")} },`);
  if (brights.every(Boolean)) parts.push(`    brights = { ${brights.map((c) => `'${c}'`).join(", ")} },`);
  if (parts.length) lines.push("  colors = {", ...parts, "  },");
  return lines;
}
