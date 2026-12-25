# The self-hostable formancy server.
#
# Built from the repository root, because a pnpm workspace package cannot be
# built without its lockfile and its sibling packages:
#
#   docker build -f packages/server/Dockerfile -t formancy/server .

# ---------------------------------------------------------------- build stage
# Node 26.15.1, the newest 26, the active LTS line, and the first 26 without
# CVE-2026-143945, by which JSON anybody sends corrupts the server's memory, so
# never an older 26 than this. On Alpine 3.25, at the digest of the tag's
# multi-platform index, read from the registry's Docker-Content-Digest on
# 2026-12-22: the tag's build of that day, on Alpine 3.25.1. One exact release in
# both stages, so the image a release builds is the one CI built, and a newer Node
# or a rebuild of its tag is a change of two lines here;
# apps/docs/src/compatibility.test.ts holds it to the range formancy declares, to a
# Node the node job runs the server's suites on, and past that flaw (0257, 0259).
FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /repo

# Node 25 and later ship no corepack, so pnpm is installed by npm, at the
# version the root package.json pins, which the same test holds this line to,
# and with no install script of its own.
RUN npm install --global --ignore-scripts pnpm@12.30.1

# The manifests and the lockfile first, so that a change to source code does not
# invalidate the dependency layer. This is most of the build time.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/spec/package.json          packages/spec/
COPY packages/challenge/package.json     packages/challenge/
COPY packages/expressions/package.json   packages/expressions/
COPY packages/core/package.json          packages/core/
COPY packages/builder-core/package.json  packages/builder-core/
COPY packages/server-core/package.json   packages/server-core/
COPY packages/server/package.json        packages/server/
# What the admin is built from beside those (0291).
COPY packages/themes/package.json        packages/themes/
COPY packages/react/package.json         packages/react/
COPY packages/builder-react/package.json packages/builder-react/
COPY apps/admin/package.json             apps/admin/

# --ignore-scripts: nothing in the server's dependency graph needs a postinstall
# to function, and a build that runs arbitrary install scripts from the network
# is a supply-chain surface for no benefit here.
RUN pnpm install --frozen-lockfile --ignore-scripts \
      --filter @formancy/server... --filter @formancy/admin... --filter .

COPY LICENSE NOTICE tsconfig.base.json monaco-from-this-site.ts ./
COPY scripts/ scripts/
COPY packages/spec/        packages/spec/
COPY packages/challenge/   packages/challenge/
COPY packages/expressions/ packages/expressions/
COPY packages/core/        packages/core/
# The briefings the server writes for each kind of model request (0165).
COPY packages/builder-core/ packages/builder-core/
COPY packages/server-core/ packages/server-core/
COPY packages/server/      packages/server/
COPY packages/themes/      packages/themes/
COPY packages/react/       packages/react/
COPY packages/builder-react/ packages/builder-react/
COPY apps/admin/           apps/admin/
# What a new form can start from there (0298).
COPY templates/            templates/

RUN pnpm --filter @formancy/server... --filter @formancy/admin... build

# `pnpm deploy` resolves the workspace links into a self-contained tree, so the
# runtime stage needs neither pnpm nor the rest of the repository.
RUN pnpm --filter @formancy/server --prod deploy /app

# -------------------------------------------------------------- runtime stage
# The build stage's Node, at the same digest.
FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS runtime
WORKDIR /app

# Nothing here needs to write to its own filesystem, and nothing needs root.
# node:alpine already provides an unprivileged `node` user.
COPY --from=build --chown=node:node /app /app
# The admin, which main.ts serves at /admin/ from beside dist unless FORMANCY_ADMIN is off (0291).
COPY --from=build --chown=node:node /repo/apps/admin/dist /app/admin

USER node

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4380 \
    # The pure-JavaScript ReDoS analyser. The alternatives are a 23 MB JVM jar
    # and per-platform native binaries, neither of which belongs in a container
    # for one static check at publish time.
    RECHECK_BACKEND=pure

EXPOSE 4380

# DATABASE_URL and FORMANCY_AUTH_SECRET have no defaults on purpose: a server
# that starts with a well-known signing key is worse than one that refuses to
# start. See packages/server/src/main.ts.

# Hits a real route rather than a synthetic one, so the check fails if the app
# is up but not serving. 404 is a healthy answer from an empty installation —
# what matters is that something answered.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4380)+'/f/__health').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.mjs"]
