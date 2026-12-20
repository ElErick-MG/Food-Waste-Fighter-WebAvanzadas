# 🥦 Food Waste Fighter — Business Edition (v2.0 Microservicios)

<div align="center">

![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8.4_(3_BDs)-4479A1?logo=mysql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![RabbitMQ](https://img.shields.io/badge/RabbitMQ-3.13-FF6600?logo=rabbitmq&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socket.io&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus+Grafana-Observabilidad-E6522C?logo=prometheus&logoColor=white)

**Plataforma web para cafeterías y pequeños restaurantes orientada a reducir el desperdicio alimentario mediante control de inventario con precisión de tres decimales, semáforo de caducidad, recetas de aprovechamiento y coordinación del equipo en tiempo real.**

[🏛️ Arquitectura y Refactoring](docs/4.Arquitectura/MICROSERVICES_ARCHITECTURE.md) · [🚀 Ejecutar con Docker](#-levantar-todo-el-sistema-con-docker-compose) · [🧪 Pruebas y CI/CD](#-pruebas-automatizadas-y-cicd) · [🤖 Uso de IA](#-uso-de-ia-y-atribución)

</div>

---

## 🎯 Problema de la PYME y evolución del sistema

Las cafeterías y restaurantes pequeños pierden insumos por desconocimiento de fechas de caducidad, falta de alertas de stock mínimo y poca coordinación entre turnos. En el **Primer Bimestre (`v1.0-b1`)** se construyó un monolito `Express + EJS + MySQL + Socket.IO`; en el **Segundo Bimestre (`v2.0-b2`)** la aplicación evoluciona a un **monorepo de microservicios** con frontend estrictamente desacoplado en Next.js, API Gateway, 3 microservicios NestJS con bases de datos independientes, Circuit Breaker, RabbitMQ, Prometheus + Grafana y CI/CD en GitHub Actions, preservando el 100 % de las funcionalidades originales.

---

## 🏗️ Arquitectura (Monolito vs. Microservicios)

```mermaid
flowchart LR
  FE["apps/frontend\nNext.js 15 (:3000)\nThree.js 3D + Socket.IO Client"]
  GW["apps/api-gateway\nNestJS (:4000)\nJWT · RBAC · Opossum CB · Composición · WS Proxy"]
  AUTH["apps/auth-service\nNestJS + Prisma (:4001)"]
  CORE["apps/core-service\nNestJS + Prisma (:4002)"]
  CHAT["apps/chat-service\nNestJS + Socket.IO + Prisma (:4003)"]
  DBA[("auth-db\nMySQL 8.4")]
  DBC[("core-db\nMySQL 8.4")]
  DBH[("chat-db\nMySQL 8.4")]
  MQ(("RabbitMQ\nfwf.events"))
  OBS["Prometheus (:9090)\nGrafana (:3001)"]

  FE -->|"HTTP + WS /socket.io"| GW
  GW --> AUTH
  GW --> CORE
  GW --> CHAT
  AUTH --> DBA
  CORE --> DBC
  CHAT --> DBH
  AUTH -->|"auth.*"| MQ
  CORE -->|"inventory.* / category.* / recipe.*"| MQ
  MQ --> CORE
  MQ --> CHAT
  OBS -.->|"/metrics"| GW
  OBS -.->|"/metrics"| AUTH
  OBS -.->|"/metrics"| CORE
  OBS -.->|"/metrics"| CHAT
```

> El análisis completo (diagrama comparativo monolito vs. microservicios, contratos OpenAPI, caso de composición `GET /api/dashboard/overview`, refactoring de 11 entidades a 3 esquemas, 4 principios SOA, ubicación exacta de los 4 patrones y topología RabbitMQ) se encuentra en [docs/4.Arquitectura/MICROSERVICES_ARCHITECTURE.md](docs/4.Arquitectura/MICROSERVICES_ARCHITECTURE.md).

---

## 🧩 Componentes del Monorepo

| Componente | Tecnología | Puerto | Responsabilidad |
| --- | --- | --- | --- |
| `apps/frontend` | Next.js 15 (App Router) + Three.js + Socket.IO Client | `3000` | Interfaz desacoplada, refrigerador 3D interactivo, estantes por categoría, dashboard, CRUD y chat |
| `apps/api-gateway` | NestJS + `opossum` + `http-proxy-middleware` | `4000` | Entrada única HTTP/WS, validación JWT/RBAC, composición `/api/dashboard/overview`, Circuit Breaker |
| `apps/auth-service` | NestJS + Prisma + Argon2id + JWT | `4001` | Registro, login, logout, recuperación con token único (`work/outbox/`), gestión de equipo (`ADMIN`) |
| `apps/core-service` | NestJS + Prisma | `4002` | Categorías con color, inventario paginado/estantes, semáforo de caducidad, recetas y KPIs |
| `apps/chat-service` | NestJS + Socket.IO + Prisma | `4003` | Sala `General`, historial por cursor, presencia, handshake JWT y notificaciones RabbitMQ en vivo |
| `infra/prometheus` & `infra/grafana` | Prometheus 2.55 + Grafana 11.3 | `9090` / `3001` | Recolección de latencia HTTP, errores HTTP/WS, clientes conectados, estado de Circuit Breakers y eventos RabbitMQ |
| `rabbitmq` | RabbitMQ 3.13 Management | `5672` / `15672` | Mensajería asíncrona Pub/Sub (`fwf.events`) + Dead-Letter Queue (`fwf.dlq`) |

---

## 🚀 Levantar todo el sistema con Docker Compose

Requisitos: Docker y Docker Compose (o abrir el repositorio directamente en **GitHub Codespaces**).

```bash
# 1. Generar .env local con secretos únicos (no se sube al repositorio)
node scripts/setup-env.js

# 2. Construir y levantar los 11 contenedores con un solo comando
docker compose up -d --build

# 3. (Opcional) Cargar datos semilla ficticios ("Cafetería Semilla") en las 3 BDs
docker compose exec auth-service npx ts-node prisma/seed.ts
docker compose exec core-service npx ts-node prisma/seed.ts
docker compose exec chat-service npx ts-node prisma/seed.ts
```

### URLs disponibles al levantar el sistema
- **Frontend (Next.js):** `http://localhost:3000`
- **API Gateway & Swagger:** `http://localhost:4000/docs` · Health: `http://localhost:4000/health`
- **Swagger por microservicio:** `http://localhost:4001/docs` (`auth`), `http://localhost:4002/docs` (`core`), `http://localhost:4003/docs` (`chat`)
- **RabbitMQ Management UI:** `http://localhost:15672` *(usuario/clave en `.env`)*
- **Prometheus:** `http://localhost:9090`
- **Grafana (dashboard aprovisionado automáticamente):** `http://localhost:3001` *(usuario `admin`, clave en `.env`)*

> Ver [.env.example](.env.example) para el listado completo de variables de entorno. Nunca se suben archivos `.env`, tokens ni credenciales reales.

---

## 🧪 Pruebas automatizadas y CI/CD

### Ejecución local de compilación y pruebas (Jest + Supertest + Socket.IO)
```bash
npm install
npm run build   # Genera clientes Prisma aislados y compila los 5 componentes
npm test        # Ejecuta pruebas de auth-service, core-service, chat-service y api-gateway
```

### Colección de pruebas de API
Importa [docs/5.Calidad-Y-Validacion/FoodWasteFighter-Microservices.postman_collection.json](docs/5.Calidad-Y-Validacion/FoodWasteFighter-Microservices.postman_collection.json) en **Postman, Bruno o Thunder Client** para probar el flujo completo (SignUp, SignIn, RBAC `403`, CRUD, composición `/api/dashboard/overview`, `/health` y `/metrics`).

### Pipeline CI/CD en GitHub Actions
El flujo [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) se ejecuta en cada `push` y `pull_request` hacia `main`:
1. Instala dependencias y compila los 5 componentes (`auth-service`, `core-service`, `chat-service`, `api-gateway`, `frontend`).
2. Ejecuta las suites Jest/Supertest de cada microservicio y del gateway.
3. Construye las 5 imágenes Docker multi-stage (con paso opcional de publicación en GHCR activable mediante `vars.ENABLE_GHCR_PUSH=true`).

---

## 📚 Documentación

| Documento | Descripción |
| --- | --- |
| [🏛️ Arquitectura de Microservicios](docs/4.Arquitectura/MICROSERVICES_ARCHITECTURE.md) | Diagrama comparativo, contratos, composición, refactoring de BD, principios SOA, patrones y RabbitMQ |
| [📋 Colección API (Postman/Bruno)](docs/5.Calidad-Y-Validacion/FoodWasteFighter-Microservices.postman_collection.json) | Pruebas automatizadas de endpoints a través de `api-gateway` |
| [📈 Estado y progreso](docs/1.Estado/PROGRESS.md) | Registro completo de fases y verificaciones |
| [📝 Especificaciones](docs/3.Especificaciones/PROJECT_SPEC.md) | Objetivos, historias de usuario y reglas de negocio |
| [🗺️ Roadmap 2.º bimestre](docs/3.Especificaciones/second-bimester-roadmap.md) | Alcance oficial del segundo bimestre |

---

## 👥 Integrantes y roles

Periodo: `2026B` · Docente: `Velepucha Victor` · Equipo: `1`

| Integrante | Responsabilidad |
| --- | --- |
| Kevin Llugcha | Coordinación, requisitos y documentación |
| Eduardo Arcos | Modelo, autenticación y seguridad |
| Jhonathan Pulig | Inventario y recetas |
| Claudio Peñaherrera | Frontend y diseño visual, chat, sesiones y aislamiento |
| Erick Alpusig | Pruebas, rendimiento y demostración |

---

## 🤖 Uso de IA y atribución

Se utilizó **Google Antigravity (Gemini)** y **OpenAI Codex** como apoyo para el análisis del monolito, diseño e implementación de la migración a microservicios (NestJS + Prisma + RabbitMQ + API Gateway + Next.js), configuración de observabilidad (Prometheus/Grafana), CI/CD en GitHub Actions, pruebas automatizadas y documentación técnica. Todo el código y configuraciones fueron revisados, compilados y verificados por el equipo, quien comprende y puede explicar y modificar cada componente durante la defensa.

La tipografía Plus Jakarta Sans se distribuye mediante `@fontsource/plus-jakarta-sans` bajo licencia SIL Open Font License.
