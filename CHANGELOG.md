# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-16

### Added

- Niri support next to Hyprland and Sway, with compositor and monitor detection.
- Floating window placement on Hyprland, Sway and Niri, sized as a percentage of the monitor.
- Windows support: one WezTerm window with the kitty graphics protocol, the playing track read from the Windows media session through PowerShell, and an `install.ps1` installer.
- `aurix` closes the terminal it was typed in once the dashboard is open, with the `--keep` flag and a setting to opt out.
- Clock format `auto` follows the 12 or 24 hour setting of the system locale, with an AM or PM marker in 12 hour mode.
- Pixel font for the clock time, with the rounded font still available.
- Blinking colon on the clock.
- Font size `auto` picks a size from the monitor height.
- `aurix doctor` prints the detected compositor, monitor, clock format and missing tools.
- Pacman repository published through GitHub Actions on every tag, and an `install.sh` installer, no AUR account needed.
- Shell completions for the new commands and flags.

### Changed

- The settings screen is grouped into sections, aligns its arrows, animates and shows a live preview.
- The source is split into `core`, `panes` and `cli` modules.
- The repository is now `TheDinnx/Aurix`.
- The package is named `aurix-dash` instead of `aurix-git`, it provides and conflicts with `aurix`, because the AUR already has a different `aurix`.
- `aurix update` reads GitHub tags and installs through the pacman repository or the installers.
- The README and the manual page describe the real feature set.

### Removed

- The `scripts` folder with the AUR publish script, it stays in the earlier history.

## [1.0.1] - 2026-12-15

### Changed

- Rewrote the dashboard panes in TypeScript to match the working version.

## [1.0.0] - 2026-12-15

### Added

- Panes in separate kitty windows: clock, lyrics, bubbles, cava and fastfetch.
- Time-synced lyrics from lrclib.net with a local cache and a plain-text fallback.
- Interactive settings screen with live updates for running panes.
- Manual page and shell completions for bash, zsh and fish.
