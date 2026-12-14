import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { cubre, leerDependabot, leerFiltros, verificarCi } from "./verificar-ci-sectores.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "verificar-ci-sectores.mjs");
const RAIZ_REPO = path.join(path.dirname(SCRIPT), "..");

const CI = `name: CI
jobs:
  cambios:
    runs-on: x
    outputs:
      uno: \${{ steps.r.outputs.uno }}
    steps:
      - run: git show "origin/\${BASE_REF}:.github/filtros-sectores.yml" > filtros-base.yml
      - uses: dorny/paths-filter@aaaa
        with:
          filters: filtros-base.yml
  secretos:
    runs-on: x
  motor:
    needs: cambios
    if: needs.cambios.outputs.uno == 'true'
    runs-on: x
    steps:
      - run: echo
        if: github.event_name != 'x'
  controles-repo:
    if: github.event_name != 'schedule'
    runs-on: x
  ci-ok:
    if: always()
    needs: [cambios, secretos, motor, controles-repo]
    runs-on: x
`;

const FILTROS = `# comentario
uno:
  - "pkg/**"
  - "sectores/uno/**"
  - ".github/workflows/ci.yml"
  - ".github/filtros-sectores.yml"
`;

const DEPENDABOT = `version: 2
updates:
  - package-ecosystem: uv
    directory: /pkg
    schedule:
      interval: weekly
`;

const SECTOR = {
  id: "uno",
  nombre: "Uno",
  estado: "demo",
  fuentes: [],
  stack: {
    lenguaje: "Python",
    gestor: "uv",
    lockfile: "pkg/uv.lock",
    ci: [{ workflow: "ci.yml", job: "motor" }],
    imagen: null,
    despliegue: "x",
    rutas_codigo: ["pkg", "sectores/uno"],
  },
  rag: { coleccion: null, consulta_a: [], embeddings: false },
};

/** Raíz temporal con una CI válida; cada prueba cambia solo lo que quiere romper. */
function raiz({ ci = CI, filtros = FILTROS, dependabot = DEPENDABOT, sector = SECTOR, dockerfile = false } = {}) {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), "verificar-ci-"));
  const escribir = (rel, texto) => {
    fs.mkdirSync(path.dirname(path.join(r, rel)), { recursive: true });
    fs.writeFileSync(path.join(r, rel), texto);
  };
  escribir(".github/workflows/ci.yml", ci);
  escribir(".github/filtros-sectores.yml", filtros);
  escribir(".github/dependabot.yml", dependabot);
  escribir("pkg/uv.lock", "");
  if (dockerfile) escribir("pkg/Dockerfile", "FROM scratch\n");
  escribir("sectores/uno/sector.json", JSON.stringify(sector));
  return r;
}

const errores = (r) => verificarCi(r).errores;
const conStack = (cambios) => ({ ...SECTOR, stack: { ...SECTOR.stack, ...cambios } });

test("una CI completa y un sector cubierto no producen errores", () => {
  assert.deepEqual(errores(raiz()), []);
});

test("cubre: igualdad, carpeta con /** y sin falsos positivos por prefijo", () => {
  assert.equal(cubre("pkg/**", "pkg"), true);
  assert.equal(cubre("pkg/**", "pkg/a/b.ts"), true);
  assert.equal(cubre("pkg/a.ts", "pkg/a.ts"), true);
  assert.equal(cubre("pkg/**", "pkg2/a.ts"), false);
  assert.equal(cubre("pkg/a/**", "pkg"), false);
  assert.equal(cubre("pkg/a.ts", "pkg/a.tsx"), false);
});

test("un sector sin filtro: el job de ci.yml no usa cambios y el error dice sector y job", () => {
  const ci = CI.replace("    if: needs.cambios.outputs.uno == 'true'\n", "");
  const e = errores(raiz({ ci }));
  assert.equal(e.length, 1);
  assert.match(e[0], /sectores\/uno\/sector\.json/);
  assert.match(e[0], /job "motor".*no tiene filtro por rutas/);
});

test("un sector cuyo filtro no existe en filtros-sectores.yml falla", () => {
  const ci = CI.replace("outputs.uno == 'true'", "outputs.otro == 'true'");
  const e = errores(raiz({ ci }));
  assert.ok(e.some((m) => /filtro "otro", que no existe/.test(m)), e.join("\n"));
});

test("una ruta de código fuera del filtro falla y la nombra", () => {
  const filtros = FILTROS.replace('  - "pkg/**"\n', '  - "pkg/src/**"\n');
  const e = errores(raiz({ filtros }));
  assert.ok(e.some((m) => /no cubre "pkg"/.test(m)), e.join("\n"));
});

test("el lockfile fuera del filtro falla", () => {
  const sector = conStack({ lockfile: "pkg/uv.lock", rutas_codigo: ["pkg/src", "sectores/uno"] });
  const filtros = FILTROS.replace('  - "pkg/**"\n', '  - "pkg/src/**"\n');
  const e = errores(raiz({ sector, filtros }));
  assert.ok(e.some((m) => /no cubre "pkg\/uv\.lock"/.test(m)), e.join("\n"));
});

test("el filtro debe cubrir el propio ci.yml", () => {
  const filtros = FILTROS.replace('  - ".github/workflows/ci.yml"\n', "");
  const e = errores(raiz({ filtros }));
  assert.ok(e.some((m) => /no cubre "\.github\/workflows\/ci\.yml"/.test(m)), e.join("\n"));
});

test("un filtro con patrones de exclusión o comodines raros se rechaza (no se puede asegurar qué cubre)", () => {
  const { errores: e } = leerFiltros('uno:\n  - "!pkg/x/**"\n  - "pkg/*.ts"\n  - sin-comillas\n');
  assert.equal(e.length, 3);
});

test("un sector sin entrada de Dependabot falla", () => {
  const e = errores(raiz({ dependabot: "version: 2\nupdates: []\n" }));
  assert.equal(e.length, 1);
  assert.match(e[0], /entrada "uv" con directory "\/pkg"/);
});

test("Dependabot con otro ecosistema o directorio no basta", () => {
  const otroEco = DEPENDABOT.replace("package-ecosystem: uv", "package-ecosystem: npm");
  assert.equal(errores(raiz({ dependabot: otroEco })).length, 1);
  const otroDir = DEPENDABOT.replace("directory: /pkg", "directory: /otro");
  assert.equal(errores(raiz({ dependabot: otroDir })).length, 1);
});

test("si hay un Dockerfile junto al lockfile, Dependabot necesita también la entrada docker", () => {
  assert.deepEqual(errores(raiz({ dockerfile: true, dependabot: `${DEPENDABOT}  - package-ecosystem: docker\n    directory: /pkg\n` })), []);
  const e = errores(raiz({ dockerfile: true }));
  assert.equal(e.length, 1);
  assert.match(e[0], /entrada "docker"/);
});

test("un sector en-construccion se omite aunque no tenga filtro ni Dependabot", () => {
  const sector = { ...SECTOR, estado: "en-construccion", stack: { ...SECTOR.stack, lockfile: null, ci: null, gestor: null } };
  assert.deepEqual(errores(raiz({ sector, dependabot: "version: 2\nupdates: []\n", ci: CI.replace("    if: needs.cambios.outputs.uno == 'true'\n", "") })), []);
});

test("el job cambios debe declarar la salida del filtro que usa un job", () => {
  const ci = CI.replace("      uno: ${{ steps.r.outputs.uno }}\n", "      dos: ${{ steps.r.outputs.dos }}\n");
  const e = errores(raiz({ ci }));
  assert.ok(e.some((m) => /no declara en outputs/.test(m)), e.join("\n"));
});

test("el if del job solo admite == 'true' unidos con ||: se rechazan &&, !=, 'false', multilínea y comentarios", () => {
  const O = "needs.cambios.outputs.uno == 'true'";
  const malas = [
    `${O} && needs.cambios.outputs.uno == 'true'`,
    "needs.cambios.outputs.uno != 'true'",
    "needs.cambios.outputs.uno == 'false'",
    "!(needs.cambios.outputs.uno == 'true')",
    `${O} # comentario`,
    `${O} || github.event_name == 'push'`,
    "github.event_name != 'schedule' && needs.cambios.outputs.uno == 'true' && needs.cambios.outputs.uno == 'true'",
    "|",
    ">-",
    "always()",
  ];
  for (const cond of malas) {
    const ci = CI.replace(`    if: ${O}\n`, `    if: ${cond}\n`);
    const e = errores(raiz({ ci }));
    assert.ok(e.some((m) => /condición no soportada/.test(m)), `${cond} → ${e.join("\n")}`);
  }
});

test("el if admite || y la forma github.event_name != 'schedule' && (... || ...)", () => {
  const filtros = `${FILTROS}otro:\n  - "x/**"\n  - ".github/workflows/ci.yml"\n  - ".github/filtros-sectores.yml"\n`;
  const ci = CI.replace("      uno: ${{ steps.r.outputs.uno }}\n", "      uno: ${{ steps.r.outputs.uno }}\n      otro: ${{ steps.r.outputs.otro }}\n").replace(
    "if: needs.cambios.outputs.uno == 'true'",
    "if: github.event_name != 'schedule' && (needs.cambios.outputs.uno == 'true' || needs.cambios.outputs.otro == 'true')",
  );
  assert.deepEqual(errores(raiz({ ci, filtros })), []);
});

test("un job con filtro necesita needs: cambios", () => {
  const ci = CI.replace("    needs: cambios\n    if: needs.cambios", "    if: needs.cambios");
  assert.ok(errores(raiz({ ci })).some((m) => /no tiene "needs: cambios"/.test(m)));
});

test("cada filtro usado debe incluir ci.yml y el archivo de filtros", () => {
  const sinFiltrosYml = FILTROS.replace('  - ".github/filtros-sectores.yml"\n', "");
  assert.ok(errores(raiz({ filtros: sinFiltrosYml })).some((m) => /filtro "uno" no cubre "\.github\/filtros-sectores\.yml"/.test(m)));
  const sinCi = FILTROS.replace('  - ".github/workflows/ci.yml"\n', "");
  assert.ok(errores(raiz({ filtros: sinCi })).some((m) => /filtro "uno" no cubre "\.github\/workflows\/ci\.yml"/.test(m)));
});

test("los filtros seguros y sitio deben incluir los archivos externos que leen sus pruebas", () => {
  const base = `${FILTROS}`;
  const ci = CI.replace("      uno: ${{ steps.r.outputs.uno }}\n", "      seguros: ${{ steps.r.outputs.seguros }}\n      uno: ${{ steps.r.outputs.uno }}\n").replace(
    "if: needs.cambios.outputs.uno == 'true'",
    "if: needs.cambios.outputs.uno == 'true' || needs.cambios.outputs.seguros == 'true'",
  );
  const comunes = '  - "pkg/**"\n  - ".github/workflows/ci.yml"\n  - ".github/filtros-sectores.yml"\n';
  const sinExternos = `${base}seguros:\n${comunes}`;
  const e = errores(raiz({ ci, filtros: sinExternos }));
  assert.ok(e.some((m) => /filtro "seguros" no cubre "\.gitlab-ci\.yml"/.test(m)), e.join("\n"));
  assert.ok(e.some((m) => /filtro "seguros" no cubre "apps\/sitio\/Dockerfile"/.test(m)), e.join("\n"));
  const externos = [".gitlab-ci.yml", "apps/sitio/Dockerfile", "deploy/agro/docker-compose.yml", "deploy/agro/actualizar-ips-cloudflare.sh", "deploy/agro/pruebas/caddy-origen.sh", ".github/workflows/**"];
  const conExternos = `${base}seguros:\n${comunes}${externos.map((p) => `  - "${p}"\n`).join("")}`;
  assert.deepEqual(errores(raiz({ ci, filtros: conExternos })), []);
});

test("ERR-011: todo Dockerfile del repo debe estar cubierto por el filtro seguros (el job motor lo revisa)", () => {
  const ci = CI.replace("      uno: ${{ steps.r.outputs.uno }}\n", "      seguros: ${{ steps.r.outputs.seguros }}\n      uno: ${{ steps.r.outputs.uno }}\n").replace(
    "if: needs.cambios.outputs.uno == 'true'",
    "if: needs.cambios.outputs.uno == 'true' || needs.cambios.outputs.seguros == 'true'",
  );
  const comunes = '  - ".github/workflows/ci.yml"\n  - ".github/filtros-sectores.yml"\n  - "pkg/**"\n';
  const externos = [".gitlab-ci.yml", ".github/workflows/**", "apps/sitio/Dockerfile", "deploy/agro/docker-compose.yml", "deploy/agro/actualizar-ips-cloudflare.sh", "deploy/agro/pruebas/caddy-origen.sh"];
  const filtros = `${FILTROS}seguros:\n${comunes}${externos.map((p) => `  - "${p}"\n`).join("")}`;
  const r = raiz({ ci, filtros });
  assert.deepEqual(errores(r), []);
  // Un Dockerfile nuevo, con otro nombre o en otra carpeta, queda sin cubrir hasta que se agregue al filtro
  for (const nombre of ["servicios/api/Dockerfile", "servicios/api/dockerfile.prod", "servicios/api/Dockerfile-agro", "x/api.Dockerfile", "x/Containerfile"]) {
    const nueva = raiz({ ci, filtros });
    fs.mkdirSync(path.dirname(path.join(nueva, nombre)), { recursive: true });
    fs.writeFileSync(path.join(nueva, nombre), "FROM scratch\n");
    const e = errores(nueva);
    assert.ok(e.some((m) => m.includes(`no cubre "${nombre}"`)), `${nombre}: ${e.join("\n")}`);
  }
  // Los de node_modules no cuentan, y el que ya cubre un patrón no da error
  fs.mkdirSync(path.join(r, "node_modules/x"), { recursive: true });
  fs.writeFileSync(path.join(r, "node_modules/x/Dockerfile"), "FROM scratch\n");
  fs.mkdirSync(path.join(r, "pkg/sub"), { recursive: true });
  fs.writeFileSync(path.join(r, "pkg/sub/Dockerfile"), "FROM scratch\n");
  assert.deepEqual(errores(r), []);
});

test("seguridad: cambios y secretos no pueden tener if; controles-repo solo el del cron", () => {
  const conIf = (id, cond) => CI.replace(new RegExp(`(  ${id}:\\n)`), `$1    if: ${cond}\n`);
  for (const id of ["cambios", "secretos"]) {
    assert.ok(errores(raiz({ ci: conIf(id, "github.event_name == 'push'") })).some((m) => new RegExp(`job "${id}": no puede tener "if"`).test(m)), id);
  }
  const ci = CI.replace("    if: github.event_name != 'schedule'\n    runs-on: x\n  ci-ok", "    if: false\n    runs-on: x\n  ci-ok");
  assert.ok(errores(raiz({ ci })).some((m) => /job "controles-repo": solo puede tener/.test(m)));
});

test("seguridad: los filtros del PR no sirven; cambios debe leer los de la rama base", () => {
  const delPr = CI.replace("filters: filtros-base.yml", "filters: .github/filtros-sectores.yml");
  assert.ok(errores(raiz({ ci: delPr })).some((m) => /filters: filtros-base\.yml/.test(m)));
  const sinGitShow = CI.replace(/.*git show.*\n/, "");
  assert.ok(errores(raiz({ ci: sinGitShow })).some((m) => /falta traer los filtros de la rama base/.test(m)));
});

test("ci-ok debe listar todos los jobs y correr siempre", () => {
  const sinMotor = CI.replace("needs: [cambios, secretos, motor, controles-repo]", "needs: [cambios, secretos, controles-repo]");
  assert.ok(errores(raiz({ ci: sinMotor })).some((m) => /falta "motor" en needs/.test(m)));
  const sinAlways = CI.replace("if: always()", "if: success()");
  assert.ok(errores(raiz({ ci: sinAlways })).some((m) => /if: always\(\)/.test(m)));
  const sinCiOk = CI.slice(0, CI.indexOf("  ci-ok:"));
  assert.ok(errores(raiz({ ci: sinCiOk })).some((m) => /falta el job "ci-ok"/.test(m)));
});

test("falta el job cambios o el archivo de filtros no se usa", () => {
  const sinFiltros = CI.replace("filters: filtros-base.yml", "filters: otro.yml");
  assert.ok(errores(raiz({ ci: sinFiltros })).some((m) => /debe usar "filters: filtros-base\.yml"/.test(m)));
});

test("Dependabot con directories se reporta (no se puede verificar)", () => {
  const d = `${DEPENDABOT}  - package-ecosystem: docker\n    directories:\n      - /pkg\n`;
  assert.ok(errores(raiz({ dependabot: d })).some((m) => /directories/.test(m)));
  assert.equal(leerDependabot(d).length, 2);
});

test("el repo real pasa (CLI: exit 0)", () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /CI por sector OK/);
});

test("CLI: una raíz con errores sale con 1 y la sin archivos sale con 2", () => {
  const mala = spawnSync(process.execPath, [SCRIPT, raiz({ dependabot: "version: 2\nupdates: []\n" })], { encoding: "utf8" });
  assert.equal(mala.status, 1);
  assert.match(mala.stderr, /Dependabot|dependabot/);
  const vacia = spawnSync(process.execPath, [SCRIPT, fs.mkdtempSync(path.join(os.tmpdir(), "verificar-ci-vacia-"))], { encoding: "utf8" });
  assert.equal(vacia.status, 2);
});

test("el repo real: todo job de ci.yml con filtro cubre los sectores declarados (sin tocar el repo)", () => {
  const { errores: e, sectores } = verificarCi(RAIZ_REPO);
  assert.deepEqual(e, []);
  assert.ok(sectores.includes("agro") && sectores.includes("seguros"));
});
