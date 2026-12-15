import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { center, clearAll, clearImages, fg, reset, size } from "../core/ansi";
import { getBool, getString, watch } from "../core/config";
import { startPane } from "./host";
import { cacheDir } from "../core/paths";
import { readPlayer } from "./player";

const resolveArt = async (url: string): Promise<string | null> => {
  if (!url) return null;
  if (url.startsWith("file://")) {
    const path = decodeURIComponent(new URL(url).pathname);
    return existsSync(path) ? path : null;
  }
  if (!/^https?:/.test(url)) return null;
  const path = join(cacheDir, "covers", createHash("sha1").update(url).digest("hex"));
  if (existsSync(path)) return path;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
    return path;
  } catch {
    return null;
  }
};

export const runCover = (): void => {
  let current: string | null = null;
  let artUrl = "";
  let busy = false;
  let last = "";

  const draw = (force = false): void => {
    const { cols, rows } = size();
    const signature = `${current}|${cols}x${rows}|${getBool("cover.scaleUp")}|${getString("cover.placeholder")}`;
    if (!force && signature === last) return;
    last = signature;
    process.stdout.write(clearImages + clearAll);
    if (!current) {
      const top = Math.max(0, Math.floor(rows / 2));
      process.stdout.write(
        `\u001b[${top + 1};1H${fg(getString("theme.dim"))}${center(getString("cover.placeholder"), cols)}${reset}`,
      );
      return;
    }
    spawnSync(
      "kitten",
      [
        "icat",
        "--clear",
        "--silent",
        "--stdin=no",
        "--transfer-mode=memory",
        ...(getBool("cover.scaleUp") ? ["--scale-up"] : []),
        `--place=${cols}x${rows}@0x0`,
        current,
      ],
      { stdio: ["ignore", "inherit", "inherit"] },
    );
  };

  const poll = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    const state = await readPlayer();
    const url = state?.artUrl ?? "";
    if (url !== artUrl) {
      artUrl = url;
      current = await resolveArt(url);
      draw();
    }
    busy = false;
  };

  startPane({ onResize: () => draw(true) });
  watch(() => draw());
  setInterval(() => void poll(), 1000);
  void poll();
  draw(true);
};
