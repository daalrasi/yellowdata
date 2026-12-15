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
├── motor/            motor de agentes del sector seguros (pasará a sectores/seguros/motor, BASE-010 fase 3)
├── sectores/
│   ├── sector.schema.json   formato de sector.json (BASE-008, BASE-010)
│   └── <id>/         paquete del sector: sector.json (stack, rag y rutas de código), datos sintéticos, prompts, tools
├── compartido/       solo lo que usan 2 o más sectores (aún no existe; primer candidato: rag/, BASE-010 fase 4)
├── scripts/          controles del repo: validar-sectores.mjs, revisar-imports-sectores.mjs, revisar-permisos.mjs, tablero.mjs
├── deploy/           demo en vivo agendada
└── openspec/
    ├── base/         lo común a todo Yellowdata (repo, hosting, DNS, demo en vivo) → BASE-NNN
    ├── seguridad/    controles de seguridad que deben cumplir todas las apps → SEC-NNN
    ├── errores/      cada error encontrado, con su corrección y su control → ERR-NNN
    └── sectores/
        ├── seguros/  → SEG-NNN
        ├── agro/     → AGR-NNN
        └── salud/    → SAL-NNN
```

## Arquitectura
| Pieza | Dónde vive | Cuándo corre |
|---|---|---|
| `apps/sitio` (Next.js) | Hostinger Business, Web App de Node.js 22 (paquete standalone, sitio completo; BASE-003) | Siempre |
| `motor/` (FastAPI + agentes del sector seguros) | Máquina temporal (Droplet) desde el Registry | Solo durante una demo agendada |
| `sectores/<id>/sector.json` | Repo; la CI lo valida contra `sectores/sector.schema.json` y revisa que ningún sector importe a otro | En cada PR |
| `compartido/` (futuro) | Repo; solo código usado por dos o más sectores (BASE-010 R4) | — |
| `apps/<sector>` | Por definir en la spec de cada plataforma | Siempre, cuando exista un operador |
| Plataforma Agro (`agro.yellowdata.com.co`) | Droplet permanente (distinto del temporal del motor): imagen de `apps/sitio` compilada con `AGRO_ONLY=1` (solo sirve `/sectores/agro/**`), detrás de Caddy y de Cloudflare (Full strict, el origen solo acepta a Cloudflare); imagen desde el Registry de GitLab; despliegue manual con `deploy/agro/desplegar.sh`. Primero la demo y luego marca blanca (AGR-004) | Siempre |
| DNS `yellowdata.com.co` | Cloudflare (pendiente: BASE-004) | Siempre |
| Código | GitHub (principal) → espejo en GitLab | — |
| Imágenes `motor`, `sitio` y `agro` | Container Registry de GitLab (`agro` la publica `.github/workflows/agro-imagen.yml`) | — |

## Reglas de arquitectura
1. **App propia por sector** solo cuando un operador real la usa con su marca y con datos de usuarios reales. Antes de eso, el sector es una demo dentro de `apps/sitio`.
2. **Stack propio por sector; algo pasa a `compartido/` solo cuando lo usan dos sectores** ([BASE-010](base/BASE-010-componentes-por-sector/spec.md) R4). Cada sector declara su stack (lenguaje, gestor, lockfile, CI, imagen, despliegue y rutas de código) en `sectores/<id>/sector.json`, con su propio lockfile, job de CI, auditoría de dependencias y despliegue. Un sector no importa código de otro (lo verifica `scripts/revisar-imports-sectores.mjs` en la CI). `motor/` es hoy el motor del sector seguros, no un motor común; su traslado a `sectores/seguros/` es la fase 3 de BASE-010 y lo decide Daniel.

3. **Seguridad por diseño.** Toda spec incluye una sección «Seguridad» y al menos un criterio de aceptación de seguridad con prueba automática (SEC-001). Ninguna app con usuarios reales sale a producción sin cumplir SEC-002 a SEC-012.

## Convenciones
- **GitHub primero.** GitLab es solo espejo para el pipeline de imágenes y el Registry.
- Solo dos ramas permanentes: `main` y `develop`. Las ramas de trabajo se borran al fusionar.
- Los commits, push y PR los hace Daniel. Sin coautoría de asistentes en los commits.
- Ningún secreto en el repo: claves en GitHub Secrets, variables de GitLab o el panel de la Web App de Hostinger.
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
| BASE-001 | [Repo propio en GitHub](base/BASE-001-repo-propio/spec.md) | Hecha (falta T8, de Daniel) | — |
| BASE-002 | [Espejo a GitLab y Registry](base/BASE-002-espejo-gitlab-registry/spec.md) | Hecha | BASE-001 |
| BASE-003 | [Sitio en Hostinger (modo local)](base/BASE-003-sitio-cpanel/spec.md) | En curso (destino cambiado de cPanel a Hostinger el 2026-12-14; falta dejar un solo DNS y publicar) | BASE-001 |
| BASE-004 | [DNS en Cloudflare](base/BASE-004-dns-cloudflare/spec.md) | Pendiente | — |
| BASE-005 | [Demo en vivo agendada](base/BASE-005-demo-en-vivo/spec.md) | Pendiente | BASE-002, BASE-004 |
| BASE-006 | [Explorar la última demo grabada](base/BASE-006-ultima-demo/spec.md) | Pendiente | BASE-005 |
| BASE-007 | [Modelo gratuito que redacta (opcional)](base/BASE-007-llm-gratuito/spec.md) | Pendiente | SEG-001 |
| BASE-008 | [Formato común de paquetes por sector](base/BASE-008-paquetes-por-sector/spec.md) | En curso (T1 lista) | SEG-001 |
| BASE-009 | [Skills y agentes para construir sectores](base/BASE-009-skills-y-agentes/spec.md) | En curso | BASE-008, SEC-001 |
| BASE-010 | [Componentes y stack propios por sector, con RAG compartido](base/BASE-010-componentes-por-sector/spec.md) | En curso (fases 1 y 2 hechas; fase 3 por decidir) | BASE-008, BASE-009 |
| BASE-011 | [Rediseño completo de la marca y del sitio](base/BASE-011-rediseno-de-marca-y-sitio/spec.md) | Pendiente (bloquea BASE-003 T9) | BASE-003 |

### Seguros
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| SEG-001 | [Modo local completo de Yelo](sectores/seguros/SEG-001-modo-local-completo/spec.md) | Pendiente | BASE-003 |

### Agro
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| AGR-001 | [Plataforma Agro multi-operador (visión y fases)](sectores/agro/AGR-001-plataforma-agro/spec.md) | En curso (fase 0) | BASE-003, BASE-008 |
| AGR-002 | [Demo de la Plataforma Agro (fase 0)](sectores/agro/AGR-002-demo-plataforma-agro/spec.md) | Hecha | AGR-001 |
| AGR-003 | [Agro como sección del sector dentro del sitio](sectores/agro/AGR-003-agro-seccion-del-sector/spec.md) | Hecha | AGR-002 |
| AGR-004 | [Plataforma Agro en el Droplet](sectores/agro/AGR-004-agro-en-droplet/spec.md) | En curso (imagen y scripts listos; faltan Droplet, DNS y despliegue) | AGR-003, BASE-002, BASE-004, SEC-009 |

### Salud
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| SAL-001 | [Demo del sector salud](sectores/salud/SAL-001-demo-salud/spec.md) | Pendiente | BASE-008 |

### Errores (cada error encontrado, con su corrección y su control; ver [errores/README.md](errores/README.md))
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| ERR-001 | [Next.js con vulnerabilidades conocidas (crítica)](errores/ERR-001-next-vulnerable/spec.md) | Hecha | — |
| ERR-002 | [Lockfile sin binarios opcionales](errores/ERR-002-lockfile-sin-binarios/spec.md) | Hecha | — |
| ERR-003 | [Archivos del repo de solo lectura](errores/ERR-003-archivos-solo-lectura/spec.md) | Hecha | — |
| ERR-004 | [Cifras truncadas en celular](errores/ERR-004-cifras-truncadas-celular/spec.md) | Hecha | AGR-002 |
| ERR-005 | [Demo aislada del sitio](errores/ERR-005-demo-aislada-del-sitio/spec.md) | Hecha | AGR-003 |
| ERR-006 | [Dependencias vulnerables del motor](errores/ERR-006-motor-dependencias-vulnerables/spec.md) | Hecha | ERR-001 |
| ERR-007 | [Fuga de detalles en errores de la API](errores/ERR-007-fuga-de-detalles-en-errores-api/spec.md) | Hecha | ERR-006 |
| ERR-008 | [Script de servidor ejecutado en local](errores/ERR-008-script-de-servidor-ejecutado-en-local/spec.md) | Hecha | AGR-004 |
| ERR-009 | [Dependencias de la imagen del motor sin auditar](errores/ERR-009-dependencias-de-imagen-sin-auditar/spec.md) | Hecha | ERR-001, ERR-006 |
| ERR-010 | [`orjson` vulnerable y sin versión corregida](errores/ERR-010-orjson-vulnerable-sin-correccion/spec.md) | Corregida con `meteorjson`, sin excepciones (falta T12: reemplazarlo antes del 2027-05-01) | ERR-001, ERR-009 |
| ERR-011 | [`npm` vulnerable dentro de la imagen del sitio](errores/ERR-011-npm-vulnerable-en-imagen-del-sitio/spec.md) | Hecha (falta confirmar el pipeline de GitLab) | ERR-009, AGR-004 |
| ERR-012 | [`npm install` de Hostinger borra `node_modules` del paquete](errores/ERR-012-npm-install-borra-el-paquete-en-hostinger/spec.md) | En curso (corregida; falta ver la CI del paquete en GitHub) | BASE-003 |

### Seguridad (aplica a todas las apps)
| ID | Spec | Estado | Depende de |
|---|---|---|---|
| SEC-001 | [Línea base y modelo de amenazas](seguridad/SEC-001-linea-base/spec.md) | Pendiente | — |
| SEC-002 | [Identidad, sesiones y control de acceso](seguridad/SEC-002-identidad-y-acceso/spec.md) | Pendiente | SEC-001 |
| SEC-003 | [Secretos y cadena de suministro](seguridad/SEC-003-secretos-y-cadena-de-suministro/spec.md) | En curso | SEC-001 |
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
**Primera parte cerrada el 2026-12-14** (daalrasi/yellowdata#154). **Prioridad actual:** publicar: BASE-003 (sitio), BASE-004 (DNS) y AGR-004 (agro en su Droplet).


BASE-001 (gitleaks ya listo) → SEC-001 → BASE-009 T2–T3 (skills de spec y de revisión de seguridad) → BASE-002 y BASE-003 en paralelo → SEG-001 y SEC-005/SEC-006 sobre el sitio → BASE-008 → BASE-009 → BASE-010 (fase 1 y 2 pronto; fase 3 la decide Daniel, después de ERR-006 y ERR-007; fase 4 cuando un segundo sector necesite RAG) → AGR-001 (fase 0) y SAL-001 → SEC-002, SEC-004, SEC-007 a SEC-012 antes de AGR-001 fase 1 → BASE-004 → BASE-005 → BASE-006 → BASE-007.
