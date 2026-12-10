import { defineConfig, devices } from "@playwright/test";

const PUERTO = 3461;

/**
 * Pruebas e2e del modo AGRO_ONLY (AGR-004, T8): build y `start` con `AGRO_ONLY=1` en otro puerto,
 * como corre en el Droplet (sin Caddy: aquí se verifican las cabeceras de la propia app).
 * `npm run test:e2e:agro`. Reconstruye `.next`: no lo corras en paralelo con `npm run test:e2e`.
 */
export default defineConfig({
  testDir: "./e2e-agro",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report-agro" }]],
  outputDir: "test-results-agro",
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `AGRO_ONLY=1 npm run build && AGRO_ONLY=1 npm run start -- -p ${PUERTO}`,
    url: `http://localhost:${PUERTO}/sectores/agro/plataforma`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
