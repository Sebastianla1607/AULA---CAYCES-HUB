// Rutas de estudio: conecta temas entre secciones del aula (clases, Normateca,
// Normas MINSA...) para sugerir al alumno dónde seguir estudiando un tema.

export type RelatedKind = "clase" | "normateca" | "ruta";

export interface RelatedItem {
  key: string; // único: "clase:12", "normateca:91", "ruta:dmuni"
  kind: RelatedKind;
  title: string;
  area?: string;
  ref: any; // objeto original para abrirlo
}

export const normalize = (s: string) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Temas SERUMS y las palabras que los delatan (ya normalizadas, se buscan como prefijo).
export const TOPICS: { id: string; label: string; words: string[] }[] = [
  { id: "epidemiologia", label: "Epidemiología y vigilancia", words: ["epidemiolog", "vigilancia", "iaas", "iih", "infecciones asociadas", "intrahospitalari", "brote", "notificacion", "cdc", "definiciones operativas"] },
  { id: "bioseguridad", label: "Bioseguridad y control de infecciones", words: ["bioseguridad", "desinfeccion", "esterilizacion", "aislamiento", "lavado de manos", "residuos solidos", "iih", "iaas"] },
  { id: "inmunizaciones", label: "Inmunizaciones", words: ["inmuniz", "vacun", "cadena de frio", "dmuni", "esquema nacional"] },
  { id: "nutricion", label: "Anemia y nutrición", words: ["anemia", "hierro", "nutric", "desnutric", "alimentacion", "suplementacion"] },
  { id: "cred", label: "CRED y curso de vida", words: ["cred", "crecimiento y desarrollo", "curso de vida", "nino", "adolescen", "adulto mayor", "cuidado integral", "cis "] },
  { id: "materno", label: "Salud sexual y reproductiva", words: ["planificacion familiar", "anticoncep", "salud sexual", "reproductiva", "materno", "gestante", "prenatal", "obstetric", "parto"] },
  { id: "violencia", label: "Violencia y género", words: ["violencia", "genero", "grupo familiar", "abuso"] },
  { id: "telesalud", label: "Telesalud", words: ["telesalud", "telemedicina", "teleconsulta", "teleorienta", "telemonitoreo"] },
  { id: "referencia", label: "Referencia y contrarreferencia", words: ["referencia", "contrarreferencia", "contrareferencia", "refcon"] },
  { id: "historia", label: "Historia clínica y registros", words: ["historia clinica", "historias clinicas", "his ", "registro his", "codificacion", "ficha familiar", "registro"] },
  { id: "gestion", label: "Gestión de servicios de salud", words: ["planeamiento", "cartera de servicios", "categoriz", "categorias de establecimientos", "redes integradas", "ris ", "recursos humanos", "turnos", "gestion", "politica nacional", "directiva"] },
  { id: "medicamentos", label: "Medicamentos y farmacia", words: ["medicament", "uso racional", "farmacovigilancia", "bpof", "buenas practicas", "digemid", "dispensacion", "almacenamiento", "inventario", "stock", "prm", "farmac"] },
  { id: "promocion", label: "Promoción de la salud", words: ["promocion de la salud", "determinantes sociales", "modelo de abordaje", "comunidad", "familias saludables", "municipios", "escuelas saludables"] },
  { id: "intercultural", label: "Ética e interculturalidad", words: ["intercultur", "etnica", "pueblos indigenas", "etica", "derechos", "hogares protegidos", "discapacidad"] },
  { id: "investigacion", label: "Investigación en salud", words: ["investigacion", "metodolog", "instrumentos", "concytec", "ensayos clinicos", "frascati", "datos primarios"] },
  { id: "emergencias", label: "Emergencias y desastres", words: ["emergencia", "urgencia", "desastre", "triaje"] },
  { id: "mental", label: "Salud mental", words: ["salud mental", "depresion", "ansiedad", "adiccion", "suicid"] },
  { id: "transmisibles", label: "Enfermedades transmisibles", words: ["tuberculosis", "tbc", "vih", "its", "hepatitis", "dengue", "malaria", "metaxenic", "zoonosis", "rabia"] },
  { id: "cronicas", label: "Enfermedades no transmisibles", words: ["cancer", "diabetes", "hipertension", "no transmisibles", "salud ocular", "salud bucal"] },
];

const STOP = new Set(
  "de la el los las del en y o para por con sin un una al a su sus que se es lo como mas segun sobre entre nts rm minsa peru salud servicios resolver manual guia norma tecnica directiva documento tecnico".split(" ")
);

export function topicsOf(text: string): string[] {
  const t = ` ${normalize(text)} `;
  // Cada palabra clave se busca al inicio de una palabra; las que terminan en espacio
  // ("his ", "ris ") deben aparecer como palabra completa.
  return TOPICS.filter((tp) => tp.words.some((w) => t.includes(` ${w}`))).map((tp) => tp.id);
}

const wordsOf = (text: string) => new Set(normalize(text).split(" ").filter((w) => w.length > 3 && !STOP.has(w)));

// Rutas interactivas de Normas MINSA (páginas estáticas del aula).
export const RUTAS_MINSA: RelatedItem[] = [
  { key: "ruta:dmuni", kind: "ruta", title: "Ruta DMUNI · Inmunizaciones", area: "Normas MINSA", ref: { path: "/dmuni/" } },
  { key: "ruta:telesalud", kind: "ruta", title: "Telesalud · Normas MINSA", area: "Normas MINSA", ref: { path: "/telesalud/" } },
  { key: "ruta:discapacidad", kind: "ruta", title: "Discapacidad · Normas MINSA", area: "Normas MINSA", ref: { path: "/discapacidad/" } },
  { key: "ruta:prm", kind: "ruta", title: "Laboratorio PRM ↔ RNM · Medicamentos", area: "Normas MINSA", ref: { path: "/prm/" } },
  { key: "ruta:digemid", kind: "ruta", title: "Biblioteca DIGEMID · Medicamentos", area: "Normas MINSA", ref: { path: "/biblioteca/" } },
  { key: "ruta:investigacion", kind: "ruta", title: "Investigación · Área transversal", area: "Normas MINSA", ref: { path: "/investigacion/" } },
  { key: "ruta:bibliografia", kind: "ruta", title: "Normas MINSA por Dirección (CDC, DSARE, Promoción, Salud Mental...)", area: "Normas MINSA", ref: { path: "/bibliografia/" } },
];

interface Indexed extends RelatedItem {
  topics: string[];
  words: Set<string>;
}

export function buildIndex(items: RelatedItem[]): Indexed[] {
  return items.map((it) => ({ ...it, topics: topicsOf(`${it.title} ${it.area || ""}`), words: wordsOf(it.title) }));
}

export interface Suggestion {
  item: RelatedItem;
  topic: string; // etiqueta del tema en común
  score: number;
}

/** Devuelve hasta `max` sugerencias de otras secciones relacionadas con `source`. */
export function suggest(index: Indexed[], source: { key: string; title: string; area?: string }, max = 3): { topic: string; items: Suggestion[] } | null {
  const srcTopics = topicsOf(`${source.title}`);
  const srcWords = wordsOf(source.title);
  if (!srcTopics.length && srcWords.size < 2) return null;
  const sourceKind = source.key.split(":")[0];
  const scored: Suggestion[] = [];
  const srcNorm = normalize(source.title);
  for (const it of index) {
    if (it.key === source.key || normalize(it.title) === srcNorm) continue;
    const common = it.topics.filter((t) => srcTopics.includes(t));
    let shared = 0;
    for (const w of it.words) if (srcWords.has(w)) shared++;
    let score = common.length * 3 + shared;
    if (!common.length && shared < 2) continue;
    if (it.kind !== sourceKind) score += 1; // preferir otra sección: así se arma la ruta
    const label = common.length ? TOPICS.find((t) => t.id === common[0])!.label : source.title;
    scored.push({ item: it, topic: label, score });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score);
  // variedad: no más de 2 del mismo tipo
  const out: Suggestion[] = [];
  const perKind: Record<string, number> = {};
  for (const s of scored) {
    if ((perKind[s.item.kind] || 0) >= 2) continue;
    perKind[s.item.kind] = (perKind[s.item.kind] || 0) + 1;
    out.push(s);
    if (out.length >= max) break;
  }
  return { topic: out[0].topic, items: out };
}
