#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [[ $# != 1 || -z "${1//[[:space:]]/}" ]]; then
  echo 'Usage: ./gpush.sh "Your commit message"' >&2
  exit 1
fi

branch=$(git branch --show-current)
if [[ -z "$branch" ]]; then
  echo 'Cannot push from a detached HEAD. Check out a branch first.' >&2
  exit 1
fi

changes=$(git status --porcelain --untracked-files=all)
if [[ -z "$changes" ]]; then
  echo 'No changes to commit.'
  exit 0
fi

# The UI and API share one release stamp. Keep a version already set for deployment.
app_changes=$(git status --porcelain --untracked-files=all -- frontend backend ':!frontend/src/version.ts')
if [[ -n "$app_changes" ]]; then
  if git diff --quiet HEAD -- frontend/src/version.ts; then
    version=$(bash deploy/bump-version.sh)
    echo "Synova version $version"
  else
    echo 'Keeping the existing version change.'
  fi
fi

# Stage everything, check the staged files, commit and push to the same branch.
bash deploy/publish-source.sh "$1" "$branch"
