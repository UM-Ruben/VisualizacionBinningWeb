#!/usr/bin/env bash
set -euo pipefail

REPO_NAME=${1:-VisualizacionBinningWeb}
VISIBILITY=${2:-public}

if command -v gh >/dev/null 2>&1; then
  echo "gh CLI detected. Will attempt to create repository $REPO_NAME and push."
  echo "If you haven't authenticated, run: gh auth login"
  read -p "Proceed to create and push repo $REPO_NAME (y/N)? " -r
  if [[ $REPLY =~ ^[Yy]$ ]]; then
    gh repo create "$REPO_NAME" --$VISIBILITY --source=. --remote=origin --push
    echo "Repository created and code pushed. You can find it at: https://github.com/$(gh api user --jq .login)/$REPO_NAME"
  else
    echo "Cancelled. You can create the repo manually in GitHub and then run: git remote add origin <URL>; git push -u origin main"
  fi
else
  echo "gh CLI not found. Follow these steps to publish this repository:\n"
  echo "1) Create a new repository on GitHub (https://github.com/new) named: $REPO_NAME"
  echo "2) Add remote and push locally from this folder:\n"
  echo "   git remote add origin https://github.com/<YOUR_USER>/$REPO_NAME.git"
  echo "   git push -u origin main"
  echo "\n(Optionally, install GitHub CLI: https://cli.github.com/)"
fi
