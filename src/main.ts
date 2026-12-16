import { conf, save } from "./core/config";
import { owner, repo, version } from "./core/meta";
import { closeHost } from "./core/system";
import { sleep } from "./core/util";
import { doctor } from "./cli/doctor";
import { HELP } from "./cli/help";
import { running, start, stop } from "./cli/launcher";
import { settingsMenu } from "./cli/settings";
import { update } from "./cli/update";
import { bubblesPane } from "./panes/bubbles";
import { cavaPane } from "./panes/cava";
import { clockPane } from "./panes/clock";
import { infoPane } from "./panes/info";
import { lyricsPane } from "./panes/lyrics";

function offset(arg: string | undefined): void {
  const values = conf();
  const wanted = Number(arg);
  values.lyrics_offset = Math.max(
    -3,
    Math.min(3, Math.round((Number.isFinite(wanted) ? wanted : 0) * 4) / 4),
  );
  save(values);
}

async function launch(keep: boolean): Promise<void> {
  await start();
  if (keep || conf().close_terminal !== "on") return;
  await sleep(400);
  closeHost();
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const keep = args.includes("--keep");
  const [cmd = "toggle", ...rest] = args.filter((a) => a !== "--keep");
  switch (cmd) {
    case "toggle":
      if (running()) stop();
      else await launch(keep);
      break;
    case "start":
    case "restart":
      await launch(keep);
      break;
    case "stop":
      stop();
      break;
    case "settings":
      await settingsMenu();
      break;
    case "offset":
      offset(rest[0]);
      break;
    case "doctor":
      doctor();
      break;
    case "update":
      await update(rest[0] === "--check");
      break;
    case "pane": {
      const panes: Record<string, () => Promise<void>> = {
        info: infoPane,
        fastfetch: infoPane,
        lyrics: lyricsPane,
        clock: clockPane,
        bubbles: bubblesPane,
        cava: cavaPane,
      };
      const pane = panes[rest[0] ?? ""];
      if (!pane) {
        console.error("usage: aurix pane <info|lyrics|clock|bubbles|cava>");
        process.exit(1);
      }
      await pane();
      break;
    }
    case "-v":
    case "--version":
    case "version":
      console.log(
        `aurix ${version}\n\u00a9 2026 MX  \u00b7  MIT License\nhttps://github.com/${owner}/${repo}`,
      );
      break;
    case "-h":
    case "--help":
    case "help":
      console.log(HELP);
      break;
    default:
      console.error(HELP);
      process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
