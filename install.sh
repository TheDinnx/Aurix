#!/usr/bin/env bash
set -euo pipefail

owner="TheDinnx"
name="Aurix"
pkg="aurix-dash"
url="https://github.com/${owner}/${name}.git"
work=""

say() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1; }

cleanup() {
  if [ -n "$work" ]; then
    rm -rf "$work"
  fi
}
trap cleanup EXIT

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

remove_old() {
  local file holder
  for file in /usr/local/bin/aurix "$HOME/.local/bin/aurix" /usr/bin/aurix; do
    [ -e "$file" ] || [ -L "$file" ] || continue
    if holder="$(pacman -Qoq "$file" 2>/dev/null)"; then
      [ "$holder" != "$pkg" ] || continue
      say "removing the old package $holder"
      sudo pacman -Rns "$holder"
    else
      say "removing the old $file"
      if [ -w "$(dirname "$file")" ]; then
        rm -f "$file"
      else
        sudo rm -f "$file"
      fi
    fi
  done
}

install_arch() {
  local src="$1"
  say "installing build tools"
  sudo pacman -S --needed base-devel git
  mkdir -p "$work/build"
  git -C "$src" archive --format=tar.gz --prefix="${pkg}/" -o "$work/build/${pkg}.tar.gz" HEAD
  sed "s|^source=.*|source=(\"${pkg}.tar.gz\")|" "$src/packaging/PKGBUILD" >"$work/build/PKGBUILD"
  (cd "$work/build" && PKGDEST="$work/build" makepkg -sf)
  local built="" file
  for file in "$work/build/$pkg"-[0-9]*.pkg.tar*; do
    [[ $file == *.sig || ! -f $file ]] || built="$file"
  done
  [ -n "$built" ] || fail "the package was not built"
  remove_old
  sudo pacman -U "$built"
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

  if [ ! -t 0 ] && (exec </dev/tty) 2>/dev/null; then
    exec </dev/tty
  fi

  need git || fail "git is required"

  work="$(mktemp -d)"

  local here="" src
  if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
    here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  fi

  if [ -n "$here" ] && [ -f "$here/packaging/PKGBUILD" ] && [ -d "$here/.git" ]; then
    src="$here"
    say "using the checkout in $src"
  else
    say "downloading aurix"
    git clone --quiet --depth 1 "$url" "$work/src" || fail "could not download $url"
    src="$work/src"
  fi

  if need pacman; then
    install_arch "$src"
  else
    install_user "$src"
  fi

  say "done, run: aurix settings"
}

main "$@"
