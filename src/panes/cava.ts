import * as fs from "node:fs";
import * as path from "node:path";
import { spawn } from "node:child_process";
import { CACHE, COLORS, conf } from "../core/config";
import { WIN } from "../core/platform";
import { put } from "../core/util";

export async function cavaPane(): Promise<void> {
  put("\x1b[?25l");
  if (WIN) {
    put("cava is not available on Windows\n");
    await new Promise<void>(() => undefined);
  }
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, "cava.conf");
  const hex = (c: number[]): string => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  const writeConf = (name: string): void => {
    const c = COLORS[name];
    const light = hex(c.map((v) => v + Math.floor(((255 - v) * 2) / 3)));
    const dark = hex(c.map((v) => Math.floor((v * 2) / 3)));
    fs.writeFileSync(
      file,
      `[general]\nbar_width = 3\nbar_spacing = 1\n[color]\ngradient = 1\ngradient_count = 2\ngradient_color_1 = '${light}'\ngradient_color_2 = '${dark}'\n`,
    );
  };
  let current = String(conf().cava_color);
  writeConf(current);
  const child = spawn("cava", ["-p", file], { stdio: "inherit" });
  const timer = setInterval(() => {
    const wanted = String(conf().cava_color);
    if (wanted !== current) {
      current = wanted;
      writeConf(current);
      child.kill("SIGUSR1");
    }
  }, 1000);
  await new Promise<void>((resolve) => {
    child.on("exit", () => resolve());
    child.on("error", () => {
      put("cava is not installed\n");
      resolve();
    });
  });
  clearInterval(timer);
}
