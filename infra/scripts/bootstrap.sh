#!/bin/bash
# Bootstrap of the integrator EC2 (Ubuntu). Run from AWS CloudShell after SSH-ing in:
#   curl -fsSLO https://raw.githubusercontent.com/Isaacjbar/integradora-gpds/prod/infra/scripts/bootstrap.sh
#   sudo bash bootstrap.sh
# Idempotent: re-running keeps existing secrets and just re-applies the stack.
set -euo pipefail

DOMAIN_PROD="${DOMAIN_PROD:-integradora.levsek.com.mx}"
DOMAIN_TEST="${DOMAIN_TEST:-test-integradora.levsek.com.mx}"
LE_EMAIL="${LE_EMAIL:-isaac@levsek.com.mx}"
GITHUB_USER="${GITHUB_USER:-Isaacjbar}"
REPO_URL="${REPO_URL:-https://github.com/Isaacjbar/integradora-gpds.git}"
APP_DIR=/opt/integradora
SECRETS_DIR=/opt/integradora-secrets
INFRA_ENV="$SECRETS_DIR/infra.env"

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "${1:-24}"; }

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }

# ---------------------------------------------------------------- 1. Git + Docker (same steps as the course notes)
log "Installing Git and Docker"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y git ca-certificates curl gnupg lsb-release openssl dnsutils
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
usermod -aG docker ubuntu 2>/dev/null || true
git --version; docker --version; docker compose version

# ---------------------------------------------------------------- 2. Swap (t2/t3.micro have 1 GB RAM)
if ! swapon --show | grep -q swapfile; then
  log "Creating 2 GB swap"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ---------------------------------------------------------------- 3. Code
log "Cloning $REPO_URL (branch prod)"
if [ -d "$APP_DIR/.git" ]; then git -C "$APP_DIR" fetch origin && git -C "$APP_DIR" checkout prod && git -C "$APP_DIR" pull --ff-only origin prod
else git clone --branch prod "$REPO_URL" "$APP_DIR"; fi

# ---------------------------------------------------------------- 4. Secrets (outside the repo)
mkdir -p "$SECRETS_DIR"; chmod 700 "$SECRETS_DIR"
if [ ! -f "$INFRA_ENV" ]; then
  log "Generating secrets"
  GITHUB_TOKEN="${GITHUB_TOKEN:-}"
  if [ -z "$GITHUB_TOKEN" ] && [ -r /dev/tty ]; then
    read -r -s -p "GitHub token for Jenkins (Enter to skip, repo is public): " GITHUB_TOKEN < /dev/tty || true; echo
  fi
  ADMIN_EMAIL="admin@integradora.mx"
  ADMIN_PASS="Admin$(rand 10)9"
  {
    echo "DOMAIN_PROD=$DOMAIN_PROD"
    echo "DOMAIN_TEST=$DOMAIN_TEST"
    echo "JENKINS_ADMIN_PASSWORD=$(rand 16)"
    echo "JENKINS_URL=http://$DOMAIN_PROD:8080/"
    echo "GITHUB_USER=$GITHUB_USER"
    echo "GITHUB_TOKEN=${GITHUB_TOKEN:-none}"
    echo "REPO_URL=$REPO_URL"
    echo "ENVFILES_DIR=$SECRETS_DIR/envfiles"
    echo "MYSQL_ROOT_PASSWORD=$(rand 24)"
    for p in P1 P2 P3; do for e in TEST PROD; do echo "MYSQL_PW_${p}_${e}=$(rand 20)"; done; done
    echo "SEED_ADMIN_EMAIL=$ADMIN_EMAIL"
    echo "SEED_ADMIN_PASSWORD=$ADMIN_PASS"
  } > "$INFRA_ENV"
  chmod 600 "$INFRA_ENV"
fi
set -a; . "$INFRA_ENV"; set +a

mkdir -p "$SECRETS_DIR/envfiles"
for p in p1 p2 p3; do for e in test prod; do
  f="$SECRETS_DIR/envfiles/$p-$e.env"
  [ -f "$f" ] && continue
  pwvar="MYSQL_PW_$(echo "${p}_${e}" | tr '[:lower:]' '[:upper:]')"
  cat > "$f" <<EOF
DB_HOST=mysql
DB_PORT=3306
DB_NAME=${p}_${e}
DB_USER=u_${p}_${e}
DB_PASSWORD=${!pwvar}
JWT_SECRET=$(rand 40)
SEED_ADMIN_EMAIL=$SEED_ADMIN_EMAIL
SEED_ADMIN_PASSWORD=$SEED_ADMIN_PASSWORD
PORT=3000
EOF
done; done
chmod -R go-rwx "$SECRETS_DIR"; chmod 755 "$SECRETS_DIR/envfiles"; chmod 644 "$SECRETS_DIR"/envfiles/*.env

# ---------------------------------------------------------------- 5. Stack
cd "$APP_DIR/infra"
DC="docker compose --env-file $INFRA_ENV"

log "Creating temporary self-signed certificate so nginx can boot"
$DC run --rm --no-deps --entrypoint sh certbot -c '
  mkdir -p /etc/letsencrypt/live/integradora
  [ -f /etc/letsencrypt/live/integradora/fullchain.pem ] || {
    apk add --no-cache openssl >/dev/null
    openssl req -x509 -nodes -newkey rsa:2048 -days 1 -subj /CN=localhost \
      -keyout /etc/letsencrypt/live/integradora/privkey.pem -out /etc/letsencrypt/live/integradora/fullchain.pem
  }'

log "Starting MySQL, nginx, certbot and Jenkins (building Jenkins takes a few minutes)"
$DC up -d --build

# ---------------------------------------------------------------- 6. Real certificate
EC2_IP="$(curl -s https://checkip.amazonaws.com || true)"
for d in "$DOMAIN_PROD" "$DOMAIN_TEST"; do
  got="$(dig +short "$d" | tail -1)"
  echo "DNS $d -> ${got:-<none>} (this server: $EC2_IP)"
done
if [ "$(dig +short "$DOMAIN_PROD" | tail -1)" = "$EC2_IP" ] && [ "$(dig +short "$DOMAIN_TEST" | tail -1)" = "$EC2_IP" ]; then
  log "Requesting Let's Encrypt certificate"
  $DC run --rm --no-deps --entrypoint sh certbot -c 'rm -rf /etc/letsencrypt/live/integradora /etc/letsencrypt/archive/integradora /etc/letsencrypt/renewal/integradora.conf'
  $DC run --rm --no-deps --entrypoint certbot certbot certonly --webroot -w /var/www/certbot \
    --cert-name integradora -d "$DOMAIN_PROD" -d "$DOMAIN_TEST" --email "$LE_EMAIL" --agree-tos --no-eff-email -n
  docker exec proxy nginx -s reload
else
  echo "!! DNS does not point to this server yet. Fix the A records, then re-run: sudo bash $0"
fi

# ---------------------------------------------------------------- 7. First builds
log "Waiting for Jenkins and triggering the first builds"
for i in $(seq 1 60); do curl -fs -o /dev/null http://localhost:8080/login && break; sleep 5; done
JPASS="$JENKINS_ADMIN_PASSWORD"
CJ="$(mktemp)"
CRUMB="$(curl -s -c "$CJ" -u "admin:$JPASS" 'http://localhost:8080/crumbIssuer/api/xml?xpath=concat(//crumbRequestField,":",//crumb)' || true)"
for job in p1-test p2-test p3-test p1-prod p2-prod p3-prod; do
  curl -s -o /dev/null -w "$job -> HTTP %{http_code}\n" -b "$CJ" -u "admin:$JPASS" -H "$CRUMB" -X POST "http://localhost:8080/job/$job/build" || true
done
rm -f "$CJ"

cat > "$SECRETS_DIR/CREDENCIALES.txt" <<EOF
Prod : https://$DOMAIN_PROD
Test : https://$DOMAIN_TEST
Jenkins : http://$DOMAIN_PROD:8080   user: admin   pass: $JENKINS_ADMIN_PASSWORD
SuperAdmin de las 3 apps: $SEED_ADMIN_EMAIL / $SEED_ADMIN_PASSWORD
MySQL root (puerto 3306): $MYSQL_ROOT_PASSWORD
EOF
chmod 600 "$SECRETS_DIR/CREDENCIALES.txt"
log "Done. Credentials: sudo cat $SECRETS_DIR/CREDENCIALES.txt"
