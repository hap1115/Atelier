#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20以降をインストールしてください: https://nodejs.org/"
  read -r _
  exit 1
fi
(sleep 1; open http://127.0.0.1:4173) &
npm start
