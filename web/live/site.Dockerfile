# SPDX-License-Identifier: GPL-3.0-only
# The live screen's folder (web/make_live.mjs) built from this checkout with nothing installed but Docker: the
# generators (Python, Pillow, fontTools), the copies of Skiff (Emscripten), then the folder, handed out as an archive:
#   docker build -f web/live/site.Dockerfile --build-arg SOURCE_COMMIT=$(git rev-parse HEAD) --output type=tar,dest=web/live/site.tar .
# and unpacked beside this file as site/ (README.md here). That folder is the site: put it on any static host as it
# is, or let the Dockerfile beside this one wrap it with a web server.
# SOURCE_URL: where this checkout's source is published (SOURCE.txt names it; default: Skiff's own repository).
# The folder is the same whatever machine builds it (a page, WebAssembly, fonts).
ARG EMSDK=latest
FROM emscripten/emsdk:${EMSDK} AS build
RUN apt-get update \
 && apt-get install -y --no-install-recommends libfribidi0 \
 && rm -rf /var/lib/apt/lists/* \
 && pip3 install --break-system-packages --no-cache-dir Pillow fonttools
WORKDIR /src
COPY . .
ARG SOURCE_URL=https://github.com/illuminus5/skiff
ARG SOURCE_COMMIT=
RUN python3 -c "import sys; sys.path.insert(0, 'tools'); import build; build.generate()" \
 && sh web/emu/build.sh \
 && SOURCE_COMMIT="$SOURCE_COMMIT" node web/make_live.mjs /site "$SOURCE_URL"

FROM scratch AS site
COPY --from=build /site /
