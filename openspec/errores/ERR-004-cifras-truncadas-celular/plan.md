# Plan · ERR-004

1. (Hecho en AGR-002 T10) `col-span-2` en el indicador y prueba e2e de `scrollWidth`.
2. Agregar la regla a `.claude/agents/implementer.md`.
3. Revisar otros lugares con cifras (indicadores, tablas, tarjetas) buscando `truncate` junto a montos, y ampliar la prueba e2e si hace falta.
4. Demostrar que la prueba falla al reintroducir `truncate` en una rama de prueba.

## Decisiones
- Regla en el agente en vez de una regla de lint: `truncate` es legítimo en textos largos; lo prohibido es en cifras.

## Riesgos
- La regla depende de que el agente la siga: por eso la prueba e2e es el control real.

## Evidencia (diciembre de 2026)
- **T2:** la regla «No uses `truncate` ni `text-ellipsis` en montos, cifras ni precios; prueba a 375 px que se vean completos.» está en `.claude/agents/implementer.md`.
- **T3:** revisión de `truncate`, `text-ellipsis` y `overflow-hidden` en marketplace, detalle, panel del productor, panel del operador y home (`lib/demo-data`, `service-demos-section`). Único hallazgo: la barra fija «Total estimado» del simulador (`components/agro/simulador.tsx`) tenía `truncate` sobre el total; se quitó. El resto de `truncate` es de nombres, departamentos y etiquetas, no de cifras; los `overflow-hidden` de la home son de secciones y tarjetas decorativas, sin cifras recortadas. Las cifras de dinero quedaron marcadas con `data-cifra` (los indicadores ya usan `data-indicador`) y `e2e/agro.spec.ts` comprueba a 375 px, en las 4 vistas de agro, que `scrollWidth <= clientWidth` y que cada vista tenga cifras marcadas.
- **T4 (AC4):** se reprodujo el defecto en `components/agro/indicadores.tsx` (sin `col-span-2`, con `w-24 truncate` en el `dd`). La prueba e2e falló en rojo: `cifra cortada: $49.361.500 · Expected: <= 96 · Received: 132` (2 pruebas fallidas: «indicadores del operador» y «ninguna cifra se corta en /apps/agro/operador»). Cambio revertido; la suite vuelve a verde (21/21). Nota: con solo `truncate` y sin ancho reducido el monto cabe en media columna a 375 px, por eso no falla; el control detecta el recorte real, no la clase CSS.
- **T5:** L-004 ya está en `~/.claude/skills/registrar-error/lecciones.md` y es genérica (UI web, CSS/Tailwind).
