[kiro-rayanzer]

# GAME NIGHT - VICE CITY BABY

A game-night application for January 1, 2027. It runs on the host's Mac for players on the same Wi-Fi, or online on a Node host behind a host password. See [DEPLOY.md](DEPLOY.md) for the online mode.

## Current milestone

The first playable foundation includes:

- Local host console
- Big-screen lobby
- QR code for phones
- French player join form
- Eight player limit
- Live player list
- Local avatar selection
- Private Wi-Fi access
- Host routes blocked from guest devices

## Start the game

```bash
cd app
npm run serve
```

The terminal prints three local links:

- Host controls: `http://127.0.0.1:4173/host`
- Television screen: `http://127.0.0.1:4173/screen`
- Guest join page: the Mac's current private Wi-Fi address

The host and television pages stay on the Mac. Guest phones can only open the join page.

## iOS Simulator testing

The server provides a loopback-only phone page for Xcode's iOS Simulator:

```text
http://127.0.0.1:4174/play
```

Boot the simulator and open that URL:

```bash
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer \
  xcrun simctl openurl booted http://127.0.0.1:4174/play
```

The simulator joins the same live room as the host and television pages.

## Stop the game

Press `Control-C` in the terminal running the server.

## Checks

```bash
cd app
npm run lint
npm run build
npm audit --audit-level=high
```

## Project brief

See `GAME NIGHT - VICE CITY BABY.md` for the event plan.
