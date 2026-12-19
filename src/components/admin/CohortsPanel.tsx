import React, { useState } from "react";
import { Layers, Plus, Pencil, Trash2, X } from "lucide-react";
import { api } from "../../lib/api";

// Cohortes: agrupan varios grupos (de distintas carreras) de un mismo periodo,
// p. ej. "SERUMS 2027-I". Sirven para asignar clases a todo el periodo de un clic.

type Cohort = { id: string; name: string; description: string; status: string; startDate: string | null; endDate: string | null; groupIds: string[] };
type Group = { id: string; name: string; careerName?: string; careerNames?: string; status?: string };

const inputCls = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

export const CohortsPanel: React.FC<{ token: string; cohorts: Cohort[]; groups: Group[]; onChanged: () => void; flash: (m: string) => void }> = ({ token, cohorts, groups, onChanged, flash }) => {
  const [form, setForm] = useState<Cohort | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) { flash("Escribe el nombre de la cohorte."); return; }
    setBusy(true);
    try {
      await api.adminSaveCohort(token, form as any);
      flash("Cohorte guardada ✓");
      setForm(null);
      onChanged();
    } catch (e: any) {
      flash(e?.message || "No se pudo guardar la cohorte.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: Cohort) => {
    if (!window.confirm(`¿Eliminar la cohorte "${c.name}"? Los grupos y sus alumnos NO se borran.`)) return;
    try { await api.adminDeleteCohort(token, c.id); flash("Cohorte eliminada."); onChanged(); } catch { flash("No se pudo eliminar."); }
  };

  const groupLabel = (g: Group) => `${g.name}${g.careerNames || g.careerName ? ` · ${g.careerNames || g.careerName}` : ""}`;

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2"><Layers className="w-4 h-4 text-[#0a8fa8]" /> Cohortes ({cohorts.length})</h3>
          <p className="text-[11px] text-slate-500">Una cohorte reúne varios grupos (de distintas carreras) del mismo periodo.</p>
        </div>
        <button type="button" onClick={() => setForm({ id: "", name: "", description: "", status: "active", startDate: "", endDate: "", groupIds: [] })}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold text-white bg-[#174063] hover:bg-[#0f2e48]">
          <Plus className="w-4 h-4" /> Nueva cohorte
        </button>
      </div>

      {cohorts.length === 0 && <p className="text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 p-4 text-center">Aún no hay cohortes. Ejemplo: “SERUMS 2027-I” con los grupos de Farmacia, Enfermería y Obstetricia.</p>}

      <div className="grid gap-2 md:grid-cols-2">
        {cohorts.map((c) => (
          <div key={c.id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900 truncate">{c.name}
                  <span className={`ml-2 text-[10px] px-2 py-0.5 rounded-full ${c.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{c.status === "active" ? "Activa" : "Inactiva"}</span>
                </p>
                {(c.startDate || c.endDate) && <p className="text-[11px] text-slate-500">{c.startDate || "…"} → {c.endDate || "…"}</p>}
              </div>
              <div className="flex gap-1 shrink-0">
                <button type="button" onClick={() => setForm({ ...c, startDate: c.startDate || "", endDate: c.endDate || "" })} className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200" title="Editar"><Pencil className="w-3.5 h-3.5 text-slate-600" /></button>
                <button type="button" onClick={() => remove(c)} className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100" title="Eliminar"><Trash2 className="w-3.5 h-3.5 text-rose-600" /></button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {c.groupIds.length === 0 && <span className="text-[11px] text-slate-400">Sin grupos</span>}
              {c.groupIds.map((gid) => {
                const g = groups.find((x) => String(x.id) === String(gid));
                return <span key={gid} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200">{g ? groupLabel(g) : "Grupo eliminado"}</span>;
              })}
            </div>
          </div>
        ))}
      </div>

      {form && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold">{form.id ? "Editar cohorte" : "Nueva cohorte"}</h3><button type="button" onClick={() => setForm(null)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <input className={inputCls} placeholder="Nombre (ej. SERUMS 2027-I)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className={inputCls} placeholder="Descripción (opcional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] font-bold text-slate-500">Inicio<input type="date" className={inputCls} value={form.startDate || ""} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></label>
              <label className="text-[11px] font-bold text-slate-500">Fin<input type="date" className={inputCls} value={form.endDate || ""} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></label>
              <label className="text-[11px] font-bold text-slate-500">Estado<select className={inputCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="active">Activa</option><option value="inactive">Inactiva</option></select></label>
            </div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 pt-1">Grupos de esta cohorte</p>
            <div className="max-h-64 overflow-y-auto space-y-1 rounded-xl border border-slate-200 p-2">
              {groups.length === 0 && <p className="text-xs text-slate-400 p-2">Primero crea grupos.</p>}
              {groups.map((g) => {
                const checked = form.groupIds.map(String).includes(String(g.id));
                return (
                  <label key={g.id} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${checked ? "bg-cyan-50 font-bold text-[#174063]" : "text-slate-700 hover:bg-slate-50"}`}>
                    <input type="checkbox" className="accent-cyan-600" checked={checked}
                      onChange={() => setForm({ ...form, groupIds: checked ? form.groupIds.filter((x) => String(x) !== String(g.id)) : [...form.groupIds, String(g.id)] })} />
                    {groupLabel(g)} {g.status === "inactive" && <span className="text-[10px] text-slate-400">(inactivo)</span>}
                  </label>
                );
              })}
            </div>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setForm(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
              <button type="button" onClick={save} disabled={busy} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold disabled:opacity-50">{busy ? "Guardando…" : "Guardar cohorte"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
