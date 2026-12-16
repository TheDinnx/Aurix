import { version } from "../core/meta";

export const HELP = `aurix ${version}  Your desktop, alive: lyrics, clock, bubbles, spectrum and system info
Works on Hyprland, Niri, Sway and any Linux session with kitty, and on Windows with kitty or WezTerm.

COMMANDS
  aurix                  Show the dashboard and close this terminal, or hide it when it is already up
  aurix start            Open every pane
  aurix stop             Close the dashboard
  aurix restart          Close and reopen all panes
  aurix settings         Edit every option on one interactive screen
  aurix offset <sec>     Shift the lyrics timing (-3 to 3)
  aurix doctor           Show the detected compositor, monitor, clock format and tools
  aurix update           Update through the pacman repository or the installer
  aurix update --check   Only report whether a newer version exists
  aurix pane <name>      Run a single pane in the current terminal
  aurix --version        Print the version and license

OPTIONS
  --keep                 Keep the launching terminal open

PANES
  info      System summary through fastfetch
  lyrics    Time-synced lyrics from lrclib.net
  clock     Large clock with a date line
  bubbles   Floating bubbles
  cava      Live audio spectrum
`;
