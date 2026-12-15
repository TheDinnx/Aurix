import { load } from "./core/config";
import { launch, restart, stop, toggle } from "./cli/launcher";
import { helpText, versionText } from "./cli/help";
import { runCava } from "./panes/cava";
import { runClock } from "./panes/clock";
import { runCover } from "./panes/cover";
import { previewFastfetch, runFastfetch } from "./panes/fastfetch";
import { runLyrics } from "./panes/lyrics";
import { ensureDirs } from "./core/paths";
import { runSettings } from "./cli/settings";
import { runUpdate } from "./cli/updater";

const panes: Record<string, () => void> = {
  cover: runCover,
  clock: runClock,
  lyrics: runLyrics,
  cava: runCava,
  fastfetch: runFastfetch,
};

const main = (): void => {
  ensureDirs();
  load();
  const [command = "toggle", argument = ""] = process.argv.slice(2);

  switch (command) {
    case "toggle":
      return toggle();
    case "start":
      return launch();
    case "stop":
      return stop();
    case "restart":
      return restart();
    case "settings":
    case "config":
      return runSettings();
    case "update":
      void runUpdate(argument === "--check").then((code) => process.exit(code));
      return;
    case "fastfetch":
      return previewFastfetch();
    case "pane": {
      const run = panes[argument];
      if (!run) {
        process.stderr.write(`unknown pane: ${argument}\n`);
        process.exit(1);
      }
      return run();
    }
    case "-v":
    case "--version":
    case "version":
      process.stdout.write(versionText());
      return;
    case "-h":
    case "--help":
    case "help":
      process.stdout.write(helpText(Boolean(process.stdout.isTTY)));
      return;
    default:
      process.stderr.write(`unknown command: ${command}\n\n${helpText(Boolean(process.stderr.isTTY))}`);
      process.exit(1);
  }
};

main();
