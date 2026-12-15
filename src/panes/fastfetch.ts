import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clearAll, clearImages, sgr, width } from "../core/ansi";
import { getNumber, getString, watch } from "../core/config";
import { startPane } from "./host";
import { cacheDir, ensureDirs, expandPath } from "../core/paths";

export const fastfetchFile = join(cacheDir, "fastfetch.json");

const colorOf = (hex: string, strong = false): string => `${strong ? "1;" : ""}${sgr(hex)}`;

export const buildFastfetch = (): string => {
  const accent = getString("theme.accent");
  const dim = getString("theme.dim");
  const title = getString("fastfetch.title");
  const subtitle = getString("fastfetch.subtitle");
  const footer = getString("fastfetch.footer");
  const mode = getString("fastfetch.logoMode");
  const image = expandPath(getString("fastfetch.image"));
  const position = getString("fastfetch.logoPosition");
  const padding = { top: 1, left: 1, right: 2 };

  const modules: unknown[] = [];
  if (title) modules.push({ type: "custom", format: title, outputColor: colorOf(accent, true) });
  if (subtitle) modules.push({ type: "custom", format: subtitle, outputColor: colorOf(dim) });
  if (title || subtitle) {
    modules.push({
      type: "custom",
      format: "─".repeat(Math.max(width(title), width(subtitle), 16)),
      outputColor: colorOf(dim),
    });
  }

  for (const name of getString("fastfetch.modules").split(",")) {
    const trimmed = name.trim();
    if (trimmed) modules.push(trimmed);
  }

  for (const part of getString("fastfetch.customLines").split(";")) {
    const at = part.indexOf(":");
    if (at > 0)
      modules.push({ type: "custom", key: part.slice(0, at).trim(), format: part.slice(at + 1).trim() });
  }

  if (footer) modules.push({ type: "custom", format: footer, outputColor: colorOf(dim) });

  let logo: unknown = { position, padding };
  if (mode === "none") {
    logo = "none";
  } else if (mode === "image" && image && existsSync(image)) {
    logo = {
      type: "kitty-direct",
      source: image,
      width: getNumber("fastfetch.imageWidth"),
      height: getNumber("fastfetch.imageHeight"),
      position,
      padding,
    };
  }

  return JSON.stringify(
    {
      $schema: "https://github.com/fastfetch-cli/fastfetch/raw/dev/doc/json_schema.json",
      logo,
      display: {
        separator: getString("fastfetch.separator"),
        color: { keys: colorOf(accent), title: colorOf(accent, true), separator: colorOf(dim) },
      },
      modules,
    },
    null,
    2,
  );
};

const render = (): string => {
  ensureDirs();
  const config = buildFastfetch();
  writeFileSync(fastfetchFile, config);
  return config;
};

export const previewFastfetch = (): void => {
  render();
  const result = spawnSync("fastfetch", ["--config", fastfetchFile], { stdio: "inherit" });
  if (result.error) process.stderr.write("fastfetch is not installed\n");
};

export const runFastfetch = (): void => {
  let applied = "";
  let timer: NodeJS.Timeout | undefined;
  let debounce: NodeJS.Timeout | undefined;

  const draw = (): void => {
    applied = render();
    process.stdout.write(clearImages + clearAll);
    spawnSync("fastfetch", ["--config", fastfetchFile], { stdio: ["ignore", "inherit", "inherit"] });
  };

  const arm = (): void => {
    if (timer) clearInterval(timer);
    const seconds = getNumber("fastfetch.refresh");
    timer = seconds > 0 ? setInterval(draw, seconds * 1000) : undefined;
  };

  startPane({
    onResize: () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(draw, 150);
    },
    onKey: (key) => {
      if (key !== "r") return false;
      draw();
      return true;
    },
  });
  watch(() => {
    arm();
    if (buildFastfetch() !== applied) draw();
  });
  arm();
  draw();
};
