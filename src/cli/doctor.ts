import { conf } from "../core/config";
import { autoFont, compositor, hourCycle, monitor } from "../core/system";
import { WIN } from "../core/platform";
import { has } from "../core/util";
import { wantsFloat } from "./launcher";
import { backend, kittyBinary, windowsBuild } from "./windows";

export function doctor(): void {
  const o = conf();
  const kind = compositor();
  const screen = monitor();
  const found = (tool: string): boolean => {
    if (tool === "kitty") return WIN ? kittyBinary() !== null : has(tool);
    return has(tool);
  };
  const mark = (tool: string): string => `${tool} ${found(tool) ? "ok" : "missing"}`;
  console.log(`compositor  ${kind}`);
  console.log(`monitor     ${screen.width}x${screen.height} @ ${screen.scale}x`);
  console.log(`font size   ${o.font_size === "auto" ? `auto -> ${autoFont(screen)}` : o.font_size}`);
  console.log(`window      ${wantsFloat(o, kind) ? "floating" : "tiled"}, ${o.window_size}%`);
  console.log(`clock       ${o.clock_format === "auto" ? `auto -> ${hourCycle()}` : o.clock_format}`);
  const required = WIN ? ["kitty", "fastfetch", "powershell"] : ["kitty", "playerctl", "cava", "fastfetch"];
  const optional = WIN ? ["ffmpeg", "magick"] : ["ffmpeg", "magick", "pango-view"];
  if (WIN) {
    const build = windowsBuild();
    console.log(
      `windows     build ${build}${build < 22000 ? ", Windows 10, win-kitty has no official support there" : ""}`,
    );
    console.log(`terminal    ${backend(o)?.exe ?? "kitty missing"}`);
  }
  console.log(`required    ${required.map(mark).join(", ")}`);
  console.log(`optional    ${optional.map(mark).join(", ")}`);
}
