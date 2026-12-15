#!/usr/bin/env bash
set -euo pipefail

name="aurix"
owner="TheDinnx"
description="Ambient Hyprland dashboard: time-synced lyrics, album cover, gradient clock, audio spectrum and fastfetch in kitty windows"
topics=(hyprland wayland kitty terminal dashboard tui typescript nodejs lyrics synced-lyrics mpris playerctl cava fastfetch archlinux aur linux unixporn dotfiles)
releaseFiles=(package.json package-lock.json src/core/meta.ts packaging/PKGBUILD)

archive="${1:?usage: publish.sh <archive.tar.gz> [major|minor|patch|x.y.z]}"
requested="${2:-}"
repoUrl="${REPO_URL:-git@github.com:${owner}/${name}.git}"
aurUrl="${AUR_URL:-ssh://aur@aur.archlinux.org/${name}.git}"

for tool in node npm git tar makepkg curl; do
  command -v "$tool" >/dev/null || { echo "missing tool: $tool" >&2; exit 1; }
done

aurInfo="$(curl -fsS "https://aur.archlinux.org/rpc/v5/info/${name}" 2>/dev/null || true)"
if [ -n "$aurInfo" ]; then
  maintainer="$(node -p "const r = JSON.parse(process.argv[1]).results[0]; r ? r.Maintainer || '' : ''" "$aurInfo")"
  if [ -n "$maintainer" ] && [ -n "${AUR_USER:-}" ] && [ "$maintainer" != "$AUR_USER" ]; then
    echo "AUR package ${name} is maintained by ${maintainer}, pick another name" >&2
    exit 1
  fi
  [ -n "$maintainer" ] && echo "AUR package ${name} exists, maintained by ${maintainer}"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

tar xzf "$archive" -C "$work"
src="$(find "$work" -mindepth 1 -maxdepth 1 -type d | head -n1)"
repo="$work/repo"
aur="$work/aur"

if git ls-remote "$repoUrl" >/dev/null 2>&1; then
  git clone --quiet "$repoUrl" "$repo"
else
  command -v gh >/dev/null || { echo "${owner}/${name} does not exist and gh is not installed" >&2; exit 1; }
  gh repo create "${owner}/${name}" --public --description "$description" >/dev/null
  git init --quiet -b main "$repo"
  git -C "$repo" remote add origin "$repoUrl"
fi
branch="$(git -C "$repo" symbolic-ref --short HEAD 2>/dev/null || echo main)"

archiveVersion="$(node -p "require('$src/package.json').version")"
published="$(node -p "require('$repo/package.json').version" 2>/dev/null || echo "$archiveVersion")"

bump() {
  local major minor patch
  IFS=. read -r major minor patch <<<"$1"
  case "$2" in
    major) echo "$((major + 1)).0.0" ;;
    minor) echo "${major}.$((minor + 1)).0" ;;
    *) echo "${major}.${minor}.$((patch + 1))" ;;
  esac
}

case "$requested" in
  major | minor | patch)
    version="$(bump "$published" "$requested")"
    ;;
  "")
    version="$archiveVersion"
    git -C "$repo" rev-parse -q --verify "refs/tags/v${version}" >/dev/null && version="$(bump "$published" patch)"
    ;;
  *)
    version="${requested#v}"
    ;;
esac

[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "invalid version: ${version}" >&2; exit 1; }
git -C "$repo" rev-parse -q --verify "refs/tags/v${version}" >/dev/null && { echo "tag v${version} already exists" >&2; exit 1; }

(cd "$src" && npm version "$version" --no-git-tag-version --allow-same-version >/dev/null)
sed -i "s/^export const version = .*/export const version = \"${version}\";/" "$src/src/core/meta.ts"
sed -i -e "s/^pkgver=.*/pkgver=${version}/" -e "s/^pkgrel=.*/pkgrel=1/" "$src/packaging/PKGBUILD"

(cd "$src" && npm install --silent --no-audit --no-fund && npm run --silent typecheck && npm run --silent build)
[ "$(node "$src/dist/${name}.js" --version | head -n1)" = "${name} ${version}" ] || { echo "build check failed" >&2; exit 1; }

find "$repo" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
(cd "$src" && tar cf - --exclude=node_modules --exclude=dist --exclude=.git .) | (cd "$repo" && tar xf -)

isRelease() {
  local file
  for file in "${releaseFiles[@]}"; do
    [ "$file" = "$1" ] && return 0
  done
  return 1
}

while IFS='|' read -r path message; do
  path="${path//[[:space:]]/}"
  message="${message#"${message%%[![:space:]]*}"}"
  [ -n "$path" ] && [ -e "$repo/$path" ] || continue
  git -C "$repo" ls-files --error-unmatch -- "$path" >/dev/null 2>&1 && known=1 || known=0
  git -C "$repo" add -- "$path"
  git -C "$repo" diff --cached --quiet -- "$path" && continue
  if [ "$known" = 1 ]; then
    isRelease "$path" && { git -C "$repo" reset --quiet -- "$path"; continue; }
    scope="$(sed -nE 's/^[a-z]+\(([^)]+)\):.*/\1/p' <<<"$message")"
    git -C "$repo" commit --quiet -m "chore(${scope:-repo}): update ${path}" -- "$path"
  else
    git -C "$repo" commit --quiet -m "$message" -- "$path"
  fi
done <"$src/scripts/commits.txt"

git -C "$repo" add -A
git -C "$repo" commit --quiet --allow-empty -m "chore(release): v${version}"
git -C "$repo" tag -a "v${version}" -m "v${version}"
git -C "$repo" push --quiet origin "$branch" "v${version}"

if [ -z "${REPO_URL:-}" ] && command -v gh >/dev/null; then
  topicArgs=()
  for topic in "${topics[@]}"; do topicArgs+=(--add-topic "$topic"); done
  gh repo edit "${owner}/${name}" --description "$description" "${topicArgs[@]}" >/dev/null \
    || echo "could not update repository description and topics" >&2
fi

git clone --quiet "$aurUrl" "$aur"
git -C "$aur" checkout --quiet -B master
cp "$repo/packaging/PKGBUILD" "$aur/PKGBUILD"
(cd "$aur" && makepkg --printsrcinfo > .SRCINFO)
git -C "$aur" add PKGBUILD .SRCINFO
git -C "$aur" diff --cached --quiet || git -C "$aur" commit --quiet -m "update to ${version}"
git -C "$aur" push --quiet origin master

echo "published ${name} ${version}"
echo "github: https://github.com/${owner}/${name}"
echo "install: yay -S ${name}"
