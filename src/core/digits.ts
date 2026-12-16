export interface Mask {
  w: number;
  h: number;
  alpha: Buffer;
}

const BLOCKS: Record<string, string> = {
  "0": "111101101101111",
  "1": "001001001001001",
  "2": "111001111100111",
  "3": "111001111001111",
  "4": "101101111001001",
  "5": "111100111001111",
  "6": "111100111101111",
  "7": "111001001001001",
  "8": "111101111101111",
  "9": "111101111001111",
  ":": "01010",
};

const DOTS: Record<string, string> = {
  "0": "01110100011000110001100011000101110",
  "1": "00100011000010000100001000010001110",
  "2": "01110100010000100010001000100011111",
  "3": "11110000010000101110000010000111110",
  "4": "00010001100101010010111110001000010",
  "5": "11111100001111000001000011000101110",
  "6": "00110010001000011110100011000101110",
  "7": "11111000010001000100010000100001000",
  "8": "01110100011000101110100011000101110",
  "9": "01110100011000101111000010001001100",
  A: "01110100011000111111100011000110001",
  P: "11110100011000111110100001000010000",
  M: "10001110111010110101100011000110001",
  "-": "00000000000000011111000000000000000",
  ":": "0010100",
  B: "11110100011000111110100011000111110",
  C: "01110100011000010000100001000101110",
  D: "11100100101000110001100011001011100",
  E: "11111100001000011110100001000011111",
  F: "11111100001000011110100001000010000",
  G: "01110100011000010111100011000101111",
  H: "10001100011000111111100011000110001",
  I: "01110001000010000100001000010001110",
  J: "00111000100001000010000101001001100",
  K: "10001100101010011000101001001010001",
  L: "10000100001000010000100001000011111",
  N: "10001100011100110101100111000110001",
  O: "01110100011000110001100011000101110",
  Q: "01110100011000110001101011001001101",
  R: "11110100011000111110101001001010001",
  S: "01111100001000001110000010000111110",
  T: "11111001000010000100001000010000100",
  U: "10001100011000110001100011000101110",
  V: "10001100011000110001100010101000100",
  W: "10001100011000110101101011010101010",
  X: "10001100010101000100010101000110001",
  Y: "10001100011000101010001000010000100",
  Z: "11111000010001000100010001000011111",
  "'": "00100001000100000000000000000000000",
  ",": "00000000000000000000001000010001000",
  ".": "00000000000000000000000000000000100",
  "!": "00100001000010000100001000000000100",
  "?": "01110100010000100010001000000000100",
  "\u266a": "00100001100010100100011001110011000",
};

const SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abfgcd",
};

export function dotted(ch: string): boolean {
  return ch in DOTS;
}

function blank(w: number, h: number): Mask {
  return { w, h, alpha: Buffer.alloc(w * h) };
}

function put(m: Mask, x: number, y: number, value: number): void {
  if (x >= 0 && y >= 0 && x < m.w && y < m.h && value > m.alpha[y * m.w + x]) m.alpha[y * m.w + x] = value;
}

export function blocksWidth(text: string): number {
  return [...text].reduce((s, ch, i) => {
    const gap = i === 0 ? 0 : ch === ":" || text[i - 1] === ":" ? 0.93 : 0.42;
    return s + gap + (ch === ":" ? 1 : 3);
  }, 0);
}

export function blocks(text: string, row: number): Mask {
  const col = Math.max(Math.round(row * 0.91), 1);
  const m = blank(Math.ceil(blocksWidth(text) * col) + 2, row * 5);
  let at = 0;
  [...text].forEach((ch, i) => {
    if (i) at += ch === ":" || text[i - 1] === ":" ? 0.93 : 0.42;
    const cols = ch === ":" ? 1 : 3;
    const bits = BLOCKS[ch] ?? "";
    const left = Math.round(at * col);
    for (let k = 0; k < bits.length; k++) {
      if (bits[k] !== "1") continue;
      for (let y = 0; y < row; y++) {
        for (let x = 0; x < col; x++)
          put(m, left + (k % cols) * col + x, Math.floor(k / cols) * row + y, 255);
      }
    }
    at += cols;
  });
  return m;
}

export function matrix(text: string, cell: number, round: boolean): Mask {
  const widths = [...text].map((ch) => (ch === ":" ? 1 : ch === " " ? 2 : 5));
  const total = widths.reduce((s, w) => s + w + 1, -1);
  const m = blank(Math.max(total * cell, 1), cell * 7);
  let at = 0;
  [...text].forEach((ch, i) => {
    const bits = DOTS[ch] ?? "";
    for (let k = 0; k < bits.length; k++) {
      if (bits[k] !== "1") continue;
      const left = (at + (k % widths[i])) * cell;
      const top = Math.floor(k / widths[i]) * cell;
      for (let y = 0; y < cell; y++) {
        for (let x = 0; x < cell; x++) {
          const far = Math.hypot(x + 0.5 - cell / 2, y + 0.5 - cell / 2);
          const cover = round ? Math.max(0, Math.min(1, cell * 0.44 - far + 0.5)) : 1;
          put(m, left + x, top + y, Math.round(cover * 255));
        }
      }
    }
    at += widths[i] + 1;
  });
  return m;
}

export function segments(text: string, tall: number): Mask {
  const wide = Math.round(tall * 0.54);
  const thick = Math.max(Math.round(tall * 0.12), 2);
  const gap = Math.round(tall * 0.16);
  const widths = [...text].map((ch) => (ch === ":" ? thick : wide));
  const m = blank(
    widths.reduce((s, w) => s + w + gap, -gap),
    tall,
  );
  const half = thick / 2;
  const mid = tall / 2;
  const lines: Record<string, [number, number, number, number]> = {
    a: [half, half, wide - half, half],
    b: [wide - half, half, wide - half, mid],
    c: [wide - half, mid, wide - half, tall - half],
    d: [half, tall - half, wide - half, tall - half],
    e: [half, mid, half, tall - half],
    f: [half, half, half, mid],
    g: [half, mid, wide - half, mid],
  };
  let at = 0;
  [...text].forEach((ch, i) => {
    if (ch === ":") {
      for (const top of [tall * 0.27, tall * 0.61]) {
        for (let y = 0; y < thick; y++) {
          for (let x = 0; x < thick; x++) put(m, at + x, Math.round(top) + y, 255);
        }
      }
    }
    for (const name of SEGMENTS[ch] ?? "") {
      const [ax, ay, bx, by] = lines[name];
      const flat = ay === by;
      const length = flat ? bx - ax : by - ay;
      for (let y = 0; y < tall; y++) {
        for (let x = 0; x < wide; x++) {
          const along = flat ? x + 0.5 - (ax + bx) / 2 : y + 0.5 - (ay + by) / 2;
          const across = flat ? y + 0.5 - ay : x + 0.5 - ax;
          const reach = Math.abs(across) + Math.max(0, Math.abs(along) - length / 2 + half);
          const cover = Math.max(0, Math.min(1, half - reach + 0.5 - thick * 0.08));
          if (cover > 0) put(m, at + x, y, Math.round(cover * 255));
        }
      }
    }
    at += widths[i] + gap;
  });
  return m;
}
