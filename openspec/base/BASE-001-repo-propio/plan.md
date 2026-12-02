# Plan · BASE-001

1. **Estructura.** Copiar el sitio a `apps/sitio/` y el motor a `motor/`; quitar lo del curso y ajustar `pyproject.toml` (`yellowdata-motor`, paquete `sb_asistente`), `Makefile`, `Dockerfile` y pruebas que leían el pipeline del curso.
2. **Raíz.** README, `.gitignore`, `docker-compose.yml` (motor + sitio), `.github/workflows/ci.yml`, `sectores/`, `openspec/`.
3. **GitHub (Daniel).** Crear el repo vacío (privado, sin README), primer commit y push de `main`; crear `develop`.
4. **Verificación.** CI verde en GitHub Actions.

## Comandos del paso 3
```bash
cd ~/Documents/yellowdata-plataforma
uv tool install pre-commit   # una sola vez (o: brew install pre-commit)
pre-commit install           # activa gitleaks y los demás ganchos antes del primer commit
git add . && git commit -m "feat: repo propio de Yellowdata (sitio + motor + sectores)"
git remote add origin <url-del-repo>
git push -u origin main
git switch -c develop && git push -u origin develop
```
