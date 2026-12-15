import { altOff, altOn, clearAll, clearImages, hideCursor, showCursor, wrapOff, wrapOn } from "../core/ansi";
import { getString } from "../core/config";
import { handleControl } from "./controls";

interface PaneOptions {
  onResize: () => void;
  onKey?: (key: string) => boolean;
  onStop?: () => void;
}

export const startPane = (options: PaneOptions): void => {
  const out = process.stdout;
  out.write(altOn + hideCursor + wrapOff + clearAll);

  const stop = (): void => {
    options.onStop?.();
    out.write(clearImages + wrapOn + showCursor + altOff);
    process.exit(0);
  };

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  process.on("SIGHUP", stop);
  out.on("resize", options.onResize);

  const input = process.stdin;
  if (!input.isTTY) return;
  input.setRawMode(true);
  input.setEncoding("utf8");
  input.resume();
  input.on("data", (chunk: string) => {
    if (chunk === "\u0003") return stop();
    if (getString("layout.input") !== "interactive") return;
    if (chunk === "q") return stop();
    if (options.onKey?.(chunk)) return;
    handleControl(chunk);
  });
};
