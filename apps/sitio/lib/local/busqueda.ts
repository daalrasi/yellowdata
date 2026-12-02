/**
 * Búsqueda BM25 en memoria sobre el corpus de un sector (data/sectores/<sector>/corpus.json).
 * Es el motor del modo local: corre en el servidor Next.js (también en cPanel), sin modelos ni API.
 */

export interface Fragmento {
  id: string;
  titulo: string;
  seccion: string;
  ruta: string;
  url: string;
  texto: string;
}

export interface Resultado {
  fragmento: Fragmento;
  puntaje: number;
}

const VACIAS = new Set(
  (
    "a al algo algun alguna como con contra cual cuales cuando de del desde donde el ella ellos en entre era es esa ese eso esta este esto estos fue ha hay la las le les lo los mas me mi mis muy nada ni no nos o otra otro para pero por porque que quien se sea segun ser si sin sobre son su sus tambien tan te tiene tengo todo todos tu un una uno unos usted y ya yo " +
    "puedo puede hacer quiero necesito saber cual como seguro seguros bolivar informacion"
  ).split(" "),
);

/** Minúsculas, sin tildes, sin palabras vacías y con un singular aproximado. */
export function tokens(texto: string): string[] {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9ñ]+/)
    .filter((t) => t.length >= 3 && !VACIAS.has(t))
    .map((t) => (t.length > 5 && t.endsWith("es") ? t.slice(0, -2) : t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t));
}

const K1 = 1.4;
const B = 0.75;

export class IndiceBm25 {
  private docs: { fragmento: Fragmento; tf: Map<string, number>; largo: number }[] = [];
  private df = new Map<string, number>();
  private largoMedio = 1;

  constructor(fragmentos: Fragmento[]) {
    for (const f of fragmentos) {
      // El título y la ruta pesan el doble: suelen nombrar el producto o trámite.
      const toks = [...tokens(f.titulo), ...tokens(f.titulo), ...tokens(f.ruta), ...tokens(f.texto)];
      const tf = new Map<string, number>();
      for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      this.docs.push({ fragmento: f, tf, largo: toks.length });
    }
    this.largoMedio = this.docs.reduce((s, d) => s + d.largo, 0) / Math.max(1, this.docs.length);
  }

  fragmento(id: string): Fragmento | undefined {
    return this.docs.find((d) => d.fragmento.id === id)?.fragmento;
  }

  get tamano(): number {
    return this.docs.length;
  }

  buscar(consulta: string, k = 5): Resultado[] {
    const q = [...new Set(tokens(consulta))];
    if (q.length === 0) return [];
    const n = this.docs.length;
    const res: Resultado[] = [];
    for (const d of this.docs) {
      let s = 0;
      for (const t of q) {
        const f = d.tf.get(t);
        if (!f) continue;
        const df = this.df.get(t) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        s += (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.largo) / this.largoMedio));
      }
      if (s > 0) res.push({ fragmento: d.fragmento, puntaje: s });
    }
    return res.sort((a, b) => b.puntaje - a.puntaje).slice(0, k);
  }
}
