import * as fs from "node:fs";
import { CLASS, Value } from "./config";
import { WIN } from "./platform";
import { capture, json } from "./util";

export type Compositor = "hyprland" | "niri" | "sway" | "gnome" | "kde" | "windows" | "other";

export interface Monitor {
  width: number;
  height: number;
  scale: number;
}

const TERMINALS = new Set([
  "foot",
  "footclient",
  "kitty",
  "alacritty",
  "wezterm-gui",
  "wezterm",
  "ghostty",
  "konsole",
  "xterm",
  "urxvt",
  "st",
  "terminator",
  "tilix",
  "gnome-terminal-",
  "xfce4-terminal",
  "lxterminal",
  "kgx",
  "ptyxis",
  "rio",
  "cosmic-term",
  "contour",
  "sakura",
]);

const MULTIPLEXERS = new Set(["tmux: server", "tmux", "screen", "SCREEN", "zellij", "dtach", "abduco"]);

export function compositor(): Compositor {
  if (WIN) return "windows";
  const env = process.env;
  if (env.HYPRLAND_INSTANCE_SIGNATURE) return "hyprland";
  if (env.NIRI_SOCKET) return "niri";
  if (env.SWAYSOCK) return "sway";
  const desktop = `${env.XDG_CURRENT_DESKTOP ?? ""}:${env.XDG_SESSION_DESKTOP ?? ""}`.toLowerCase();
  if (desktop.includes("hyprland")) return "hyprland";
  if (desktop.includes("niri")) return "niri";
  if (desktop.includes("sway")) return "sway";
  if (desktop.includes("gnome")) return "gnome";
  if (desktop.includes("kde") || desktop.includes("plasma")) return "kde";
  return "other";
}

export function monitor(): Monitor {
  const fallback: Monitor = { width: 1920, height: 1080, scale: 1 };
  const kind = compositor();
  if (kind === "windows") {
    const script =
      'Add-Type -AssemblyName System.Windows.Forms; $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; Write-Output "$($b.Width) $($b.Height)"';
    const [w, h] = capture("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], 15000)
      .trim()
      .split(/\s+/)
      .map(Number);
    return w > 0 && h > 0 ? { width: w, height: h, scale: 1 } : fallback;
  }
  if (kind === "hyprland") {
    const list = json("hyprctl", ["monitors", "-j"]);
    if (!Array.isArray(list) || !list.length) return fallback;
    const m = list.find((x) => x.focused) ?? list[0];
    const scale = Number(m.scale) || 1;
    const turned = Number(m.transform) % 2 === 1;
    const w = turned ? Number(m.height) : Number(m.width);
    const h = turned ? Number(m.width) : Number(m.height);
    if (!w || !h) return fallback;
    return { width: Math.round(w / scale), height: Math.round(h / scale), scale };
  }
  if (kind === "niri") {
    const o = json("niri", ["msg", "--json", "focused-output"]);
    const logical = o?.logical;
    if (logical?.width && logical?.height) {
      return {
        width: Number(logical.width),
        height: Number(logical.height),
        scale: Number(logical.scale) || 1,
      };
    }
    return fallback;
  }
  if (kind === "sway") {
    const list = json("swaymsg", ["-t", "get_outputs", "-r"]);
    if (!Array.isArray(list) || !list.length) return fallback;
    const m = list.find((x) => x.focused) ?? list.find((x) => x.active) ?? list[0];
    if (!m?.rect?.width || !m?.rect?.height) return fallback;
    return { width: Number(m.rect.width), height: Number(m.rect.height), scale: Number(m.scale) || 1 };
  }
  return fallback;
}

export function autoFont(m: Monitor): number {
  return Math.min(16, Math.max(8, Math.round(m.height / 120)));
}

export function fontSize(o: Record<string, Value>, m: Monitor): number {
  return o.font_size === "auto" ? autoFont(m) : Number(o.font_size);
}

let cycle: "12h" | "24h" | null = null;

export function hourCycle(): "12h" | "24h" {
  if (cycle) return cycle;
  const match = /t_fmt="([^"]*)"/.exec(capture("locale", ["-k", "t_fmt"]));
  let twelve: boolean;
  if (match && match[1]) {
    twelve = /%[-_0^#]?[IlrpP]/.test(match[1]);
  } else {
    twelve = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 === true;
  }
  cycle = twelve ? "12h" : "24h";
  return cycle;
}

function stat(pid: number): { comm: string; ppid: number } | null {
  try {
    const raw = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const close = raw.lastIndexOf(")");
    return { comm: raw.slice(raw.indexOf("(") + 1, close), ppid: Number(raw.slice(close + 2).split(" ")[1]) };
  } catch {
    return null;
  }
}

function cmdline(pid: number): string[] {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0");
  } catch {
    return [];
  }
}

export function hostShell(): number | null {
  if (WIN) return null;
  if (!process.stdin.isTTY && !process.stdout.isTTY) return null;
  let child = process.pid;
  let pid = process.ppid;
  for (let depth = 0; depth < 16 && pid > 1; depth++) {
    const info = stat(pid);
    if (!info) return null;
    if (MULTIPLEXERS.has(info.comm)) return null;
    if (TERMINALS.has(info.comm)) {
      if (cmdline(pid).includes(CLASS)) return null;
      return child === process.pid ? null : child;
    }
    child = pid;
    pid = info.ppid;
  }
  return null;
}

export function closeHost(): void {
  const pid = hostShell();
  if (!pid) return;
  try {
    process.kill(pid, "SIGHUP");
  } catch {
    return;
  }
}
