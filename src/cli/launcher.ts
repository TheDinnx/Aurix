import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { getBool, getNumber, getString } from "../core/config";
import { expandPath } from "../core/paths";

export const paneNames = ["cover", "clock", "lyrics", "cava", "fastfetch"] as const;
export type PaneName = (typeof paneNames)[number];

interface Monitor {
  name: string;
  width: number;
  height: number;
  scale: number;
  focused: boolean;
  reserved: [number, number, number, number];
}

const quote = (value: string): string => `'${value.replace(/'/g, "'\\''")}'`;

const readMonitor = (): Monitor | null => {
  const result = spawnSync("hyprctl", ["monitors", "-j"], { encoding: "utf8" });
  if (result.status !== 0) return null;
  try {
    const list = JSON.parse(result.stdout) as Monitor[];
    const wanted = getString("layout.monitor");
    return list.find((m) => m.name === wanted) ?? list.find((m) => m.focused) ?? list[0] ?? null;
  } catch {
    return null;
  }
};

const command = (name: PaneName): string[] => {
  const args = ["kitty", "--class", `aurix-${name}`, "--title", `aurix-${name}`];
  const config = expandPath(getString("layout.kittyConfig"));
  if (existsSync(config)) args.push("--config", config);
  args.push(process.execPath, process.argv[1] ?? "aurix", "pane", name);
  return args;
};

const rules = (name: PaneName, monitor: Monitor): string => {
  if (getString("layout.mode") !== "float") return "";
  const [left, top, right, bottom] = monitor.reserved;
  const usableWidth = monitor.width / monitor.scale - left - right;
  const usableHeight = monitor.height / monitor.scale - top - bottom;
  const pct = (key: string): number => getNumber(`${name}.${key}`) / 100;
  const list = [
    "float",
    "noinitialfocus",
    `size ${Math.round(usableWidth * pct("w"))} ${Math.round(usableHeight * pct("h"))}`,
    `move ${Math.round(left + usableWidth * pct("x"))} ${Math.round(top + usableHeight * pct("y"))}`,
  ];
  const workspace = getNumber("layout.workspace");
  if (workspace > 0) list.push(`workspace ${workspace} silent`);
  return `[${list.join(";")}] `;
};

export const isRunning = (): boolean => {
  const result = spawnSync("hyprctl", ["clients", "-j"], { encoding: "utf8" });
  if (result.status !== 0) {
    return spawnSync("pgrep", ["-f", "pane (cover|clock|lyrics|cava|fastfetch)$"]).status === 0;
  }
  try {
    return (JSON.parse(result.stdout) as { class: string }[]).some((c) => c.class.startsWith("aurix-"));
  } catch {
    return false;
  }
};

export const launch = (): void => {
  const monitor = readMonitor();
  for (const name of paneNames) {
    if (!getBool(`${name}.enabled`)) continue;
    const line = command(name).map(quote).join(" ");
    if (monitor) {
      spawnSync("hyprctl", ["dispatch", "exec", `${rules(name, monitor)}${line}`]);
    } else {
      spawn("sh", ["-c", line], { detached: true, stdio: "ignore" }).unref();
    }
  }
};

export const stop = (): void => {
  const hypr = spawnSync("hyprctl", ["version"]);
  if (hypr.status === 0) {
    for (const name of paneNames) spawnSync("hyprctl", ["dispatch", "closewindow", `class:^aurix-${name}$`]);
    return;
  }
  spawnSync("pkill", ["-f", "pane (cover|clock|lyrics|cava|fastfetch)$"]);
};

export const restart = (): void => {
  stop();
  spawnSync("sleep", ["0.4"]);
  launch();
};

export const toggle = (): void => {
  if (isRunning()) stop();
  else launch();
};
