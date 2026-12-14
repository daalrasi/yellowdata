# SEC-003 · Secretos y cadena de suministro

> Story points: **3** · Responsable: Daniel Silva · Depende de: SEC-001

## Problema
Una llave en el código del navegador, un `.env` subido a git o una dependencia comprometida bastan para perder el control de las cuentas de pago y de IA.

## Requisitos
- **R1** **Ninguna llave de API en el navegador:** las llamadas a LLM, pagos y terceros pasan siempre por el servidor. Solo variables públicas a propósito llevan prefijo `NEXT_PUBLIC_` y se revisan en cada PR.
- **R2** **`.env` nunca en git:** `.gitignore` en la raíz, gancho `gitleaks` en pre-commit desde la raíz del repo y escaneo de secretos en la CI sobre todo el historial.
- **R3** Si un secreto llega a git, se **rota de inmediato**; borrarlo del historial no basta.
- **R4** Secretos solo en GitHub Secrets, variables enmascaradas de GitLab o el panel de cPanel, con mínimo alcance y vencimiento cuando el proveedor lo permita (por ejemplo, la llave de Anthropic con límite de gasto).
- **R5** Dependencias fijadas con lockfile, Dependabot o Renovate activo y auditoría (`npm audit`, `pip-audit`) en la CI.
- **R6** Imágenes Docker con usuario no root, base mínima y escaneo de vulnerabilidades antes de publicar en el Registry.
- **R7** **GitHub Actions** con versiones fijadas, `permissions` mínimos por workflow y sin secretos expuestos a PR desde forks. Toda acción externa DEBE fijarse por SHA de commit completo (40 caracteres) con un comentario de la versión (`actions/checkout@<sha> # v7.0.1`); una etiqueta como `@v7` no basta, porque quien controle el repositorio de la acción puede moverla.
- **R10** Todo binario que la CI descargue fuera de un gestor de paquetes con lockfile (por ejemplo, gitleaks con `curl`) DEBE verificarse con SHA256 contra el checksum publicado de esa versión, escrito en el workflow; si no coincide, el job falla antes de ejecutarlo.
- **R8** Preferir credenciales temporales (OIDC) a llaves de larga duración cuando el proveedor lo permita.
- **R9** SBOM de cada imagen publicada y firma de imágenes (cosign) para verificar en el despliegue que la imagen es la nuestra.

## Criterios de aceptación
- **AC1** · La CI falla si encuentra un secreto en el repo o en el historial.
- **AC2** · El bundle del navegador no contiene llaves (prueba que busca patrones conocidos en `.next/static`).
- **AC3** · Ningún `uses:` de `.github/workflows/` apunta a una etiqueta o rama: todos llevan un SHA de 40 caracteres (`grep -E 'uses: [^@]+@[0-9a-f]{40}( |$)'` cubre todas las líneas `uses:`).
- **AC4** · El job `secretos` corre `sha256sum -c` sobre el tarball de gitleaks antes de extraerlo; con un checksum alterado, el job falla.
