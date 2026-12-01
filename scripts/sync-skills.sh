#!/usr/bin/env bash
# Copies the project skills from .claude/skills (the source) to the folders that GitHub Copilot and
# Cursor read: .github/skills and .cursor/skills.
#
#   bash scripts/sync-skills.sh           copy the skills (run it after you edit a skill)
#   bash scripts/sync-skills.sh --check   change nothing; exit 1 if a copy differs from its source
#
# Only skills whose name starts with "proxiservice-" are managed here: a skill that someone added to
# .github/skills or .cursor/skills by hand under another name is never touched.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

SOURCE=".claude/skills"
TARGETS=(".github/skills" ".cursor/skills")
PREFIX="proxiservice-"

mode="sync"
case "${1:-}" in
  "") ;;
  --check) mode="check" ;;
  *)
    echo "Usage: bash scripts/sync-skills.sh [--check]" >&2
    exit 2
    ;;
esac

if [ ! -d "$SOURCE" ]; then
  echo "Source folder $SOURCE not found." >&2
  exit 2
fi

skills=()
for dir in "$SOURCE"/"$PREFIX"*/; do
  [ -f "${dir}SKILL.md" ] || continue
  skills+=("$(basename "$dir")")
done

if [ "${#skills[@]}" -eq 0 ]; then
  echo "No ${PREFIX}* skill with a SKILL.md found in $SOURCE." >&2
  exit 2
fi

problems=0

for target in "${TARGETS[@]}"; do
  # Copies of skills that no longer exist in the source.
  if [ -d "$target" ]; then
    for dir in "$target"/"$PREFIX"*/; do
      [ -d "$dir" ] || continue
      name="$(basename "$dir")"
      if [ ! -d "$SOURCE/$name" ]; then
        if [ "$mode" = "check" ]; then
          echo "STALE   $target/$name (not in $SOURCE)"
          problems=$((problems + 1))
        else
          rm -rf "$target/$name"
          echo "removed $target/$name (not in $SOURCE)"
        fi
      fi
    done
  fi

  for skill in "${skills[@]}"; do
    if [ "$mode" = "check" ]; then
      if [ ! -d "$target/$skill" ]; then
        echo "MISSING $target/$skill"
        problems=$((problems + 1))
      elif ! diff -r "$SOURCE/$skill" "$target/$skill" > /dev/null; then
        echo "DIFFERS $target/$skill"
        problems=$((problems + 1))
      fi
    else
      mkdir -p "$target"
      rm -rf "${target:?}/$skill"
      cp -R "$SOURCE/$skill" "$target/$skill"
      echo "copied  $SOURCE/$skill -> $target/$skill"
    fi
  done
done

if [ "$mode" = "check" ]; then
  if [ "$problems" -gt 0 ]; then
    echo "The skill copies are out of date. Run: bash scripts/sync-skills.sh" >&2
    exit 1
  fi
  echo "Skill copies are in sync (${#skills[@]} skills, ${#TARGETS[@]} folders)."
fi
