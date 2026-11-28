# Skiff Screen on a host of your own

The Skiff Editor's Screen tab as a page of its own: the unit's screen and, with Controls, its panel, live and in
high resolution. This folder makes it and serves it.

There is **one site folder**, `web/live/site/`, and two things to do with it:

```
checkout ──(1)──> web/live/site/ ──(2a)──> any static host (Cloudflare Pages, ...): upload the folder
                                 ──(2b)──> skiff-screen-arm64.tar: an image holding the same folder, for a Raspberry Pi
```

What a server does with it: it hands out files. Nothing of Skiff runs there. The page runs in the browser, talks
to the unit over Web MIDI and draws the screen with a copy of Skiff that comes with it.

- The **FM-1 is plugged into the computer the browser runs on** (USB), not into the server.
- The browser is **Chrome or Edge** (Web MIDI with SysEx).
- The copy is one firmware version (the checkout's). The **unit has to run the same version**; after a firmware
  update, do step 1 again and then 2a or 2b.
- The page can be **installed** (Chrome, Edge: Install in the address bar) and then needs no network and no server:
  only the unit.
- **Nothing is kept on the server.** It only hands out the files. What the page keeps (the installed copy of
  itself, whether Controls was ticked) and what it makes (a recording: Record sound saves a 24-bit WAV of what the
  unit plays) stays in the browser and on the computer it runs on.

| File here | What |
| --- | --- |
| `site.Dockerfile` | step 1: builds `site/` from the checkout, nothing installed but Docker |
| `site/` | the site (made by step 1; not in git) |
| `Dockerfile` | step 2b: Caddy + `Caddyfile` + `site/`, as an image |
| `Caddyfile` | how Caddy serves it: https with its own certificate, and plain http |
| `compose.yaml` | on the Pi: runs that image |

## 1. Build the site folder

On your computer, in the checkout's top folder. Needs Docker and nothing else.

```
docker build -f web/live/site.Dockerfile --build-arg SOURCE_COMMIT=$(git rev-parse HEAD) --build-arg SOURCE_URL=https://github.com/YOU/skiff --output type=tar,dest=web/live/site.tar .
```

then unpack the archive as `web/live/site/`, emptying an older one first:

```
# PowerShell
Remove-Item -Recurse -Force web/live/site -ErrorAction Ignore; mkdir web/live/site | Out-Null; tar -xf web/live/site.tar -C web/live/site
# bash
rm -rf web/live/site && mkdir -p web/live/site && tar -xf web/live/site.tar -C web/live/site
```

`SOURCE_URL` is where the source of what you build is published (your fork, with that commit pushed); leave both
`--build-arg`s out for an unchanged checkout of Skiff. The first run downloads the Emscripten image (about 800 MB)
and takes a few minutes. The folder is about 3.3 MB: the page, the copies of Skiff, the fonts, the licences and
`SOURCE.txt`. It is the same whatever machine built it.

(With the build tools installed, `node web/make_live.mjs web/live/site` after `./build.sh` and `web/emu/build.sh`
makes the same folder, file for file, without Docker: BUILDING.md.)

## 2a. A static host

Upload `web/live/site/` as it is. Cloudflare Pages: Workers & Pages, Create, Pages, Upload assets; or
`npx wrangler pages deploy web/live/site --project-name skiff-screen`. Such a host brings a real certificate, so
there is nothing to set up for https. Nothing below this line is needed for it.

## 2b. A Raspberry Pi on your own network

### The one thing to know first: https

Browsers give Web MIDI only to a page in a *secure context*: `https://…`, or `http://localhost`. A plain
`http://192.168.1.50` is neither, and there Connect finds nothing. So the image serves https with a certificate
from an authority of its own (Caddy's), and each computer that opens the page is told once to trust that authority
(step 6). Two other ways are at the end.

### 3. Make the image (on your computer)

From the folder of step 1, for the Pi's kind of processor. A Raspberry Pi 4 with a 64-bit system (Ubuntu Server
LTS is one; `uname -m` on the Pi says `aarch64`) is `linux/arm64`:

```
docker build --platform linux/arm64 -t skiff-screen:latest web/live
docker save skiff-screen:latest -o skiff-screen-arm64.tar
```

The image is Caddy plus the folder, copied as it is: no program is run while it is made, so an Intel or AMD
computer makes an ARM image directly. The first run downloads Caddy's image for ARM (about 25 MB). The result is
`skiff-screen-arm64.tar`, about 65 MB. (A 32-bit system on the Pi, `armv7l`: `--platform linux/arm/v7`.)

### 4. Bring it to the Pi

One folder on the Pi, here `~/skiff-screen`, holds the image's archive and `compose.yaml`. With `ubuntu` the Pi's
user and `192.168.1.50` its address (`hostname -I` on the Pi says it):

```
ssh ubuntu@192.168.1.50 "mkdir -p ~/skiff-screen"
scp skiff-screen-arm64.tar web/live/compose.yaml ubuntu@192.168.1.50:~/skiff-screen/
ssh ubuntu@192.168.1.50 "docker load -i ~/skiff-screen/skiff-screen-arm64.tar"
```

The last line answers `Loaded image: skiff-screen:latest`.

### 5. Say how the Pi is reached, and start it

On the Pi, in `~/skiff-screen`, make a file `.env`:

```
SKIFF_HOSTS=192.168.1.50
SKIFF_HTTPS_PORT=443
SKIFF_HTTP_PORT=80
```

- `SKIFF_HOSTS`: everything the browsers will type for the Pi, comma separated. Its address always works; give the
  Pi a fixed one in your router, since the certificate is made for exactly what stands here. A name too if your
  network resolves one (`SKIFF_HOSTS=192.168.1.50, skiff.home.arpa`). `something.local` names need
  `avahi-daemon` on the Pi, which Ubuntu Server does not install by itself (`sudo apt install avahi-daemon`).
- The ports: 443 and 80 unless something on the Pi has them already (Pi-hole, another web server). Then take others,
  `8443` and `8080`, and add the port to the address: `https://192.168.1.50:8443/`.

Then:

```
cd ~/skiff-screen
docker compose up -d
docker compose logs --tail 20        # "serving initial configuration", and no "address already in use"
curl http://localhost/SOURCE.txt     # (with :8080 if you changed the port) which Skiff this is
```

It starts again by itself after a reboot (`restart: unless-stopped`).

### 6. Trust the certificate, once per computer

The container made its own certificate authority when it first started. Fetch its root certificate (public, not a
secret) from the Pi:

```
ssh ubuntu@192.168.1.50 "cd ~/skiff-screen && docker compose cp skiff-screen:/data/caddy/pki/authorities/local/root.crt ./skiff-root.crt"
scp ubuntu@192.168.1.50:~/skiff-screen/skiff-root.crt .
```

and tell the computer to trust it:

- **Windows** (PowerShell): `Import-Certificate -FilePath skiff-root.crt -CertStoreLocation Cert:\CurrentUser\Root`
  and confirm the dialog; or double-click the file, Install Certificate, "Trusted Root Certification Authorities".
- **macOS**: double-click it (Keychain Access), then open it there and set Trust to "Always Trust".
- **Linux**: `sudo cp skiff-root.crt /usr/local/share/ca-certificates/ && sudo update-ca-certificates`; Chrome keeps
  its own list too: Settings, Privacy and security, Security, Manage certificates, Authorities, Import.

Close every Chrome window and open it again. The authority lives in the `caddy_data` volume and stays the same
across restarts and new images; only removing that volume (`docker compose down -v`) makes a new one, to be
trusted again. The certificates it hands the browser are short-lived and renewed by themselves, so the Pi's clock
has to be right (Ubuntu sets it from the network).

### 7. Use it

Open `https://192.168.1.50/` (what stands in `SKIFF_HOSTS`). The address bar shows a normal padlock. Then Connect,
allow MIDI, and Start. Controls draws the panel round the screen; Full screen fills the display.

**As an app.** The address bar offers Install (a screen with an arrow); the menu has it too (Cast, save and share,
Install page as app). The page then opens in a window of its own and keeps all its files on that computer: it
works with the Pi switched off and away from home.

### A new build

Steps 1, 3 and 4 again (the folder, the image, `scp` and `docker load`), then on the Pi `docker compose up -d`: it
starts the new image, and the certificate authority stays. A browser that already has the page takes the new build
in the background and shows it the next time the page is opened: close its windows (the installed app too) and
open it again.

### When it does not work

- **Connect finds no unit, or no MIDI question comes**: the page is not in a secure context. The address must start
  with `https://` and show no certificate warning (step 6 done, Chrome restarted, the address typed is one of
  `SKIFF_HOSTS`).
- **"Your connection is not private"**: the certificate is not trusted on this computer yet (step 6), or what you
  typed is not in `SKIFF_HOSTS` (add it to `.env`, then `docker compose up -d`).
- **"address already in use" in the logs**: another program has the port (step 5).
- **`no matching manifest` or `exec format error` on the Pi**: the image is for another processor (step 3:
  `uname -m` on the Pi).
- **The unit is found but another program has it**: on Windows a MIDI port is usually one program's at a time.
  Close the DAW's MIDI input for the FM-1 (its USB audio is not concerned).
- **The screen starts but drifts, or the status line says it is out of step**: the unit's firmware is not the
  version the folder was built from (`SOURCE.txt` on the site says which).
- **The screen stood still after the computer slept**: the page says so; press Start again.

### Other ways to the secure context

- **No certificate, one browser**: open the plain address, `http://192.168.1.50/`, and in that Chrome open
  `chrome://flags/#unsafely-treat-insecure-origin-as-secure`, enter `http://192.168.1.50` (with the port if it is
  not 80), set it to Enabled and relaunch. Chrome shows a warning bar about the flag at each start.
- **A reverse proxy you already run** (Traefik, Nginx Proxy Manager, Caddy with a domain of yours and real
  certificates): point it at this container's port 80 and leave step 6 out.

## What is published with it

Skiff is GPL-3.0-only. The folder carries the licence texts and `SOURCE.txt`, which names the source of exactly
that build and its commit. On your own network that is all there is to it. If you put the folder where others can
load it (2a), the source it names has to be there for them too: your fork, with that commit pushed.
