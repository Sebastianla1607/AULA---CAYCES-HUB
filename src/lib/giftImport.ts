// ============================================================
// giftImport.ts — Importador de simulacros en formato GIFT simple
//
// Formato de los archivos del usuario:
//
//   ::P1:: Enunciado de la pregunta aquí [cite: 12] {
//   ~A. Alternativa incorrecta
//   =B. Alternativa correcta
//   ~C. Alternativa incorrecta
//   ~D. Alternativa incorrecta
//   }
//
// Reglas:
//   - La respuesta CORRECTA es la línea que empieza con "="
//   - Las incorrectas empiezan con "~"
//   - Los prefijos ::Pn:: son el número de pregunta (se ignoran)
//   - Los marcadores [cite: N] se eliminan automáticamente
//   - Las letras A./B./C. se conservan tal cual en las alternativas
//   - No se requiere ningún campo adicional (sin dificultad/área/etc.)
// ============================================================

export interface GiftQuestion {
  prompt: string;
  options: string[];
  correctAnswer: string;
  difficulty: string;
  thematicArea: string;
  legalBasis: string;
  explanation: string;
}

export interface GiftParseResult {
  questions: GiftQuestion[];
  errors: Array<{ line: number; reason: string }>;
}

/** Limpieza general de texto: quita [cite: N], espacios dobles, etc. */
function cleanText(text: string): string {
  return String(text || "")
    .replace(/\[cite:[^\]]*\]/gi, "")   // basura de export de Google Docs
    .replace(/\[cita[^\]]*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanOption(text: string): string {
  return cleanText(
    text
      .replace(/^=/, "")
      .replace(/^~/, "")
      .replace(/\\:/g, ":")
      .replace(/\\{/g, "{")
      .replace(/\\}/g, "}")
  );
}

/**
 * Parsea el contenido de un archivo .gift/.txt y devuelve las preguntas
 * listas para la base de datos, junto con los errores por bloque.
 */
export function parseGift(content: string): GiftParseResult {
  const src = String(content || "").replace(/^\uFEFF/, "");
  const lines = src.split(/\r?\n/);

  const questions: GiftQuestion[] = [];
  const errors: GiftParseResult["errors"] = [];

  let buffer = "";
  let inBlock = false;
  let blockStartLine = 0;

  const flushBuffer = () => {
    const raw = buffer.trim();
    buffer = ""; 
    if (!raw) { inBlock = false; return; }

    // ::P1:: u otro título ::X:: se descarta
    const withoutTitle = raw.replace(/^::[^:]*::\s*/, "");
    const m = withoutTitle.match(/^([\s\S]*?)\{([\s\S]*)\}$/);
    if (!m) {
      errors.push({ line: blockStartLine, reason: 'La pregunta debe terminar con sus alternativas entre llaves { }' });
      inBlock = false;
      return;
    }

    const prompt = cleanText(m[1]);
    const optionsRaw = m[2].split("\n").map((l) => l.trim()).filter(Boolean);

    const options: string[] = [];
    let correctAnswer = "";
    let explanation = "";
    let legalBasis = "";
    const optionFeedbacks: Record<string, string> = {};

    for (const optLine of optionsRaw) {
      // Check for general feedback (## ...) or per-option feedback (# ...)
      const fbMatch = optLine.match(/^##\s*(.+)$/);
      if (fbMatch) {
        explanation = cleanText(fbMatch[1]);
        continue;
      }
      const t = cleanOption(optLine);
      if (!t) continue;
      // Check for per-option feedback: "=Correct #Feedback" or "~Wrong #Feedback"
      const parts = optLine.split(/\s+#\s*/);
      const optText = cleanOption(parts[0]);
      if (parts.length > 1) {
        optionFeedbacks[optText] = cleanText(parts[1]);
      }
      if (optLine.startsWith("=")) {
        if (!correctAnswer) correctAnswer = optText;
        options.push(optText);
      } else if (optLine.startsWith("~")) {
        options.push(optText);
      }
    }
    // Build explanation with option feedbacks if no general explanation
    if (!explanation && Object.keys(optionFeedbacks).length > 0) {
      explanation = Object.entries(optionFeedbacks)
        .map(([opt, fb]) => `${opt}: ${fb}`)
        .join(" | ");
    }

    const errs: string[] = [];
    if (!prompt) errs.push("falta el enunciado");
    if (options.length < 2) errs.push("debe tener al menos 2 alternativas");
    if (!correctAnswer) errs.push('falta marcar la respuesta correcta con "=" al inicio de esa línea');

    if (errs.length) {
      for (const e of errs) errors.push({ line: blockStartLine, reason: e });
    } else {
      questions.push({
        prompt,
        options,
        correctAnswer,
        difficulty: "Basico",
        thematicArea: "Mezcla de áreas",
        legalBasis: "",
        explanation: explanation || "",
      });
    }
    inBlock = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // comentarios puros fuera de bloque se ignoran
    if (!inBlock && trimmed.startsWith("//")) continue;
    if (!trimmed && !inBlock) continue;

    if (!inBlock) {
      inBlock = true;
      blockStartLine = i + 1;
      buffer = "";
    }
    buffer += (buffer ? "\n" : "") + line;

    const opens = (buffer.match(/\{/g) || []).length;
    const closes = (buffer.match(/\}/g) || []).length;
    if (opens > 0 && opens === closes) {
      flushBuffer();
    }
  }
  if (buffer.trim()) flushBuffer();

  return { questions, errors };
}

/** Plantilla .gift descargable con el formato EXACTO que usa el panel */
export function downloadGiftTemplate() {
  const content = [
    "::P1:: ¿Cuál es la cadena de frío del biológico en el nivel local? {",
    "~A. -20 °C a -10 °C #Incorrecto: es para congelados",
    "=B. +2 °C a +8 °C #Correcto: rango estándar OMS para refrigerados",
    "~C. +10 °C a +15 °C #Incorrecto: riesgo de pérdida de potencia",
    "~D. +8 °C a +12 °C #Incorrecto: fuera de rango",
    "## Explicación: La OMS define +2 °C a +8 °C como cadena de frío estándar para vacunas. Temperaturas fuera de rango degradan el principio activo.",
    "}",
    "",
    "::P2:: ¿Cuántos niveles de complejidad tiene la categorización IPRESS? {",
    "=A. Cuatro #Correcto: I, II, III, IV según complejidad",
    "~B. Dos #Incorrecto: son 4 niveles",
    "~C. Tres #Incorrecto",
    "~D. Cinco #Incorrecto: no existe nivel 5",
    "## Base legal: RM N° 139-2018/MINSA clasifica establecimientos en 4 niveles.",
    "}",
    "",
    "::P3:: El principio que rige las obligaciones de los usuarios para el cuidado de su salud: {",
    "~A. Responsabilidad social #Parcial",
    "~B. Universalidad #Principio del sistema",
    "=C. Responsabilidad ciudadana #Correcto: Art. 8° Ley 26842",
    "~D. Equidad #Principio transversal",
    "## Explicación: La responsabilidad ciudadana establece deberes del usuario en el cuidado de su salud según Ley General de Salud.",
    "}",
  ].join("\n");

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "plantilla_casos_clinicos.gift.txt";
  a.click();
  URL.revokeObjectURL(a.href);
}
