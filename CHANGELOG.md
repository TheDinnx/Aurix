# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-15

### Added

- Five panes in separate kitty windows: cover, clock, lyrics, cava and fastfetch.
- Time-synced lyrics from lrclib.net with a local cache and a plain-text fallback.
- Clock with pixel, rounded and bold fonts for the time only, custom colors or gradient, 12 or 24 hour format and an ISO or localized date.
- Interactive settings screen with live updates for running panes.
- Pane input modes: `display` ignores the keyboard, `interactive` controls playback.
- Fastfetch customization: title, subtitle, footer, extra lines, module list and image logo.
- `aurix update` and `aurix update --check` for updates through yay or paru.
- Manual page and shell completions for bash, zsh and fish.
- One-command release script with per-file conventional commits.
