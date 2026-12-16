import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { WIN } from "./platform";
import { range } from "./util";

export type Color = [number, number, number];
export type Value = string | number;

export interface Option {
  key: string;
  name: string;
  group: string;
  choices: Value[];
  unit?: string;
}

export const HOME = os.homedir();
const LOCAL = process.env.LOCALAPPDATA ?? path.join(HOME, "AppData", "Local");
const ROAMING = process.env.APPDATA ?? path.join(HOME, "AppData", "Roaming");
export const CACHE = WIN ? path.join(LOCAL, "aurix", "cache") : path.join(HOME, ".cache", "aurix");
export const SETTINGS = WIN
  ? path.join(ROAMING, "aurix", "settings.json")
  : path.join(HOME, ".config", "aurix", "settings.json");
export const CLASS = "aurix";
export const FONT_DIR = path.join(path.dirname(SETTINGS), "fonts");

export function userFonts(): Map<string, string> {
  const out = new Map<string, string>();
  try {
    for (const file of fs.readdirSync(FONT_DIR).sort()) {
      if (/\.(ttf|otf|ttc)$/i.test(file)) out.set(file.replace(/\.[^.]+$/, ""), path.join(FONT_DIR, file));
    }
  } catch {
    return out;
  }
  return out;
}

export const COLORS: Record<string, Color> = {
  teal: [110, 231, 216],
  white: [255, 255, 255],
  pink: [255, 121, 198],
  blue: [122, 162, 247],
  purple: [196, 167, 231],
  green: [139, 213, 160],
  gold: [229, 200, 144],
  red: [247, 118, 142],
};
export const COLOR_NAMES = Object.keys(COLORS);

export const GROUPS = ["Window", "Terminal", "Clock", "Lyrics", "Bubbles", "Visualizer"];

export const OPTIONS: Option[] = [
  { key: "font_size", name: "Font size", group: "Window", choices: ["auto", ...range(7, 17)] },
  { key: "window_mode", name: "Window mode", group: "Window", choices: ["auto", "float", "tiled"] },
  { key: "window_size", name: "Window size", group: "Window", choices: [50, 60, 70, 80, 90, 100], unit: "%" },
  { key: "close_terminal", name: "Close launcher terminal", group: "Terminal", choices: ["on", "off"] },
  { key: "shell_pane", name: "Top pane shell", group: "Terminal", choices: ["on", "off"] },
  { key: "pane_input", name: "Pane input", group: "Terminal", choices: ["interactive", "display"] },
  ...(WIN
    ? [
        {
          key: "windows_terminal",
          name: "Windows terminal",
          group: "Terminal",
          choices: ["auto", "kitty", "wezterm"],
        },
      ]
    : []),
  { key: "clock_format", name: "Clock format", group: "Clock", choices: ["auto", "24h", "12h"] },
  {
    key: "clock_font",
    name: "Clock font",
    group: "Clock",
    get choices(): Value[] {
      return ["nothing", "blocks", "segment", "classic", "rounded", ...userFonts().keys()];
    },
  },
  { key: "clock_color", name: "Clock color", group: "Clock", choices: COLOR_NAMES },
  { key: "clock_seconds", name: "Clock seconds", group: "Clock", choices: ["off", "on"] },
  { key: "clock_ampm", name: "AM/PM", group: "Clock", choices: ["off", "on"] },
  { key: "clock_date", name: "Clock date", group: "Clock", choices: ["on", "off"] },
  { key: "lyrics_color", name: "Lyrics color", group: "Lyrics", choices: ["album", ...COLOR_NAMES] },
  {
    key: "lyrics_font",
    name: "Lyrics font",
    group: "Lyrics",
    get choices(): Value[] {
      return ["pixel", "dots", "sans", "serif", "mono", ...userFonts().keys()];
    },
  },
  { key: "lyrics_words", name: "Word by word", group: "Lyrics", choices: ["on", "off"] },
  {
    key: "lyrics_offset",
    name: "Lyrics offset",
    group: "Lyrics",
    choices: range(-12, 13).map((x) => x / 4),
    unit: "s",
  },
  { key: "bubbles_color", name: "Bubbles color", group: "Bubbles", choices: COLOR_NAMES },
  { key: "bubbles_count", name: "Bubbles count", group: "Bubbles", choices: range(2, 15) },
  {
    key: "bubbles_speed",
    name: "Bubbles speed",
    group: "Bubbles",
    choices: [0.25, 0.5, 1, 1.5, 2, 3],
    unit: "x",
  },
  { key: "cava_color", name: "Visualizer color", group: "Visualizer", choices: COLOR_NAMES },
];

export const DEFAULTS: Record<string, Value> = {
  font_size: "auto",
  window_mode: "auto",
  window_size: 80,
  close_terminal: "on",
  shell_pane: "on",
  pane_input: "interactive",
  windows_terminal: "auto",
  clock_format: "auto",
  clock_font: "nothing",
  clock_color: "teal",
  clock_seconds: "off",
  clock_ampm: "off",
  clock_date: "on",
  lyrics_color: "album",
  lyrics_font: "pixel",
  lyrics_words: "on",
  lyrics_offset: 0,
  bubbles_color: "teal",
  bubbles_count: 7,
  bubbles_speed: 1,
  cava_color: "teal",
};

export const TERMINAL_KEYS = ["font_size", "window_mode", "window_size", "shell_pane", "windows_terminal"];

export function conf(): Record<string, Value> {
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

export function save(values: Record<string, Value>): void {
  fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
  const temp = `${SETTINGS}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(values, null, 2));
  fs.renameSync(temp, SETTINGS);
}
