# BASE-007 · Modelo gratuito que redacta la respuesta (opcional)

> Story points: **2** · Responsable: Daniel Silva · Depende de: SEG-001

## Problema
En modo local la respuesta es extractiva (fragmentos tal cual). Un modelo gratuito podría redactarla mejor sin costo.

## Requisitos
- **R1** Usar un modelo `:free` vigente de OpenRouter (la ruta `/api/chat` ya lo soporta), elegido al implementar.
- **R2** Solo redacta sobre los fragmentos encontrados; nunca inventa fuera de ellos.
- **R3** Límite por visitante y, si se agota el cupo, vuelve a la respuesta extractiva sin error.

## Criterios de aceptación
- **AC1** · Con el cupo agotado o sin clave, el chat sigue respondiendo en modo local.
