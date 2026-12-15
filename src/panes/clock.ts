import { center, fg, fit, makePainter, mix, reset, size, width } from "../core/ansi";
import { getBool, getString, setValue, watch } from "../core/config";
import { startPane } from "./host";

type Glyphs = Record<string, string[]>;

interface Font {
  glyphs: Glyphs;
  gap: number;
}

const rounded: Glyphs = {
  "0": ["┌─┐", "│ │", "└─┘"],
  "1": ["╶┐ ", " │ ", "╶┴╴"],
  "2": ["╶─┐", "┌─┘", "└─╴"],
  "3": ["╶─┐", " ─┤", "╶─┘"],
  "4": ["╷ ╷", "└─┤", "  ╵"],
  "5": ["┌─╴", "└─┐", "╶─┘"],
  "6": ["┌─╴", "├─┐", "└─┘"],
  "7": ["╶─┐", "  │", "  ╵"],
  "8": ["┌─┐", "├─┤", "└─┘"],
  "9": ["┌─┐", "└─┤", "╶─┘"],
  ":": ["·", " ", "·"],
};

const heavyMap: Record<string, string> = {
  "┌": "┏",
  "─": "━",
  "┐": "┓",
  "│": "┃",
  "└": "┗",
  "┘": "┛",
  "├": "┣",
  "┤": "┫",
  "┴": "┻",
  "╶": "╺",
  "╴": "╸",
  "╷": "╻",
  "╵": "╹",
  "·": "•",
};

const heavy: Glyphs = Object.fromEntries(
  Object.entries(rounded).map(([key, rows]) => [
    key,
    rows.map((row) => [...row].map((c) => heavyMap[c] ?? c).join("")),
  ]),
);

const bitmap: Glyphs = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "010"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "001", "001", "001"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  ":": ["0", "1", "0", "1", "0"],
};

const pixel: Glyphs = Object.fromEntries(
  Object.entries(bitmap).map(([key, rows]) => [
    key,
    rows.map((row) => [...row].map((b) => (b === "1" ? "██" : "  ")).join("")),
  ]),
);

const withBlank = (glyphs: Glyphs): Glyphs => {
  const colon = glyphs[":"] ?? [];
  return { ...glyphs, " ": colon.map((row) => " ".repeat([...row].length)) };
};

const pixelFont: Font = { glyphs: withBlank(pixel), gap: 2 };

const roundedFont: Font = { glyphs: withBlank(rounded), gap: 1 };

const fonts: Record<string, Font> = {
  pixel: pixelFont,
  rounded: roundedFont,
  bold: { glyphs: withBlank(heavy), gap: 1 },
};

const compose = (text: string, font: Font): string[] => {
  const height = font.glyphs["0"]?.length ?? 0;
  return Array.from({ length: height }, (_, r) =>
    [...text].map((ch) => font.glyphs[ch]?.[r] ?? "").join(" ".repeat(font.gap)),
  );
};

const pad2 = (n: number): string => String(n).padStart(2, "0");

const timeParts = (now: Date): { text: string; suffix: string } => {
  const twelve = getBool("clock.hour12");
  const raw = now.getHours();
  const hours = twelve ? raw % 12 || 12 : raw;
  const colon = !getBool("clock.blink") || now.getSeconds() % 2 === 0 ? ":" : " ";
  const base = `${twelve ? String(hours) : pad2(hours)}${colon}${pad2(now.getMinutes())}`;
  return {
    text: getBool("clock.seconds") ? `${base}${colon}${pad2(now.getSeconds())}` : base,
    suffix: twelve ? (raw >= 12 ? "PM" : "AM") : "",
  };
};

const dateText = (now: Date): string => {
  const style = getString("clock.dateStyle");
  if (style === "iso") return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const options: Intl.DateTimeFormatOptions =
    style === "short"
      ? { weekday: "short", day: "numeric", month: "short" }
      : { weekday: "long", day: "numeric", month: "long", year: "numeric" };
  try {
    return new Intl.DateTimeFormat(getString("clock.locale") || "en-US", options).format(now);
  } catch {
    return now.toDateString();
  }
};

export const runClock = (): void => {
  const painter = makePainter();

  const draw = (): void => {
    const { cols, rows } = size();
    const now = new Date();
    const { text, suffix } = timeParts(now);
    const font = fonts[getString("clock.font")] ?? pixelFont;
    const accent = getString("clock.color");
    const accent2 = getString("clock.color2");
    const dateColor = getString("clock.dateColor");
    const gradient = getBool("clock.gradient");

    let art = compose(text, font);
    let artWidth = Math.max(...art.map((row) => width(row)));
    if (artWidth > cols) {
      art = [text];
      artWidth = width(text);
    }

    const margin = " ".repeat(Math.max(0, Math.floor((cols - artWidth) / 2)));
    const lines = art.map((row) => {
      const painted = [...row]
        .map((ch, i) => {
          if (ch === " ") return ch;
          const t = artWidth > 1 ? i / (artWidth - 1) : 0;
          return `${fg(gradient ? mix(accent, accent2, t) : accent)}${ch}`;
        })
        .join("");
      return `${margin}${painted}${reset}`;
    });

    const info = [suffix, getBool("clock.date") ? dateText(now) : ""].filter(Boolean).join("  ·  ");
    if (info) lines.push("", `${fg(dateColor)}${center(fit(info, cols), cols)}${reset}`);

    const top = Math.max(0, Math.floor((rows - lines.length) / 2));
    painter.paint([...Array.from({ length: top }, () => ""), ...lines], rows);
  };

  const fontNames = Object.keys(fonts);

  startPane({
    onResize: () => {
      painter.reset();
      draw();
    },
    onKey: (key) => {
      if (key !== "f") return false;
      const at = fontNames.indexOf(getString("clock.font"));
      setValue("clock.font", fontNames[(at + 1) % fontNames.length] ?? "pixel");
      draw();
      return true;
    },
  });
  watch(draw);
  setInterval(draw, 250);
  draw();
};
