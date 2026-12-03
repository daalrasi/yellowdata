import { describe, expect, it } from "vitest";
import { MARCAS } from "./marcas";

/** Luminancia relativa (WCAG) de un color `oklch(L C h)` dentro de sRGB. */
function luminancia(oklch: string): number {
  const [L, C, h] = oklch.match(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/)!.slice(1).map(Number);
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((x) => Math.min(1, Math.max(0, x)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

describe("marcas de muestra", () => {
  it("son tres y el texto blanco sobre el color principal cumple AA (4,5:1)", () => {
    expect(MARCAS).toHaveLength(3);
    for (const m of MARCAS) {
      expect(1.05 / (luminancia(m.color) + 0.05), m.nombre).toBeGreaterThanOrEqual(4.5);
    }
  });
});
