<div align="center">

# Aurix

**Your desktop, alive.**

Time-synced lyrics, a pixel clock, floating bubbles, an audio spectrum and fastfetch,
side by side in one kitty window, tuned from one animated settings screen.

[![License](https://img.shields.io/github/license/TheDinnx/Aurix?style=flat-square)](LICENSE)
[![Version](https://img.shields.io/github/v/tag/TheDinnx/Aurix?style=flat-square&label=version&sort=semver&filter=v*)](https://github.com/TheDinnx/Aurix/tags)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=3178c6)](tsconfig.json)
[![Hyprland](https://img.shields.io/badge/Hyprland-ready-58e1ff?style=flat-square)](https://hyprland.org)
[![Niri](https://img.shields.io/badge/Niri-ready-f5c2e7?style=flat-square)](https://github.com/YaLTeR/niri)
[![Sway](https://img.shields.io/badge/Sway-ready-68c3a3?style=flat-square)](https://swaywm.org)
[![Windows](https://img.shields.io/badge/Windows-kitty-0078d4?style=flat-square&logo=windows&logoColor=white)](#windows)

[Install](#install) · [Quick start](#quick-start) · [Compositors](#compositors) · [Settings](#settings) · [Clock](#clock) · [Update](#updating)

</div>

---

## Features

- **One command.** `aurix` opens the dashboard in a new window and closes the terminal you typed it in.
- **Hyprland, Niri, Sway and Windows.** The compositor and the monitor are detected, floating placement is applied for you. On Windows it runs in a native kitty build.
- **Synced lyrics.** Fetched from [lrclib.net](https://lrclib.net), cached on disk, word by word, with a timing offset you can nudge live.
- **A clock with character.** A chunky pixel font, your own color, and a 12 or 24 hour format picked from your system locale.
- **Automatic terminal setup.** Font size and window size follow your monitor unless you choose otherwise.
- **Animated settings.** Grouped sections, aligned arrows and a live preview of what you are changing.
- **A real terminal inside.** An optional shell pane sits in the dashboard, so you can keep working while it runs.
- **Keyboard control.** Play, pause, skip, seek, nudge the lyrics timing and more from the panes, or switch the keys off.
- **Live updates.** Every change reaches running panes within a second.

## Install

The package is called `aurix-dash` and provides the `aurix` command. The name `aurix` on the AUR belongs to a different project, so this one is distributed from GitHub and needs no AUR account.

### Installer (any distribution)

```sh
curl -fsSL https://raw.githubusercontent.com/TheDinnx/Aurix/main/install.sh | bash
```

On Arch Linux it builds and installs a real pacman package with `makepkg`. Elsewhere it builds with npm and installs to `~/.local/bin/aurix`. Remove it with `install.sh uninstall`.

Prefer to read it first:

```sh
git clone https://github.com/TheDinnx/Aurix.git
cd Aurix
./install.sh
```

### Windows

Open PowerShell and run:

```powershell
irm https://raw.githubusercontent.com/TheDinnx/Aurix/main/install.ps1 | iex
```

Or from `cmd.exe`:

```
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/TheDinnx/Aurix/main/install.ps1 | iex"
```

If PowerShell says running scripts is disabled, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, the installer also does it for you. It also downloads kitty and the JetBrainsMono Nerd Font.

The installer uses winget to add Node.js 20+ and fastfetch, installs kitty from kitty-setup.exe, builds aurix, installs it to `%LOCALAPPDATA%\aurix\bin` and adds that folder to your user PATH. Open a new terminal afterwards and run `aurix settings`.

### Pacman repository (Arch Linux)

Prebuilt packages are published by GitHub Actions. Add this to `/etc/pacman.conf`:

```ini
[aurix]
SigLevel = Optional TrustAll
Server = https://github.com/TheDinnx/Aurix/releases/download/repo
```

Then install and update it like any other package:

```sh
sudo pacman -Syu aurix-dash
yay -S aurix-dash
```

### From source

```sh
git clone https://github.com/TheDinnx/Aurix.git
cd Aurix
npm install
npm run build
sudo install -Dm755 dist/aurix.js /usr/local/bin/aurix
```

### Requirements

| Needed          | Used for                                          |
| --------------- | ------------------------------------------------- |
| `nodejs` 20+    | Running aurix                                     |
| `kitty`         | The dashboard window and image display            |
| `playerctl`     | Track info and position                           |
| `cava`          | The spectrum pane                                 |
| `fastfetch`     | The system summary pane                           |
| `ffmpeg`        | Album colors for the lyrics (optional)            |
| `pango`         | Lyrics in non-latin scripts (optional)            |

## Quick start

```sh
aurix settings    # pick colors, clock format, window size
aurix             # open the dashboard, run it again to close it
aurix doctor      # see what aurix detected on this machine
```

## Compositors

aurix detects the compositor from the session environment and asks it for the monitor size.

| Compositor | Detected through                  | Placement                                           |
| ---------- | --------------------------------- | --------------------------------------------------- |
| Hyprland   | `HYPRLAND_INSTANCE_SIGNATURE`     | Floating, centered, sized from the monitor          |
| Sway       | `SWAYSOCK`                        | Floating, centered, sized from the monitor          |
| Niri       | `NIRI_SOCKET`                     | Tiled by default, floating when Window mode is set |
| Other      | `XDG_CURRENT_DESKTOP`             | Tiled, the window manager decides                   |
| Windows    | `win32`                           | One kitty window sized from the monitor  |

The `Window mode` setting overrides this: `float`, `tiled` or `auto`.

### Hyprland

```ini
bind = SUPER, M, exec, aurix
```

### Niri

```kdl
binds {
    Mod+M { spawn "aurix"; }
}

window-rule {
    match app-id=r#"^aurix$"#
    open-floating true
    default-column-width { proportion 0.8; }
    default-window-height { proportion 0.8; }
}
```

The window rule is optional. With Window mode set to `float`, aurix floats and centers the window itself.

### Sway

```
bindsym $mod+m exec aurix
```

## Windows

kitty has no official Windows build, so aurix uses the community port [win-kitty](https://github.com/ecstra/win-kitty). The installer runs `kitty-setup.exe` silently after downloading it from the win-kitty releases when kitty is missing, then stores the path of `kitty.exe` in `AURIX_KITTY`. aurix also looks for `kitty.exe` on your PATH, in `Program Files`, in `%LOCALAPPDATA%\Programs` and in scoop.

Your own `kitty.conf` applies as it does on Linux, including font, colors and `background_opacity`.

| Part         | How it works on Windows                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| Window       | kitty with the title bar (minimize, maximize, close), sized from your primary monitor |
| Now playing  | Read from the Windows media session through PowerShell, any player with media controls works         |
| Panes        | `info`, `lyrics`, `clock`, `bubbles` and the shell pane. `cava` has no Windows build and is left out |
| Lyrics color | `album` uses teal, album art colors are not read on Windows                                          |
| Settings     | `%APPDATA%\aurix\settings.json`, caches in `%LOCALAPPDATA%\aurix\cache`                              |
| Launcher     | The terminal you typed `aurix` in closes once kitty is open, use `aurix --keep` to leave it open |

`aurix doctor` shows which kitty was found and the Windows build. win-kitty targets Windows 11 and has no official Windows 10 support. On Windows 10 aurix still runs it with the blur turned off, but the acrylic and the title bar can look different. The clock, bubbles and lyrics are images, and the Windows console host drops the kitty graphics sequences, so aurix writes the output of each pane to the private pipe `\\.\pipe\kitty-gfx-<pid>` that win-kitty provides, and falls back to plain output when kitty does not answer on it. Set `AURIX_NO_BYPASS=1` to turn that off and `AURIX_BYPASS_LOG=1` to log the handshake to `%LOCALAPPDATA%\aurix\cache\bypass.log`. `aurix --fullscreen` opens fullscreen, `Alt+F4` closes the window and `aurix stop` stops it. Windows support is new. If a pane looks wrong, run `aurix doctor` and open an issue with its output.

> **Windows 10:** aurix can have problems on Windows 10, unlike Windows 11. win-kitty is built and tested for Windows 11 only and has no official Windows 10 support, so the acrylic background and the title bar can look different or fail, and some panes may misbehave. On Windows 10 the background is opaque by default, the font falls back to Consolas when no Nerd Font is installed, because the acrylic effect shows a noise pattern over the text there, set `AURIX_TRANSPARENT=1` to try transparency anyway. Windows 11 is recommended.

## Commands

| Command                | What it does                                            |
| ---------------------- | ------------------------------------------------------- |
| `aurix`                | Show the dashboard and close this terminal, or hide it |
| `aurix start`          | Open every pane                                         |
| `aurix stop`           | Close the dashboard                                     |
| `aurix restart`        | Close and reopen all panes                              |
| `aurix settings`       | Open the interactive settings screen                    |
| `aurix offset <sec>`   | Shift the lyrics timing, from -3 to 3 seconds           |
| `aurix doctor`         | Print the detected compositor, monitor and tools        |
| `aurix update`         | Update to the newest version                            |
| `aurix update --check` | Only report whether a newer version exists              |
| `aurix pane <name>`    | Run one pane in the current terminal                    |
| `aurix --keep`         | Open the dashboard and keep this terminal open          |
| `aurix --version`      | Print the version and license                           |

Man page: `man aurix`. Shell completions for bash, zsh and fish are installed with the package.

## Panes

| Pane      | Shows                                  | Highlights                                        |
| --------- | -------------------------------------- | ------------------------------------------------- |
| `info`    | System information through fastfetch   | Icons, colors and the track that is playing       |
| `lyrics`  | The line being sung, word by word      | Album colors, timing offset, any script           |
| `clock`   | Large time with a date line            | Pixel or rounded font, 12 or 24 hour              |
| `bubbles` | Soft floating bubbles                  | Count, speed and color                            |
| `cava`    | Live audio spectrum                    | Gradient from your color                          |

## Settings

Run `aurix settings`. Use the arrow keys or `hjkl`, `r` resets everything, `q` leaves.

| Section    | Option                  | Values                          | Default |
| ---------- | ----------------------- | ------------------------------- | ------- |
| Window     | Font size               | `auto`, 7 to 16                 | `auto`  |
| Window     | Window mode             | `auto`, `float`, `tiled`        | `auto`  |
| Window     | Window size             | 50% to 100% of the monitor      | 80%     |
| Terminal   | Close launcher terminal | `on`, `off`                     | `on`    |
| Terminal   | Shell pane              | `on`, `off`                     | `on`    |
| Terminal   | Pane input              | `interactive`, `display`        | `interactive` |
| Terminal   | Windows terminal        | `auto`, `kitty` (Windows only) | `auto` |
| Clock      | Clock format            | `auto`, `24h`, `12h`            | `auto`  |
| Clock      | Clock font              | `pixel`, `rounded`              | `pixel` |
| Clock      | Clock color             | eight colors                    | `teal`  |
| Clock      | Clock seconds           | `on`, `off`                     | `off`   |
| Clock      | Clock date              | `on`, `off`                     | `on`    |
| Lyrics     | Lyrics color            | `album` or one of eight colors  | `album` |
| Lyrics     | Word by word            | `on`, `off`                     | `on`    |
| Lyrics     | Lyrics offset           | -3.0 to +3.0 seconds            | 0.0     |
| Bubbles    | Color, count, speed     | eight colors, 2 to 14, 0.25x to 3x | teal, 7, 1x |
| Visualizer | Visualizer color        | eight colors                    | `teal`  |

Changing font size, window mode, window size or the shell pane while the dashboard is open restarts it so the new layout applies. Pane input takes effect at once.

<details>
<summary><b>Config file</b></summary>

<br>

Settings live in `~/.config/aurix/settings.json` (`%APPDATA%\aurix\settings.json` on Windows) as flat keys. Values that are missing or invalid fall back to the defaults.

```json
{
  "font_size": "auto",
  "window_mode": "float",
  "window_size": 80,
  "clock_format": "12h",
  "clock_font": "pixel",
  "clock_color": "pink"
}
```

Caches (lyrics, generated fastfetch and cava configs) are in `~/.cache/aurix/`.

</details>

## Shell pane and keyboard

The dashboard can hold a normal shell next to the panes, so opening aurix never takes your terminal away. It starts in your home folder and has the focus when the dashboard opens. On Linux it is a kitty window and uses your kitty shell setting, on Windows it is a kitty window with your default shell. Turn it off with `Shell pane` in the settings.

`Pane input` decides what the keyboard does in the other panes. Click a pane to focus it, then:

| Key            | Action                                                    |
| -------------- | --------------------------------------------------------- |
| `space`        | Play or pause                                             |
| `n` and `p`    | Next and previous track                                   |
| `left`, `right`| Seek 5 seconds (Linux)                                    |
| `up`, `down`   | Volume (Linux)                                            |
| `[` and `]`    | Shift the lyrics timing by 0.25 seconds                   |
| `f`            | Switch the clock font (clock pane)                        |
| `+` and `-`    | More or fewer bubbles (bubbles pane)                      |
| `r`            | Refresh the system summary (info pane)                    |
| `q`            | Close the pane                                            |
| `ctrl+c`       | Close the pane, always works                              |

With `display` the panes ignore every key except `ctrl+c` and print nothing you type. The spectrum pane keeps the keys of cava itself.

## Clock

- **Format.** `auto` reads `t_fmt` from your locale (`locale -k t_fmt`). If it contains `%I`, `%l`, `%r` or `%p` the clock is 12 hour, otherwise 24 hour. Pick `12h` or `24h` to force it.
- **12 hour mode.** A small `AM` or `PM` sits next to the pixel digits.
- **Font.** `pixel` is the chunky blocky font, `rounded` is a thin smooth stroke font.

## Automatic terminal setup

- **Font size** is `monitor height / 120`, limited to 8 through 16, so a 1080p screen gets 9. Scaled monitors use their logical height.
- **Window size** is a percentage of the logical monitor size and is used for floating windows.
- **Launcher terminal** is closed by sending a hangup to the shell that started aurix. Inside tmux, screen or zellij nothing is closed, and the dashboard window itself is never touched.

## Updating

```sh
aurix update --check    # is there something newer?
aurix update            # install it, then run: aurix restart
```

`aurix update` reads the version tags on GitHub. It uses the pacman repository when it is configured, and the installer otherwise.

## Troubleshooting

| Problem                       | Try this                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------- |
| Nothing opens                 | Run `aurix doctor` and install anything marked missing, kitty is required. |
| Lyrics stay empty             | Run `playerctl metadata`. If it is empty no player is exposing MPRIS.           |
| Window is not floating        | Set Window mode to `float`, then check `aurix doctor` shows your compositor.    |
| Terminal does not close       | Set Close launcher terminal to `on`, it is skipped inside tmux, screen, zellij. |
| Keys do nothing in a pane     | Click the pane to focus it and set Pane input to `interactive`.                 |
| I want a clean dashboard      | Set Shell pane to `off` and Pane input to `display`.                            |
| 12 or 24 hour is wrong        | Set Clock format to `12h` or `24h`, or fix `LC_TIME` for your locale.           |
| Spectrum pane exits at once   | Install `cava` and make sure some audio is playing.                             |

## Project layout

```
aurix/
├── src/
│   ├── main.ts        command router
│   ├── core/          meta, config, system detection, keyboard controls, kitty graphics, Windows media session, pixel font, helpers
│   ├── cli/           launcher, Windows launcher, settings screen, updater, doctor, help
│   └── panes/         clock, lyrics, bubbles, cava, info
├── packaging/         PKGBUILD for makepkg and the pacman repository
├── .github/           workflow that builds the pacman repository on every tag
├── docs/              manual page (aurix.1)
├── completions/       bash, zsh and fish
├── install.sh         installer for Arch and other distributions
└── install.ps1        installer for Windows
```

## Development

```sh
npm install
npm run typecheck
npm run build        # bundles to dist/aurix.js
npm run format
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org). Pushing a tag such as `v1.2.0` builds the package and refreshes the pacman repository.

## License

[MIT](LICENSE) · © 2026 MX · [github.com/TheDinnx](https://github.com/TheDinnx)

<sub>
#hyprland #niri #sway #wayland #kitty #terminal #dashboard #tui #typescript #nodejs #lyrics #mpris #playerctl #cava #fastfetch #archlinux #linux #unixporn #rice #dotfiles
</sub>

## Fonts

Open `aurix settings`, press `a` and paste the path of a `.ttf` or `.otf` file, then pick it in Clock font or Lyrics font. Press `f` to return to the default fonts. Custom fonts need `imagemagick`.
