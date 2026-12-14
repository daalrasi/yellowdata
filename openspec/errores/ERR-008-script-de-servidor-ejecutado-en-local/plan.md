# Plan · ERR-008

1. Regla en `.claude/agents/implementer.md` y `AGENTS.md`: los archivos se crean con Write y Edit, nunca con heredoc, `cat >`, `tee` ni `printf >`.
2. `.claude/hooks/bloquear-heredoc-a-archivo.mjs`:
   - Lee el JSON de `PreToolUse` por stdin.
   - Si `tool_name` es `Bash` y el comando tiene un heredoc (`<<` o `<<-`) cuya salida va a un archivo (`>`, `>>` o `tee` en el mismo comando), sale con 2 y un mensaje en español que pide usar Write.
   - En cualquier otro caso sale con 0.
   - Excepción: escribir en el scratchpad o en `/tmp` sí se permite.
3. `.claude/hooks/bloquear-heredoc-a-archivo.test.mjs` con `node:test`: el caso real de ERR-008, `cat > x <<'EOF'`, `tee x <<EOF`, un heredoc a `git commit -F -`, `python3 - <<EOF` sin redirección y comandos sin heredoc.
4. Documentar en este plan cómo activarlo en `.claude/settings.json` (`hooks.PreToolUse` con matcher `Bash`). Lo activa Daniel.
5. Agregar L-008 al catálogo de lecciones.

## Límite conocido
El hook usa heurísticas de texto, no un parser de shell. Pueden pasar formas raras, como `exec 3>archivo` seguido de un heredoc, o una redirección escrita en una línea distinta a la del `<<`. Por eso la regla en el agente se mantiene aunque el hook esté activo.

### Límites conocidos añadidos tras la revisión de seguridad
- **Symlinks en `/tmp`:** un enlace dentro de `/tmp` que apunte a otra carpeta se trata como destino permitido, porque el hook no resuelve rutas.
- **Apóstrofes sueltos:** una comilla sin cerrar en la línea del heredoc (`echo it's > x <<EOF`) desordena el análisis de comillas.
- **Grupos `{ ...; } > archivo`:** una redirección de grupo en una línea distinta a la del `<<` no se detecta.
- **Falso positivo:** un commit cuyo mensaje cita `cat > x <<EOF` en la misma línea del heredoc puede bloquearse; se resuelve escribiendo el mensaje con Write y usando `git commit -F archivo`.
- **Heredoc anidado:** se detecta cuando el cuerpo abre otro heredoc con el mismo delimitador (la firma real del error); `bash <<EOF` y `ssh host 'bash -s' <<'EOF'` por sí solos se permiten, igual que los heredocs secuenciales con el mismo delimitador.
- **Estructura:** `bloquear-heredoc-a-archivo.mjs` es solo el punto de entrada y siempre ejecuta `main()`; la lógica (`evaluar`) vive en `evaluar-comando.mjs`. Así funciona por symlink y por ruta relativa (hay pruebas).

## Fail-open y cómo verificar que el hook está activo
Si el JSON es inválido, `command` no es texto o el análisis falla, el hook sale con 0 y avisa por stderr. **Con código 0 ese aviso no se ve en la conversación**, así que un hook roto pasa desapercibido. Para comprobar que está activo, Daniel puede pedirle a un agente que ejecute este comando en Bash y debe verlo rechazado con «Bloqueado (ERR-008)»:

`cat > deploy/prueba-err008.txt <<'EOF'` (una línea de texto) `EOF`

Si el comando se ejecuta, el hook no está activo. Las pruebas se corren con `node --test ".claude/hooks/*.test.mjs"` (con Node 24, `node --test .claude/hooks/` con una carpeta falla; hay que pasar el patrón entre comillas).

## Pendientes (no son de este agente)
- **Daniel:** proteger `.claude/hooks/` y `.claude/settings.json` con CODEOWNERS y revisión obligatoria, para que nadie desactive el control sin que otra persona lo vea.
- **Líder:** agregar `node --test ".claude/hooks/*.test.mjs"` a la CI cuando el otro agente termine de editar `ci.yml`.

## Formato del hook (Claude Code)
No hay documentación local de Claude Code en `~/.claude` ni en la ayuda del CLI (`claude --help` solo menciona hooks de pasada), así que se usó el formato conocido de los hooks `PreToolUse`:
- **Entrada:** JSON por stdin con `tool_name` (aquí `Bash`) y `tool_input.command`, además de `session_id`, `cwd` y otros campos que el hook ignora.
- **Salida:** código `0` permite; código `2` bloquea la llamada y el stderr se le devuelve al agente. Cualquier otro código distinto de 0 y 2 es un error no bloqueante.
- **Verificar al activar:** Daniel debe comprobar en su versión de Claude Code que un comando bloqueado muestra el mensaje (por ejemplo, pedirle a un agente que cree un archivo con `cat >`).

## Decisiones
- **JSON inválido, sale con 0.** Un hook roto o una entrada inesperada no debe frenar todo el trabajo del equipo; se avisa por stderr. El riesgo se acepta porque el hook es una segunda barrera: la primera es la regla en `implementer.md` y `AGENTS.md`.
- **Solo revisa las líneas con heredoc.** El cuerpo del heredoc puede contener `>` legítimos (texto de un commit, código de Python). Así `git commit -F - <<'MSG'` con «a > b» en el cuerpo pasa.
- **Destinos permitidos:** `/tmp/`, `/private/tmp/`, `/var/folders/`, `/private/var/folders/`, cualquier ruta con `/scratchpad/`, y `/dev/null`, `/dev/stdout`, `/dev/stderr`. Una ruta con `..` nunca se permite.

## Evidencia AC3 (2026-12-09)
Pruebas: `node --test .claude/hooks/bloquear-heredoc-a-archivo.test.mjs` → 52 pruebas, 52 en verde (tras la revisión de seguridad). `node scripts/revisar-permisos.mjs` → «Permisos OK».

Demostración con el JSON de `PreToolUse` por stdin:
- **Comando real de ERR-008** (`cat > deploy/agro/preparar-servidor.sh <<'EOF'` con un `cat > /etc/apt/x <<EOF` y un `EOF` interno) → código de salida **2**, stderr: «Bloqueado (ERR-008): no crees ni edites archivos con heredoc, `cat >`, `tee` ni `printf >` en Bash. [...] Usa las herramientas Write o Edit.»
- **`git commit -F - <<'MSG'`** → código de salida **0** (permitido).

## Activación (la decide Daniel, no está aplicada)
Agregar a `.claude/settings.json`; si ya existe la clave `hooks`, combinar con ella:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/bloquear-heredoc-a-archivo.mjs\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```
