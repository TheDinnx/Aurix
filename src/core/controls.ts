import { conf, save } from "./config";
import { run } from "./util";

export type Handlers = Record<string, () => void>;

function shiftOffset(step: number): void {
  const values = conf();
  values.lyrics_offset = Math.max(-3, Math.min(3, Number(values.lyrics_offset) + step));
  save(values);
}

function act(key: string, handlers: Handlers): void {
  if (handlers[key]) {
    handlers[key]();
    return;
  }
  switch (key) {
    case " ":
      void run("playerctl", ["play-pause"]);
      break;
    case "n":
      void run("playerctl", ["next"]);
      break;
    case "p":
      void run("playerctl", ["previous"]);
      break;
    case "\x1b[C":
      void run("playerctl", ["position", "5+"]);
      break;
    case "\x1b[D":
      void run("playerctl", ["position", "5-"]);
      break;
    case "\x1b[A":
      void run("playerctl", ["volume", "0.05+"]);
      break;
    case "\x1b[B":
      void run("playerctl", ["volume", "0.05-"]);
      break;
    case "[":
      shiftOffset(-0.25);
      break;
    case "]":
      shiftOffset(0.25);
      break;
    case "q":
      process.exit(0);
  }
}

export function controls(handlers: Handlers = {}): void {
  if (!process.stdin.isTTY) return;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.on("data", (d: Buffer) => {
    const key = d.toString();
    if (key === "\x03" || key === "\x04") process.exit(0);
    if (conf().pane_input === "interactive") act(key, handlers);
  });
}
