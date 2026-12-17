import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Control contra XSS (AGR-003, SEC-001): ningún componente inyecta HTML crudo.
  { rules: { "react/no-danger": "error" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Artefactos generados por las pruebas (ERR-002, hallazgos de T6): no son código fuente
    "playwright-report/**",
    "playwright-report-agro/**",
    "test-results-agro/**",
    "test-results/**",
    "coverage/**",
    // Paquete armado para Hostinger (`npm run cpanel`) y su copia de la CI: código compilado, no fuente.
    "cpanel/**",
    "salida/**",
  ]),
]);

export default eslintConfig;
