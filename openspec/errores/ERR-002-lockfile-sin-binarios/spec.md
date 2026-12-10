# ERR-002 · package-lock.json sin los binarios opcionales de rolldown

> Severidad: **media** · Responsable: Daniel Silva · Origen: `apps/sitio` (AGR-002 T1, Vitest) · Lección: L-002

## Síntoma
`npm install` dejó `package-lock.json` sin las entradas opcionales `@rolldown/binding-*` (bug de npm con `optionalDependencies`) y `npm ci` falla en otra plataforma (por ejemplo, la CI en Linux). Hubo que regenerar el lock.

## Impacto y severidad
Media: rompe la CI y los despliegues limpios, no el sitio ya publicado. Es intermitente y se repite al regenerar el lock.

## Causa raíz
npm solo escribe en el lock los binarios opcionales de la plataforma donde se ejecutó `install` y omite los demás; nada verifica el lock antes de subirlo.

## Corrección
Regenerar el lock con todas las plataformas presentes (borrar `node_modules` y `package-lock.json`, `npm install`, y confirmar las entradas) y documentar el procedimiento en el README de `apps/sitio`.

## Control preventivo
`apps/sitio/scripts/revisar-lockfile.mjs` es genérico: para cada paquete del lock con `optionalDependencies` de binarios por plataforma (rolldown, `@next/swc-*`, lightningcss, `@tailwindcss/oxide-*`, sharp...) comprueba que cada binario declarado tenga su entrada `node_modules/<binario>` y falla si faltan. Falla en cerrado (código 2) si el lock es ilegible, pesa más de 20 MB o tiene forma inválida. Se corre en la CI antes de `npm ci` y como comando local. Prueba del script con lock completo, incompleto y malformados.

**Limitación:** solo detecta opcionales cuyo nombre lleve un token de plataforma (darwin, linux, win32, android, freebsd, wasm32...); un binario opcional sin ese token en el nombre no se revisa.

## Lección portable
L-002: el lockfile debe ser portable entre plataformas.

## Seguridad
Toca la cadena de suministro (SEC-003): un lock íntegro garantiza instalaciones reproducibles. El script solo lee el archivo; no ejecuta ni descarga nada.

## Criterios de aceptación
- **AC1** · `package-lock.json` contiene las entradas `@rolldown/binding-*` de las plataformas objetivo y `npm ci` pasa en Linux (CI) y en macOS.
- **AC2** · `node scripts/revisar-lockfile.mjs` (desde `apps/sitio`) sale con código 0 con el lock bueno.
- **AC3** · Con un lock al que se le quitan las entradas, el script sale con código distinto de cero y lista lo que falta (prueba automática).
- **AC4** · El procedimiento de regeneración está documentado.

## Origen
Aparece al agregar Vitest a `apps/sitio` (AGR-002 T1); lo detecta el fallo de `npm ci` en otra plataforma.
