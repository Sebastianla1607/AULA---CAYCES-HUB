import React, { useRef, useState } from "react";
import { FileQuestion, Plus, X, ChevronDown, ChevronUp, Upload, Download } from "lucide-react";
import { parseGift, downloadGiftTemplate } from "../../lib/giftImport";

// ------------------------------------------------------------------
// Exámenes post clase de una clase (varios por clase).
// Cada examen: título, minutos, carrera destino (Transversal = todas) y preguntas.
// Las preguntas se cargan desde un archivo GIFT o a mano.
// ------------------------------------------------------------------

export type EditableQuestion = {
  prompt: string; type: string; options: string[]; correctAnswer: string;
  legalBasis: string; explanation: string; difficulty: string;
};

export type EditableExam = {
  id?: string;               // clave existente (se conserva para no perder notas)
  title: string;
  description: string;
  timeLimitMinutes: number;
  careerId: string | null;   // null = transversal
  questions: EditableQuestion[];
};

export const emptyExam = (careerId: string | null = null, title = ""): EditableExam => ({
  title, description: "Evalúa lo aprendido en esta clase.", timeLimitMinutes: 20, careerId, questions: [],
});

const emptyQuestion = (): EditableQuestion => ({
  prompt: "", type: "multiple_choice", options: ["", "", "", ""], correctAnswer: "", legalBasis: "", explanation: "", difficulty: "Basico",
});

const inputCls = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

export const ClassExamsEditor: React.FC<{
  exams: EditableExam[];
  onChange: (exams: EditableExam[]) => void;
  careers: Array<{ id: string | number; name: string }>;
  classTitle: string;
}> = ({ exams, onChange, careers, classTitle }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(exams.length ? 0 : null);
  const [editQ, setEditQ] = useState<Record<number, boolean>>({});
  const [giftMsg, setGiftMsg] = useState<Record<number, { ok?: string; errors?: Array<{ line: number; reason: string }> }>>({});
  const fileRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const careerName = (id: string | null) => (id ? careers.find((c) => String(c.id) === String(id))?.name || "Carrera" : "Transversal (todas)");
  const used = new Set(exams.map((e) => e.careerId || "__all__"));

  const update = (i: number, patch: Partial<EditableExam>) => onChange(exams.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const remove = (i: number) => {
    if (!window.confirm(`¿Quitar "${exams[i].title || careerName(exams[i].careerId)}"? Se elimina al guardar la clase.`)) return;
    onChange(exams.filter((_, j) => j !== i));
    setOpenIdx(null);
  };
  const add = (careerId: string | null) => {
    const label = careerId ? careerName(careerId) : "Transversal";
    onChange([...exams, emptyExam(careerId, `Examen ${label}: ${classTitle || "clase"}`.slice(0, 200))]);
    setOpenIdx(exams.length);
  };
  const updQ = (i: number, qi: number, patch: Partial<EditableQuestion>) =>
    update(i, { questions: exams[i].questions.map((q, k) => (k === qi ? { ...q, ...patch } : q)) });

  const loadGift = (i: number, file: File | null, replace: boolean) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseGift(String(reader.result || ""));
      const mapped: EditableQuestion[] = res.questions.map((q) => ({
        prompt: q.prompt, type: "multiple_choice", options: q.options, correctAnswer: q.correctAnswer,
        legalBasis: q.legalBasis || "", explanation: q.explanation || "", difficulty: q.difficulty || "Basico",
      }));
      update(i, { questions: replace ? mapped : [...exams[i].questions, ...mapped] });
      setGiftMsg((m) => ({ ...m, [i]: { ok: `${mapped.length} pregunta(s) cargadas de ${file.name}`, errors: res.errors } }));
      const input = fileRefs.current[i];
      if (input) input.value = "";
    };
    reader.readAsText(file);
  };

  return (
    <div className="rounded-xl border border-purple-200 bg-purple-50/30">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
        <p className="text-xs font-extrabold text-purple-900 flex items-center gap-2">
          <FileQuestion className="w-4 h-4" /> Exámenes post clase ({exams.length})
          <span className="font-normal text-slate-500">uno por carrera o transversal · sin límite de 20 preguntas</span>
        </p>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={downloadGiftTemplate} className="text-[11px] font-bold text-purple-700 underline">Plantilla .gift</button>
          <select
            className="rounded-lg border border-purple-200 bg-white px-2 py-1.5 text-[11px] font-bold text-purple-800"
            value=""
            onChange={(e) => { const v = e.target.value; if (v) add(v === "__all__" ? null : v); }}
          >
            <option value="">+ Agregar examen…</option>
            <option value="__all__" disabled={used.has("__all__")}>Transversal (todas las carreras)</option>
            {careers.map((c) => (
              <option key={c.id} value={String(c.id)} disabled={used.has(String(c.id))}>Solo {c.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="px-3.5 pb-3.5 space-y-2">
        {exams.length === 0 && (
          <p className="text-xs text-slate-500 rounded-lg bg-white border border-dashed border-purple-200 p-4 text-center">
            Sin exámenes. Usa <b>“+ Agregar examen”</b>: elige <b>Transversal</b> o una carrera específica.
            Cada alumno solo verá el examen transversal y el de su carrera.
          </p>
        )}
        {exams.map((ex, i) => {
          const open = openIdx === i;
          const msg = giftMsg[i];
          const incomplete = ex.questions.filter((q) => !q.prompt.trim() || !q.correctAnswer).length;
          return (
            <div key={i} className={`rounded-xl border bg-white ${open ? "border-purple-300 shadow-xs" : "border-slate-200"}`}>
              <button type="button" onClick={() => setOpenIdx(open ? null : i)} className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left">
                <span className="min-w-0">
                  <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${ex.careerId ? "bg-blue-100 text-blue-800" : "bg-emerald-100 text-emerald-800"}`}>
                    {ex.careerId ? `🎓 ${careerName(ex.careerId)}` : "🌐 Transversal"}
                  </span>
                  <span className="text-xs font-bold text-slate-800">{ex.title || "Sin título"}</span>
                  <span className="ml-2 text-[11px] text-slate-500">{ex.questions.length} preguntas · {ex.timeLimitMinutes} min</span>
                  {incomplete > 0 && <span className="ml-2 text-[10px] font-bold text-rose-600">⚠ {incomplete} incompleta(s)</span>}
                </span>
                {open ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
              </button>

              {open && (
                <div className="border-t border-slate-100 p-3 space-y-3">
                  <div className="grid sm:grid-cols-6 gap-2">
                    <input className={`${inputCls} sm:col-span-3`} placeholder="Título del examen" value={ex.title} onChange={(e) => update(i, { title: e.target.value })} />
                    <select className={`${inputCls} sm:col-span-2`} value={ex.careerId || "__all__"} onChange={(e) => update(i, { careerId: e.target.value === "__all__" ? null : e.target.value })}>
                      <option value="__all__">🌐 Transversal (todas)</option>
                      {careers.map((c) => (<option key={c.id} value={String(c.id)}>🎓 Solo {c.name}</option>))}
                    </select>
                    <input type="number" min={1} max={600} className={inputCls} title="Minutos" value={ex.timeLimitMinutes} onChange={(e) => update(i, { timeLimitMinutes: Number(e.target.value) || 20 })} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50/60 border border-emerald-200 p-2.5">
                    <Upload className="w-4 h-4 text-emerald-700" />
                    <span className="text-[11px] font-bold text-emerald-800">Cargar GIFT:</span>
                    <label className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-emerald-700 hover:border-emerald-400">
                      Reemplazar preguntas
                      <input ref={(el) => { fileRefs.current[i] = el; }} type="file" accept=".gift,.txt" className="hidden" onChange={(e) => loadGift(i, e.target.files?.[0] || null, true)} />
                    </label>
                    <label className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] font-bold text-emerald-700 hover:border-emerald-400">
                      Añadir al final
                      <input type="file" accept=".gift,.txt" className="hidden" onChange={(e) => loadGift(i, e.target.files?.[0] || null, false)} />
                    </label>
                    {msg?.ok && <span className="text-[11px] font-bold text-emerald-700">✓ {msg.ok}</span>}
                  </div>
                  {msg?.errors && msg.errors.length > 0 && (
                    <div className="rounded-lg bg-rose-50 border border-rose-200 p-2 space-y-0.5">
                      {msg.errors.slice(0, 5).map((er, k) => (<p key={k} className="text-[11px] font-semibold text-rose-700">⚠ Línea {er.line}: {er.reason}</p>))}
                      {msg.errors.length > 5 && <p className="text-[10px] text-rose-500">…y {msg.errors.length - 5} más</p>}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" onClick={() => setEditQ((m) => ({ ...m, [i]: !m[i] }))} disabled={ex.questions.length === 0}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 disabled:opacity-40">
                      {editQ[i] ? "↥ Contraer preguntas" : `↧ Ver/editar preguntas (${ex.questions.length})`}
                    </button>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => { update(i, { questions: [...ex.questions, emptyQuestion()] }); setEditQ((m) => ({ ...m, [i]: true })); }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-indigo-600 text-white hover:bg-indigo-500">
                        <Plus className="w-3.5 h-3.5" /> Pregunta manual
                      </button>
                      <button type="button" onClick={() => remove(i)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100">
                        <X className="w-3.5 h-3.5" /> Quitar examen
                      </button>
                    </div>
                  </div>

                  {editQ[i] && (
                    <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                      {ex.questions.map((q, qi) => (
                        <div key={qi} className="rounded-xl border border-slate-200 p-3 space-y-2 bg-slate-50/60">
                          <div className="flex items-center justify-between">
                            <p className="text-[11px] font-extrabold text-slate-500">Pregunta {qi + 1}</p>
                            <button type="button" onClick={() => update(i, { questions: ex.questions.filter((_, k) => k !== qi) })} className="text-rose-500 hover:text-rose-700" title="Eliminar pregunta"><X className="w-3.5 h-3.5" /></button>
                          </div>
                          <textarea className={`${inputCls} h-16 resize-none`} placeholder="Enunciado *" value={q.prompt} onChange={(e) => updQ(i, qi, { prompt: e.target.value })} />
                          <div className="grid sm:grid-cols-2 gap-2">
                            {[0, 1, 2, 3].map((oi) => (
                              <div key={oi} className="flex items-center gap-1.5">
                                <input type="radio" name={`ex${i}-q${qi}`} checked={q.correctAnswer === q.options[oi] && Boolean(q.options[oi])} onChange={() => updQ(i, qi, { correctAnswer: q.options[oi] })} className="accent-emerald-600" title="Marcar como correcta" />
                                <input className={inputCls} placeholder={`Alternativa ${String.fromCharCode(65 + oi)}`} value={q.options[oi] || ""}
                                  onChange={(e) => { const opts = [...q.options]; const wasCorrect = q.correctAnswer === opts[oi]; opts[oi] = e.target.value; updQ(i, qi, { options: opts, ...(wasCorrect ? { correctAnswer: e.target.value } : {}) }); }} />
                              </div>
                            ))}
                          </div>
                          <input className={inputCls} placeholder="Base legal (norma, artículo)" value={q.legalBasis} onChange={(e) => updQ(i, qi, { legalBasis: e.target.value })} />
                          <textarea className={`${inputCls} h-12 resize-none`} placeholder="Explicación" value={q.explanation} onChange={(e) => updQ(i, qi, { explanation: e.target.value })} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {exams.length > 0 && (
          <p className="text-[10px] text-slate-500 flex items-center gap-1"><Download className="w-3 h-3" /> Consejo: con el comando <b>cayces examenes</b> puedes subir todos los exámenes por carrera de una sola vez.</p>
        )}
      </div>
    </div>
  );
};
