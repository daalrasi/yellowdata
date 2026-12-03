# Yellowdata · proyecto

Sitio [yellowdata.com.co](https://yellowdata.com.co) con demos de IA por sector y el motor de agentes que las ejecuta. Responsable: Daniel Silva.

## Objetivo
Un sitio interactivo y moderno donde cualquier visitante prueba casos de IA por sector **sin costo** (modo local), y donde las demos completas con agentes se encienden **solo cuando se agendan** (modo en vivo). El sector asegurador es la base; los demás siguen su misma estructura.

Además, Yellowdata construye **plataformas de marca blanca** por sector y las licencia a operadores (cooperativas, gremios, empresas, programas regionales), en Colombia y luego en otros países. La primera es la Plataforma Agro, con GestAgro.T como cliente piloto (empresa independiente de Yellowdata).

## Estructura del repositorio
```
yellowdata/
├── apps/
│   ├── sitio/        yellowdata.com.co: vitrina y demos de todos los sectores
│   └── <sector>/     plataforma de marca blanca (solo con operador real, ver reglas)
├── motor/            motor de agentes común de las demos
├── sectores/<id>/    paquete del sector: sector.json, corpus, datos sintéticos, prompts, tools
├── deploy/           demo en vivo agendada
└── openspec/
    ├── base/         lo común a todo Yellowdata (repo, hosting, DNS, demo en vivo) → BASE-NNN
    ├── seguridad/    controles de seguridad que deben cumplir todas las apps → SEC-NNN
    └── sectores/
        ├── seguros/  → SEG-NNN
        ├── agro/     → AGR-NNN
        └── salud/    → SAL-NNN
```

## Arquitectura
| Pieza | Dónde vive | Cuándo corre |
|---|---|---|
| `apps/sitio` (Next.js) | Hosting cPanel de Colombia Hosting | Siempre |
| `motor/` (FastAPI + agentes) | Máquina temporal (Droplet) desde el Registry | Solo durante una demo |
| `apps/<sector>` | Por definir en la spec de cada plataforma | Siempre, cuando exista un operador |
| DNS `yellowdata.com.co` | Cloudflare (dominio registrado en Colombia Hosting) | Siempre |
| Código | GitHub (principal) → espejo en GitLab | — |
| Imágenes `motor` y `sitio` | Container Registry de GitLab | — |

## Reglas de arquitectura
1. **App propia por sector** solo cuando un operador real la usa con su marca y con datos de usuarios reales. Antes de eso, el sector es una demo dentro de `apps/sitio`.
2. **Motor propio por sector** solo si necesita dependencias pesadas o una escala distinta. Si no, usa el motor común con su paquete de `sectores/<id>/`.
3. **Seguridad por diseño.** Toda spec incluye una sección «Seguridad» y al menos un criterio de aceptación de seguridad con prueba automática (SEC-001). Ninguna app con usuarios reales sale a producción sin cumplir SEC-002 a SEC-012.

## Convenciones
- **GitHub primero.** GitLab es solo espejo para el pipeline de imágenes y el Registry.
- Solo dos ramas permanentes: `main` y `develop`. Las ramas de trabajo se borran al fusionar.
- Los commits, push y PR los hace Daniel. Sin coautoría de asistentes en los commits.
- Ningún secreto en el repo: claves en GitHub Secrets, variables de GitLab o el panel de cPanel.
- Cada cambio nace en una spec: `<área>/<ID>-nombre/` con `spec.md` (qué y por qué), `plan.md` (cómo) y `tasks.md` (checklist con responsable). Requisitos `R1…`, criterios `AC1…` y tareas `T1…` se numeran dentro de cada spec. Estados de tarea: `[ ]` por hacer, `[~]` haciendo, `[x]` hecha y verificada. El tablero de GitHub Projects «Yellowdata» se sincroniza desde los `tasks.md` con `node scripts/tablero.mjs <ID…>`.
- Idioma: español.

## Buenas prácticas con IA
- Los asistentes de IA proponen y escriben código, pero **un humano revisa y aprueba cada merge**; el código generado pasa las mismas pruebas, linters y escaneos de seguridad.
- Ningún secreto, llave ni dato personal real en prompts, issues o conversaciones con asistentes.
- Cada tarea de IA parte de una spec: qué se pide, criterios de aceptación y qué archivos toca. Nada de cambios sin spec.
- Los asistentes no hacen commits, push ni despliegues; los hace Daniel.
- Las instrucciones para agentes viven en `AGENTS.md` en la raíz.

## Specs

### Base (lo común a todo Yellowdata: repo, hosting, DNS, demo en vivo)
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| BASE-001 | [Repo propio en GitHub](base/BASE-001-repo-propio/spec.md) | Hecha (faltan T8 y T9) | — |
| BASE-002 | [Espejo a GitLab y Registry](base/BASE-002-espejo-gitlab-registry/spec.md) | Hecha | BASE-001 |
| BASE-003 | [Sitio en cPanel (modo local)](base/BASE-003-sitio-cpanel/spec.md) | En curso | BASE-001 |
| BASE-004 | [DNS en Cloudflare](base/BASE-004-dns-cloudflare/spec.md) | Pendiente | — |
| BASE-005 | [Demo en vivo agendada](base/BASE-005-demo-en-vivo/spec.md) | Pendiente | BASE-002, BASE-004 |
| BASE-006 | [Explorar la última demo grabada](base/BASE-006-ultima-demo/spec.md) | Pendiente | BASE-005 |
| BASE-007 | [Modelo gratuito que redacta (opcional)](base/BASE-007-llm-gratuito/spec.md) | Pendiente | SEG-001 |
| BASE-008 | [Formato común de paquetes por sector](base/BASE-008-paquetes-por-sector/spec.md) | Pendiente | SEG-001 |
| BASE-009 | [Skills y agentes para construir sectores](base/BASE-009-skills-y-agentes/spec.md) | Pendiente | BASE-008, SEC-001 |

### Seguros
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| SEG-001 | [Modo local completo de Yelo](sectores/seguros/SEG-001-modo-local-completo/spec.md) | Pendiente | BASE-003 |

### Agro
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| AGR-001 | [Plataforma Agro multi-operador (visión y fases)](sectores/agro/AGR-001-plataforma-agro/spec.md) | En curso (fase 0) | BASE-003, BASE-008 |
| AGR-002 | [Demo de la Plataforma Agro (fase 0)](sectores/agro/AGR-002-demo-plataforma-agro/spec.md) | Lista para construir | AGR-001 |

### Salud
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| SAL-001 | [Demo del sector salud](sectores/salud/SAL-001-demo-salud/spec.md) | Pendiente | BASE-008 |

### Seguridad (aplica a todas las apps)
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| SEC-001 | [Línea base y modelo de amenazas](seguridad/SEC-001-linea-base/spec.md) | Pendiente | — |
| SEC-002 | [Identidad, sesiones y control de acceso](seguridad/SEC-002-identidad-y-acceso/spec.md) | Pendiente | SEC-001 |
| SEC-003 | [Secretos y cadena de suministro](seguridad/SEC-003-secretos-y-cadena-de-suministro/spec.md) | En curso (gitleaks listo) | SEC-001 |
| SEC-004 | [Integridad de negocio y pagos](seguridad/SEC-004-integridad-de-negocio-y-pagos/spec.md) | Pendiente | SEC-002 |
| SEC-005 | [Entradas, contenido y archivos](seguridad/SEC-005-entradas-contenido-y-archivos/spec.md) | Pendiente | SEC-001 |
| SEC-006 | [Seguridad de chatbots y agentes](seguridad/SEC-006-seguridad-de-ia/spec.md) | Pendiente | SEC-001 |
| SEC-007 | [Datos, respaldos y continuidad](seguridad/SEC-007-datos-respaldos-y-continuidad/spec.md) | Pendiente | SEC-001 |
| SEC-008 | [Verificación continua](seguridad/SEC-008-verificacion-continua/spec.md) | Pendiente | SEC-002 a SEC-006 |
| SEC-009 | [Infraestructura, red y servidores](seguridad/SEC-009-infraestructura-y-red/spec.md) | Pendiente | SEC-001 |
| SEC-010 | [Privacidad y cumplimiento legal](seguridad/SEC-010-privacidad-y-cumplimiento/spec.md) | Pendiente | SEC-001 |
| SEC-011 | [Abuso, fraude y bots](seguridad/SEC-011-abuso-y-fraude/spec.md) | Pendiente | SEC-002, SEC-004 |
| SEC-012 | [Aislamiento entre operadores](seguridad/SEC-012-aislamiento-multi-operador/spec.md) | Pendiente | SEC-002 |

## Orden sugerido
**Prioridad actual (decisión de Daniel):** AGR-002, la demo de la Plataforma Agro.

BASE-001 (gitleaks ya listo) → SEC-001 → BASE-009 T2–T3 (skills de spec y de revisión de seguridad) → BASE-002 y BASE-003 en paralelo → SEG-001 y SEC-005/SEC-006 sobre el sitio → BASE-008 → BASE-009 → AGR-001 (fase 0) y SAL-001 → SEC-002, SEC-004, SEC-007 a SEC-012 antes de AGR-001 fase 1 → BASE-004 → BASE-005 → BASE-006 → BASE-007.
