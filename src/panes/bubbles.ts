import { COLORS, conf, save } from "../core/config";
import { controls } from "../core/controls";
import { put, sleep } from "../core/util";

function change(step: number): void {
  const values = conf();
  values.bubbles_count = Math.max(2, Math.min(14, Number(values.bubbles_count) + step));
  save(values);
}

export async function bubblesPane(): Promise<void> {
  put("\x1b[?25l\x1b[2J");
  controls({
    "+": () => change(1),
    "-": () => change(-1),
  });
  const balls: number[][] = [];
  const sign = (): number => (Math.random() < 0.5 ? -1 : 1);
  const uni = (a: number, b: number): number => a + Math.random() * (b - a);
  const chars = " \u2580\u2584\u2588";
  for (;;) {
    const o = conf();
    const count = Number(o.bubbles_count);
    const speed = Number(o.bubbles_speed);
    while (balls.length < count) {
      balls.push([
        Math.random(),
        Math.random(),
        sign() * uni(0.003, 0.01),
        sign() * uni(0.003, 0.01),
        uni(0.09, 0.17),
      ]);
    }
    balls.length = Math.min(balls.length, count);
    const cols = process.stdout.columns || 80;
    const rows = process.stdout.rows || 24;
    const w = cols;
    const h = rows * 2;
    const pts = balls.map((b) => {
      for (const i of [0, 1]) {
        b[i] += b[i + 2] * speed;
        if (b[i] < 0 || b[i] > 1) {
          b[i + 2] *= -1;
          b[i] = Math.min(Math.max(b[i], 0), 1);
        }
      }
      return [b[0] * w, b[1] * h, (b[4] * Math.min(w, h)) ** 2];
    });
    const on = (x: number, y: number): number => {
      let s = 0;
      for (const [a, c, r] of pts) s += r / ((x - a) ** 2 + (y - c) ** 2 + 1);
      return s > 1.2 ? 1 : 0;
    };
    const lines: string[] = [];
    for (let y = 0; y < rows; y++) {
      let line = "";
      for (let x = 0; x < cols; x++) line += chars[on(x, 2 * y) + 2 * on(x, 2 * y + 1)];
      lines.push(line);
    }
    const c = COLORS[String(o.bubbles_color)].map((v) => Math.trunc(v * 0.8));
    put(`\x1b[H\x1b[38;2;${c[0]};${c[1]};${c[2]}m${lines.join("\n")}\x1b[0m`);
    await sleep(60);
  }
}
