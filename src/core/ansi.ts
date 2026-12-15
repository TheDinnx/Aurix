export const ESC = "\u001b[";
export const reset = `${ESC}0m`;
export const bold = `${ESC}1m`;
export const hideCursor = `${ESC}?25l`;
export const showCursor = `${ESC}?25h`;
export const altOn = `${ESC}?1049h`;
export const altOff = `${ESC}?1049l`;
export const wrapOff = `${ESC}?7l`;
export const wrapOn = `${ESC}?7h`;
export const clearAll = `${ESC}2J${ESC}H`;
export const clearImages = "\u001b_Ga=d,d=A\u001b\\";

const eol = `${ESC}K`;
const eos = `${ESC}J`;

type Rgb = [number, number, number];

export const parseHex = (hex: string): Rgb => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const isHex = (value: string): boolean => /^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(value);

export const normalizeHex = (value: string): string => {
  const h = value.replace("#", "").toLowerCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join("") : h}`;
};

export const sgr = (hex: string): string => {
  const [r, g, b] = parseHex(hex);
  return `38;2;${r};${g};${b}`;
};

export const fg = (hex: string): string => `${ESC}${sgr(hex)}m`;

export const mix = (a: string, b: string, t: number): string => {
  const x = parseHex(a);
  const y = parseHex(b);
  const k = Math.min(1, Math.max(0, t));
  const parts = x.map((v, i) => Math.round(v + ((y[i] ?? 0) - v) * k));
  return `#${parts.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

export const size = (): { cols: number; rows: number } => ({
  cols: process.stdout.columns || 80,
  rows: process.stdout.rows || 24,
});

export const width = (text: string): number => [...text].length;

export const center = (text: string, cols: number): string =>
  `${" ".repeat(Math.max(0, Math.floor((cols - width(text)) / 2)))}${text}`;

export const fit = (text: string, max: number): string => {
  const chars = [...text];
  return chars.length <= max ? text : `${chars.slice(0, Math.max(0, max - 1)).join("")}…`;
};

export const frame = (lines: string[], rows: number): string => {
  const shown = lines.slice(0, rows);
  const body = shown.map((line, i) => `${ESC}${i + 1};1H${line}${eol}`).join("");
  const tail = shown.length < rows ? `${ESC}${shown.length + 1};1H${eos}` : "";
  return body + tail;
};

export const makePainter = (): { paint: (lines: string[], rows: number) => void; reset: () => void } => {
  let last = "";
  return {
    paint: (lines, rows) => {
      const out = frame(lines, rows);
      if (out === last) return;
      last = out;
      process.stdout.write(out);
    },
    reset: () => {
      last = "";
      process.stdout.write(clearAll);
    },
  };
};
