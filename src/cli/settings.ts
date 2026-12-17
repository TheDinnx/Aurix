import {
  COLORS,
  Color,
  DEFAULTS,
  GROUPS,
  OPTIONS,
  Option,
  TERMINAL_KEYS,
  Value,
  conf,
  save,
} from "../core/config";
import { addFont } from "../core/fonts";
import { Monitor, autoFont, hourCycle, monitor } from "../core/system";
import { pad2, put } from "../core/util";
import { pixels, show } from "../core/kitty";
import { clockImage } from "../panes/clock";
import { lyricsImage } from "../panes/lyrics";
import { running, start } from "./launcher";

const PANEL_X = 52;
const DELETE_IMAGES = "\x1b_Ga=d,d=A,q=2\x1b\\";
const NAME_W = 24;
const VAL_W = 13;
const BARS = "\u2581\u2582\u2583\u2584\u2585\u2586\u2587\u2588";
const SAMPLE = ["Falling", "tears", "in", "the", "night"];

const WHITE: Color = [255, 255, 255];
const DIM: Color = [112, 120, 135];
const TEXT: Color = [196, 202, 214];

const fg = (c: Color): string => `\x1b[38;2;${c[0]};${c[1]};${c[2]}m`;
const bg = (c: Color): string => `\x1b[48;2;${c[0]};${c[1]};${c[2]}m`;
const RESET = "\x1b[0m";
const mix = (a: Color, b: Color, t: number): Color =>
  [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Color;
const wave = (n: number): number => (Math.sin(n) + 1) / 2;

interface Flash {
  dir: number;
  until: number;
}

function display(o: Option, v: Value): string {
  if (typeof v !== "number") return String(v);
  const text =
    Number.isInteger(v) && o.unit !== "%" && o.key !== "font_size" && o.key !== "bubbles_count"
      ? v.toFixed(1)
      : String(v);
  const signed = o.key === "lyrics_offset" && v > 0 ? `+${text}` : text;
  return `${signed}${o.unit ?? ""}`;
}

function shimmer(text: string, tick: number, base: Color): string {
  return (
    [...text].map((ch, i) => fg(mix(base, WHITE, wave(i * 0.55 - tick * 0.22) * 0.85)) + ch).join("") + RESET
  );
}

function gradient(text: string, tick: number, colors: Color[]): string {
  return (
    [...text]
      .map((ch, i) => {
        const t = (i * 0.12 + tick * 0.03) % 1;
        const p = t * colors.length;
        const a = colors[Math.floor(p) % colors.length];
        const b = colors[(Math.floor(p) + 1) % colors.length];
        return fg(mix(a, b, p - Math.floor(p))) + ch;
      })
      .join("") + RESET
  );
}

const PANEL: Color = [38, 45, 58];

function chips(items: [string, string][]): string {
  return items
    .map(([label, value]) => `${bg(PANEL)}${fg(DIM)} ${label} ${fg(WHITE)}\x1b[1m${value} ${RESET}`)
    .join("  ");
}

function preview(o: Option, v: Record<string, Value>, tick: number, screen: Monitor): string {
  const color = (key: string): Color => COLORS[String(v[key])] ?? COLORS.teal;
  if (o.group === "Clock") {
    const twelve = (v.clock_format === "auto" ? hourCycle() : v.clock_format) === "12h";
    const d = new Date();
    const hour = twelve ? d.getHours() % 12 || 12 : d.getHours();
    const seconds = v.clock_seconds === "on" ? `:${pad2(d.getSeconds())}` : "";
    const tail = twelve && v.clock_ampm === "on" ? (d.getHours() < 12 ? " AM" : " PM") : "";
    const date =
      v.clock_date === "on"
        ? `  ${fg(DIM)}${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
        : "";
    return `${fg(color("clock_color"))}\x1b[1m${pad2(hour)}:${pad2(d.getMinutes())}${seconds}${tail}${RESET}${date}${RESET}`;
  }
  if (o.group === "Lyrics") {
    const count = v.lyrics_words === "on" ? 1 + (Math.floor(tick / 9) % (SAMPLE.length + 2)) : SAMPLE.length;
    const line = "\u266a " + SAMPLE.slice(0, Math.min(count, SAMPLE.length)).join(" ");
    const colors =
      v.lyrics_color === "album" ? [COLORS.pink, COLORS.teal, COLORS.gold] : [color("lyrics_color")];
    return colors.length === 1 ? `${fg(colors[0])}${line}${RESET}` : gradient(line, tick, colors);
  }
  if (o.group === "Bubbles") {
    const cells: string[] = new Array(34).fill(" ");
    const speed = Number(v.bubbles_speed);
    for (let i = 0; i < Number(v.bubbles_count); i++) {
      cells[Math.floor(wave(tick * 0.04 * speed + i * 2.1) * (cells.length - 1))] =
        i % 2 ? "\u25cb" : "\u25cf";
    }
    return fg(color("bubbles_color")) + cells.join("") + RESET;
  }
  if (o.group === "Visualizer") {
    const base = color("cava_color");
    const light = mix(base, WHITE, 0.55);
    const dark = mix(base, [0, 0, 0], 0.35);
    let out = "";
    for (let i = 0; i < 26; i++) {
      const level = wave(tick * 0.25 + i * 0.6) * 0.6 + wave(tick * 0.13 + i * 1.3) * 0.4;
      out += fg(mix(light, dark, i / 25)) + BARS[Math.min(Math.floor(level * 8), 7)];
    }
    return out + RESET;
  }
  if (o.group === "Terminal") {
    return chips([
      ["shell", String(v.shell_pane)],
      ["keys", String(v.pane_input)],
      ["launcher", v.close_terminal === "on" ? "closes" : "stays"],
    ]);
  }
  const size = v.font_size === "auto" ? `${autoFont(screen)}pt auto` : `${v.font_size}pt`;
  return chips([
    ["font", size],
    ["mode", String(v.window_mode)],
    ["size", `${v.window_size}%`],
    ["screen", `${screen.width}\u00d7${screen.height}`],
  ]);
}

function row(
  o: Option,
  selected: boolean,
  values: Record<string, Value>,
  tick: number,
  accent: Color,
  flash: Flash,
): string {
  const value = values[o.key];
  const text = display(o, value).slice(0, VAL_W);
  const flashing = selected && tick < flash.until;
  const room = VAL_W - text.length;
  let left = Math.floor(room / 2);
  if (flashing) left = Math.min(room, Math.max(0, left + flash.dir));
  const body = " ".repeat(left) + text + " ".repeat(room - left);
  const base = selected ? bg(mix(accent, [0, 0, 0], 0.72)) + fg(WHITE) : fg(TEXT);
  const arrow = (side: number): string => {
    if (flashing && flash.dir === side) return fg(WHITE) + "\x1b[1m";
    return selected ? fg(accent) : fg(DIM);
  };
  const paint = COLORS[String(value)] ? fg(COLORS[String(value)]) : "";
  const marker = selected ? fg(mix(accent, WHITE, wave(tick * 0.25) * 0.6)) + "\u258c" : " ";
  const valueStyle = selected ? "\x1b[1m" : "";
  return (
    base +
    marker +
    base +
    o.name.padEnd(NAME_W) +
    arrow(-1) +
    "\u2039" +
    base +
    "\x1b[22m " +
    valueStyle +
    paint +
    body +
    base +
    "\x1b[22m " +
    arrow(1) +
    "\u203a" +
    base +
    "\x1b[22m " +
    RESET
  );
}

function header(group: string, accent: Color): string {
  const width = NAME_W + VAL_W + 6;
  const rest = Math.max(width - group.length - 4, 2);
  return `${fg(mix(accent, [0, 0, 0], 0.35))}\u2500\u2500 ${fg(accent)}\x1b[1m${group}${RESET}${fg(mix(accent, [0, 0, 0], 0.35))} ${"\u2500".repeat(rest)}${RESET}`;
}

function frame(
  selected: number,
  values: Record<string, Value>,
  tick: number,
  flash: Flash,
  screen: Monitor,
  note: string,
): string {
  const height = process.stdout.rows || 24;
  const accent = COLORS[String(values.clock_color)] ?? COLORS.teal;
  const lines: string[] = new Array(height + 1).fill("");
  lines[2] = "\x1b[1m" + shimmer("aurix settings", tick, accent);
  const items: { group?: string; index?: number }[] = [];
  for (const group of GROUPS) {
    items.push({ group });
    OPTIONS.forEach((o, i) => {
      if (o.group === group) items.push({ index: i });
    });
  }
  const capacity = Math.max(height - 9, 3);
  const at = items.findIndex((x) => x.index === selected);
  let first = Math.max(at - capacity + 1, 0);
  if (first > 0 && items[first].group === undefined && at - first < capacity - 1) first -= 1;
  items.slice(first, first + capacity).forEach((item, k) => {
    const y = 4 + k;
    lines[y] =
      item.group !== undefined
        ? header(item.group, accent)
        : row(OPTIONS[item.index as number], item.index === selected, values, tick, accent, flash);
  });
  lines[height - 3] =
    selected < 0
      ? `${fg(DIM)}press \u2191 or \u2193 to choose a setting${RESET}`
      : `${fg(accent)}\u258c${fg(DIM)}preview${RESET}  ${preview(OPTIONS[selected], values, tick, screen)}`;
  lines[height - 2] = `${fg(TEXT)}${note}${RESET}`;
  lines[height - 1] =
    `${fg(DIM)}\u2191\u2193 select   \u2190\u2192 change   esc unselect   a add font   f default fonts   r reset   q quit${RESET}`;
  let out = "\x1b[H";
  for (let y = 1; y <= height; y++) out += `\x1b[${y};1H\x1b[2K${lines[y] ? "  " + lines[y] : ""}`;
  return out;
}

function graphics(): boolean {
  return Boolean(process.env.KITTY_WINDOW_ID) || /kitty|ghostty/.test(process.env.TERM ?? "");
}

async function fontImage(
  group: string,
  values: Record<string, Value>,
): Promise<{ image: Buffer; width: number; height: number } | null> {
  const cols = process.stdout.columns || 80;
  const rows = process.stdout.rows || 24;
  const wide = cols - PANEL_X - 1;
  const high = Math.min(rows - 9, 16);
  if (wide < 24 || high < 5) return null;
  const [screenW, screenH] = await pixels(cols, rows);
  const width = Math.floor((screenW / cols) * wide);
  const height = Math.floor((screenH / rows) * high);
  const draw = group === "Clock" ? clockImage : lyricsImage;
  const image = await draw(values, width, height);
  return image ? { image, width, height } : null;
}

export async function settingsMenu(): Promise<void> {
  if (!process.stdin.isTTY) return;
  const before = conf();
  const screen = monitor();
  let values = conf();
  let selected = -1;
  let tick = 0;
  let flash: Flash = { dir: 0, until: 0 };
  const n = OPTIONS.length;
  let note = "";
  let typing: string | null = null;
  let drawn = "";
  let busy = false;
  let closed = false;
  const paintFont = async (): Promise<void> => {
    if (busy || closed || !graphics()) return;
    const group = OPTIONS[selected]?.group;
    const wanted = group === "Clock" || group === "Lyrics" ? group : "";
    const key = wanted
      ? JSON.stringify([wanted, values, process.stdout.columns, process.stdout.rows, new Date().getMinutes()])
      : "";
    if (key === drawn) return;
    busy = true;
    try {
      const result = wanted ? await fontImage(wanted, { ...values }) : null;
      if (closed) return;
      put(DELETE_IMAGES);
      if (result) {
        put(`\x1b[5;${PANEL_X}H`);
        show(result.image, result.width, result.height);
      }
      drawn = key;
    } finally {
      busy = false;
    }
  };
  const render = (): void => {
    const shown = typing === null ? note : `font file path: ${typing}\u258c`;
    put(frame(selected, values, tick, flash, screen, shown));
    void paintFont();
  };
  const change = (step: number): void => {
    const o = OPTIONS[selected];
    if (!o) return;
    const idx = o.choices.indexOf(values[o.key]);
    values[o.key] = o.choices[(idx + step + o.choices.length) % o.choices.length];
    flash = { dir: step, until: tick + 4 };
    save(values);
  };
  process.stdin.setRawMode(true);
  process.stdin.resume();
  put("\x1b[?1049h\x1b[?25l\x1b[2J");
  const timer = setInterval(() => {
    tick++;
    render();
  }, 70);
  const resize = (): void => {
    put("\x1b[2J");
    drawn = "";
    render();
  };
  process.stdout.on("resize", resize);
  await new Promise<void>((resolve) => {
    const onKey = (d: Buffer): void => {
      const s = d.toString();
      if (typing !== null) {
        if (s.startsWith("\x1b") || s === "\x03") typing = null;
        else {
          for (const ch of s) {
            if (ch === "\r" || ch === "\n") {
              note = addFont(typing);
              typing = null;
              break;
            }
            if (ch === "\x7f" || ch === "\b") typing = typing.slice(0, -1);
            else if (ch >= " ") typing += ch;
          }
        }
        render();
        return;
      }
      if (s === "q" || s === "\x03" || (s === "\x1b" && selected < 0)) {
        process.stdin.off("data", onKey);
        resolve();
        return;
      }
      if (s === "\x1b") selected = -1;
      else if (s === "\x1b[A" || s === "k") selected = selected <= 0 ? n - 1 : selected - 1;
      else if (s === "\x1b[B" || s === "j") selected = (selected + 1) % n;
      else if (s === "\x1b[D" || s === "h") change(-1);
      else if (s === "\x1b[C" || s === "l" || s === "\r" || s === " ") change(1);
      else if (s === "a") {
        typing = "";
        note = "";
      } else if (s === "f") {
        values.clock_font = DEFAULTS.clock_font;
        values.lyrics_font = DEFAULTS.lyrics_font;
        save(values);
        note = "fonts are back to default";
      } else if (s === "r") {
        values = { ...DEFAULTS };
        save(values);
      }
      render();
    };
    process.stdin.on("data", onKey);
    render();
  });
  clearInterval(timer);
  closed = true;
  if (graphics()) put(DELETE_IMAGES);
  process.stdout.off("resize", resize);
  process.stdin.setRawMode(false);
  process.stdin.pause();
  put("\x1b[?25h\x1b[?1049l");
  const after = conf();
  if (running() && TERMINAL_KEYS.some((k) => after[k] !== before[k])) await start();
}
