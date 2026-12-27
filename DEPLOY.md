# Hosting the game online

The game can run in two ways.

| Mode | Where | Who reaches what |
|---|---|---|
| Local | Your Mac (`Start Game Night.command`) | Host pages on the Mac only. Phones on the same Wi-Fi. |
| Hosted | A Node host on the internet | Phones from anywhere. Host pages behind one password. |

GitHub Pages cannot run it: the game needs a live server, and Pages only serves files.

## What hosted mode does

- One address serves everything.
- `/play` is open. Players need no password.
- `/host`, `/screen`, `/admin` and `/test` ask for the host password first.
- The server refuses to start without `HOST_PASSWORD` (12 characters or more).
- Five wrong passwords make that visitor wait a minute.
- A sign-in lasts one day, and ends when the server restarts.

## Settings on the host

| Setting | Value | Needed |
|---|---|---|
| `HOST_PASSWORD` | A long password you choose. Set it as a secret on the host. Never commit it. | Yes |
| `HOSTED` | `1` (the Dockerfile sets it) | Yes |
| `SHOW_CONFIG_DATA_DIR` | `/data` (the Dockerfile sets it) | Yes |
| `PORT` | Most hosts set it themselves. The default is `8080`. | No |
| `PUBLIC_URL` | The site's address, such as `https://my-game.example.com`. Only if the QR code shows a wrong address. | No |

## Steps (any host that runs a Dockerfile: Render, Railway, Fly.io)

1. Create a web service from this GitHub repository. Choose Docker. The `Dockerfile` is at the root.
2. Add the secret `HOST_PASSWORD`.
3. Add a disk (volume) mounted at `/data`. Without it the show, its backups and the uploaded pictures and
   sounds are lost each time the host restarts. Free plans often have no disk and sleep when idle.
4. Set the health check to `/health`.
5. Deploy. Open `https://<your address>/host` and sign in.
6. Run one instance only. The room lives in the memory of that one process.

## Railway (the host in use)

- Project `game-night-engine`, service `game`, volume mounted at `/data`.
- Deploy what is in this folder: `railway up --service game --ci` from the repository root.
- Logs: `railway logs --service game`.
- Do not add a `railway.toml`: Railway stops reading that file on 2027-01-01. The Dockerfile at the root is enough.

## Bringing your show over

The show on your Mac (`app/data/show.json`) is not in the repository. A new host starts with the default show.

1. On the Mac, open the admin, section « Avancé », and copy the JSON.
2. On the host, open `/admin`, section « Avancé », paste it and save.
3. Import your pictures and sounds again in the admin (section « Médias »).

## Good to know

- Anyone who has the address can open the player page and join, up to eight players. The host console can
  close the room and remove a player.
- Restarting or redeploying the host ends the game in progress. Do not deploy during a night.
- The repository is public. The default questions, pictures and sounds in it are public too. Your own show
  and uploads stay on the host's disk.

## Trying hosted mode on the Mac

```bash
cd app
npm run build
HOSTED=1 HOSTED_BIND=127.0.0.1 HOST_PASSWORD='a long password here' PORT=8080 npm start
```

Then open `http://127.0.0.1:8080/host`. `npm run check-hosted` checks what is open and what the password guards.
