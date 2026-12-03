# Proyecto Integrador · Gestión del Proceso de Desarrollo de Software

Tres aplicaciones (frontend + backend + MySQL) en **un solo EC2**, con Docker, Jenkins, nginx como proxy inverso, HTTPS con Let's Encrypt y un subdominio propio.

| Entorno | URL |
|---|---|
| Producción | https://integradora.levsek.com.mx |
| Pruebas (test) | https://test-integradora.levsek.com.mx |
| Jenkins | http://integradora.levsek.com.mx:8080 |

| # | App | Qué resuelve | Rutas |
|---|---|---|---|
| 1 | BiblioTeca | Catálogo de libros y préstamos | `/front-1/` · `/api-1/` |
| 2 | VetCita | Citas para clínica veterinaria | `/front-2/` · `/api-2/` |
| 3 | TallerPro | Órdenes de servicio de un taller | `/front-3/` · `/api-3/` |

## Arquitectura

```
Internet ──► Dominio (Hostinger DNS, registro A → IP elástica del EC2)
EC2  (security group: 22 SSH · 80 · 443 · 8080 Jenkins · 3306 MySQL)
 └─ Docker
     ├─ proxy (nginx)  ── 80/443 ── /front-N/  /api-N/  (un solo HTTPS para todo)
     ├─ certbot        ── fullchain.pem / privkey.pem ──► proxy (renovación automática)
     ├─ mysql 8        ── 1 contenedor, 6 bases: p{1,2,3}_{test,prod}, un usuario por base
     ├─ jenkins        ── 9 pipelines (3 apps × develop/test/prod) + webhook de GitHub
     └─ pN-{test,prod}-{front,back}   (sin puertos publicados en el host)
```

**Redes aisladas.** Cada app/entorno tiene su propia red (`net-p1-test`, `net-p1-prod`, …). Solo `nginx` y `mysql` están en todas, así que un backend nunca ve a otro backend.

**Una sola configuración HTTPS.** `infra/nginx/nginx.conf.template` define dos `server` (prod y test) con el mismo certificado (`--cert-name integradora`, dos dominios) y reutiliza `apps.conf` para las tres apps.

## Seguridad de las apps

- Registro e inicio de sesión con contraseña cifrada (bcrypt) y token JWT de 8 h.
- Validación de entrada en el servidor (tipos, longitudes, fechas, enums) y consultas parametrizadas.
- Roles `SUPERADMIN` y `USER`. El SuperAdmin hace CRUD de los catálogos; el usuario gestiona solo sus propios registros.
- `helmet`, límite de intentos en login/registro y contenedor con usuario no root.
- Secretos fuera del repo: archivos `.env` guardados como *credentials* de Jenkins.

## PWA (puntos extra)

Cada frontend es instalable (`manifest.webmanifest` + iconos), registra un Service Worker que guarda el shell en caché y muestra la barra **"Sin conexión"** cuando no hay red. Los últimos datos consultados se guardan localmente y las acciones de escritura se deshabilitan sin red.

## Flujo de ramas

`main` (solo subida inicial, ya no se toca) → `develop` (todo el desarrollo; de aquí salen `feature/*`) → PR → `test` → PR → `prod`.

- Commits con convención `feat(...)`, `fix(...)`, `chore(...)`, `docs(...)`.
- `develop`: Jenkins corre las pruebas. `test`: pruebas + despliegue al entorno de pruebas (BD `pN_test`). `prod`: pruebas + despliegue a producción (BD `pN_prod`).
- Jenkins reacciona al webhook `http://integradora.levsek.com.mx:8080/github-webhook/`.

## IaC (por proyecto)

`pN-*/back/Dockerfile` (multi-stage: `test` y `runtime`), `pN-*/front/Dockerfile`, `pN-*/docker-compose.yml`, `pN-*/Jenkinsfile`, `pN-*/back/.env.example`. La infraestructura base está en `infra/` (compose, nginx, Jenkins con JCasC, init de MySQL, `bootstrap.sh`).

## Cómo se montó desde cero

### 1. EC2 y red (AWS CloudShell)
1. EC2 con Ubuntu, IP elástica asociada y el `.pem`.
2. Abrir el security group (desde CloudShell, reemplaza `sg-xxxx`):
   ```bash
   for p in 22 80 443 8080 3306; do
     aws ec2 authorize-security-group-ingress --group-id sg-xxxx --protocol tcp --port $p --cidr 0.0.0.0/0
   done
   ```
3. DNS en Hostinger: registros A `integradora` y `test-integradora` → IP elástica.

### 2. Servidor (SSH desde CloudShell)
```bash
ssh -i llave.pem ubuntu@<IP-ELASTICA>
curl -fsSLO https://raw.githubusercontent.com/Isaacjbar/integradora-gpds/prod/infra/scripts/bootstrap.sh
sudo bash bootstrap.sh
sudo cat /opt/integradora-secrets/CREDENCIALES.txt
```
El script instala Git y Docker (mismos pasos del Notion de la materia), crea swap, genera contraseñas aleatorias, levanta MySQL, nginx, certbot y Jenkins, pide el certificado SSL y lanza los primeros despliegues.

### 3. Webhook de GitHub
Repositorio → Settings → Webhooks → `http://integradora.levsek.com.mx:8080/github-webhook/`, evento *push*, `application/json`.

### 4. Probar el flujo
```bash
git checkout develop && git checkout -b feature/mi-cambio
# editar, commit "feat(p1): ..."
git push origin feature/mi-cambio      # PR → develop → PR → test → PR → prod
```

## Guion para la presentación

1. Problema que resuelve cada app y roles (SuperAdmin / Usuario).
2. Diagrama de arquitectura (arriba): EC2, puertos, Docker, proxy, certbot, MySQL.
3. Security group: solo 22, 80, 443, 8080 y 3306.
4. `docker ps`: ningún contenedor de app publica puertos.
5. HTTPS en los dos dominios (candado) y la landing con las 3 apps.
6. Demo: login SuperAdmin → crear catálogo → login usuario → crear registro.
7. PWA: instalar la app, activar modo avión y mostrar la barra "Sin conexión".
8. Jenkins: 9 jobs, credenciales (Secret files), un pipeline en verde.
9. Flujo de ramas: PR develop → test → prod y despliegue automático por webhook.
10. Dos bases por entorno: `p1_test` y `p1_prod` en el mismo contenedor MySQL.
