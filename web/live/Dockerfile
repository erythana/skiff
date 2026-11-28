# SPDX-License-Identifier: GPL-3.0-only
# The live screen's server: Caddy, its configuration and the folder beside this file (site/: web/make_live.mjs's or
# site.Dockerfile's), and nothing else. The folder is taken as it is, so what this image serves is, file for file,
# what the same folder is on any other static host. No step runs in it, so a computer builds it for another kind of
# machine without emulating one: for a Raspberry Pi 4 (64 bit),
#   docker buildx build --platform linux/arm64 -t skiff-screen:latest --output type=docker,dest=skiff-screen-arm64.tar web/live
# and on the Pi `docker load -i skiff-screen-arm64.tar`, then compose.yaml (README.md here).
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY site /srv
EXPOSE 80 443
