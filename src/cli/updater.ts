import { spawn, spawnSync } from "node:child_process";
import { getString } from "../core/config";
import { isRunning, restart } from "./launcher";
import { project, version } from "../core/meta";

export interface UpdateInfo {
  current: string;
  latest: string | null;
  available: boolean;
}

const manifestUrl = `https://raw.githubusercontent.com/${project.owner}/${project.name}/main/package.json`;

export const compareVersions = (a: string, b: string): number => {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const delta = (x[i] ?? 0) - (y[i] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
};

export const checkUpdate = async (): Promise<UpdateInfo> => {
  try {
    const response = await fetch(manifestUrl, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return { current: version, latest: null, available: false };
    const data = (await response.json()) as { version?: string };
    const latest = data.version ?? null;
    return { current: version, latest, available: latest !== null && compareVersions(latest, version) > 0 };
  } catch {
    return { current: version, latest: null, available: false };
  }
};

const pickHelper = (): string | null => {
  const wanted = getString("update.helper");
  const candidates = wanted === "auto" ? ["yay", "paru"] : [wanted];
  return candidates.find((name) => spawnSync("which", [name], { stdio: "ignore" }).status === 0) ?? null;
};

export const runUpdate = async (checkOnly = false): Promise<number> => {
  const info = await checkUpdate();
  if (info.latest === null) {
    process.stderr.write("could not reach GitHub\n");
    return 1;
  }
  if (!info.available) {
    process.stdout.write(`${project.name} ${info.current} is up to date\n`);
    return 0;
  }
  process.stdout.write(`${project.name} ${info.current} -> ${info.latest}\n`);
  if (checkOnly) return 0;

  const helper = pickHelper();
  if (!helper) {
    process.stderr.write("install yay or paru to update\n");
    return 1;
  }

  const code = await new Promise<number>((resolve) => {
    const child = spawn(helper, ["-S", project.name], { stdio: "inherit" });
    child.on("error", () => resolve(1));
    child.on("exit", (status) => resolve(status ?? 1));
  });

  if (code === 0 && isRunning()) restart();
  return code;
};
