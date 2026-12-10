import { defineConfig, devices } from "@playwright/test";

const PUERTO = 3460;

/**
 * Pruebas e2e de la demo agro (AGR-002: AC1, AC5, AC6).
 * El servidor es el de producción (`build` + `start`): es lo que se despliega y no hay peticiones
 * de HMR que ensucien la prueba de red (AC5). El build tarda unos segundos.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run build && npm run start -- -p ${PUERTO}`,
    url: `http://localhost:${PUERTO}/sectores/agro/plataforma`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
