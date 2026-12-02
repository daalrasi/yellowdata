# Plan · BASE-002

1. **Workflow** `.github/workflows/espejo-gitlab.yml` (ya en el repo): push forzado de la rama con la deploy key.
2. **Pipeline** `.gitlab-ci.yml` (ya en el repo): jobs `motor` y `sitio` con Docker-in-Docker hacia `$CI_REGISTRY_IMAGE/<componente>`.
3. **Configuración (Daniel):**
   1. Crear en GitLab el proyecto vacío, p. ej. `daalrasi/yellowdata-plataforma`.
   2. `ssh-keygen -t ed25519 -f espejo -N ""`.
   3. GitLab → Settings → Repository → Deploy keys: pegar `espejo.pub`, con **Grant write permissions**.
   4. GitHub → Settings → Secrets and variables → Actions: secret `GITLAB_ESPEJO_KEY` (contenido de `espejo`) y variable `GITLAB_ESPEJO_DESTINO` = `git@gitlab.com:daalrasi/yellowdata-plataforma.git`.
   5. Borrar `espejo` y `espejo.pub` del computador.
4. **Verificación.** Push a `develop` y revisar GitLab → Build → Pipelines y Deploy → Container Registry.
