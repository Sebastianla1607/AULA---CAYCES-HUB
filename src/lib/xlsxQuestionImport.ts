// ============================================================
// xlsxQuestionImport.ts — Importador de banco de preguntas
// Lee .xlsx / .xls / .csv, valida fila por fila y detecta
// duplicados (contra el banco ya cargado y dentro del mismo archivo)
// antes de mandar nada al servidor.
// ============================================================
import * as XLSX from "xlsx";

export type ImportRowStatus = "ok" | "duplicate" | "error";

export interface ImportedQuestionRow {
  rowIndex: number; // fila original en el archivo (1-based, sin contar cabecera)
  prompt: string;
  options: string[];
  correctAnswer: string;
  difficulty: string;
  thematicArea: string;
  legalBasis: string;
  explanation: string;
  status: ImportRowStatus;
  errors: string[];
  normalizedPrompt: string;
}

const DIFFICULTIES = ["Basico", "Intermedio", "Avanzado"];
// El archivo se analiza en el navegador. Estos límites reducen el impacto de
// archivos malformados o excesivamente grandes y mantienen una importación
// manejable para el administrador.
const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1000;
const ALLOWED_SPREADSHEET_EXTENSIONS = ["xlsx", "xls", "csv"];

export function normalizePrompt(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[¿?¡!.,;:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Acepta cabeceras en español o inglés, con o sin tildes/mayúsculas.
const HEADER_ALIASES: Record<string, string[]> = {
  prompt: ["prompt", "pregunta", "enunciado"],
  optionA: ["optiona", "opciona", "alternativaa", "a"],
  optionB: ["optionb", "opcionb", "alternativab", "b"],
  optionC: ["optionc", "opcionc", "alternativac", "c"],
  optionD: ["optiond", "opciond", "alternatived", "d"],
  correctAnswer: ["correctanswer", "respuestacorrecta", "correcta"],
  difficulty: ["difficulty", "dificultad", "nivel"],
  thematicArea: ["thematicarea", "areatematica", "area", "bloque"],
  legalBasis: ["legalbasis", "baselegal", "norma"],
  explanation: ["explanation", "explicacion", "justificacion"],
};

function slugHeader(h: string): string {
  return String(h || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function mapRowKeys(raw: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {};
  const rawKeysSlugged = Object.keys(raw).map((k) => ({ orig: k, slug: slugHeader(k) }));
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const found = rawKeysSlugged.find((k) => aliases.includes(k.slug));
    out[field] = found ? String(raw[found.orig] ?? "").trim() : "";
  }
  return out;
}

/** Lee un archivo .xlsx/.xls/.csv y devuelve filas crudas como objetos {header: valor}. */
export async function readSpreadsheetFile(file: File): Promise<Record<string, any>[]> {
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_SPREADSHEET_EXTENSIONS.includes(extension)) {
    throw new Error("Selecciona un archivo Excel o CSV (.xlsx, .xls o .csv).");
  }
  if (file.size === 0) throw new Error("El archivo está vacío.");
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error("El archivo supera el límite de 5 MB permitido para la importación.");
  }
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", bookVBA: false, sheetRows: MAX_IMPORT_ROWS + 1, WTF: false });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: "", raw: false });
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new Error(`El archivo supera el límite de ${MAX_IMPORT_ROWS} preguntas por importación.`);
  }
  return rows;
}

/**
 * Valida y clasifica las filas leídas del archivo:
 * - "error": falta prompt, faltan opciones (<2), o la respuesta correcta no
 *   coincide con ninguna opción.
 * - "duplicate": el enunciado (normalizado) ya existe en el banco actual o
 *   se repite dentro del mismo archivo.
 * - "ok": lista para importar.
 */
export function validateImportedRows(
  rawRows: Record<string, any>[],
  existingPrompts: Set<string> // normalizedPrompt de las preguntas que YA están en el banco
): ImportedQuestionRow[] {
  const seenInFile = new Set<string>();
  return rawRows.map((raw, i) => {
    const m = mapRowKeys(raw);
    const options = [m.optionA, m.optionB, m.optionC, m.optionD].map((s) => s.trim()).filter(Boolean);
    const prompt = m.prompt.trim();
    const normalizedPrompt = normalizePrompt(prompt);
    const errors: string[] = [];

    if (!prompt) errors.push("Falta el enunciado (prompt).");
    if (options.length < 2) errors.push("Debe tener al menos 2 alternativas.");
    const correctAnswer = m.correctAnswer.trim();
    const correctMatch = options.find((o) => o.toLowerCase() === correctAnswer.toLowerCase());
    if (!correctAnswer) errors.push("Falta la respuesta correcta.");
    else if (!correctMatch && options.length >= 2) errors.push('La "respuesta correcta" no coincide con ninguna alternativa.');

    let difficulty = m.difficulty.trim() || "Basico";
    if (!DIFFICULTIES.includes(difficulty)) {
      // intenta normalizar variantes comunes (básico, INTERMEDIO, etc.)
      const found = DIFFICULTIES.find((d) => d.toLowerCase() === difficulty.toLowerCase());
      difficulty = found || "Basico";
    }

    let status: ImportRowStatus = errors.length ? "error" : "ok";
    if (status === "ok" && normalizedPrompt) {
      if (existingPrompts.has(normalizedPrompt) || seenInFile.has(normalizedPrompt)) {
        status = "duplicate";
      }
    }
    if (normalizedPrompt) seenInFile.add(normalizedPrompt);

    return {
      rowIndex: i + 1,
      prompt,
      options,
      correctAnswer: correctMatch || correctAnswer,
      difficulty,
      thematicArea: m.thematicArea.trim() || "Salud Pública",
      legalBasis: m.legalBasis.trim(),
      explanation: m.explanation.trim(),
      status,
      errors,
      normalizedPrompt,
    };
  });
}

/** Genera y descarga la plantilla .xlsx con una fila de ejemplo. */
export function downloadQuestionTemplateXlsx() {
  const data = [
    {
      prompt: "¿Capital del Perú?",
      optionA: "Lima", optionB: "Cusco", optionC: "Piura", optionD: "Arequipa",
      correctAnswer: "Lima",
      difficulty: "Basico",
      thematicArea: "Salud Pública",
      legalBasis: "Constitución",
      explanation: "Lima es la capital del Perú.",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(data);
  ws["!cols"] = [{ wch: 40 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 20 }, { wch: 20 }, { wch: 30 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Preguntas");
  XLSX.writeFile(wb, "plantilla_preguntas.xlsx");
}

/** Convierte filas ya validadas (solo las "ok") al formato que espera el backend. */
export function toApiPayload(rows: ImportedQuestionRow[]) {
  return rows.map((r) => ({
    prompt: r.prompt,
    options: r.options,
    correctAnswer: r.correctAnswer,
    difficulty: r.difficulty,
    thematicArea: r.thematicArea,
    legalBasis: r.legalBasis,
    explanation: r.explanation,
  }));
}
