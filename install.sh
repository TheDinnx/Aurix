#!/usr/bin/env bash
set -euo pipefail

owner="TheDinnx"
name="Aurix"
pkg="aurix-dash"
url="https://github.com/${owner}/${name}.git"

say() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1; }

usage() {
  cat <<'USAGE'
aurix installer

  install.sh              build and install the latest aurix
  install.sh uninstall    remove aurix

On Arch Linux it builds the pacman package from packaging/PKGBUILD with makepkg.
On other systems it builds with npm and installs to ~/.local/bin/aurix.
USAGE
}

uninstall() {
  if need pacman && pacman -Qq "$pkg" >/dev/null 2>&1; then
    sudo pacman -Rns "$pkg"
  fi
  rm -f "$HOME/.local/bin/aurix"
  say "aurix removed"
}

install_arch() {
  local work="$1"
  say "installing build tools"
  sudo pacman -S --needed base-devel git
  mkdir -p "$work/build"
  cp "$2/packaging/PKGBUILD" "$work/build/PKGBUILD"
  (cd "$work/build" && makepkg -si)
}

install_user() {
  local src="$1"
  need node || fail "node 20 or newer is required"
  need npm || fail "npm is required"
  node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || fail "node 20 or newer is required"
  say "building aurix"
  (cd "$src" && npm install --silent --no-audit --no-fund && npm run --silent build)
  install -Dm755 "$src/dist/aurix.js" "$HOME/.local/bin/aurix"
  say "installed to $HOME/.local/bin/aurix"
  case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) say "add $HOME/.local/bin to your PATH" ;;
  esac
  local missing=""
  for tool in kitty playerctl cava fastfetch; do
    need "$tool" || missing="$missing $tool"
  done
  [ -z "$missing" ] || say "install these too:$missing"
}

main() {
  case "${1:-}" in
    uninstall | --uninstall) uninstall; exit 0 ;;
    -h | --help) usage; exit 0 ;;
  esac

  if [ ! -t 0 ] && [ -r /dev/tty ]; then
    exec </dev/tty
  fi

  need git || fail "git is required"

  local work src
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT

  if [ -f ./packaging/PKGBUILD ] && [ -f ./package.json ] && grep -q '"name": "aurix"' ./package.json; then
    src="$PWD"
  else
    say "downloading aurix"
    git clone --quiet --depth 1 "$url" "$work/src"
    src="$work/src"
  fi

  if need pacman; then
    install_arch "$work" "$src"
  else
    install_user "$src"
  fi

  say "done, run: aurix settings"
}

main "$@"
