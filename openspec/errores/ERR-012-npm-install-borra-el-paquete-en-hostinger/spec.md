# ERR-012 · `npm install` de Hostinger borra `node_modules` del paquete

> Severidad: alta · Responsable: Daniel Silva · Origen: BASE-003 (T7, prueba del paquete), commit f8b4684

## Síntoma
El 2026-12-14 la Web App de Node.js en Hostinger (dominio temporal) quedó en `503 Service Unavailable`. El registro de compilación terminaba en verde («Deployment completed»), pero el de ejecución repetía:

```
Error: Cannot find module 'next'
Require stack:
- …/hbuilds/versions/<versión>/nodejs/server.js
- /usr/local/lsws/fcgi-bin/lsnode.js
```

## Impacto y severidad
- El sitio no arranca en el hosting de destino. Si hubiera pasado al cambiar el dominio (BASE-003 T9), `yellowdata.com.co` habría quedado caído.
- La prueba automática del paquete (BASE-003 T7) estaba en verde, así que daba una confianza falsa.
- Severidad **alta**: tumba el sitio público entero. No es crítica porque se encontró en el dominio temporal, antes de producción.

## Causa raíz
1. Hostinger ejecuta `npm install` (el gestor elegido en el panel) antes de arrancar cada despliegue.
2. El paquete standalone de Next.js trae `node_modules` ya armado, pero el empaquetador reescribía `package.json` **sin dependencias**. Para npm, todo `node_modules` sobraba y lo borró: en Linux con Node 22 pasó de 12 entradas a 4 y desapareció `next`.
3. **La causa de proceso:** la prueba del paquete solo reproducía el arranque (`node server.js`, `npm start`), no los pasos que el servidor real ejecuta antes de arrancar. Nadie había comprobado qué hace Hostinger con un zip antes de iniciarlo.

## Corrección
Hecha en el commit 5741f12:
- El `package.json` del paquete declara en `dependencies` los paquetes de primer nivel que trae `node_modules`, con su versión exacta.
- Se genera un `package-lock.json` v3 del mismo árbol. Cada entrada lleva `resolved` (solo `registry.npmjs.org`) e `integrity` (sha512) idénticos a los del lock del proyecto.
- `.npmrc` con `ignore-scripts=true`: ninguna dependencia ejecuta scripts al instalarse.
- Un manifiesto SHA-256 de cada archivo, fuera del zip, detecta cambios después del armado.
- El README pide el gestor `npm` (Hostinger propone `bun`) y explica que no se use `npm ci`.

## Control preventivo
- **`probarInstalacion`** en `apps/sitio/scripts/verificar-paquete.mjs`: sobre una copia temporal del paquete corre `npm install --offline --ignore-scripts` **antes** del arranque. Falla si cambia `node_modules`, `package.json` o el lock, o si desaparece `next`.
- **`revisarDependencias`**: falla si `dependencies` no coincide exactamente con el primer nivel de `node_modules`, o si el lock no es coherente.
- Las dos corren en la CI (`.github/workflows/sitio-paquete.yml`), sobre la carpeta y sobre el zip descomprimido, en todo PR que toque el sitio y en `main`.
- **Prueba de que falla:** `verificar-paquete.test.ts` («reproduce el fallo real: con el package.json viejo (sin dependencias) npm install borra next») siembra el `package.json` viejo y exige que el verificador falle.

## Lección portable
[L-012](~/.claude/skills/registrar-error/lecciones.md): la prueba de un paquete reproduce los pasos que el servidor real ejecuta antes de arrancar (instalación incluida), no solo el comando de arranque.

## Seguridad
- **SEC-003 (cadena de suministro).** Al declarar dependencias, Hostinger podría descargar paquetes. Se acota con:
  - el lock verificado contra el del proyecto, solo con el registro oficial y la integridad sha512;
  - `ignore-scripts=true`;
  - un manifiesto de archivos.
- La revisión de seguridad del 2026-12-14 encontró 3 hallazgos medios y 4 bajos. Todos están corregidos y probados.
- **Riesgo residual (documentado en el README):** el standalone poda archivos, así que no se recalcula el hash de cada tarball. El manifiesto detecta cambios después del armado, no antes.

## Criterios de aceptación
- **AC1** · El sitio responde 200 en el dominio temporal de Hostinger, desplegado con el gestor `npm`.
- **AC2** · `probarInstalacion` y `revisarDependencias` corren en `sitio-paquete.yml` y salen en verde en GitHub.
- **AC3** · La prueba que siembra el `package.json` sin dependencias falla como se espera (`npm test`).

## Origen
- **Dónde:** BASE-003 T7 (prueba del paquete), commit f8b4684.
- **Cuándo y quién lo encontró:** Daniel, al desplegar en Hostinger el 2026-12-14.
- **Diagnóstico:** el registro de ejecución de Hostinger, más la reproducción en Docker `node:22-bookworm-slim` amd64.
