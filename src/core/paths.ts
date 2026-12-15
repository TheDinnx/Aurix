import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const home = homedir();

export const configDir = join(process.env.XDG_CONFIG_HOME ?? join(home, ".config"), "aurix");
export const cacheDir = join(process.env.XDG_CACHE_HOME ?? join(home, ".cache"), "aurix");
export const configFile = join(configDir, "config.json");

export const ensureDirs = (): void => {
  mkdirSync(configDir, { recursive: true });
  mkdirSync(cacheDir, { recursive: true });
};

export const expandPath = (path: string): string => {
  if (path === "~") return home;
  return path.startsWith("~/") ? join(home, path.slice(2)) : path;
};
