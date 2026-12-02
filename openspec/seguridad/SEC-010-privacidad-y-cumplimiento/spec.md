# SEC-010 · Privacidad y cumplimiento legal

> Story points: **5** · Responsable: Daniel Silva · Depende de: SEC-001

## Problema
Las plataformas van a tratar datos personales de productores, compradores y clientes en Colombia y luego en otros países; además, enviar datos a modelos de IA alojados fuera del país es una transferencia internacional.

## Requisitos
- **R1** **Ley 1581 de 2012:** política de tratamiento publicada, autorización previa, expresa e informada, y canal para consulta, corrección y supresión.
- **R2** **Minimización:** solo se piden los datos necesarios para cada función; nada de cédula si no hace falta.
- **R3** **Transferencia internacional:** antes de enviar datos personales a un proveedor de IA o nube fuera de Colombia, se informa en la autorización y se prefiere enviar datos anonimizados.
- **R4** **Datos de menores** no se recolectan en ninguna plataforma salvo que una spec lo justifique con autorización de sus representantes.
- **R5** **Contratos con operadores:** Yellowdata actúa como encargado del tratamiento de los datos de cada operador; contrato de transmisión de datos firmado con cada uno.
- **R6** Evaluar con un abogado el registro de bases de datos ante la SIC y otras obligaciones según el tamaño de cada operador; preparar la configuración por país para cuando se salga de Colombia.

## Criterios de aceptación
- **AC1** · Cada formulario que pide datos personales muestra la autorización y guarda la evidencia de aceptación con fecha.
