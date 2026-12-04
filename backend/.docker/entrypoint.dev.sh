#!/bin/bash

cd /usr/src/app/backend
if [ ! -f '.env.dev' ]; then
  cp .env.example .env.dev
fi

# The compose file's install service has installed the workspace
# Prisma 7 generates the client only when asked, not on install or migrate
bun run generate
# Applies the migrations; new ones are made on the host (bun run migrate)
bun run migrate:deploy
# Prisma 7 never seeds on migrate; the seed skips a database that has data
bun run seed
# Bun restarts the API when a file it loaded changes: its own sources or the
# contracts' build
bun run start:dev
