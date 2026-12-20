# Estado del proyecto

## Situación actual (Segundo Bimestre — v2.0 Microservicios)

| Área | Estado |
| --- | --- |
| Alcance | Segundo bimestre: monorepo con frontend desacoplado (`Next.js 15 App Router`) + `api-gateway` + 3 microservicios (`auth-service`, `core-service`, `chat-service`) en `NestJS + Prisma`, 3 bases MySQL 8.4 independientes, `RabbitMQ`, `Prometheus + Grafana` y `CI/CD`. |
| Fase 1 · Análisis y diseño | **DONE** — Inspección del monolito, diseño de separación de `prisma/schema.prisma` en 3 esquemas, topología RabbitMQ y criterios de aceptación (`CA-01` a `CA-11`). |
| Fase 2 · Infraestructura | **DONE** — Raíz reemplazada por monorepo limpio, preservación de assets `fwf/`, `compose.yaml` con 11 servicios y healthchecks, `.env.example`, `scripts/setup-env.js`, Prometheus + Grafana aprovisionados automáticamente. |
| Fase 3 · Microservicios NestJS | **DONE** — `auth-service` (5/5 tests PASS), `core-service` (5/5 tests PASS) y `chat-service` (4/4 tests PASS incluyendo Socket.IO JWT y revocación en vivo vía RabbitMQ), cada uno con Prisma aislado, migraciones, seeds, Swagger `/docs`, Pino JSON, `/health`, `/metrics` y `Dockerfile`. |
| Fase 4 · API Gateway | **DONE** — `api-gateway` (4/4 tests PASS) con entrada única HTTP + proxy WS `/socket.io`, validación JWT y RBAC, composición `GET /api/dashboard/overview`, Circuit Breaker (`opossum`) con fallback controlado y métricas Prometheus. |
| Fase 5 · Frontend Next.js | **DONE** — 18 rutas compiladas en `standalone` con First Load JS de 109–131 kB (`Fridge3DCanvas` Three.js lazy-loaded), paridad funcional 100 % y comunicación exclusiva por HTTP/WS hacia `api-gateway`. |
| Fase 6 · CI/CD, Docs y Verificación | **DONE** — `.github/workflows/ci-cd.yml`, colección Postman/Bruno en `docs/5.Calidad-Y-Validacion/`, `docs/4.Arquitectura/MICROSERVICES_ARCHITECTURE.md`, `README.md`, 18/18 pruebas Jest PASS y verificación end-to-end real en los 11 contenedores Docker (`ALL_E2E_CHECKS=PASSED`, Prometheus `up` en los 4 servicios, WS vía `api-gateway` y flujo RabbitMQ → Socket.IO en vivo). |

## Resumen histórico del Primer Bimestre (`v1.0-b1`)
El monolito del primer bimestre (Express 5 + EJS + MySQL + Socket.IO + 115 pruebas unitarias y 40 escaneos axe) se conserva íntegro en el historial Git y todas sus reglas de negocio fueron preservadas en la arquitectura de microservicios del segundo bimestre.
