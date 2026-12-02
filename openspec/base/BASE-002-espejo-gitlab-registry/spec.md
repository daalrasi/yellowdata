# BASE-002 · Espejo de GitHub a GitLab y Container Registry

> Story points: **2** · Responsable: Daniel Silva · Depende de: BASE-001

## Problema
GitHub es el repo principal, pero las imágenes de `motor` y `sitio` se publican en el Container Registry de GitLab, desde donde las descarga la máquina de demo.

## Requisitos
- **R1** Cada push a `main` o `develop` en GitHub DEBE copiarse a un proyecto **nuevo** de GitLab. `daalrasi/yellowdata` no se toca.
- **R2** La copia usa una deploy key con escritura solo en ese proyecto, verificando la huella oficial de gitlab.com.
- **R3** En GitLab, el pipeline construye y publica `motor` y `sitio` con el tag del commit y de la rama, solo si cambió su carpeta.
- **R4** Sin el secret o la variable, el workflow avisa y termina sin error.

## Criterios de aceptación
- **AC1** · Un push a `develop` en GitHub aparece en GitLab en menos de 2 minutos.
- **AC2** · El pipeline de GitLab publica `…/motor:<sha>` y `…/sitio:<sha>` en el Registry.
- **AC3** · La llave privada solo existe en GitHub Secrets.
