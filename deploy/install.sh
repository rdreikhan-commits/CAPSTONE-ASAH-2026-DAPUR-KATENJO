#!/usr/bin/env bash
# Pasang / perbarui aplikasi di komputer ini sebagai service systemd milik user (tanpa sudo).
# Aman dijalankan berulang: data dan kunci yang sudah ada tidak ditimpa.
#
# Pakai: deploy/install.sh
# Syarat: node, npm, uv, rsync, curl, openssl.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
PREFIX="$HOME/deploy/dapoer-katendjo"
UNITS="$HOME/.config/systemd/user"

for cmd in node npm uv rsync curl openssl; do
  command -v "$cmd" >/dev/null || { echo "Perintah '$cmd' belum terpasang"; exit 1; }
done

umask 077
mkdir -p "$PREFIX"/{app,data/olsera,backups} "$UNITS"

echo "==> Menyalin kode"
rsync -a --delete \
  --exclude .git --exclude node_modules --exclude dist --exclude .env \
  --exclude 'ai-engineering/raw' --exclude 'ai-engineering/work' \
  --exclude '__pycache__' --exclude '.pytest_cache' \
  "$REPO/" "$PREFIX/app/"

# Data awal disalin sekali saja; setelah itu data produksi hidup di $PREFIX/data
[ -f "$PREFIX/data/db.json" ] || cp "$REPO/data/db.json" "$PREFIX/data/db.json"

if [ ! -f "$PREFIX/env" ]; then
  echo "==> Membuat kunci rahasia di $PREFIX/env"
  api_key="$(openssl rand -hex 24)"
  cat > "$PREFIX/env" <<EOF
OWNER_CHAT_KEY=$(openssl rand -hex 16)
AI_API_KEY=$api_key
AI_RECOMMENDER_KEY=$api_key
EOF
fi

# Kunci sesi login, kunci Data Science, dan wajib ganti PIN bawaan. Ditambahkan bila belum ada
# (instalasi lama juga ikut mendapatkannya). Tanpa AUTH_SECRET semua staf keluar setiap service dimulai ulang.
grep -q '^AUTH_SECRET=.' "$PREFIX/env" || echo "AUTH_SECRET=$(openssl rand -hex 32)" >> "$PREFIX/env"
grep -q '^DS_INGEST_KEY=.' "$PREFIX/env" || echo "DS_INGEST_KEY=$(openssl rand -hex 24)" >> "$PREFIX/env"
grep -q '^REQUIRE_PIN_CHANGE=' "$PREFIX/env" || echo "REQUIRE_PIN_CHANGE=1" >> "$PREFIX/env"

# Pengaturan model bahasa (bukan rahasia). Ditambahkan bila belum ada; kunci diisi lewat `katendjo llm-key`
for line in LLM_PROVIDER=openrouter OPENROUTER_MODEL=deepseek/deepseek-v4.1-flash-1214; do
  grep -q "^${line%%=*}=" "$PREFIX/env" || echo "$line" >> "$PREFIX/env"
done

echo "==> Membangun frontend"
(cd "$PREFIX/app" && npm ci --no-audit --no-fund && npm run build)

echo "==> Menyiapkan Python"
[ -x "$PREFIX/venv/bin/python" ] || uv venv --python 3.12 "$PREFIX/venv"
uv pip install --python "$PREFIX/venv/bin/python" -q \
  -r "$PREFIX/app/ai-engineering/requirements-api.txt" 'pandas>=2.2' 'openpyxl>=3.1'

if [ ! -f "$PREFIX/data/sales.db" ] && compgen -G "$REPO/ai-engineering/raw/Item Penjualan*.xlsx" >/dev/null; then
  echo "==> Membangun data penjualan"
  "$PREFIX/app/deploy/katendjo" update-sales "$REPO/ai-engineering/raw"
fi

echo "==> Memasang service"
cp "$REPO"/deploy/systemd/* "$UNITS/"
systemctl --user daemon-reload
systemctl --user enable katendjo-ai katendjo-web katendjo-backup.timer
systemctl --user restart katendjo-ai katendjo-web
systemctl --user start katendjo-backup.timer
for url in http://127.0.0.1:8000/health http://127.0.0.1:3500/api/v1/health; do
  curl -sf -o /dev/null --retry 30 --retry-delay 1 --retry-connrefused "$url" || echo "PERHATIAN: $url belum merespons"
done

echo "==> Selesai. Cek dengan: $PREFIX/app/deploy/katendjo status"
grep -q '^OPENROUTER_API_KEY=.' "$PREFIX/env" ||
  echo "CATATAN: kunci OpenRouter belum diisi, chatbot memakai kata kunci. Isi dengan: $PREFIX/app/deploy/katendjo llm-key"
[ "$(loginctl show-user "$USER" -p Linger --value)" = yes ] ||
  echo "PERHATIAN: jalankan 'loginctl enable-linger' agar service hidup sebelum login."
