# Skiff Screen on your own network

The Skiff Editor's Screen tab as a page of its own (the unit's screen and, with Controls, its panel, live and in
high resolution), served from a machine of yours: a Raspberry Pi with Docker Compose, or anything else that runs a
container.

What the server does: it hands out files. Nothing of Skiff runs on it. The page runs in the browser, talks to the
unit over Web MIDI and draws the screen with a copy of Skiff that comes with it.

- The **FM-1 is plugged into the computer the browser runs on** (USB), not into the Pi.
- The browser is **Chrome or Edge** (Web MIDI with SysEx).
- The copy is one firmware version (the checkout the folder was built from). The **unit has to run the same
  version**; after a firmware update, build the folder again (step 1) and copy it over.

## The one thing to know first: https

Browsers give Web MIDI only to a page in a *secure context*: `https://…`, or `http://localhost`. A plain
`http://raspberrypi.local` is neither, and there Connect finds nothing. Three ways to deal with it:

| | How | For |
| --- | --- | --- |
| A | The container serves https with a certificate from its own authority; each computer is told once to trust that authority (step 5). | the normal case; this manual |
| B | Plain http, and Chrome is told to treat that one address as secure (a flag, per browser: "Without a certificate" below). | a quick try, one computer |
| C | You already run a reverse proxy with real certificates (Traefik, Nginx Proxy Manager, Caddy with a domain of yours): point it at this container's port 80. | an existing setup |

## 1. Build the folder (on your computer)

Needs Docker and this checkout, nothing else. In the checkout's top folder:

```
docker build -f web/live/Dockerfile --build-arg SOURCE_COMMIT=$(git rev-parse HEAD) --build-arg SOURCE_URL=https://github.com/YOU/skiff --output type=tar,dest=skiff-screen.tar .
```

`SOURCE_URL` is where the source of what you build is published (your fork); leave both `--build-arg`s out for an
unchanged checkout of Skiff. The first run downloads the Emscripten image (about 800 MB) and takes a few minutes;
later runs are quick. The result, `skiff-screen.tar` (about 3.5 MB), is the whole site: the page, the copies of Skiff,
the fonts, the licences and `SOURCE.txt`. It is the same whatever machine built it, so a PC can build what a Pi
serves.

(With the build tools installed, `node web/make_live.mjs web/live/site` after `./build.sh` and `web/emu/build.sh`
makes the same folder without Docker: BUILDING.md.)

## 2. Copy it to the Pi

Three things go into one folder on the Pi, here `~/skiff-screen`: the archive's contents as `site/`, `compose.yaml`
and `Caddyfile`. From the checkout's top folder (change `pi@raspberrypi.local` to your user and Pi):

```
ssh pi@raspberrypi.local "mkdir -p ~/skiff-screen/site"
scp skiff-screen.tar web/live/compose.yaml web/live/Caddyfile pi@raspberrypi.local:~/skiff-screen/
ssh pi@raspberrypi.local "cd ~/skiff-screen && rm -rf site/* && tar -xf skiff-screen.tar -C site"
```

## 3. Say how the Pi is reached

On the Pi, in `~/skiff-screen`, make a file `.env`:

```
SKIFF_HOSTS=raspberrypi.local, 192.168.1.50
SKIFF_HTTPS_PORT=443
SKIFF_HTTP_PORT=80
```

- `SKIFF_HOSTS`: every name the browsers will type for the Pi, comma separated: its host name (`hostname` on the Pi
  says it; on the network usually that plus `.local`) and, if you like, its address (`hostname -I`). The
  certificate is made for exactly these.
- The ports: 443 and 80 unless something on the Pi has them already (Pi-hole, another web server). Then take others,
  `8443` and `8080`, and add the port to the address later: `https://raspberrypi.local:8443/`.

## 4. Start it

```
cd ~/skiff-screen
docker compose up -d
docker compose logs --tail 20        # "serving initial configuration", and no "address already in use"
```

It starts again by itself after a reboot (`restart: unless-stopped`). A first check from the Pi itself, with no
certificate in the way: `curl http://localhost/SOURCE.txt` (with `:8080` if you changed the port) prints which
Skiff this is.

## 5. Trust the certificate, once per computer

The container made its own certificate authority when it first started. Fetch its root certificate (public, not a
secret) from the Pi:

```
ssh pi@raspberrypi.local "cd ~/skiff-screen && docker compose cp skiff-screen:/data/caddy/pki/authorities/local/root.crt ./skiff-root.crt"
scp pi@raspberrypi.local:~/skiff-screen/skiff-root.crt .
```

and tell the computer to trust it:

- **Windows** (PowerShell): `Import-Certificate -FilePath skiff-root.crt -CertStoreLocation Cert:\CurrentUser\Root`
  and confirm the dialog; or double-click the file, Install Certificate, "Trusted Root Certification Authorities".
- **macOS**: double-click it (Keychain Access), then open it there and set Trust to "Always Trust".
- **Linux**: `sudo cp skiff-root.crt /usr/local/share/ca-certificates/ && sudo update-ca-certificates`; Chrome keeps
  its own list too: Settings, Privacy and security, Security, Manage certificates, Authorities, Import.

Close every Chrome window and open it again. The authority lives in the `caddy_data` volume and stays the same
across restarts and updates; only removing that volume (`docker compose down -v`) makes a new one, to be trusted
again.

## 6. Use it

Open `https://raspberrypi.local/` (the name from `SKIFF_HOSTS`). The address bar shows a normal padlock. Then
Connect, allow MIDI, and Start. Controls draws the panel round the screen; Full screen fills the display.

**As an app, without the network.** In Chrome or Edge the address bar offers Install (a screen with an arrow); the
menu has it too (Cast, save and share, Install page as app). The page then opens in a window of its own and keeps
all its files on that computer: it works with the Pi switched off and away from home. Only the unit is needed.

## A new build

Do step 1 again, then step 2's last two lines (`scp` the archive, extract it over `site/`). The container needs no
restart. A browser that already has the page takes the new build in the background and shows it the next time the
page is opened: close its windows (the installed app too) and open it again.

## Without a certificate (way B)

Leave step 5 out and open the plain address, `http://raspberrypi.local/`. In that Chrome, open
`chrome://flags/#unsafely-treat-insecure-origin-as-secure`, enter `http://raspberrypi.local` (with the port if it
is not 80), set it to Enabled and relaunch. Chrome shows a warning bar about the flag at each start; it applies to
this browser on this computer only.

## When it does not work

- **Connect finds no unit, or no MIDI question comes**: the page is not in a secure context. The address must start
  with `https://` and show no certificate warning (step 5 done, Chrome restarted, the name typed is one of
  `SKIFF_HOSTS`), or be way B's.
- **"Your connection is not private"**: the certificate is not trusted on this computer yet (step 5), or the name
  in the address is not in `SKIFF_HOSTS` (add it to `.env`, then `docker compose up -d`).
- **`raspberrypi.local` is not found**: use the Pi's address instead, in `SKIFF_HOSTS` and in the browser.
- **"address already in use" in the logs**: another program has the port (step 3).
- **The screen starts but drifts, or the status line says it is out of step**: the unit's firmware is not the
  version the folder was built from (`SOURCE.txt` on the site says which).
- **The screen stood still after the computer slept**: the page says so; press Start again.

## What is published with it

Skiff is GPL-3.0-only. The folder carries the licence texts and `SOURCE.txt`, which names the source of exactly
that build and its commit. On your own network that is all there is to it. If you put the folder where others can
load it, the source it names has to be there for them too (your fork, with that commit pushed).
