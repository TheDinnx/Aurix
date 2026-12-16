import { WIN } from "./platform";
import { conf, save } from "./config";
import { smtcControl } from "./smtc";
import { run } from "./util";

export type Handlers = Record<string, () => void>;

function media(action: "play-pause" | "next" | "previous", args: string[]): void {
  if (WIN) smtcControl(action);
  else void run("playerctl", args);
}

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
      media("play-pause", ["play-pause"]);
      break;
    case "n":
      media("next", ["next"]);
      break;
    case "p":
      media("previous", ["previous"]);
      break;
    case "\x1b[C":
      if (!WIN) void run("playerctl", ["position", "5+"]);
      break;
    case "\x1b[D":
      if (!WIN) void run("playerctl", ["position", "5-"]);
      break;
    case "\x1b[A":
      if (!WIN) void run("playerctl", ["volume", "0.05+"]);
      break;
    case "\x1b[B":
      if (!WIN) void run("playerctl", ["volume", "0.05-"]);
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
