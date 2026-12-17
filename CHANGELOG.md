# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.7.0] - 2026-12-17

### Added
- On Windows the panes write their output to the private graphics pipe of win-kitty, so the clock, bubbles and lyrics images reach kitty instead of being dropped by the console host.
- The pipe handshake tries both header byte orders, checks that kitty answers a status report and falls back to plain output otherwise.
- `AURIX_NO_BYPASS=1` turns the pipe off and `AURIX_BYPASS_LOG=1` logs the handshake to `bypass.log`.
- The font falls back to Consolas when no Nerd Font is installed.

### Fixed
- On Windows 10 the opaque settings are passed on the command line, so no setting can switch the window back to the acrylic path that drew broken triangles.

## [1.6.1] - 2026-12-17

### Fixed
- On Windows 10 the background is opaque by default, which removes the acrylic noise pattern drawn over the text.
- `AURIX_TRANSPARENT=1` keeps the transparent background on Windows 10.

## [1.6.0] - 2026-12-17

### Added
- Windows 10 is detected from the build number, the installer warns about it, the blur is turned off and `aurix doctor` reports the build.
- Windows keeps the kitty title bar with minimize, maximize and close buttons.
- Font defaults for bold, italic and ligatures that work with JetBrainsMono Nerd Font.
- `aurix --fullscreen` opens the Windows window fullscreen.

### Fixed
- Windows opens a normal window instead of a fullscreen one that blocked the desktop.

### Removed
- The installer no longer copies `conpty.dll` and `OpenConsole.exe` next to kitty, win-kitty does not load them.
- `aurix doctor` no longer prints a conpty line.

### Documentation
- The README states that win-kitty targets Windows 11, has no official Windows 10 support, and that images can show as text when the console host drops the kitty graphics sequences.
- The README warns that Windows 10 can have problems, unlike Windows 11.

## [1.5.1] - 2026-12-16

### Fixed
- The Windows installer copies a recent `conpty.dll` and `OpenConsole.exe` next to `kitty.exe`, so the clock, bubbles and lyrics images are drawn instead of printed as text.
- The window opens maximized instead of fullscreen, which keeps the transparent window covering the whole screen.
- `aurix doctor` reports whether `conpty.dll` is present next to kitty.
- The README documents the `kitty.conf` location on Windows, `%USERPROFILE%\.config\kitty\`.

## [1.5.0] - 2026-12-16

### Added
- Windows opens kitty fullscreen and borderless unless Window mode is `float`.
- The installer adds JetBrainsMono Nerd Font and aurix uses it when it is installed.
- The terminal you launched aurix from closes once kitty is open, `aurix --keep` leaves it open.
- The README has an install command for `cmd.exe`.

### Fixed
- The installer sets the CurrentUser PowerShell execution policy and removes a stale `aurix.ps1`, which fixes the error about scripts being disabled.

## [1.4.1] - 2026-12-16

### Fixed
- The Windows installer keeps `aurix.js` in its own `app` folder so only `aurix.cmd` is named `aurix` on PATH.
- This stops PowerShell from opening `aurix.js` with Windows Script Host instead of running the command.
- The installer moves an existing `aurix.js` out of `bin` when it is updated.

## [1.4.0] - 2026-12-16

### Changed
- Windows runs only in kitty, the WezTerm backend is gone.
- The `Windows terminal` setting accepts `auto` or `kitty`.
- The Windows installer downloads win-kitty v0.51.1-win.1 and installs it silently.
- kitty starts without focus following the mouse and with a steady cursor.

### Removed
- WezTerm detection, configuration and process handling.

## [1.3.0] - 2026-12-16

### Added

- Shell pane: a normal terminal inside the dashboard, focused on start, switchable in the settings and available on Linux and Windows.
- Pane input setting: keyboard control of the panes with play, pause, skip, seek, volume, lyrics timing, clock font, bubble count, refresh and close, or `display` to ignore the keys.
- Media actions on Windows through the Windows media session.
- Windows runs in a native kitty build, found through `AURIX_KITTY`, PATH or the usual install folders.
- Settings sections `Window` and `Terminal`, the terminal section holds the launcher, shell pane and keyboard options.

### Fixed

- `install.sh` failed with `work: unbound variable` after building.
- `install.sh` stopped with a file conflict when `/usr/bin/aurix` had been copied there by hand, it now replaces that file.
- `install.sh` used whatever checkout was in the current folder, now it only uses the checkout the script itself lives in.
- `install.sh` needed a published git tag, it now builds from the downloaded sources.
- `install.ps1` failed when PowerShell blocked `npm.ps1`, it now calls `npm.cmd`.
- The README told you to `cd aurix` after cloning `Aurix`.
- Settings are written atomically, so a pane can no longer read a half written file and flash the defaults.
- Reading the pixel size of the terminal no longer resets the keyboard mode of a pane.

## [1.2.0] - 2026-12-16

### Changed

- Published a second time with the same features as 1.1.0 after the release script ran again, the installer bugs fixed in the next release were still present.

## [1.1.0] - 2026-12-16

### Added

- Niri support next to Hyprland and Sway, with compositor and monitor detection.
- Floating window placement on Hyprland, Sway and Niri, sized as a percentage of the monitor.
- Windows support: one kitty window, the playing track read from the Windows media session through PowerShell, and an `install.ps1` installer.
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
