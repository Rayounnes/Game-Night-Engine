#!/bin/zsh

set -u

# The app sits next to this launcher, wherever the project folder is.
APP_DIR="${0:A:h}/app"
HOST_URL="http://127.0.0.1:4173/host"
TV_URL="http://127.0.0.1:4173/screen"
ADMIN_URL="http://127.0.0.1:4173/admin"
PHONE_URL="http://127.0.0.1:4174/play"

cd "$APP_DIR" || exit 1
[[ -t 1 ]] && clear
printf '\nGAME NIGHT - VICE CITY BABY\n\n'

HOST_PID=$(/usr/sbin/lsof -tiTCP:4173 -sTCP:LISTEN 2>/dev/null | head -1)
PHONE_PID=$(/usr/sbin/lsof -tiTCP:4174 -sTCP:LISTEN 2>/dev/null | head -1)

if [[ -n "$HOST_PID" && "$HOST_PID" == "$PHONE_PID" ]]; then
  printf 'The game server is already running.\n\n'
  printf 'Host:       %s\n' "$HOST_URL"
  printf 'Television: %s\n' "$TV_URL"
  printf 'Admin:      %s\n' "$ADMIN_URL"
  printf 'Simulator:  %s\n\n' "$PHONE_URL"
  printf 'You can close this window.\n'
  exit 0
fi

if [[ -n "$HOST_PID" || -n "$PHONE_PID" ]]; then
  printf 'Another app is using port 4173 or 4174.\n'
  printf 'Close that app, then run this launcher again.\n\n'
  printf 'Press any key to close.\n'
  read -k 1
  exit 1
fi

printf 'Keep this window open during the game.\n\n'
npm run serve
STATUS=$?

if [[ $STATUS -ne 0 ]]; then
  printf '\nThe game server stopped with an error.\n'
  printf 'Press any key to close.\n'
  read -k 1
fi

exit $STATUS
