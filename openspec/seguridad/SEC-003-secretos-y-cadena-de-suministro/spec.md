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
- **R7** **GitHub Actions** con versiones fijadas, `permissions` mínimos por workflow y sin secretos expuestos a PR desde forks.
- **R8** Preferir credenciales temporales (OIDC) a llaves de larga duración cuando el proveedor lo permita.
- **R9** SBOM de cada imagen publicada y firma de imágenes (cosign) para verificar en el despliegue que la imagen es la nuestra.

## Criterios de aceptación
- **AC1** · La CI falla si encuentra un secreto en el repo o en el historial.
- **AC2** · El bundle del navegador no contiene llaves (prueba que busca patrones conocidos en `.next/static`).
