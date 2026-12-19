import React, { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { api } from "../../lib/api";
import { inputCls } from "./AdminSections";

export interface BankQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  difficulty: string;
  thematicArea: string;
  legalBasis?: string;
  explanation?: string;
}

/**
 * Modal que lista el Banco Simulacro ENCAPS (tabla simulacro_questions) y
 * deja elegir varias para reutilizarlas en el examen de una Clase o en un
 * "Examen del día", en vez de tener que volver a escribirlas.
 */
export const BankQuestionPicker: React.FC<{
  token: string;
  maxSelectable?: number; // límite de preguntas que se pueden elegir en esta tanda (ej. cupo restante del examen)
  onClose: () => void;
  onConfirm: (picked: BankQuestion[]) => void;
}> = ({ token, maxSelectable, onClose, onConfirm }) => {
  const [all, setAll] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    api.adminSimulacroQuestions(token).then((r) => {
      setAll((r.questions || []) as BankQuestion[]);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [token]);

  const areas = useMemo(() => Array.from(new Set(all.map((q) => q.thematicArea).filter(Boolean))).sort(), [all]);
  const filtered = useMemo(() => all.filter((q) =>
    (!search || q.prompt.toLowerCase().includes(search.toLowerCase())) &&
    (!area || q.thematicArea === area)
  ), [all, search, area]);

  const atLimit = maxSelectable != null && selected.size >= maxSelectable;

  const toggle = (id: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else { if (atLimit) return prev; next.add(id); }
    return next;
  });

  const confirm = () => {
    onConfirm(all.filter((q) => selected.has(q.id)));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-2xl">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Elegir preguntas del banco</h3>
            <p className="text-[11px] text-slate-400">
              {maxSelectable != null ? `Puedes elegir hasta ${maxSelectable} más` : "Selecciona las que quieras reutilizar"}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-slate-100"><X className="w-4 h-4 text-slate-500" /></button>
        </div>

        <div className="p-4 space-y-2 border-b border-slate-100">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${inputCls} pl-9`} placeholder="Buscar pregunta…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <select className={`${inputCls} w-44`} value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">Todas las áreas</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-1.5">
          {loading && <p className="text-xs text-slate-400 text-center py-6">Cargando banco…</p>}
          {!loading && filtered.length === 0 && <p className="text-xs text-slate-400 text-center py-6">Sin preguntas que coincidan.</p>}
          {filtered.map((q) => {
            const checked = selected.has(q.id);
            const disabled = !checked && atLimit;
            return (
              <label key={q.id} className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${checked ? "border-indigo-300 bg-indigo-50/50" : "border-slate-200 bg-white"} ${disabled ? "opacity-40 cursor-not-allowed" : ""}`}>
                <input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggle(q.id)} className="mt-0.5 accent-indigo-600" />
                <span className="flex-1 min-w-0">
                  <span className="text-slate-800">{q.prompt}</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">{q.thematicArea} · {q.difficulty} · ✔ {q.correctAnswer || "—"}</span>
                </span>
              </label>
            );
          })}
        </div>

        <div className="p-4 border-t border-slate-100 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
          <button onClick={confirm} disabled={selected.size === 0} className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold disabled:opacity-40">
            Agregar {selected.size > 0 ? `(${selected.size})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
};
