#!/usr/bin/env bash
# Builds a small repo with a branchy history, for demos and README GIFs.
# Usage: bash scripts/demo-repo.sh /tmp/sacredline-demo
set -euo pipefail

DIR="${1:-/tmp/sacredline-demo}"
rm -rf "$DIR"
mkdir -p "$DIR"
cd "$DIR"
git init -q -b main
git config user.name "Demo"
git config user.email "demo@example.com"
git config commit.gpgsign false

day=0
commit() { # commit "message" [author]
  day=$((day + 2))
  local when
  when=$(date -u -d "2026-03-01 +${day} days" +"%Y-%m-%dT12:00:00Z" 2>/dev/null || date -u -v+${day}d -j -f "%Y-%m-%d" "2026-03-01" +"%Y-%m-%dT12:00:00Z")
  echo "$1" > "change-$day.txt"
  git add -A
  GIT_AUTHOR_DATE="$when" GIT_COMMITTER_DATE="$when" \
    git commit -q -m "$1" --author="${2:-Demo} <${2:-demo}@example.com>"
}
merge() { # merge branch "message"
  day=$((day + 1))
  local when
  when=$(date -u -d "2026-03-01 +${day} days" +"%Y-%m-%dT12:00:00Z" 2>/dev/null || date -u -v+${day}d -j -f "%Y-%m-%d" "2026-03-01" +"%Y-%m-%dT12:00:00Z")
  GIT_AUTHOR_DATE="$when" GIT_COMMITTER_DATE="$when" git merge -q --no-ff "$1" -m "Merge branch '$1'"
}

commit "Initial commit" Ava
commit "Add project skeleton" Ava
commit "Set up CI" Ben

git checkout -q -b feature/auth
commit "Add login form" Cleo
commit "Hash passwords" Cleo
git checkout -q main
commit "Fix README typo" Ben
git checkout -q -b fix/navbar
commit "Fix navbar overflow" Dev
git checkout -q main
merge fix/navbar
git branch -q -d fix/navbar
git checkout -q feature/auth
commit "Add session tokens" Cleo
git checkout -q main
merge feature/auth
git branch -q -d feature/auth
git tag v0.1.0

commit "Refactor config loader" Ava
git checkout -q -b feature/timeline-view
commit "Sketch timeline renderer" Ava
commit "Add glow filter" Ava
git checkout -q -b experiment/webgl
commit "Try a WebGL renderer" Eli
commit "WebGL: particles" Eli
git checkout -q feature/timeline-view
commit "Pan and zoom" Ava
git checkout -q main
commit "Bump dependencies" Ben
git checkout -q -b feature/dark-mode
commit "Dark mode tokens" Dev
git checkout -q feature/timeline-view
commit "Tooltips" Ava
git checkout -q main
merge feature/timeline-view
git branch -q -d feature/timeline-view
git checkout -q feature/dark-mode
commit "Dark mode toggle" Dev
git checkout -q main
merge feature/dark-mode
git branch -q -d feature/dark-mode
git tag v0.2.0

commit "Performance pass" Ben
git checkout -q -b feature/export
commit "Export to PNG" Cleo
git checkout -q main
git checkout -q -b hotfix/crash
commit "Fix crash on empty repo" Ben
git checkout -q main
merge hotfix/crash
git branch -q -d hotfix/crash
git checkout -q feature/export
commit "Export to SVG" Cleo
git checkout -q main
commit "Docs: usage examples" Ava
git checkout -q -b rogue/rewrite-in-rust
commit "Rewrite everything in Rust" Eli
commit "It compiles (mostly)" Eli
git checkout -q main
commit "Release prep" Ava
git tag v0.3.0

echo "Demo repo ready at $DIR"
