// Utilidades de fechas de clases (formatos libres usados en el aula).
const MONTH_KEYS: Record<string, number> = {
  ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5, jul: 6, ago: 7, sep: 8, set: 8, oct: 9, nov: 10, dic: 11,
};

/** Acepta "15 Dic 2026", "15 de diciembre de 2026", "2026-12-15", "15/12/2026" y fechas ISO. */
export function parseDate(str?: string | null): Date | null {
  const raw = String(str || "").trim();
  if (!raw) return null;
  let m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    if (raw.length > 10 && /T\d{2}:/.test(raw)) {
      const d = new Date(raw);
      if (!isNaN(d.getTime())) return d;
    }
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  m = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  m = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").match(/(\d{1,2})\s*(?:de\s+)?([a-z]+)\.?\s*(?:de(?:l)?\s+)?(\d{4})/);
  if (m && MONTH_KEYS[m[2].slice(0, 3)] !== undefined) return new Date(+m[3], MONTH_KEYS[m[2].slice(0, 3)], +m[1]);
  return null;
}


const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** "16 Dic 2026" → { day: "16", month: "DIC", year: "2026", weekday: "Mié" } */
export function dateParts(str?: string | null) {
  const d = parseDate(str);
  if (!d) return null;
  return { day: String(d.getDate()).padStart(2, "0"), month: MESES_CORTOS[d.getMonth()].toUpperCase(), year: String(d.getFullYear()), weekday: DIAS[d.getDay()] };
}
