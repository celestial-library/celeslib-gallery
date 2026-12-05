#!/usr/bin/env bash
# Provisions the Cloudflare resources wrangler.json points at, then applies the
# D1 schema. Idempotent: re-running it reuses whatever already exists.
#
#   npx wrangler login      # once, interactive
#   ./scripts/provision-cloud.sh
#
# It never deploys the Worker and never touches secrets.
set -euo pipefail

cd "$(dirname "$0")/.."

DB_NAME="celeslib-gallery"
BUCKET_NAME="celeslib-gallery-assets"
UUID_RE='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'

if ! npx wrangler whoami 2>&1 | grep -qi "associated with the email"; then
  echo "error: wrangler is not authenticated. Run 'npx wrangler login' first." >&2
  exit 1
fi

# --- D1 -------------------------------------------------------------------
echo "==> D1 database: $DB_NAME"
DB_ID="$(npx wrangler d1 list --json 2>/dev/null \
  | python3 -c "import json,sys; rows=json.load(sys.stdin); print(next((r.get('uuid') or r.get('id') for r in rows if r.get('name')=='$DB_NAME'), ''))")"

if [ -z "$DB_ID" ]; then
  echo "    not found, creating"
  CREATE_OUT="$(npx wrangler d1 create "$DB_NAME" 2>&1)"
  echo "$CREATE_OUT" | sed 's/^/    /'
  DB_ID="$(printf '%s' "$CREATE_OUT" | grep -oE "$UUID_RE" | head -1)"
fi

if [ -z "$DB_ID" ]; then
  echo "error: could not determine the D1 database id." >&2
  exit 1
fi
echo "    database_id = $DB_ID"

python3 - "$DB_ID" <<'PY'
import json, sys

db_id = sys.argv[1]
with open('wrangler.json') as fh:
    config = json.load(fh)

dbs = config.setdefault('d1_databases', [])
if not dbs:
    dbs.append({'binding': 'DB', 'database_name': 'celeslib-gallery', 'migrations_dir': 'migrations'})
if dbs[0].get('database_id') == db_id:
    print('    wrangler.json already points at this database')
else:
    dbs[0]['database_id'] = db_id
    with open('wrangler.json', 'w') as fh:
        json.dump(config, fh, indent=2)
        fh.write('\n')
    print('    wrangler.json updated')
PY

# --- R2 -------------------------------------------------------------------
echo "==> R2 bucket: $BUCKET_NAME"
if npx wrangler r2 bucket list 2>/dev/null | grep -qE "(^|[[:space:]])$BUCKET_NAME([[:space:]]|$)"; then
  echo "    already exists"
else
  npx wrangler r2 bucket create "$BUCKET_NAME" | sed 's/^/    /'
fi

# --- schema ---------------------------------------------------------------
echo "==> applying migrations to the remote database"
npx wrangler d1 migrations apply "$DB_NAME" --remote | sed 's/^/    /'

cat <<'EOF'

Done. Remaining steps are secrets only you can supply:

  npx wrangler secret put CLERK_SECRET_KEY
  npx wrangler secret put PUBLIC_CLERK_PUBLISHABLE_KEY   # or set it in wrangler.json vars
  npx wrangler secret put RATE_LIMITER                   # only if you replace the simple limiter

Then flip the vars in wrangler.json for production:
  PUBLIC_SITE_URL=https://<your-domain>
  LOCAL_DEV_MODE=false
EOF
