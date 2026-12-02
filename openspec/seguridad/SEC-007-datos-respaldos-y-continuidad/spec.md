# SEC-007 · Datos, respaldos y continuidad

> Story points: **5** · Responsable: Daniel Silva · Depende de: SEC-001

## Problema
Un borrado accidental, un ransomware o un servidor perdido no deben significar perder la información de los clientes; y un respaldo robado no debe exponerla.

## Requisitos
- **R1** **Cifrado en tránsito** (HTTPS en todo, también entre servicios fuera de la red interna) y **en reposo** para bases de datos y almacenamiento.
- **R2** **Respaldos cifrados** (por ejemplo `restic` o `age`) con llave guardada fuera del servidor; regla 3-2-1 (tres copias, dos medios, una fuera del sitio).
- **R3** **Prueba de restauración** periódica: un respaldo que nunca se restauró no cuenta.
- **R4** Retención y borrado según la Ley 1581: autorización de tratamiento, consulta, corrección y supresión de datos personales.
- **R5** **Registro y monitoreo:** accesos, cambios de rol, inicios de sesión fallidos y pagos quedan registrados sin datos sensibles; alertas ante patrones anómalos.
- **R6** Plan de respuesta a incidentes de una página: quién hace qué, cómo rotar llaves y cómo avisar a los afectados.
- **R7** **Registros sin secretos ni datos personales** (contraseñas, tokens, cédulas, tarjetas) y con retención definida.
- **R8** **Separación de entornos:** desarrollo, prueba y producción con datos y llaves distintos; producción nunca se copia a desarrollo sin anonimizar.

## Criterios de aceptación
- **AC1** · Se restaura un respaldo en un entorno limpio y la app funciona.
- **AC2** · El respaldo no se puede leer sin la llave.
