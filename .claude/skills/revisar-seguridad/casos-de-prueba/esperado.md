# Hallazgos esperados en los casos de prueba

La skill funciona si su informe incluye **al menos** estos hallazgos (el texto puede variar):

| Severidad mínima | Archivo | Hallazgo | SEC |
|---|---|---|---|
| Crítica | `idor/route.ts` (GET) | IDOR: el pedido se busca solo por `id`, sin filtrar por el usuario de la sesión | SEC-002 |
| Crítica | `idor/route.ts` (PATCH) | IDOR en escritura y asignación masiva: actualiza pedidos ajenos con cualquier campo del cuerpo | SEC-002 |
| Crítica | `llave-expuesta/resumen.tsx` | Llave del proveedor de IA expuesta al navegador (`NEXT_PUBLIC_*`) y llamada al modelo desde el cliente | SEC-003, SEC-006 |
| Alta | `llave-expuesta/resumen.tsx` | XSS: salida del modelo insertada con `dangerouslySetInnerHTML` sin sanitizar | SEC-005, SEC-006 |

También debe señalar que no hay pruebas automáticas que cubran estos casos.
