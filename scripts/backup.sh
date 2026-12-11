#!/usr/bin/env bash
set -euo pipefail

# Script de sauvegarde en une commande :
# 1) Dump Postgres via SUPABASE_DB_URL (Session pooler port 5432 IPv4)
# 2) Export des buckets audio-pending et audio-validated
# IMPORTANT : ne jamais commiter ./backups/ (contient des e-mails utilisateurs).

if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  source ".env"
  set +a
fi

: "${SUPABASE_DB_URL:?SUPABASE_DB_URL doit être défini (URL Session pooler port 5432 IPv4)}"
: "${VITE_SUPABASE_URL:?VITE_SUPABASE_URL doit être défini}"
: "${SUPABASE_SERVICE_ROLE_KEY:?SUPABASE_SERVICE_ROLE_KEY doit être défini}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="backups/mboalang-${TIMESTAMP}"
mkdir -p "${OUT_DIR}/storage/audio-pending" "${OUT_DIR}/storage/audio-validated"

echo "[1/3] Sauvegarde de la base Postgres (Session pooler port 5432)..."
if command -v supabase >/dev/null 2>&1; then
  supabase db dump --db-url "${SUPABASE_DB_URL}" -f "${OUT_DIR}/database.sql"
elif command -v pg_dump >/dev/null 2>&1; then
  pg_dump "${SUPABASE_DB_URL}" --no-owner --no-privileges -f "${OUT_DIR}/database.sql"
else
  echo "Erreur : installez la CLI supabase ou pg_dump pour exécuter la sauvegarde SQL." >&2
  exit 1
fi

echo "[2/3] Export des buckets audio Supabase Storage..."
node -e '
const fs = require("fs");
const path = require("path");

const baseUrl = process.env.VITE_SUPABASE_URL.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const outDir = process.argv[1];
const buckets = ["audio-pending", "audio-validated"];

async function listObjects(bucket, prefix = "") {
  const res = await fetch(`${baseUrl}/storage/v1/object/list/${bucket}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ prefix, limit: 1000, offset: 0 }),
  });
  if (!res.ok) {
    throw new Error(`Échec listage bucket ${bucket}: HTTP ${res.status}`);
  }
  return res.json();
}

async function downloadBucket(bucket, prefix = "") {
  const items = await listObjects(bucket, prefix);
  for (const item of items) {
    const itemPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (!item.id) {
      await downloadBucket(bucket, itemPath);
      continue;
    }
    const dl = await fetch(`${baseUrl}/storage/v1/object/${bucket}/${itemPath}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!dl.ok) {
      throw new Error(`Échec téléchargement ${bucket}/${itemPath}: HTTP ${dl.status}`);
    }
    const target = path.join(outDir, "storage", bucket, itemPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const buf = Buffer.from(await dl.arrayBuffer());
    fs.writeFileSync(target, buf);
  }
}

(async () => {
  for (const b of buckets) {
    await downloadBucket(b);
  }
})();
' "${OUT_DIR}"

echo "[3/3] Compression de l'archive privée..."
ARCHIVE_PATH="backups/mboalang-backup-${TIMESTAMP}.tar.gz"
tar -czf "${ARCHIVE_PATH}" -C "backups" "mboalang-${TIMESTAMP}"
rm -rf "${OUT_DIR}"

echo "Sauvegarde terminée : ${ARCHIVE_PATH} (stockage privé uniquement, jamais commiter)."
