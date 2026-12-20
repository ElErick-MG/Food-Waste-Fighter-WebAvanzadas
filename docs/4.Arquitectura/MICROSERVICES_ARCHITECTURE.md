# Arquitectura de Microservicios — Food Waste Fighter (Segundo Bimestre)

Este documento describe la transformación del monolito del primer bimestre (`Express + EJS + MySQL + Socket.IO`) hacia una arquitectura orientada a servicios con **frontend desacoplado (Next.js App Router)**, **API Gateway + 3 microservicios independientes (NestJS + Prisma)**, **Database per Service**, **Circuit Breaker**, **RabbitMQ (Pub/Sub)**, **observabilidad (Pino + Prometheus + Grafana)** y **CI/CD en GitHub Actions**.

---

## 1. Diagrama comparativo: Monolito vs. Microservicios

```mermaid
flowchart TB
  subgraph B1["Primer Bimestre — Monolito (v1.0-b1)"]
    direction TB
    B1_UI["Navegador (HTML5 + CSS + Three.js)"] --> B1_APP["Unico Proceso Node.js\nExpress 5 + EJS + Socket.IO\nAuth + Inventory + Recipes + Chat"]
    B1_APP --> B1_DB[("Una sola BD MySQL\n11 tablas acopladas + Session")]
  end

  subgraph B2["Segundo Bimestre — Frontend Desacoplado + Microservicios (v2.0-b2)"]
    direction TB
    B2_FE["apps/frontend\nNext.js 15 App Router (:3000)\nThree.js 3D + Socket.IO Client"]
    B2_GW["apps/api-gateway\nNestJS (:4000)\nJWT · RBAC · Composición · Circuit Breaker · Proxy WS"]
    B2_AUTH["apps/auth-service\nNestJS + Prisma (:4001)"]
    B2_CORE["apps/core-service\nNestJS + Prisma (:4002)"]
    B2_CHAT["apps/chat-service\nNestJS + Socket.IO + Prisma (:4003)"]

    B2_DB_A[("auth-db\nMySQL 8.4 (:3307)")]
    B2_DB_C[("core-db\nMySQL 8.4 (:3308)")]
    B2_DB_H[("chat-db\nMySQL 8.4 (:3309)")]
    B2_MQ(("RabbitMQ\nTopic Exchange: fwf.events"))
    B2_OBS["Prometheus (:9090) + Grafana (:3001)"]

    B2_FE -->|"HTTP REST + WS /socket.io"| B2_GW
    B2_GW -->|"HTTP + Opossum CB"| B2_AUTH
    B2_GW -->|"HTTP + Opossum CB"| B2_CORE
    B2_GW -->|"HTTP + Opossum CB + WS Proxy"| B2_CHAT

    B2_AUTH --> B2_DB_A
    B2_CORE --> B2_DB_C
    B2_CHAT --> B2_DB_H

    B2_AUTH -->|"Publica eventos auth.*"| B2_MQ
    B2_CORE -->|"Publica inventory.* / category.* / recipe.*"| B2_MQ
    B2_MQ -->|"Consume auth.user.registered"| B2_CORE
    B2_MQ -->|"Consume auth.* + core.* -> WS live"| B2_CHAT

    B2_OBS -.->|"/metrics"| B2_GW
    B2_OBS -.->|"/metrics"| B2_AUTH
    B2_OBS -.->|"/metrics"| B2_CORE
    B2_OBS -.->|"/metrics"| B2_CHAT
  end
```

---

## 2. Modelo de servicios, contratos OpenAPI y caso de composición

| Servicio | Capacidad de negocio | Puerto | Swagger / OpenAPI | Health & Métricas |
| --- | --- | --- | --- | --- |
| `apps/api-gateway` | Entrada única HTTP/WS, JWT, RBAC, composición y Circuit Breaker | `4000` | `http://localhost:4000/docs` | `/health`, `/metrics` |
| `apps/auth-service` | Identidad, tenants (`Company`), Argon2id, JWT, recuperación y equipo | `4001` | `http://localhost:4001/docs` | `/health`, `/metrics` |
| `apps/core-service` | Inventario, categorías con color, caducidad, estantes 3D, recetas y KPIs | `4002` | `http://localhost:4002/docs` | `/health`, `/metrics` |
| `apps/chat-service` | Sala `General`, historial por cursor, presencia Socket.IO y avisos en vivo | `4003` | `http://localhost:4003/docs` | `/health`, `/metrics` |
| `apps/frontend` | SPA/App Router en Next.js (estrictamente desacoplado de las BDs) | `3000` | N/A | HTTP `GET /` |

### Caso de composición de servicios: `GET /api/dashboard/overview`
Ubicación: `apps/api-gateway/src/gateway/dashboard-composition.controller.ts`

En lugar de obligar al frontend a realizar múltiples llamadas acopladas o hacer joins entre bases de datos, el `api-gateway` orquesta en paralelo (`Promise.all`) tres llamadas protegidas por **Circuit Breaker**:
1. **`core-service` (`GET /dashboard/summary`):** 4 KPIs (`total`, `soon`, `expired`, `low`), top 3 alertas de caducidad, top 2 recetas sugeridas y fecha civil del negocio.
2. **`auth-service` (`GET /users/summary`):** información de la empresa, número total de integrantes, conteo de `ADMIN`/`EMPLOYEE` y lista del equipo.
3. **`chat-service` (`GET /chat/overview`):** ID de sala `General`, usuarios actualmente conectados (`onlineCount`, `onlineUsers`) y últimos mensajes.

Si uno de los microservicios falla o su Circuit Breaker está abierto, el gateway aplica un **fallback controlado**, retorna `200 OK` con los datos disponibles de los demás servicios y reporta los afectados en `degradedServices` (ej. `["chat-service"]`), evitando una caída en cascada.

---

## 3. Refactoring de base de datos (Database per Service)

El esquema monolítico original (`11` modelos en una única base de datos) fue dividido en **3 bases de datos MySQL 8.4 independientes**, cada una con su propio `schema.prisma`, cliente generado aislado (`@fwf/prisma-auth`, `@fwf/prisma-core`, `@fwf/prisma-chat`), migraciones SQL y seed idempotente.

| Entidad del monolito | Destino | Decisión de refactoring |
| --- | --- | --- |
| `Company`, `User`, `PasswordResetToken` | `auth-db` (`auth-service`) | `User.sessionVersion` evoluciona a `User.tokenVersion` para revocación de JWT y WebSockets. |
| `Session` | **Eliminada** | Reemplazada por JWT stateless firmado con `JWT_SECRET`, `issuer`, `audience` y `tokenVersion`. |
| `Inventory`, `Category`, `FoodItem`, `Recipe`, `RecipeIngredient` | `core-db` (`core-service`) | Se eliminan las FKs hacia `Company`; el aislamiento multi-tenant se garantiza por `companyId` lógico + índices y `CHECK` constraints locales (`quantity >= 0`, `expiresDate >= receivedDate`, `RecipeIngredient.quantity > 0`). |
| `ChatRoom`, `ChatMessage` | `chat-db` (`chat-service`) | Se eliminan las FKs hacia `Company` y `User`; se añade `ChatMessage.senderName` como snapshot inmutable del autor. |
| *(Nueva proyección)* `UserDirectory` | `chat-db` (`chat-service`) | Read-model ligero (`userId`, `companyId`, `name`, `role`, `tokenVersion`) sincronizado por eventos RabbitMQ para validar revocación en el handshake de Socket.IO sin consultar `auth-db`. |

### Consistencia eventual y mitigación de condiciones de carrera
- Al registrar una empresa (`POST /auth/register`), `auth-service` crea `Company` + `ADMIN` en su transacción local y publica `auth.user.registered`.
- `core-service` y `chat-service` consumen `auth.user.registered` de forma idempotente (`upsert`) para aprovisionar el `Inventory` inicial, la sala `General` y `UserDirectory`.
- **Respaldo ante latencia:** si un usuario accede a inventario o chat antes de que el consumidor procese el mensaje, `core-service` (`ensureInventory`) y `chat-service` (`ensureGeneralRoom`) aplican `upsert` seguro por `companyId`.
- Al cambiar contraseña o cerrar sesión, `auth-service` incrementa `tokenVersion` y publica `auth.password_reset.completed`; `chat-service` actualiza `UserDirectory.tokenVersion` y desconecta inmediatamente los sockets activos revocados.

---

## 4. Principios de Orientación a Servicios aplicados

1. **Bajo Acoplamiento (Loose Coupling):** Ningún microservicio accede a la base de datos ni al código interno de otro. La comunicación síncrona ocurre únicamente mediante HTTP/JSON con contratos explícitos y la asíncrona mediante eventos en RabbitMQ.
2. **Contrato Estandarizado (Standardized Service Contract):** Cada microservicio y el gateway exponen documentación OpenAPI/Swagger en `/docs`, DTOs validados con `class-validator` (`whitelist`, `forbidNonWhitelisted`), cabeceras `X-Correlation-Id` y respuestas de error homogéneas.
3. **Autonomía (Service Autonomy):** Cada componente posee su propio código, dependencias (`package.json`), esquema/migraciones Prisma, `Dockerfile` multi-stage, proceso y base de datos dedicada, permitiendo escalar o desplegar cada servicio por separado.
4. **Componibilidad (Service Composability):** Los endpoints atómicos (`/dashboard/summary`, `/users/summary`, `/chat/overview`) son reutilizables individualmente y se componen en `GET /api/dashboard/overview` dentro de `api-gateway`.

---

## 5. Patrones de Microservicios implementados y ubicación en el código

| Patrón | Problema que resuelve | Ubicación exacta en el código |
| --- | --- | --- |
| **1. API Gateway** | Evita exponer múltiples puertos/servicios al frontend, centraliza CORS, seguridad JWT/RBAC, composición y enrutamiento HTTP + WebSocket (`/socket.io`). | `apps/api-gateway/src/main.ts`, `apps/api-gateway/src/gateway/proxy.controller.ts`, `apps/api-gateway/src/gateway/dashboard-composition.controller.ts` |
| **2. Database per Service** | Elimina el acoplamiento por base compartida y garantiza despliegue/esquema independiente por dominio. | `apps/auth-service/prisma/schema.prisma`, `apps/core-service/prisma/schema.prisma`, `apps/chat-service/prisma/schema.prisma`, `compose.yaml` (`auth-db`, `core-db`, `chat-db`) |
| **3. Event-Driven / Pub-Sub (RabbitMQ)** | Desacopla la propagación de cambios entre dominios (alta de empresa, revocación de sesión, cambios de inventario, alertas de caducidad) evitando llamadas síncronas encadenadas. | `apps/auth-service/src/messaging/rabbitmq.service.ts`, `apps/core-service/src/messaging/rabbitmq.service.ts`, `apps/chat-service/src/messaging/rabbitmq.service.ts` |
| **4. Circuit Breaker (`opossum`)** | Protege las llamadas síncronas del gateway frente a servicios lentos o caídos, cortando el tráfico cuando se supera el umbral de fallos (5xx/timeout) y devolviendo un fallback controlado en lugar de degradar todo el sistema. | `apps/api-gateway/src/resilience/circuit-breaker.service.ts` (expone estado en `/health` y métrica `fwf_circuit_breaker_state` en `/metrics`) |

---

## 6. Arquitectura de RabbitMQ

- **Exchange principal:** `fwf.events` (tipo `topic`, `durable: true`)
- **Dead-Letter Exchange / Queue:** `fwf.dlx` (`direct`) → `fwf.dlq` (`routingKey: dead-letter`)
- **Sobre estándar de evento:**
  ```json
  {
    "eventId": "uuid-v4",
    "eventType": "inventory.item.created",
    "occurredAt": "2026-12-20T19:00:00.000Z",
    "correlationId": "req-uuid",
    "companyId": "demo-cafeteria",
    "payload": { "...": "..." }
  }
  ```

| Routing Key | Publicador | Cola / Consumidor | Payload principal |
| --- | --- | --- | --- |
| `auth.user.registered` | `auth-service` | `core.auth.events` (`core-service`), `chat.auth.events` (`chat-service`) | `{ userId, companyId, companyName, name, email, role, tokenVersion }` |
| `auth.team.member_added` | `auth-service` | `chat.auth.events` (`chat-service`) | `{ userId, companyId, name, email, role, tokenVersion }` |
| `auth.password_reset.requested` | `auth-service` | `chat.auth.events` (`chat-service`) | `{ userId, expiresAt }` *(nunca incluye token en claro)* |
| `auth.password_reset.completed` | `auth-service` | `chat.auth.events` (`chat-service`) | `{ userId, tokenVersion, reason }` |
| `inventory.item.created` / `updated` / `deleted` | `core-service` | `chat.core.events` (`chat-service`) | `{ itemId, action, name, expiration, days, nearExpiry }` |
| `inventory.item.expiring_soon` | `core-service` | `chat.core.events` (`chat-service`) | `{ itemId, name, expiration, label, days, expiresDate }` |
| `category.updated` | `core-service` | `chat.core.events` (`chat-service`) | `{ action, categoryId, name, color }` |
| `recipe.created` | `core-service` | `chat.core.events` (`chat-service`) | `{ recipeId, name, ingredientsCount }` |

---

## 7. Observabilidad y optimización de rendimiento del frontend

- **Logs estructurados JSON (Pino):** todos los servicios emiten logs JSON con `service`, `correlationId` (`x-correlation-id` propagado desde el gateway) y redacción de secretos (`authorization`, `password`, `token`).
- **Prometheus + Grafana:** cada servicio expone `/metrics` y `/health`. Prometheus (`infra/prometheus/prometheus.yml`) recolecta:
  1. `fwf_http_requests_total` y `fwf_http_request_duration_seconds` (latencia HTTP)
  2. `fwf_http_errors_total` (tasa de errores HTTP)
  3. `fwf_ws_connected_clients` y `fwf_ws_errors_total` (`chat-service`)
  4. `fwf_circuit_breaker_state` (`api-gateway`)
  5. `fwf_rmq_events_published_total` y `fwf_rmq_events_consumed_total`
  Grafana aprovisiona automáticamente el datasource y el dashboard `Food Waste Fighter — Microservices Overview` (`infra/grafana/dashboards/fwf-microservices.json`).
- **Optimización de rendimiento en Next.js (Lighthouse):**
  - Carga diferida (`next/dynamic` con `ssr: false`) de `Fridge3DCanvas` (Three.js), excluyendo ~600 KB del bundle inicial: **First Load JS de 109 kB en `/`** y **129 kB en `/dashboard`**.
  - Tipografía local `@fontsource/plus-jakarta-sans` sin bloqueo de red externa y fondo optimizado `cocina.webp` (63 KB).
