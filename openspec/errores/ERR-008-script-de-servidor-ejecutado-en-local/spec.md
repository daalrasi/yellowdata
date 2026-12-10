# ERR-008 · Script de servidor ejecutado en la máquina local

> Severidad: alta · Responsable: Daniel Silva · Origen: AGR-004 (T7, `deploy/agro/preparar-servidor.sh`)

## Síntoma
Un agente escribió `deploy/agro/preparar-servidor.sh` con un heredoc dentro de un comando Bash. El script tenía su propio heredoc con el mismo delimitador (`EOF`), que cerró antes de tiempo el heredoc externo. Las líneas siguientes se ejecutaron en el Mac del desarrollador, entre ellas `systemctl`, `ufw`, `swapon`, `fallocate`, `cat > /etc/apt/...` y `echo >> /etc/fstab`.

## Impacto y severidad
- **Esta vez no hubo daño.** Todo falló porque `sudo` pide contraseña y las rutas no existen en macOS. El líder verificó que no aparecieron `/etc/fstab`, `/swapfile`, `/etc/apt` ni `/etc/fail2ban`.
- **Por qué es alta.** El mismo error en otra máquina (Linux, con `sudo` sin contraseña o dentro de un contenedor con root) habría cambiado el firewall, el SSH, el fstab o la swap del equipo local. También puede pasar con comandos destructivos (`rm`, `docker system prune`).

## Causa raíz
- Los agentes pueden crear archivos con heredocs en Bash, que es un mecanismo frágil: un delimitador interno igual al externo, o uno sin comillas, convierte el contenido en comandos.
- Ninguna regla de los agentes prohibía usarlo para archivos con código ejecutable, y ningún control lo bloqueaba.

## Corrección
- El archivo ya se reescribió con la herramienta Write y no tiene contenido ejecutado por accidente; lo confirma la revisión de seguridad de AGR-004.
- Se agrega una regla al agente `implementer` y a `AGENTS.md`: los archivos se crean y se editan con las herramientas Write y Edit, nunca con heredoc, `cat >`, `tee` ni `printf >` en Bash. Esto aplica sobre todo a scripts de shell, Dockerfiles, YAML y configuración.

## Control preventivo
- **Hook `PreToolUse` para Bash**, en `.claude/hooks/bloquear-heredoc-a-archivo.mjs`. Rechaza los comandos que escriben un archivo del repo desde un heredoc (`<<` combinado con `>`, `>>` o `tee`) y le indica al agente que use Write.
  - Permite los heredocs que no escriben archivos, por ejemplo el texto de un commit o la entrada de `python3 -`.
  - Tiene pruebas con `node:test`: casos que se bloquean, casos que se permiten y el caso real de este error.
- Activarlo en `.claude/settings.json` cambia la configuración del proyecto, así que lo decide Daniel (T6).
- **Regla en `.claude/agents/implementer.md`**, como respaldo mientras el hook no esté activo.

## Lección portable
L-008 · Los archivos se crean con la herramienta de escritura, no con heredocs en la shell.

## Seguridad
- **Ejecución no intencional de comandos en la máquina del desarrollador.** Puede llevar a cambios de sistema, pérdida de datos o exposición de servicios locales.
- **Relación con SEC-009.** Los scripts de endurecimiento solo deben correr en el servidor de destino.
- **El hook no ejecuta el comando.** Solo lo lee y decide; no puede tocar el sistema.

## Criterios de aceptación
- **AC1** · La regla está en `implementer.md` y `AGENTS.md`, y `preparar-servidor.sh` está escrito de forma íntegra, sin contenido truncado. Lo verifica la revisión de AGR-004.
- **AC2** · El hook existe, tiene pruebas en verde y está documentado cómo activarlo.
- **AC3** · Demostración de que el control falla: el comando real que causó el error, pasado al hook, queda bloqueado con un mensaje claro. Un heredoc legítimo, por ejemplo un mensaje de commit, pasa.

## Origen
Implementer de AGR-004, 2026-12-09. Lo reportó el mismo agente. El líder verificó que no tuvo efecto en el sistema.
