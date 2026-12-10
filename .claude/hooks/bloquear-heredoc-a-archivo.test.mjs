import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), "bloquear-heredoc-a-archivo.mjs");

function correr(entrada) {
  const input = typeof entrada === "string" ? entrada : JSON.stringify(entrada);
  return spawnSync(process.execPath, [HOOK], { input, encoding: "utf8" });
}
const bash = (command) => ({ tool_name: "Bash", tool_input: { command } });

// Comando real de ERR-008: heredoc externo con un heredoc interno que repite EOF.
const CASO_REAL = [
  "cat > deploy/agro/preparar-servidor.sh <<'EOF'",
  "#!/usr/bin/env bash",
  "set -euo pipefail",
  "cat > /etc/apt/apt.conf.d/20auto-upgrades <<EOF",
  'APT::Periodic::Update-Package-Lists "1";',
  "EOF",
  "ufw --force enable",
  "echo '/swapfile none swap sw 0 0' >> /etc/fstab",
  "EOF",
].join("\n");

test("bloquea el comando real de ERR-008 con código 2 y mensaje claro", () => {
  const r = correr(bash(CASO_REAL));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Write/);
  assert.match(r.stderr, /ERR-008/);
});

for (const [nombre, comando] of [
  ["cat > x <<'EOF'", "cat > deploy/x.sh <<'EOF'\necho hola\nEOF"],
  ["cat >> x <<EOF", "cat >> README.md <<EOF\nlinea\nEOF"],
  ["cat <<EOF > x", "cat <<EOF > config.yml\na: 1\nEOF"],
  ["tee x <<EOF", "tee deploy/x.conf <<EOF\na=1\nEOF"],
  ["sudo tee -a x <<EOF", "sudo tee -a /etc/fstab <<EOF\nx\nEOF"],
  ["<<- con tabulaciones", "cat > a.sh <<-EOF\n\techo\n\tEOF"],
  ["destino con comillas", 'cat > "mi archivo.txt" <<EOF\nx\nEOF'],
  ["escape con ..", "cat > /tmp/../etc/x <<EOF\nx\nEOF"],
]) {
  test(`bloquea ${nombre}`, () => assert.equal(correr(bash(comando)).status, 2));
}

for (const [nombre, comando] of [
  ["git commit -F - con heredoc", "git commit -F - <<'MSG'\nfeat: algo con a > b\n\nCo-Authored-By: x\nMSG"],
  ["python3 - sin redirección", "python3 - <<EOF\nprint(1 > 0)\nEOF"],
  ["heredoc con 2>&1 y /dev/null", "python3 - <<EOF 2>&1 >/dev/null\nprint(1)\nEOF"],
  ["here-string", "cat <<< 'hola' > /tmp/x"],
  ["destino en /tmp", "cat > /tmp/prueba.sh <<'EOF'\necho\nEOF"],
  ["destino en /private/tmp", "cat > /private/tmp/x <<EOF\nx\nEOF"],
  ["destino en el scratchpad", "cat > /private/tmp/claude-503/s/1/scratchpad/x.txt <<EOF\nx\nEOF"],
  ["tee a /tmp", "tee /tmp/x <<EOF\nx\nEOF"],
  ["sin heredoc, redirección normal", "echo hola > salida.txt"],
  ["comando simple", "ls -la && git status"],
  ["comparación en commit -m", 'git commit -m "a > b" -F - <<MSG\nx\nMSG'],
]) {
  test(`permite ${nombre}`, () => assert.equal(correr(bash(comando)).status, 0));
}

test("ignora herramientas que no son Bash", () => {
  const r = correr({ tool_name: "Write", tool_input: { command: CASO_REAL } });
  assert.equal(r.status, 0);
});

test("entrada sin tool_input permite", () => assert.equal(correr({ tool_name: "Bash" }).status, 0));

test("JSON inválido: sale con 0 y avisa por stderr", () => {
  const r = correr("esto no es json");
  assert.equal(r.status, 0);
  assert.match(r.stderr, /JSON/);
});

test("entrada vacía: sale con 0 y avisa", () => {
  const r = correr("");
  assert.equal(r.status, 0);
  assert.match(r.stderr, /JSON/);
});

for (const [nombre, comando] of [
  [">|", "cat >| deploy/x <<EOF\nx\nEOF"],
  ["&>", "cat &> deploy/x <<EOF\nx\nEOF"],
  ["1>", "cat 1> deploy/x <<EOF\nx\nEOF"],
  [">&archivo", "cat >&deploy/x <<EOF\nx\nEOF"],
  [">& archivo", "cat >& deploy/x <<EOF\nx\nEOF"],
  ["tee -a /etc/x", "tee -a /etc/x <<EOF\nx\nEOF"],
  ["tee con un destino bueno y uno malo", "tee /tmp/ok /etc/x <<EOF\nx\nEOF"],
  ["/usr/bin/tee", "/usr/bin/tee deploy/x <<EOF\nx\nEOF"],
  ["command tee", "command tee deploy/x <<EOF\nx\nEOF"],
  ["tee con ruta entre comillas", "tee '/etc/mi x' <<EOF\nx\nEOF"],
  [".. dentro de /private/tmp", "cat > /private/tmp/../etc/x <<EOF\nx\nEOF"],
  ["ruta entre comillas dobles", 'cat > "/etc/x" <<EOF\nx\nEOF'],
  ["continuación con barra", "cat \\\n  > deploy/x <<EOF\nx\nEOF"],
  ["dd of=", "dd of=/etc/x <<EOF\nx\nEOF"],
  ["scratchpad falso (includes)", "cat > /etc/scratchpad/x <<EOF\nx\nEOF"],
]) {
  test(`bloquea ${nombre}`, () => assert.equal(correr(bash(comando)).status, 2));
}

test("bloquea heredoc anidado con el mismo delimitador aunque no haya redirección", () => {
  const r = correr(bash("bash <<EOF\necho uno\ncat <<EOF\nx\nEOF\necho dos\nEOF"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /mismo delimitador/);
});

test("bloquea el anidado aunque el destino sea /tmp", () => {
  const r = correr(bash("cat > /tmp/x.sh <<'EOF'\ncat > /etc/y <<EOF\nz\nEOF\nEOF"));
  assert.equal(r.status, 2);
});

for (const [nombre, comando] of [
  ["heredocs secuenciales con el mismo delimitador", "cat <<EOF\nuno\nEOF\ncat <<EOF\ndos\nEOF"],
  ["bash <<EOF solo", "bash <<EOF\necho hola\nEOF"],
  ["ssh con bash -s", "ssh host 'bash -s' <<'EOF'\nsystemctl status x\nEOF"],
  ["delimitadores distintos anidados", "bash <<OUT\ncat <<IN\nx\nIN\nOUT"],
  [">&1 y >&2 y >&-", "python3 - <<EOF >&2 2>&1 >&-\nprint(1)\nEOF"],
  ["tee solo con opciones y /tmp", "tee -a /tmp/a /tmp/b <<EOF\nx\nEOF"],
  ["dd a /tmp", "dd of=/tmp/x <<EOF\nx\nEOF"],
]) {
  test(`permite ${nombre}`, () => assert.equal(correr(bash(comando)).status, 0));
}

test("el hook funciona invocado por un symlink", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "err008-"));
  const enlace = path.join(dir, "hook.mjs");
  fs.symlinkSync(HOOK, enlace);
  const r = spawnSync(process.execPath, [enlace], { input: JSON.stringify(bash(CASO_REAL)), encoding: "utf8" });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(r.status, 2);
});

test("el hook funciona invocado por una ruta relativa", () => {
  const raiz = path.resolve(path.dirname(HOOK), "..", "..");
  const r = spawnSync(process.execPath, [".claude/hooks/bloquear-heredoc-a-archivo.mjs"], {
    cwd: raiz,
    input: JSON.stringify(bash(CASO_REAL)),
    encoding: "utf8",
  });
  assert.equal(r.status, 2);
});

test("Bash con command que no es texto: permite y avisa", () => {
  const r = correr({ tool_name: "Bash", tool_input: { command: 42 } });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /no es texto/);
});

test("seguridad: nunca ejecuta el comando", () => {
  const marca = "/tmp/err008-no-debe-existir-" + process.pid;
  const r = correr(bash(`cat > ${marca}.sh <<'EOF'\ntouch ${marca}\nEOF\ntouch ${marca}`));
  assert.equal(r.status, 0); // destino en /tmp: permitido, pero igualmente no se ejecuta
  const r2 = correr(bash(`cat > deploy/x <<'EOF'\ntouch ${marca}\nEOF\ntouch ${marca}`));
  assert.equal(r2.status, 2);
  assert.equal(spawnSync("test", ["-e", marca]).status, 1);
});
