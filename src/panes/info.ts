import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { CACHE } from "../core/config";
import { controls } from "../core/controls";
import { WIN } from "../core/platform";
import { put, sleep } from "../core/util";

function fastfetchConfig(): object {
  const key = (label: string): string => `{#keys}{icon}  {#separator}${label}`;
  const mod = (type: string, label: string, format: string, extra: object = {}): object => ({
    type,
    key: key(label),
    format,
    ...extra,
  });
  return {
    logo: { type: "none" },
    display: {
      separator: "  ",
      brightColor: false,
      key: { width: 12 },
      size: { ndigits: 1 },
      color: { keys: "38;2;199;193;238", title: "38;2;229;185;225", separator: "38;2;173;169;181" },
    },
    modules: [
      {
        type: "title",
        key: " ",
        format: "{#1}{#keys}{user-name}{#0}{#separator} on {#1}{#title}{host-name}",
      },
      "break",
      mod("os", "os", "{name}"),
      mod("kernel", "kernel", "{release}"),
      mod("wm", "wm", "{pretty-name}"),
      mod("de", "de", "{pretty-name}"),
      {
        type: "custom",
        key: "{#keys}\uf489  {#separator}shell",
        format: path.basename(process.env.SHELL ?? (WIN ? "powershell" : "sh")),
      },
      mod("terminal", "term", "{pretty-name}"),
      mod("packages", "pkgs", "{all}"),
      mod("uptime", "uptime", "{?days}{days}d {?}{hours}h {minutes}m"),
      "break",
      mod("host", "host", "{name}"),
      mod("cpu", "cpu", "{name}"),
      mod("gpu", "gpu", "{name}"),
      mod("memory", "memory", "{used} / {total}"),
      mod("swap", "swap", "{used} / {total}"),
      mod("disk", "disk", "{size-used} / {size-total}", { folders: WIN ? "C:\\" : "/home" }),
      mod("display", "display", "{width}x{height} @ {refresh-rate} Hz"),
      mod("battery", "battery", "{capacity} {status}"),
      mod("localip", "ip", "{ipv4}"),
      mod("media", "playing", "{artist} - {title}"),
      "break",
      { type: "colors", symbol: "circle" },
    ],
  };
}

export async function infoPane(): Promise<void> {
  await sleep(1000);
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, "fastfetch.jsonc");
  fs.writeFileSync(file, JSON.stringify(fastfetchConfig(), null, 2));
  const render = (): void => {
    put("\x1b[2J\x1b[H");
    spawnSync("fastfetch", ["-c", file, "--logo-type", "none"], { stdio: "inherit" });
    put("\x1b[?25l");
  };
  render();
  controls({ r: render });
  setInterval(() => undefined, 3600000);
  await new Promise<void>(() => undefined);
}
