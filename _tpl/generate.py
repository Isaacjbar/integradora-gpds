"""Generates the three project folders from the shared templates in _tpl/.
Run once: python3 _tpl/generate.py   (idempotent, overwrites generated files)."""
import json, shutil, subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
TPL = ROOT / "_tpl"

PROJECTS = [
    {
        "dir": "p1-biblioteca", "n": 1, "name": "BiblioTeca", "tagline": "Catálogo y préstamos de libros", "color": "#0f766e", "letter": "B",
        "resources": [
            {"table": "categorias", "label": "Categorías", "access": "catalog", "fields": [
                {"name": "name", "label": "Nombre", "type": "string", "required": True, "max": 80}],
             "seed": [{"name": "Novela"}, {"name": "Ciencia"}, {"name": "Tecnología"}]},
            {"table": "libros", "label": "Libros", "access": "catalog", "fields": [
                {"name": "title", "label": "Título", "type": "string", "required": True, "max": 150},
                {"name": "author", "label": "Autor", "type": "string", "required": True, "max": 120},
                {"name": "categoria_id", "label": "Categoría", "type": "fk", "ref": "categorias", "required": True},
                {"name": "stock", "label": "Existencias", "type": "int", "required": True}],
             "seed": [{"title": "Clean Code", "author": "Robert C. Martin", "categoria_id": 3, "stock": 4},
                      {"title": "Cosmos", "author": "Carl Sagan", "categoria_id": 2, "stock": 2}]},
            {"table": "prestamos", "label": "Mis préstamos", "access": "owned", "fields": [
                {"name": "libro_id", "label": "Libro", "type": "fk", "ref": "libros", "required": True},
                {"name": "fecha_devolucion", "label": "Fecha de devolución", "type": "date", "required": True},
                {"name": "estado", "label": "Estado", "type": "enum", "options": ["Activo", "Devuelto"], "required": True}]},
        ],
    },
    {
        "dir": "p2-veterinaria", "n": 2, "name": "VetCita", "tagline": "Citas para clínica veterinaria", "color": "#1d4ed8", "letter": "V",
        "resources": [
            {"table": "especies", "label": "Especies", "access": "catalog", "fields": [
                {"name": "name", "label": "Nombre", "type": "string", "required": True, "max": 60}],
             "seed": [{"name": "Perro"}, {"name": "Gato"}, {"name": "Ave"}]},
            {"table": "servicios", "label": "Servicios", "access": "catalog", "fields": [
                {"name": "name", "label": "Servicio", "type": "string", "required": True, "max": 100},
                {"name": "price", "label": "Precio", "type": "decimal", "required": True}],
             "seed": [{"name": "Consulta general", "price": 350}, {"name": "Vacunación", "price": 250}]},
            {"table": "citas", "label": "Mis citas", "access": "owned", "fields": [
                {"name": "mascota", "label": "Mascota", "type": "string", "required": True, "max": 80},
                {"name": "especie_id", "label": "Especie", "type": "fk", "ref": "especies", "required": True},
                {"name": "servicio_id", "label": "Servicio", "type": "fk", "ref": "servicios", "required": True},
                {"name": "fecha", "label": "Fecha", "type": "date", "required": True},
                {"name": "notas", "label": "Notas", "type": "text", "max": 500}]},
        ],
    },
    {
        "dir": "p3-taller", "n": 3, "name": "TallerPro", "tagline": "Órdenes de servicio mecánico", "color": "#b45309", "letter": "T",
        "resources": [
            {"table": "marcas", "label": "Marcas", "access": "catalog", "fields": [
                {"name": "name", "label": "Nombre", "type": "string", "required": True, "max": 60}],
             "seed": [{"name": "Nissan"}, {"name": "Volkswagen"}, {"name": "Toyota"}]},
            {"table": "refacciones", "label": "Refacciones", "access": "catalog", "fields": [
                {"name": "name", "label": "Refacción", "type": "string", "required": True, "max": 120},
                {"name": "marca_id", "label": "Marca", "type": "fk", "ref": "marcas", "required": True},
                {"name": "price", "label": "Precio", "type": "decimal", "required": True}],
             "seed": [{"name": "Balatas delanteras", "marca_id": 1, "price": 780}, {"name": "Filtro de aceite", "marca_id": 3, "price": 190}]},
            {"table": "ordenes", "label": "Mis órdenes", "access": "owned", "fields": [
                {"name": "cliente", "label": "Cliente", "type": "string", "required": True, "max": 120},
                {"name": "vehiculo", "label": "Vehículo", "type": "string", "required": True, "max": 120},
                {"name": "marca_id", "label": "Marca", "type": "fk", "ref": "marcas", "required": True},
                {"name": "descripcion", "label": "Descripción", "type": "text", "max": 500},
                {"name": "estado", "label": "Estado", "type": "enum", "options": ["Recibido", "En proceso", "Listo"], "required": True}]},
        ],
    },
]


def copy_tpl(src: Path, dst: Path):
    dst.mkdir(parents=True, exist_ok=True)
    for p in src.rglob("*"):
        if p.is_file():
            t = dst / p.relative_to(src)
            t.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, t)


def make_icon(path: Path, size: int, color: str, letter: str):
    img = Image.new("RGBA", (size, size), color)
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", int(size * 0.55))
    except OSError:
        font = ImageFont.load_default()
    w = d.textlength(letter, font=font)
    d.text(((size - w) / 2, size * 0.17), letter, fill="white", font=font)
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)


COMPOSE = """# Deploys one environment of {dir}. Usage (Jenkins does this):
#   ENV_NAME=test|prod ENV_FILE=/path/to/{short}-<env>.env docker compose -f {dir}/docker-compose.yml up -d --build
# The network is created by infra/docker-compose.yml; nothing here publishes a host port.
name: {short}-${{ENV_NAME}}
services:
  back:
    build: ./back
    container_name: {short}-${{ENV_NAME}}-back
    env_file: ${{ENV_FILE}}
    restart: unless-stopped
    networks: [net]
  front:
    build: ./front
    container_name: {short}-${{ENV_NAME}}-front
    restart: unless-stopped
    networks: [net]
networks:
  net:
    external: true
    name: net-{short}-${{ENV_NAME}}
"""

JENKINSFILE = """// Pipeline for {dir}. One Jenkins job per branch: {short}-develop, {short}-test, {short}-prod.
// develop: tests only. test / prod: tests + deploy with that environment's credentials.
pipeline {{
  agent any
  options {{ disableConcurrentBuilds(); timestamps() }}
  environment {{
    PROJECT_DIR = '{dir}'
    SHORT = '{short}'
  }}
  stages {{
    stage('Checkout info') {{
      steps {{
        script {{
          env.TARGET = env.JOB_NAME.tokenize('-').last()
          echo "Project ${{env.PROJECT_DIR}} -> target ${{env.TARGET}}"
          sh 'git log -1 --pretty=format:"%h %s (%an)"'
        }}
      }}
    }}
    stage('Unit tests') {{
      steps {{
        sh 'docker build --target test -t ${{SHORT}}-tests:${{BUILD_NUMBER}} ${{PROJECT_DIR}}/back'
      }}
      post {{ always {{ sh 'docker rmi -f ${{SHORT}}-tests:${{BUILD_NUMBER}} || true' }} }}
    }}
    stage('Deploy') {{
      when {{ expression {{ env.TARGET in ['test', 'prod'] }} }}
      steps {{
        withCredentials([file(credentialsId: "${{env.SHORT}}-${{env.TARGET}}-env", variable: 'ENV_FILE')]) {{
          sh 'ENV_NAME=${{TARGET}} docker compose -f ${{PROJECT_DIR}}/docker-compose.yml up -d --build'
        }}
      }}
    }}
    stage('Smoke test') {{
      when {{ expression {{ env.TARGET in ['test', 'prod'] }} }}
      steps {{
        sh '''
          for i in $(seq 1 20); do
            if docker exec ${{SHORT}}-${{TARGET}}-back wget -qO- http://localhost:3000/health | grep -q ok; then echo "API healthy"; exit 0; fi
            sleep 3
          done
          echo "API did not become healthy"; docker logs --tail 40 ${{SHORT}}-${{TARGET}}-back; exit 1
        '''
      }}
    }}
  }}
  post {{
    success {{ echo "OK ${{env.JOB_NAME}}" }}
    failure {{ echo "FAILED ${{env.JOB_NAME}}" }}
  }}
}}
"""

ENV_EXAMPLE = """# Real values live in Jenkins credentials (secret file {short}-test-env / {short}-prod-env). Never commit them.
DB_HOST=mysql
DB_PORT=3306
DB_NAME={short}_test
DB_USER=u_{short}_test
DB_PASSWORD=change-me
JWT_SECRET=change-me-at-least-16-chars
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=change-me-12345
PORT=3000
"""

BACK_DOCKERFILE = """FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./

# Built only by the Jenkins 'Unit tests' stage: docker build --target test
FROM base AS test
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "src/server.js"]
"""


def build(p):
    out = ROOT / p["dir"]
    short = f"p{p['n']}"
    copy_tpl(TPL / "back", out / "back")
    copy_tpl(TPL / "front", out / "front")
    (out / "back" / "Dockerfile").write_text(BACK_DOCKERFILE)
    (out / "back" / ".dockerignore").write_text("node_modules\nnpm-debug.log\n")
    res_clean = [{k: v for k, v in r.items()} for r in p["resources"]]
    cfg = {"name": p["name"], "tagline": p["tagline"], "color": p["color"], "resources": res_clean}
    (out / "back" / "src" / "config.js").write_text("module.exports = " + json.dumps(cfg, ensure_ascii=False, indent=2) + ";\n")
    (out / "back" / "package.json").write_text(json.dumps({
        "name": f"{p['dir']}-api", "version": "1.0.0", "private": True, "main": "src/server.js",
        "scripts": {"start": "node src/server.js", "test": "node --test"},
        "dependencies": {"bcryptjs": "^2.4.3", "express": "^4.19.2", "express-rate-limit": "^7.4.0", "helmet": "^7.1.0", "jsonwebtoken": "^9.0.2", "mysql2": "^3.11.0"},
    }, indent=2) + "\n")
    (out / "back" / ".env.example").write_text(ENV_EXAMPLE.format(short=short))
    (out / "front" / "config.js").write_text(
        "window.APP = " + json.dumps({"key": p["dir"], "name": p["name"], "tagline": p["tagline"], "color": p["color"], "api": f"/api-{p['n']}"}, ensure_ascii=False, indent=2) + ";\n")
    (out / "front" / "manifest.webmanifest").write_text(json.dumps({
        "name": p["name"], "short_name": p["name"], "description": p["tagline"], "lang": "es",
        "start_url": "./", "scope": "./", "display": "standalone", "background_color": "#ffffff", "theme_color": p["color"],
        "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable"},
                  {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}],
    }, ensure_ascii=False, indent=2) + "\n")
    for s in (192, 512):
        make_icon(out / "front" / "icons" / f"icon-{s}.png", s, p["color"], p["letter"])
    (out / "docker-compose.yml").write_text(COMPOSE.format(dir=p["dir"], short=short))
    (out / "Jenkinsfile").write_text(JENKINSFILE.format(dir=p["dir"], short=short))
    subprocess.run(["npm", "install", "--package-lock-only", "--no-audit", "--no-fund"], cwd=out / "back", check=True)


if __name__ == "__main__":
    for proj in PROJECTS:
        build(proj)
        print("built", proj["dir"])
