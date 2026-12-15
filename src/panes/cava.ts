import { spawn, type ChildProcess } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { clearAll, hideCursor } from "../core/ansi";
import { getBool, getNumber, getString, watch } from "../core/config";
import { cacheDir, ensureDirs } from "../core/paths";

const buildConfig = (): string => {
  const colors = getBool("cava.gradient")
    ? `gradient = 1\ngradient_count = 2\ngradient_color_1 = '${getString("theme.accent")}'\ngradient_color_2 = '${getString("theme.accent2")}'`
    : `gradient = 0\nforeground = '${getString("theme.accent")}'`;
  return [
    "[general]",
    `framerate = ${getNumber("cava.framerate")}`,
    `bars = ${getNumber("cava.bars")}`,
    `bar_width = ${getNumber("cava.barWidth")}`,
    `bar_spacing = ${getNumber("cava.barSpacing")}`,
    "",
    "[output]",
    "method = noncurses",
    "",
    "[color]",
    colors,
    "",
    "[smoothing]",
    `noise_reduction = ${getNumber("cava.smoothing")}`,
    "",
  ].join("\n");
};

export const runCava = (): void => {
  ensureDirs();
  const file = join(cacheDir, "cava.conf");
  let child: ChildProcess;
  let applied = "";
  let restarting = false;

  const start = (): void => {
    applied = buildConfig();
    writeFileSync(file, applied);
    process.stdout.write(clearAll + hideCursor);
    child = spawn("cava", ["-p", file], { stdio: "inherit" });
    child.on("error", () => {
      process.stderr.write("cava is not installed\n");
      process.exit(1);
    });
    child.on("exit", (code) => {
      if (restarting) {
        restarting = false;
        start();
        return;
      }
      process.exit(code ?? 0);
    });
  };

  const shutdown = (): void => {
    child.kill("SIGTERM");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.on("SIGHUP", shutdown);

  watch(() => {
    if (buildConfig() === applied) return;
    restarting = true;
    child.kill("SIGTERM");
  });

  start();
};
