# Instrucciones para agentes de IA

1. Lee `openspec/project.md` antes de cualquier cambio. Trabaja solo sobre una spec existente (`openspec/<área>/<ID>-*/`); si no existe, propónla primero.
2. Seguridad por diseño: cumple las specs `openspec/seguridad/SEC-*`. Nunca confíes en datos del navegador (precios, roles, ids de otros usuarios); valida sesión y dueño en el servidor.
3. Nunca escribas secretos, llaves ni datos personales reales en código, pruebas, prompts ni mensajes. Usa variables de entorno y datos sintéticos.
4. No hagas commits, push, merges ni despliegues: deja los cambios listos para revisión humana.
5. Todo cambio llega con pruebas, incluida al menos una de seguridad cuando toca entradas, sesiones, pagos, archivos o agentes.
6. Idioma del proyecto: español.
7. En Claude Code, los agentes del proyecto están en `.claude/agents/` y el flujo líder → Explore → implementer → revisor-seguridad en `CLAUDE.md`.
8. Cada error que encuentres se registra como spec ERR con la skill `registrar-error`.
9. Si un archivo del repo está en solo lectura, no lo fuerces con chmod en silencio: corre `node scripts/revisar-permisos.mjs` y repórtalo (ERR-003). Córrelo también antes de entregar, junto con las pruebas.
10. Crea y edita archivos con las herramientas Write y Edit; nunca con heredoc, `cat >`, `tee` ni `printf >` en Bash (ERR-008).
