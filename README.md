<div align="center">

# aurix

**Your Hyprland desktop, alive.**

Time-synced lyrics, album cover, a gradient clock, an audio spectrum and fastfetch,
each in its own terminal window, all tuned from one settings screen.

[![License](https://img.shields.io/github/license/TheDinnx/aurix?style=flat-square)](LICENSE)
[![Version](https://img.shields.io/github/v/tag/TheDinnx/aurix?style=flat-square&label=version)](https://github.com/TheDinnx/aurix/tags)
[![AUR](https://img.shields.io/aur/version/aurix?style=flat-square&logo=archlinux&logoColor=white)](https://aur.archlinux.org/packages/aurix)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](tsconfig.json)
[![Hyprland](https://img.shields.io/badge/Hyprland-ready-58e1ff?style=flat-square)](https://hyprland.org)

[Install](#install) · [Quick start](#quick-start) · [Panes](#panes) · [Settings](#settings) · [Keys](#pane-input) · [Update](#updating)

</div>

---

## Features

- **Five panes, one command.** Cover, clock, lyrics, cava and fastfetch open together and close together.
- **Synced lyrics.** Fetched from [lrclib.net](https://lrclib.net), cached on disk, with a timing offset you can nudge live.
- **A clock worth looking at.** Three fonts (the default is a chunky pixel font), your own colors or a gradient, blinking colon, 12 or 24 hour format, localized date.
- **Fastfetch your way.** Your own title, subtitle, footer, extra lines, module list and an image or ASCII logo.
- **Display or interactive.** Panes can be pure decoration, or react to keys for play, pause, skip, seek and volume.
- **Live settings.** Every change is applied to running panes the moment you make it.
- **Updates built in.** `aurix update` pulls the newest version through yay or paru.

## Layout

The default arrangement on a 16:9 screen. Every pane can be moved, resized or switched off.

```
┌──────────┐ ┌──────────────────┐ ┌────────────┐
│  cover   │ │                  │ │            │
│          │ │      lyrics      │ │ fastfetch  │
├──────────┤ │                  │ │            │
│  clock   │ ├──────────────────┤ │            │
└──────────┘ │       cava       │ │            │
             └──────────────────┘ └────────────┘
```

## Install

### Arch Linux

```sh
yay -S aurix
```

### From source

```sh
git clone https://github.com/TheDinnx/aurix.git
cd aurix
npm install
npm run build
sudo install -Dm755 dist/aurix.js /usr/bin/aurix
```

### Requirements

| Needed          | Used for                                   |
| --------------- | ------------------------------------------ |
| `nodejs` 20+    | Running aurix                              |
| `kitty`         | Pane windows and image display             |
| `playerctl`     | Track info, position and playback control  |
| `cava`          | The spectrum pane                          |
| `fastfetch`     | The system summary pane                    |
| `hyprland`      | Floating layout (optional, tiled mode works anywhere) |
| `yay` or `paru` | `aurix update` (optional)                  |

## Quick start

```sh
aurix settings    # pick colors, fonts, positions, fastfetch text and logo
aurix             # open the dashboard, run again to close it
```

Bind it to a key in Hyprland:

```ini
bind = SUPER, M, exec, aurix
```

## Commands

| Command                | What it does                                         |
| ---------------------- | ---------------------------------------------------- |
| `aurix`                | Show the dashboard, or close it when it is up        |
| `aurix start`          | Open every enabled pane                              |
| `aurix stop`           | Close the dashboard                                  |
| `aurix restart`        | Close and reopen all panes                           |
| `aurix settings`       | Open the interactive settings screen                 |
| `aurix update`         | Update through your AUR helper                       |
| `aurix update --check` | Only report whether a newer version exists           |
| `aurix fastfetch`      | Preview fastfetch with your own text and logo        |
| `aurix pane <name>`    | Run one pane in the current terminal                 |
| `aurix --version`      | Print the version and license                        |

Man page: `man aurix`. Shell completions for bash, zsh and fish are installed with the package.

## Panes

| Pane        | Shows                                              | Highlights                                           |
| ----------- | -------------------------------------------------- | ---------------------------------------------------- |
| `cover`     | Album art of the current track                     | Scales to the window, placeholder when there is none |
| `clock`     | Large time with a date line                        | `pixel`, `rounded` and `bold` fonts, colors         |
| `lyrics`    | The line being sung and the ones around it         | Timing offset, left or centered, plain-text fallback |
| `cava`      | Live audio spectrum                                | Gradient from your theme colors                      |
| `fastfetch` | System information                                 | Custom text, extra lines and an image logo           |

## Settings

Run `aurix settings`. Values with arrows change with the left and right keys, the rest open an editor with enter.

| Section      | What you can set                                                                    |
| ------------ | ----------------------------------------------------------------------------------- |
| Theme        | Accent, secondary accent, text and dim colors                                       |
| Layout       | Floating or tiled, monitor, workspace, kitty config file, pane input mode           |
| Controls     | Seek step and volume step for interactive mode                                      |
| Music        | Which player to follow (empty means any)                                            |
| Album Cover  | Window, scale-up, placeholder text                                                  |
| Clock        | Window, time font and color, gradient, 12 hour, seconds, blink, date, date color and style, locale |
| Lyrics       | Window, alignment, lines around the current one, spacing, title, timing offset      |
| Visualizer   | Window, framerate, bars, bar width and spacing, gradient, smoothing                 |
| Fastfetch    | Window, logo mode, image, size, position, title, subtitle, footer, lines, modules   |
| Updates      | Check on open, preferred AUR helper                                                 |
| Developer    | Author, GitHub, license, version                                                    |

Every pane also has its own **Window** group with enabled, left, top, width and height in percent of the screen.

### Fastfetch

| Setting        | Example                         | Result                                        |
| -------------- | ------------------------------- | --------------------------------------------- |
| Title text     | `Dinnx`                         | Bold first line in your accent color          |
| Extra lines    | `Role:Developer;Shell:fish`     | Two extra `Key: Value` rows                   |
| Logo           | `image`, path to a PNG          | Your picture, drawn with the kitty protocol   |
| Modules        | `os,kernel,cpu,memory,colors`   | Only what you list, in that order             |

<details>
<summary><b>Config file</b></summary>

<br>

Settings live in `~/.config/aurix/config.json` as flat keys. Only values you changed are stored.

```json
{
  "theme.accent": "#f5c2e7",
  "layout.input": "interactive",
  "clock.font": "bold",
  "clock.seconds": true,
  "lyrics.context": 4,
  "fastfetch.logoMode": "image",
  "fastfetch.image": "~/Pictures/logo.png",
  "fastfetch.customLines": "Role:Developer;Shell:fish"
}
```

Caches (lyrics, covers, generated fastfetch and cava configs) are in `~/.cache/aurix/`.

</details>

## Pane input

The **Pane input** setting decides what the keyboard does inside a pane.

| Mode          | Behaviour                                              |
| ------------- | ------------------------------------------------------ |
| `display`     | Pure display. Keys are ignored and never echoed.       |
| `interactive` | Panes become controllable with the keys below.         |

| Key         | Action                           |
| ----------- | -------------------------------- |
| `space`     | Play or pause                    |
| `n` / `p`   | Next or previous track           |
| `←` / `→`   | Seek                             |
| `↑` / `↓`   | Volume                           |
| `[` / `]`   | Shift lyrics timing by 50 ms     |
| `f`         | Cycle the clock font             |
| `r`         | Refresh fastfetch                |
| `q`         | Close the pane                   |

## Updating

```sh
aurix update --check    # is there something newer?
aurix update            # install it, then restart running panes
```

The settings screen shows an update notice in its header and has **Check for updates** and **Update now** actions.

## Troubleshooting

| Problem                       | Try this                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------ |
| Lyrics say "Nothing playing"  | Run `playerctl metadata`. If it is empty, set the player name in Music.        |
| No cover                      | Covers need kitty. Check `kitten --version`.                                   |
| Windows are not floating      | Set Window mode to `float` and make sure `hyprctl` works.                      |
| Spectrum pane exits at once   | Install `cava` and make sure an audio source is playing.                       |
| Keys do nothing               | Switch Pane input to `interactive`.                                            |

## Project layout

```
aurix/
├── src/
│   ├── main.ts      command router
│   ├── core/        metadata, paths, schema, config, ansi helpers
│   ├── cli/         help, launcher, settings screen, updater
│   └── panes/       clock, cover, lyrics, cava, fastfetch, pane host, player, controls
├── packaging/       PKGBUILD for the AUR
├── scripts/         publish.sh and the per-file commit messages
├── docs/            manual page (aurix.1)
└── completions/     bash, zsh and fish
```

## Development

```sh
npm install
npm run typecheck
npm run build        # bundles to dist/aurix.js
npm run format
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org), for example `feat(lyrics): add timing offset`.

## License

[MIT](LICENSE) · © 2026 MX · [github.com/TheDinnx](https://github.com/TheDinnx)

<sub>
#hyprland #wayland #kitty #terminal #dashboard #tui #typescript #nodejs #lyrics #mpris #playerctl #cava #fastfetch #archlinux #aur #linux #unixporn #rice #dotfiles
</sub>
