import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  Search, UserCheck, UserX, KeyRound, Eye, Trash2, Plus,
  Brain, CalendarDays, BookOpen, Gamepad2, Layers, LayoutDashboard, Pencil,
  Image, Loader2, ChevronRight, ChevronDown, ChevronUp, Check, X, MessageSquare,
  RotateCcw, Save, Copy, Minus, Upload, Download,
} from "lucide-react";
import { api } from "../../lib/api";
import { BankQuestionPicker, type BankQuestion } from "./BankQuestionPicker";
import { InteractiveExamPlayer } from "../InteractiveExamPlayer";
import {
  readSpreadsheetFile, validateImportedRows, downloadQuestionTemplateXlsx, toApiPayload,
} from "../../lib/xlsxQuestionImport";
import { parseGift, downloadGiftTemplate } from "../../lib/giftImport";

export const inputCls =
  "w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

export function SectionCard({ title, subtitle, children, action }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 bg-slate-50/80 border-b border-slate-200">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function useMsg() {
  const [msg, setMsg] = useState("");
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2800); };
  return { msg, flash };
}

const StatCard = ({ label, value, icon: Icon }: any) => (
  <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3">
    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center"><Icon className="w-5 h-5 text-emerald-600" /></div>
    <div><p className="text-xl font-extrabold text-slate-900">{value}</p><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p></div>
  </div>
);

// ================= RESUMEN (DASHBOARD ADMIN) =================
export const AdminResumen: React.FC<{ token: string; go: (t: string) => void }> = ({ token, go }) => {
  const [stats, setStats] = useState<any>(null);
  const [recent, setRecent] = useState<{ classes: any[]; exams: any[]; library: any[]; h5p: any[] }>({ classes: [], exams: [], library: [], h5p: [] });
  const [dbOk, setDbOk] = useState<boolean | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const s = await api.adminStats(token);
        setStats(s.stats || {});
        setDbOk(s.stats?.system?.dbOk ?? s.stats?.dbOk ?? null);
      } catch { setStats({}); setDbOk(false); }

      // Contenido reciente: cada sección es independiente para que un fallo
      // no vacíe el resto. ADMIN ve TODO globalmente (sin filtro de grupo).
      const [cls, exs, lib, h5p] = await Promise.allSettled([
        api.adminListClasses(token),
        api.adminListGlobalExams(token),
        api.adminListLibrary(token),
        api.adminListH5P(token),
      ]);
      const fails: string[] = [];
      if (cls.status === "rejected") fails.push("clases");
      else setRecent(p => ({ ...p, classes: (cls.value?.classes || []).slice(0, 5) }));
      if (exs.status === "rejected") fails.push("simulacros");
      else setRecent(p => ({ ...p, exams: (exs.value?.exams || []).slice(0, 5) }));
      if (lib.status === "rejected") fails.push("recursos");
      else setRecent(p => ({ ...p, library: (lib.value?.items || []).slice(0, 5) }));
      if (h5p.status === "rejected") fails.push("h5p");
      else setRecent(p => ({ ...p, h5p: (h5p.value?.items || []).slice(0, 5) }));
      setFailed(fails);
    })();
  }, [token]);

  const cards = [
    ["Alumnos", stats?.users, "usuarios"],
    ["Carreras", stats?.careers, "carreras"],
    ["Grupos", stats?.groups, "grupos"],
    ["Clases", stats?.classes, "contenido"],
    ["Simulacros", stats?.examsGlobal, "simulacros"],
    ["Banqueos", stats?.banqueoSessions ?? stats?.banqueos, "banqueo"],
    ["Recursos", stats?.pdfs, "biblioteca"],
    ["H5P", stats?.h5p, "actividades"],
  ] as Array<[string, number | undefined, string]>;

  return (
    <div className="space-y-4">
      {dbOk === false && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold px-4 py-3">
          ⚠️ No se pudo conectar con la base de datos. Revisa tu conexión o las credenciales en .env
        </div>
      )}
      {failed.length > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-4 py-2">
          Algunas secciones no cargaron: {failed.join(", ")}
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {cards.map(([label, value, icon]) => (
          <StatCard key={label} label={label} value={value ?? (stats ? 0 : "…")} icon={{ usuarios: LayoutDashboard, carreras: Layers, grupos: Users2Icon, contenido: BookOpen, simulacros: CalendarDays, banqueo: FlameSm, biblioteca: BookOpen, actividades: Gamepad2 }[icon] as any} />
        ))}
      </div>

      <SectionCard title="🆕 Contenido reciente" subtitle="Lo último creado en la plataforma (datos reales de la base)">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <RecentList title="Últimas clases" empty="Sin clases creadas" onOpen={() => go("contenido")}
            items={recent.classes.map(c => ({ key: c.classKey, main: c.title, sub: `${c.thematicArea || "Sin área"} · ${c.groupsCount} grupo(s)` }))} />
          <RecentList title="Últimos simulacros" empty="Sin simulacros creados" onOpen={() => go("simulacros")}
            items={recent.exams.map(e => ({ key: e.examKey, main: e.title, sub: `${e.questionsCount} preg · ${e.status === "hidden" ? "oculto" : "visible"}` }))} />
          <RecentList title="Últimos recursos" empty="Sin recursos agregados" onOpen={() => go("biblioteca")}
            items={recent.library.map(l => ({ key: l.libraryKey, main: l.title, sub: `${l.type}${l.url ? " · " + String(l.url).slice(0, 40) : ""}` }))} />
          <RecentList title="Últimos H5P" empty="Sin juegos H5P" onOpen={() => go("biblioteca")}
            items={recent.h5p.map(h => ({ key: h.contentKey, main: h.title, sub: `${h.type} · ${h.estimatedMinutes} min` }))} />
        </div>
      </SectionCard>

      <SectionCard title="Accesos rápidos" subtitle="Todo lo que crees aquí se refleja al instante en el aula de los alumnos">
        <div className="flex flex-wrap gap-2">
          {[["alumnos", "🎓 Alumnos"], ["grupos", "👥 Grupos y permisos"], ["contenido", "📚 Clases"], ["simulacros", "🧠 Simulacros"], ["biblioteca", "🖼️ Biblioteca"], ["actividades", "🎮 Actividades"], ["cms", "🪄 Dashboard"]].map(([id, label]) => (
            <button key={id} onClick={() => go(id)} className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:border-emerald-400 hover:text-emerald-700 transition-colors">{label}</button>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};

const RecentList: React.FC<{ title: string; items: Array<{ key: string; main: string; sub?: string }>; empty: string; onOpen: () => void }> = ({ title, items, empty, onOpen }) => (
  <div className="rounded-xl border border-slate-200 p-3">
    <div className="flex items-center justify-between mb-2">
      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">{title}</p>
      {items.length > 0 && <button onClick={onOpen} className="text-[10px] font-bold text-emerald-700 hover:underline">ver todos →</button>}
    </div>
    {items.length === 0 && <p className="text-xs text-slate-400 italic py-3 text-center">{empty}</p>}
    <div className="space-y-1">
      {items.map(i => (
        <button key={i.key} onClick={onOpen} className="w-full text-left p-2 rounded-lg hover:bg-slate-50 border border-slate-100">
          <p className="text-xs font-bold text-slate-800 truncate">{i.main}</p>
          {i.sub && <p className="text-[10px] text-slate-400 truncate">{i.sub}</p>}
        </button>
      ))}
    </div>
  </div>
);

const Users2Icon = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
const FlameSm = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>;

// ================= ALUMNOS =================
export const AdminStudents: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [students, setStudents] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<any | null>(null);

  const reload = async () => {
    try {
      const res = await api.adminListUsers(token);
      setStudents(res.users || []);
    } catch {}
    api.adminListGroups(token).then(r => setGroups(r.groups || [])).catch(() => {});
  };
  useEffect(() => { reload(); }, [token]);

  const filtered = useMemo(() => students.filter(s =>
    !search || `${s.full_name} ${s.email}`.toLowerCase().includes(search.toLowerCase())
  ), [students, search]);

  const setStatus = async (u: any, status: string) => {
    await api.adminSetUserStatus(token!, u.id, status);
    flash(status === "active" ? `${u.full_name} activado.` : status === "blocked" ? `${u.full_name} bloqueado.` : `${u.full_name}: pendiente.`);
    reload();
  };
  const resetPass = async (u: any) => {
    const np = window.prompt(`Nueva contraseña para ${u.fullName || u.full_name}:`);
    if (!np || np.length < 6) return;
    await api.adminSetPassword(token!, u.id, np);
    flash("Contraseña actualizada.");
  };
  const changeGroup = async (u: any, groupId: number) => {
    if (!groupId) return;
    const r = await api.adminSetUserGroup(token!, u.id, groupId);
    flash(r.message || "Grupo actualizado. Historial conservado.");
    reload();
  };

  return (
    <div className="space-y-3">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-4 py-3">{msg}</div>}
      <SectionCard title={`Alumnos (${filtered.length})`} subtitle="Estados, contraseñas, grupo e historial académico"
        action={
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${inputCls} pl-9 w-56`} placeholder="Buscar nombre o correo…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        }>
        <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
          {filtered.map((s: any) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-white">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 truncate">{s.full_name}
                  <span className={`ml-2 text-[10px] font-extrabold px-2 py-0.5 rounded-full align-middle ${
                    s.status === "active" ? "bg-emerald-50 text-emerald-700" :
                    s.status === "blocked" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-700"}`}>
                    {s.status === "active" ? "Activo" : s.status === "blocked" ? "Bloqueado" : "Pendiente"}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400 truncate">{s.email} · {s.career_name || ""}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <select className="text-[11px] font-semibold border border-slate-200 rounded-lg px-1.5 py-1.5 bg-white text-slate-600" value=""
                  onChange={e => changeGroup(s, Number(e.target.value))}>
                  <option value="">Cambiar grupo…</option>
                  {groups.filter(g => g.careerName === s.career_name).map(g => (<option key={g.id} value={g.id}>{g.name}</option>))}
                </select>
                {s.status !== "active"
                  ? <button onClick={() => setStatus(s, "active")} title="Activar" className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"><UserCheck className="w-3.5 h-3.5" /></button>
                  : <button onClick={() => setStatus(s, "blocked")} title="Bloquear" className="p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100"><UserX className="w-3.5 h-3.5" /></button>}
                <button onClick={() => resetPass(s)} title="Resetear contraseña" className="p-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"><KeyRound className="w-3.5 h-3.5" /></button>
                <button onClick={() => api.adminUserDetail(token!, s.id).then(r => setDetail(r.detail)).catch(() => {})} title="Ver historial" className="p-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"><Eye className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <p className="text-xs text-slate-400 text-center py-8">Sin alumnos que coincidan.</p>}
        </div>
      </SectionCard>

      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-slate-900">Historial · {detail.fullName}</h3><button type="button" onClick={() => setDetail(null)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <p className="text-xs text-slate-500">{detail.email} · {detail.careerName}{detail.group ? ` · ${detail.group.name}` : " · sin grupo"}</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="font-extrabold text-lg text-slate-900">{detail.progressSummary.examResultsCount}</p><p className="text-slate-500 font-semibold">exámenes rendidos</p></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="font-extrabold text-sm text-slate-900 truncate">{detail.progressSummary.lastActivity?.title || "—"}</p><p className="text-slate-500 font-semibold">última actividad</p></div>
            </div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 pt-1">Resultados</p>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {detail.examHistory.length === 0 && <p className="text-xs text-slate-400">Aún sin intentos.</p>}
              {detail.examHistory.map((r: any, i: number) => (
                <div key={i} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 text-xs">
                  <span className="font-bold text-slate-700 truncate mr-2">{r.title}</span>
                  <span className={`shrink-0 font-extrabold ${r.passed ? "text-emerald-600" : "text-rose-500"}`}>{r.percentage}%</span>
                </div>
              ))}
            </div>
            <button onClick={() => setDetail(null)} className="w-full py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">Cerrar</button>
          </div>
        </div>
      )}
    </div>
  );
};

// ================= SIMULACROS (biblioteca) =================
const emptyQ = () => ({ prompt: "", options: ["", "", "", ""], correctAnswer: "", legalBasis: "", explanation: "", difficulty: "Basico", thematicArea: "Salud Pública" });

const EMPTY_SIMULACRO_FORM = {
  examKey: "",
  title: "",
  description: "",
  timeLimitMinutes: 10,
  audienceCareerId: "",
  audienceGroupIds: [] as string[],
  status: "active",
  opensAt: "",
  closesAt: "",
};

// ISO → "2026-12-19T08:00" en hora Perú (para el input datetime-local)
const isoToPeruLocal = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 5 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
};

export const AdminSimulacros: React.FC<{ token: string; areas: Array<{ name: string }> }> = ({ token, areas }) => {
  const { msg, flash } = useMsg();
  const [questions, setQuestions] = useState<any[]>([]);
  const [examsG, setExamsG] = useState<any[]>([]);
  const [simCareer, setSimCareer] = useState<string>("");
  const [careers, setCareers] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [form, setForm] = useState<any>(null);
  const [giftText, setGiftText] = useState("");
  const [imported, setImported] = useState<Array<{ prompt: string; options: string[]; correctAnswer: string; difficulty: string; thematicArea: string; legalBasis: string; explanation: string }>>([]);
  const [importInfo, setImportInfo] = useState("");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [playing, setPlaying] = useState<any | null>(null);
  const [playResult, setPlayResult] = useState<any | null>(null);
  const [showGiftHelp, setShowGiftHelp] = useState(false);

  const careerName = (id: any) => {
    const c = careers.find(x => String(x.id) === String(id));
    return c ? c.name : "Carrera";
  };

  const startExam = async (examKey: string) => {
    try {
      const r = await api.adminGetGlobalExam(token!, examKey);
      if (!r.exam) throw new Error("no encontrado");
      if (!r.exam.questions?.length) { flash("Este simulacro no tiene preguntas todavía. Edítalo y agrégale preguntas."); return; }
      setPlayResult(null);
      setPlaying(r.exam);
    } catch { flash("❌ No se pudo cargar el simulacro."); }
  };

  const reload = async () => {
    try {
      const [s, e] = await Promise.all([api.adminSimulacroQuestions(token!), api.adminListGlobalExams(token!)]);
      setQuestions(s.questions || []); setExamsG(e.exams || []);
    } catch {}
  };
  useEffect(() => {
    reload();
    api.getCareers().then((r: any) => setCareers(r.careers || r || [])).catch(() => {});
    api.adminListGroups(token!).then((r: any) => setGroups(r.groups || [])).catch(() => {});
  }, [token]);

  const openNew = () => {
    setForm({ ...EMPTY_SIMULACRO_FORM });
    setGiftText(""); setImported([]); setImportInfo("");
  };
  const openEdit = async (key: string) => {
    try {
      const r = await api.adminGetGlobalExam(token!, key);
      if (!r.exam) throw new Error("No encontrado.");
      const e = r.exam;
      setForm({
        examKey: e.examKey, title: e.title, description: e.description,
        timeLimitMinutes: e.timeLimitMinutes || 10,
        audienceCareerId: e.audienceCareerId ? String(e.audienceCareerId) : "",
        audienceGroupIds: Array.isArray(e.audienceGroupIds) ? e.audienceGroupIds.map(String) : [],
        status: e.status === "hidden" ? "hidden" : "active",
        opensAt: isoToPeruLocal(e.opensAt),
        closesAt: isoToPeruLocal(e.closesAt),
      });
      // Reconstruye el texto GIFT desde las preguntas guardadas
      const blocks: string[] = [];
      for (const q of e.questions || []) {
        let b = "";
        if (q.difficulty && q.difficulty !== "Basico") b += `// Dificultad: ${q.difficulty}\n`;
        if (q.thematicArea) b += `// Area: ${q.thematicArea}\n`;
        if (q.legalBasis) b += `// Base legal: ${q.legalBasis}\n`;
        if (q.explanation) b += `// Explicación: ${q.explanation}\n`;
        const opts = (q.options || []).map((o: string) =>
          o === q.correctAnswer ? `    =${o}` : `    ~${o}`
        );
        b += `${q.prompt} {\n${opts.join("\n")}\n}`;
        blocks.push(b);
      }
      setGiftText(blocks.join("\n\n"));
      setImported([]); setImportInfo("");
    } catch { flash("❌ No se pudo cargar el simulacro para editar."); }
  };

  const collectQuestions = (): any[] => {
    const parsed = parseGift(giftText);
    return [...imported, ...parsed.questions];
  };

  const giftErrors = (): Array<{ line: number; reason: string }> => {
    if (!form || !giftText.trim()) return [];
    return parseGift(giftText).errors;
  };

  const saveExam = async () => {
    if (!form.title.trim()) { flash("El nombre del simulacro es obligatorio."); return; }
    const qs = collectQuestions();
    if (qs.length === 0) { flash("Agrega al menos 1 pregunta (Excel, GIFT, banco o IA)."); return; }
    setSaving(true);
    try {
      await api.adminSaveGlobalExam(token!, {
        examKey: form.examKey || undefined,
        title: form.title.trim(), description: form.description,
        timeLimitMinutes: Number(form.timeLimitMinutes) || 10,
        thematicArea: "Mezcla de áreas", questions: qs,
        status: form.status,
        audienceCareerId: form.audienceCareerId ? String(form.audienceCareerId) : null,
        audienceGroupIds: form.audienceGroupIds || [],
        opensAt: form.opensAt || "",
        closesAt: form.closesAt || "",
      });
      flash(`✅ Simulacro "${form.title.trim()}" guardado con ${qs.length} pregunta(s).`);
      setForm(null); setGiftText(""); setImported([]); setImportInfo("");
      reload();
    } catch (e: any) {
      flash(e?.message || "No se pudo guardar el simulacro.");
    } finally { setSaving(false); }
  };

  const toggleVisibility = async (e: any) => {
    const next = e.status === "hidden" ? "active" : "hidden";
    try {
      await api.adminSetExamMeta(token!, e.examKey, { status: next });
      flash(next === "active" ? `✅ "${e.title}" ahora es visible.` : `🙈 "${e.title}" oculto para alumnos.`);
      reload();
    } catch { flash("No se pudo cambiar la visibilidad."); }
  };

  const removeExam = async (e: any) => {
    if (!window.confirm(`¿Eliminar el simulacro "${e.title}"? Esta acción no se puede deshacer.`)) return;
    await api.adminDeleteGlobalExam(token!, e.examKey).catch(() => {});
    flash("Simulacro eliminado.");
    reload();
  };

  // ===== Importación por Excel =====
  const onExcelPicked = async (f: File | null) => {
    if (!f) return;
    try {
      const raw = await readSpreadsheetFile(f);
      const validated = validateImportedRows(raw, new Set());
      const ok = validated.filter(r => r.status === "ok");
      if (!ok.length) {
        setImported([]); setImportInfo("");
        flash(`❌ El archivo no tiene preguntas válidas. ${validated.filter(r => r.status === "error").length} fila(s) con error.`);
        return;
      }
      setImported(toApiPayload(ok));
      setImportInfo(`${f.name}: ${ok.length} pregunta(s) válidas · ${validated.filter(r => r.status === "error").length} con error · ${validated.filter(r => r.status === "duplicate").length} duplicadas`);
    } catch {
      flash("No se pudo leer el archivo. Usa .xlsx, .xls o .csv.");
    }
  };

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-4 py-3">{msg}</div>}

      <SectionCard title={`📚 Biblioteca de Simulacros (${examsG.length})`}
        subtitle="Cada simulacro es independiente: sus propias preguntas, resultados, visibilidad y grupo"
        action={
          <button onClick={openNew} className="flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm"><Plus className="w-4 h-4" /> CREAR NUEVO SIMULACRO</button>
        }>
        {examsG.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-8">Sin simulacros todavía. Usa <b>+ CREAR NUEVO SIMULACRO</b> para agregar el primero (Excel o manual).</p>
        )}
        {examsG.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500">Carrera:</span>
            {[{ id: "", name: "Todas" }, ...careers].map((c: any) => {
              const n = c.id ? examsG.filter((e: any) => String(e.audienceCareerId || "") === String(c.id)).length : examsG.length;
              return (
                <button key={c.id || "all"} type="button" onClick={() => setSimCareer(String(c.id || ""))}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${simCareer === String(c.id || "") ? "bg-[#174063] border-[#174063] text-white" : "bg-white border-slate-200 text-slate-600"}`}>
                  {c.name} ({n})
                </button>
              );
            })}
          </div>
        )}
        <div className="space-y-2">
          {examsG
            .filter((e: any) => !simCareer || String(e.audienceCareerId || "") === simCareer || !e.audienceCareerId)
            .map((e: any) => {
              // Número que verá el alumno de esa carrera: orden de apertura entre los visibles para su carrera
              const careerKey = String(e.audienceCareerId || "");
              const pool = examsG.filter((x: any) => x.status !== "hidden" && (!careerKey ? !x.audienceCareerId : (!x.audienceCareerId || String(x.audienceCareerId) === careerKey)));
              const num = pool.findIndex((x: any) => x.examKey === e.examKey) + 1;
              return { e, num };
            })
            .map(({ e, num }: any) => (
            <div key={e.examKey} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-slate-50" onClick={() => setExpandedKey(expandedKey === e.examKey ? null : e.examKey)}>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-extrabold text-slate-900 truncate">
                    {num > 0 && <span className="mr-1.5 text-[10px] font-black px-2 py-0.5 rounded-full bg-[#174063] text-white align-middle">Simulacro {num}</span>}
                    {e.title}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-0.5">
                    {e.closesAt && <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${new Date(e.closesAt).getTime() < Date.now() ? "bg-slate-100 text-slate-500 border-slate-200" : "bg-rose-50 text-rose-700 border-rose-200"}`}>⏹ Cierra {new Date(e.closesAt).toLocaleString("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">{e.questionsCount} preg</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600">{e.thematicArea}</span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      🎓 {e.audienceCareerId ? careerName(e.audienceCareerId) : "Todas"}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${e.status === "hidden" ? "bg-slate-100 text-slate-500 border-slate-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}`}>
                      {e.status === "hidden" ? "🙈 Oculto" : "👁️ Visible"}
                    </span>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${e.opensAt ? "bg-amber-50 text-amber-700 border-amber-200" : "hidden"}`}>
                      📅 {e.opensAt ? new Date(e.opensAt).toLocaleString("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                    </span>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0" onClick={ev => ev.stopPropagation()}>
                  <button onClick={() => startExam(e.examKey)} title="Empezar (probar el simulacro)" className="px-2 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-extrabold hover:bg-emerald-500">▶ Empezar</button>
                  <button onClick={() => toggleVisibility(e)} title={e.status === "hidden" ? "Hacer visible" : "Ocultar"} className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-700">{e.status === "hidden" ? <EyeOffSm /> : <EyeSm />}</button>
                  <button onClick={() => openEdit(e.examKey)} title="Editar" className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-600"><Pencil className="w-3.5 h-3.5" /></button>
                  <button onClick={() => removeExam(e)} title="Eliminar" className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              {expandedKey === e.examKey && (
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs space-y-1">
                  <p className="font-extrabold uppercase tracking-wider text-slate-400">Vista previa de preguntas</p>
                  <PreviewQuestions token={token!} examKey={e.examKey} />
                </div>
              )}
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Modal crear/editar simulacro */}
      {form && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-4">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-slate-900">{form.examKey ? "Editar simulacro" : "CREAR NUEVO SIMULACRO"}</h3><button type="button" onClick={() => setForm(null)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>

            <input className={inputCls} placeholder="Nombre del simulacro (ej. Simulacro CAYCES Premium N.º 01) *" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            <textarea className={`${inputCls} h-16 resize-none`} placeholder="Descripción" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-[11px] font-bold text-slate-500">Minutos por intento
                <input type="number" min={1} className={inputCls} value={form.timeLimitMinutes} onChange={e => setForm({ ...form, timeLimitMinutes: Number(e.target.value) })} />
              </label>
              <label className="text-[11px] font-bold text-slate-500">Área temática
                <div className={`${inputCls} bg-slate-50 text-slate-600 flex items-center gap-1.5`}>
                  🧩 Mezcla de todas las áreas (formato integral)
                </div>
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-[11px] font-bold text-slate-500">¿Para qué carrera estará disponible?
                <select className={inputCls} value={form.audienceCareerId} onChange={e => setForm({ ...form, audienceCareerId: e.target.value, audienceGroupIds: [] })}>
                  <option value="">👥 Todas las carreras</option>
                  {careers.map(c => (<option key={c.id} value={c.id}>{c.name}</option>))}
                </select>
              </label>
              {(() => {
                const opts = groups.filter((g: any) => !form.audienceCareerId || (g.careerIds || [String(g.careerId)]).map(String).includes(String(form.audienceCareerId)));
                if (!opts.length) return null;
                const sel: string[] = form.audienceGroupIds || [];
                const toggle = (id: string) => setForm({ ...form, audienceGroupIds: sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id] });
                return (
                  <div className="sm:col-span-2 text-[11px] font-bold text-slate-500">
                    ¿Solo para ciertos grupos? (opcional — sin marcar, lo ve toda la carrera)
                    <div className="mt-1 flex flex-wrap gap-1.5 max-h-40 overflow-y-auto rounded-xl border border-slate-200 p-2">
                      {opts.map((g: any) => (
                        <label key={g.id} className={`cursor-pointer rounded-lg border px-2 py-1 font-semibold ${sel.includes(String(g.id)) ? "border-cyan-500 bg-cyan-50 text-cyan-800" : "border-slate-200 text-slate-600"}`}>
                          <input type="checkbox" className="mr-1 align-middle" checked={sel.includes(String(g.id))} onChange={() => toggle(String(g.id))} />
                          {g.name} <span className="text-slate-400">({g.studentsCount})</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })()}
              <label className="text-[11px] font-bold text-slate-500">Estado
                <select className={inputCls} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                  <option value="active">👁️ Visible (los alumnos lo ven)</option>
                  <option value="hidden">🙈 Oculto (solo admin)</option>
                </select>
              </label>
              <label className="text-[11px] font-bold text-slate-500">📅 Abre (hora Perú) — opcional
                <input type="datetime-local" className={inputCls} value={form.opensAt || ""} onChange={e => setForm({ ...form, opensAt: e.target.value })} />
              </label>
              <label className="text-[11px] font-bold text-slate-500">⏹ Cierra (hora Perú) — opcional
                <input type="datetime-local" className={inputCls} value={form.closesAt || ""} onChange={e => setForm({ ...form, closesAt: e.target.value })} />
              </label>
              <p className="sm:col-span-2 -mt-1 text-[11px] text-slate-400">Se numeran solos por fecha de apertura (Simulacro 1, 2, 3…) y cada alumno solo ve los de su carrera. Vacío = abierto de inmediato / sin cierre.</p>
            </div>

            {/* Preguntas: Opción 1 Excel / Opción 2 GIFT */}
            <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">Preguntas — Opción 1: importar desde Excel</p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-indigo-200 text-xs font-bold text-indigo-700 cursor-pointer hover:border-indigo-400">
                  📊 {importInfo ? "Cambiar archivo…" : "Seleccionar archivo Excel (.xlsx / .csv)"}
                  <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => onExcelPicked(e.target.files?.[0] || null)} />
                </label>
                <button onClick={downloadQuestionTemplateXlsx} className="text-[11px] font-bold text-indigo-700 underline">Descargar plantilla</button>
              </div>
              {importInfo && <p className="text-[11px] font-bold text-emerald-700">✓ {importInfo}</p>}
            </div>

            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">Preguntas — Opción 2: formato GIFT (recomendado)</p>
                <div className="flex gap-2">
                  <button onClick={() => setShowGiftHelp(true)} className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-emerald-600 text-white hover:bg-emerald-500">❓ ¿Cómo debo subir el formato?</button>
                  <button onClick={downloadGiftTemplate} className="text-[11px] font-bold text-emerald-700 underline">⬇ Plantilla .gift</button>
                </div>
              </div>
              <textarea className={`${inputCls} h-44 resize-y font-mono text-[11px]`} placeholder={"::P1:: ¿Cuál es la cadena de frío en el nivel local? [cite: 9] {\n~A. -20 °C a -10 °C\n=B. +2 °C a +8 °C\n~C. +10 °C a +15 °C\n~D. +8 °C a +12 °C\n}\n\n::P2:: También en una sola línea: {=Lima ~Cusco ~Piura}\n\n::P3:: Pregunta sin área especificada {\n    =Alternativa correcta\n    ~Otra opción\n}"} value={giftText} onChange={e => setGiftText(e.target.value)} />
              {giftErrors().length > 0 && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 p-2 space-y-0.5">
                  {giftErrors().slice(0, 5).map((er, i) => (
                    <p key={i} className="text-[11px] font-semibold text-rose-700">⚠ Línea {er.line}: {er.reason}</p>
                  ))}
                  {giftErrors().length > 5 && <p className="text-[10px] text-rose-500">…y {giftErrors().length - 5} error(es) más.</p>}
                </div>
              )}
              <div className="flex items-center justify-between">
                <p className="text-[10px] text-slate-400">Total que se guardará: <b>{collectQuestions().length}</b> pregunta(s).</p>
                <button onClick={() => setShowBankPicker(true)} className="text-[11px] font-bold text-indigo-700 hover:text-indigo-800">📚 Elegir del banco de preguntas</button>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button onClick={() => setForm(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
              <button onClick={saveExam} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold disabled:opacity-50">
                {saving ? "Guardando…" : "GUARDAR SIMULACRO"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Banco compartido de CAYCES Premium */}
      <SectionCard title={`🧠 Banco del Simulacro CAYCES Premium (${questions.length} preguntas)`}
        subtitle="Banco general compartido · 1 minuto por pregunta · se sirven al azar al alumno"
        action={<BulkJsonImport token={token!} onDone={(m) => { flash(m); reload(); }} />}>
        <div className="space-y-1.5 max-h-52 overflow-y-auto">
          {questions.map((qq: any, i: number) => (
            <div key={qq.id || i} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-100 text-xs">
              <span className="truncate text-slate-700"><b>{i + 1}.</b> {qq.prompt}</span>
              <button onClick={() => api.adminDeleteSimulacroQuestion(token!, qq.id).then(reload)} className="shrink-0 p-1 rounded bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
            </div>
          ))}
          {questions.length === 0 && <p className="text-xs text-slate-400 text-center py-4">Banco vacío: agrega preguntas para habilitar el simulacro CAYCES Premium.</p>}
        </div>
      </SectionCard>

      {showBankPicker && form && (
        <BankQuestionPicker
          token={token}
          onClose={() => setShowBankPicker(false)}
          onConfirm={(picked) => {
            const blocks = picked.map(qq => {
              const opts = (qq.options || []).map((o: string) => o === qq.correctAnswer ? `    =${o}` : `    ~${o}`);
              return `${qq.prompt} {\n${opts.join("\n")}\n}`;
            });
            setGiftText(prev => (prev.trim() ? prev + "\n\n" : "") + blocks.join("\n\n"));
          }}
        />
      )}

      {/* Instrucciones del formato GIFT */}
      {showGiftHelp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">❓ Cómo subir tus preguntas (formato GIFT)</h3>
              <button onClick={() => setShowGiftHelp(false)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">✕</button>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-slate-700 space-y-1">
              <p><b>1.</b> Descarga la plantilla con el botón <b>⬇ Plantilla .gift</b>.</p>
              <p><b>2.</b> Escribe tus preguntas siguiendo el formato exacto (Bloc de notas, guardado como .txt).</p>
              <p><b>3.</b> Pega el contenido en el cuadro verde. El sistema lee todo automáticamente.</p>
            </div>

            <div>
              <p className="text-xs font-extrabold text-slate-800 mb-1.5">El formato EXACTO que debes usar:</p>
              <ul className="text-xs text-slate-600 space-y-1 list-disc pl-5">
                <li>Cada pregunta empieza con <b>::P1::</b>, <b>::P2::</b>, etc. (número de pregunta).</li>
                <li>El enunciado puede llevar basura de Google Docs como <b>[cite: 9]</b> — se limpia solo.</li>
                <li>Las alternativas: <b>=</b> para la correcta, <b>~</b> para las incorrectas.</li>
                <li>Mínimo 2 alternativas, mínimo 1 correcta (la que empieza con <b>=</b>).</li>
                <li>Todo entre llaves <b>{ }</b>. Saltos de línea entre preguntas.</li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-extrabold text-slate-800 mb-1.5">Reglas de las alternativas</p>
              <ul className="text-xs text-slate-600 space-y-1 list-disc pl-5">
                <li>La correcta empieza con <b>=</b></li>
                <li>Las incorrectas empiezan con <b>~</b></li>
                <li>Mínimo 2 alternativas por pregunta (recomendado: 4)</li>
                <li>Las alternativas van entre llaves <b>{ }</b> después del enunciado</li>
              </ul>
            </div>

            <pre className="bg-slate-900 text-emerald-200 rounded-xl p-4 text-[11px] leading-relaxed overflow-x-auto">{`::P1:: En una comunidad originaria con alta presencia de grupos étnicos, la DIRESA dispone la apertura de un centro de salud. Para adecuar los servicios a la cosmovisión y costumbres locales, ¿qué perfil de profesional gestor es el indicado para liderar este proceso?[cite: 9] {
~A. Étnico-Cultural
=B. Intercultural
~C. Político
~D. Social
}

::P2:: Dentro de la guía técnica de atención nutricional para el paciente con tuberculosis en el primer nivel de atención, ¿qué actividad asistencial se considera de forma obligatoria en la atención ambulatoria?[cite: 9] {
=A. Visita domiciliaria
~B. Entrega de canasta de alimentos
~C. Evaluación familiar integral
~D. Evaluación psicosocial
}

::P3:: En el sistema de salud, el principio que rige las obligaciones y deberes colectivos de los usuarios para el cuidado de su propia salud y del entorno comunitario corresponde a la:[cite: 9] {
~A. Responsabilidad social
~B. Universalidad
=C. Responsabilidad ciudadana
~D. Equidad
}`}</pre>

            <button onClick={downloadGiftTemplate} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold">⬇ Descargar plantilla de ejemplo (.gift)</button>
          </div>
        </div>
      )}

      {/* EMPEZAR simulacro: se abre AQUÍ MISMO, sin salir del panel */}
      {playing && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl my-6 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 bg-slate-900 text-white">
              <p className="text-sm font-extrabold truncate">▶ Probando: {playing.title}</p>
              <button onClick={() => { setPlaying(null); setPlayResult(null); }} className="px-3 py-1 rounded-lg bg-white/10 text-xs font-bold hover:bg-white/20">✕ Cerrar</button>
            </div>
            <div className="max-h-[80vh] overflow-y-auto p-2">
              {playResult ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-5xl font-black text-emerald-600">{playResult.percentage ?? 100}%</p>
                  <p className="text-sm font-bold text-slate-700">Simulacro completado (vista de prueba del admin).</p>
                  <button onClick={() => { setPlaying(null); setPlayResult(null); }} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Cerrar</button>
                </div>
              ) : (
                <InteractiveExamPlayer
                  exam={playing as any}
                  onFinishExam={(completed) => {
                    const total = completed.questions?.length || playing.questions.length;
                    let correct = 0;
                    for (const q of completed.questions || []) {
                      if (String(q.correctAnswer) === String((playing.questions.find((x: any) => x.id === q.id || x.prompt === q.prompt) || {}).correctAnswer ?? q.correctAnswer)) correct++;
                    }
                    setPlayResult({ percentage: Math.round((correct / Math.max(total, 1)) * 100), correct, total });
                  }}
                  onExit={() => { setPlaying(null); setPlayResult(null); }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const EyeSm = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>;
const EyeOffSm = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>;

const PreviewQuestions: React.FC<{ token: string; examKey: string }> = ({ token, examKey }) => {
  const [qs, setQs] = useState<any[] | null>(null);
  useEffect(() => {
    api.adminGetGlobalExam(token, examKey).then(r => setQs(r.exam?.questions || [])).catch(() => setQs([]));
  }, [token, examKey]);
  if (qs === null) return <p className="text-slate-400">Cargando…</p>;
  if (!qs.length) return <p className="text-slate-400 italic">Sin preguntas.</p>;
  return (
    <div className="space-y-1 max-h-48 overflow-y-auto">
      {qs.map((q: any, i: number) => (
        <div key={q.id || i} className="p-2 rounded-lg bg-white border border-slate-100">
          <p className="font-bold text-slate-700"><b>{i + 1}.</b> {q.prompt}</p>
          <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">✔ {q.correctAnswer}{q.legalBasis ? ` · ${q.legalBasis}` : ""}</p>
        </div>
      ))}
    </div>
  );
};

const BulkJsonImport: React.FC<{ token: string; onDone: (m: string) => void }> = ({ token, onDone }) => {
  const [bulk, setBulk] = useState("");
  const [show, setShow] = useState(false);
  return (
    <>
      <button onClick={() => setShow(!show)} className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100">Importar JSON</button>
      {show && (
        <div className="mt-3 space-y-2">
          <textarea className={`${inputCls} h-28 resize-y font-mono text-[11px]`} placeholder='[{"prompt":"…","options":["A","B","C","D"],"correctAnswer":"A","legalBasis":"NTS …","explanation":"…","difficulty":"Intermedio"}]' value={bulk} onChange={e => setBulk(e.target.value)} />
          <button onClick={async () => {
            try {
              const parsed = JSON.parse(bulk);
              const arr = Array.isArray(parsed) ? parsed : [parsed];
              const r = await api.adminAddSimulacroQuestions(token!, arr);
              onDone(`${r.inserted} preguntas importadas al banco.`);
              setBulk(""); setShow(false);
            } catch { onDone("JSON inválido."); }
          }} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold hover:bg-indigo-500">Importar lote</button>
        </div>
      )}
    </>
  );
};

// ================= BIBLIOTECA + H5P =================
export const AdminBiblioteca: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [items, setItems] = useState<any[]>([]);
  const [h5p, setH5p] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ title: "", category: "Guía", type: "PDF", url: "", description: "", thematicArea: "Salud Pública", audienceGroupId: "", status: "active" });

  const reload = async () => {
    const [l, h] = await Promise.all([api.adminListLibrary(token!), api.adminListH5P(token!)]);
    setItems(l.items || []); setH5p(h.items || []);
  };
  useEffect(() => {
    reload();
    api.adminListGroups(token!).then(r => setGroups(r.groups || [])).catch(() => {});
  }, [token]);

  const saveItem = async () => {
    if (!form.title.trim()) { flash("El título es obligatorio."); return; }
    if (form.type === "Google Drive" && !String(form.url).trim()) { flash("❌ Pega el link de Google Drive."); return; }
    try {
      await api.adminSaveLibraryItem(token!, { ...form, audienceGroupId: form.audienceGroupId ? String(form.audienceGroupId) : null });
      flash("✅ Recurso publicado en Biblioteca.");
      setForm({ ...form, title: "", url: "", description: "" });
      reload();
    } catch { flash("No se pudo guardar el recurso."); }
  };

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-4 py-3">{msg}</div>}
      <SectionCard title={`🖼️ Biblioteca (${items.length})`} subtitle="Normas, guías, PDFs y enlaces (Drive) visibles en Biblioteca/Base Legal">
        <div className="space-y-2 mb-3">
          <div className="grid sm:grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Título *" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            <input className={inputCls} placeholder="URL del archivo o link de Drive" value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} />
          </div>
          <textarea className={`${inputCls} h-16 resize-none`} placeholder="Descripción" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
          <div className="grid sm:grid-cols-4 gap-2">
            <select className={inputCls} value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
              <option>PDF</option><option>Video</option><option>Enlace</option><option>Google Drive</option>
            </select>
            <select className={inputCls} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option>Guía</option><option>NTS</option><option>Ley</option><option>Directiva</option></select>
            <select className={inputCls} value={form.audienceGroupId} onChange={e => setForm({ ...form, audienceGroupId: e.target.value })}>
              <option value="">👥 Todos los grupos</option>
              {groups.map(g => (<option key={g.id} value={g.id}>{(g.careerNames || g.careerName) ? `${g.careerNames || g.careerName} · ` : ""}{g.name}</option>))}
            </select>
            <select className={inputCls} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
              <option value="active">👁️ Visible</option>
              <option value="hidden">🙈 Oculto</option>
            </select>
          </div>
        </div>
        <button onClick={saveItem} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-500"><Plus className="w-4 h-4" /> Guardar recurso</button>
        <div className="mt-3 space-y-1.5 max-h-48 overflow-y-auto">
          {items.map((it: any) => (
            <div key={it.libraryKey} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-100 text-xs">
              <span className="truncate"><b className="text-[10px] uppercase text-emerald-700 mr-1">{it.type}</b>{it.title}
                {it.audienceGroupId && <b className="ml-1 text-[10px] text-blue-700">· {groups.find(g => String(g.id) === String(it.audienceGroupId))?.name || "Grupo"}</b>}
                {it.status === "hidden" && <b className="ml-1 text-[10px] text-slate-400">· oculto</b>}
              </span>
              <button onClick={() => api.adminDeleteLibraryItem(token!, it.libraryKey).then(reload)} className="shrink-0 p-1 rounded bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
            </div>
          ))}
        </div>
      </SectionCard>

      <H5pAdmin token={token!} items={h5p} groups={groups} onReload={reload} onMsg={(m) => flash(m)} />
    </div>
  );
};

const H5pAdmin: React.FC<{ token: string; items: any[]; groups: any[]; onReload: () => void; onMsg: (m: string) => void }> = ({ token, items, groups, onReload, onMsg }) => {
  const [f, setF] = useState<any>({ title: "", type: "quiz", estimatedMinutes: 5, contentUrl: "", audienceGroupId: "", status: "active" });

  const save = async () => {
    if (!f.title.trim()) { onMsg("El título del juego es obligatorio."); return; }
    try {
      await api.adminSaveH5P(token, { ...f, audienceGroupId: f.audienceGroupId ? String(f.audienceGroupId) : null });
      onMsg("Juego publicado.");
      setF({ title: "", type: "quiz", estimatedMinutes: 5, contentUrl: "", audienceGroupId: "", status: "active" });
      onReload();
    } catch { onMsg("No se pudo guardar el juego."); }
  };

  return (
    <SectionCard title={`🎮 Contenidos H5P / Juegos (${items.length})`} subtitle="Actividades interactivas de Aprende Jugando · registra el juego con su link para publicarlo">
      <div className="space-y-2 mb-3">
        <div className="grid sm:grid-cols-2 gap-2">
          <input className={inputCls} placeholder="Título del juego *" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
          <input className={inputCls} placeholder="URL del juego (YouTube, Vimeo, enlace externo)" value={f.contentUrl} onChange={e => setF({ ...f, contentUrl: e.target.value })} />
        </div>
        <input className={inputCls} placeholder="Descripción (opcional)" value={f.description || ""} onChange={e => setF({ ...f, description: e.target.value })} />
        <div className="grid sm:grid-cols-4 gap-2">
          <select className={inputCls} value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>
            <option value="quiz">Quiz</option><option value="arrastra_y_suelta">Arrastra y Suelta</option><option value="video_interactive">Video Interactivo</option>
          </select>
          <input className={inputCls} type="number" min={1} value={f.estimatedMinutes} onChange={e => setF({ ...f, estimatedMinutes: Number(e.target.value) })} placeholder="Minutos" />
          <select className={inputCls} value={f.audienceGroupId} onChange={e => setF({ ...f, audienceGroupId: e.target.value })}>
            <option value="">👥 Todos los grupos</option>
            {groups.map(g => (<option key={g.id} value={g.id}>{(g.careerNames || g.careerName) ? `${g.careerNames || g.careerName} · ` : ""}{g.name}</option>))}
          </select>
          <select className={inputCls} value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
            <option value="active">👁️ Visible</option>
            <option value="hidden">🙈 Oculto</option>
          </select>
        </div>
        <button onClick={save} className="px-3 py-2 rounded-xl bg-purple-600 text-white text-xs font-extrabold hover:bg-purple-500">Guardar juego</button>
      </div>
      <div className="space-y-1.5 max-h-48 overflow-y-auto">
        {items.map((h: any) => (
          <div key={h.contentKey} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-100 text-xs">
            <span className="truncate"><b className="text-[10px] uppercase text-purple-700 mr-1">{h.type}</b>{h.title}
              {h.audienceGroupId && <b className="ml-1 text-[10px] text-blue-700">· {groups.find(g => String(g.id) === String(h.audienceGroupId))?.name || "Grupo"}</b>}
              {h.status === "hidden" && <b className="ml-1 text-[10px] text-slate-400">· oculto</b>}
            </span>
            <button onClick={() => api.adminDeleteH5P(token!, h.contentKey).then(onReload)} className="shrink-0 p-1 rounded bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
          </div>
        ))}
        {items.length === 0 && <p className="text-xs text-slate-400 italic">Sin contenidos todavía.</p>}
      </div>
    </SectionCard>
  );
};

// ================= ACTIVIDADES — FLASHCARDS + CASOS CLÍNICOS (SEPARADOS) =================
export const AdminActividades: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [careers, setCareers] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [areas, setAreas] = useState<any[]>([]);

  const THEMATIC_AREAS = [
    "Salud Pública", "Gestión de Servicios de Salud",
    "Cuidado Integral de la Salud", "Ética e Interculturalidad", "Investigación",
  ];

  // ── Panel activo: null = vista principal con dos cuadros
  type Panel = null | "flashcards" | "clinical";
  const [panel, setPanel] = useState<Panel>(null);

  // ── FLASHCARDS state ──────────────────────────────────────────────────────
  const [fcTopics,     setFcTopics]     = useState<any[]>([]);
  const [fcDecks,      setFcDecks]      = useState<any[]>([]);
  const [fcCards,      setFcCards]      = useState<any[]>([]);
  const [fcCardsLoading, setFcCardsLoading] = useState(false);
  const [fcTopicForm,  setFcTopicForm]  = useState({ careerIds: [] as string[], groupIds: [] as string[], thematicArea: "", name: "", description: "", sortOrder: 0 });
  const [fcDeckForm,   setFcDeckForm]   = useState({ topicId: "", title: "", description: "", category: "" });
  const [fcSelTopic,   setFcSelTopic]   = useState<string | null>(null);
  const [fcSelDeck,    setFcSelDeck]    = useState<string | null>(null);
  const [fcEditTopic,  setFcEditTopic]  = useState<any | null>(null);
  const [fcEditDeck,   setFcEditDeck]   = useState<any | null>(null);
  const [fcShowForm,   setFcShowForm]   = useState(false);
  const [fcEditCard,   setFcEditCard]   = useState<any | null>(null);
  const [fcImgErr,     setFcImgErr]     = useState(false);
  const emptyCard = () => ({ question: "", correctAnswer: "", explanation: "", imageUrl: "", imageWidth: 800, imageHeight: 500, imageFit: "contain", imageAlt: "", difficulty: "Intermedio", cardOrder: 0, status: "active" });
  const [fcCardForm,   setFcCardForm]   = useState<any>(emptyCard());

  // ── CASOS CLÍNICOS state ──────────────────────────────────────────────────
  const [ccTopics,       setCcTopics]       = useState<any[]>([]);
  const [ccQuestions,    setCcQuestions]    = useState<Record<string, any[]>>({});
  const [ccSelTopic,     setCcSelTopic]     = useState<string | null>(null);
  const [ccTopicForm,    setCcTopicForm]    = useState({ careerIds: [] as string[], groupIds: [] as string[], thematicArea: "", name: "", description: "", sortOrder: 0 });
  const [ccGiftText,     setCcGiftText]     = useState("");
  const [ccGiftPreview,  setCcGiftPreview]  = useState<any[]>([]);
  const [ccEditTopic,    setCcEditTopic]    = useState<any | null>(null);

  // ── Carga ─────────────────────────────────────────────────────────────────
  const reload = async () => {
    try {
      const [t, d, ct, c, g] = await Promise.all([
        api.adminListFlashcardTopics(token!),
        api.adminListFlashcardDecks(token!),
        api.adminListClinicalTopics(token!).catch(() => ({ topics: [] })),
        api.getCareers(),
        api.adminListGroups(token!),
      ]);
      setFcTopics(t.topics || []);
      setFcDecks(d.decks || []);
      setCcTopics(ct.topics || []);
      setCareers(Array.isArray(c) ? c : (c.careers || []));
      setGroups(g.groups || []);
    } catch { flash("Error al cargar datos."); }
    api.adminListAreas(token!).then((r: any) => setAreas(r.areas || [])).catch(() => {});
  };
  useEffect(() => { reload(); }, [token]);

  const CareerChoices = ({ selectedIds, onChange, color }: { selectedIds: string[]; onChange: (ids: string[]) => void; color: "amber" | "rose" }) => (
    <div className={`rounded-xl border p-3 ${color === "amber" ? "border-amber-200 bg-amber-50/40" : "border-rose-200 bg-rose-50/40"}`}>
      <p className={`text-[10px] font-extrabold uppercase tracking-wider mb-2 ${color === "amber" ? "text-amber-800" : "text-rose-800"}`}>
        Carreras que pueden ver este tema <span className="font-normal text-slate-400">(deja vacío = todas)</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {careers.map((career: any) => {
          const id = String(career.id);
          return <label key={id} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer hover:border-emerald-400">
            <input type="checkbox" checked={selectedIds.includes(id)} onChange={() => onChange(selectedIds.includes(id) ? selectedIds.filter(item => item !== id) : [...selectedIds, id])} />
            {career.name}
          </label>;
        })}
      </div>
    </div>
  );

  const GroupChoices = ({ selectedIds, onChange, color }: { selectedIds: string[]; onChange: (ids: string[]) => void; color: "amber" | "rose" }) => (
    <div className={`rounded-xl border p-3 ${color === "amber" ? "border-emerald-200 bg-emerald-50/50" : "border-emerald-200 bg-emerald-50/50"}`}>
      <p className="text-[10px] font-extrabold uppercase tracking-wider mb-2 text-emerald-800">
        ¿Para qué grupos estará disponible este tema? <span className="font-normal text-slate-400">(deja vacío = todos)</span>
      </p>
      {groups.length === 0 ? (
        <p className="text-xs text-slate-500">No hay grupos activos para seleccionar. Crea o activa un grupo en la sección Grupos.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {groups.filter((group: any) => !group.status || group.status === "active").map((group: any) => {
            const id = String(group.id);
            const cLabel = group.careerNames || group.careerName || group.career_name;
            const label = cLabel ? `${cLabel} · ${group.name}` : group.name;
            return <label key={id} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer hover:border-emerald-400">
              <input type="checkbox" checked={selectedIds.includes(id)} onChange={() => onChange(selectedIds.includes(id) ? selectedIds.filter(item => item !== id) : [...selectedIds, id])} />
              {label}
            </label>;
          })}
        </div>
      )}
    </div>
  );

  const loadFcCards = async (deckId: string) => {
    setFcCardsLoading(true);
    try { const r = await api.adminListFlashcards(token!, deckId); setFcCards(r.cards || []); }
    catch { setFcCards([]); }
    setFcCardsLoading(false);
  };

  const loadCcQuestions = async (topicId: string) => {
    setCcSelTopic(topicId);
    if (ccQuestions[topicId]) return;
    try {
      const r = await api.adminListClinicalQuestions(token!, topicId);
      setCcQuestions(prev => ({ ...prev, [topicId]: r.questions || [] }));
    } catch { }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // VISTA PRINCIPAL — Dos cuadros grandes
  // ─────────────────────────────────────────────────────────────────────────
  if (panel === null) {
    return (
      <div className="space-y-4">
        {msg && <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{msg}</div>}

        <div className="grid sm:grid-cols-2 gap-6">

          {/* ─── CUADRO 1: FLASHCARDS ─── */}
          <div className="rounded-3xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50 overflow-hidden shadow-sm hover:shadow-lg transition-shadow">
            <div className="bg-gradient-to-r from-amber-500 to-yellow-400 px-6 py-5 text-white">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center text-2xl">🧠</div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-amber-100">Módulo</p>
                  <h2 className="text-xl font-black">Flashcards</h2>
                </div>
              </div>
              <p className="text-amber-100 text-xs mt-3 leading-relaxed">
                Crea tarjetas de estudio con imagen, pregunta y respuesta. El alumno escribe su respuesta y recibe feedback inmediato.
              </p>
            </div>
            <div className="px-6 py-5 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-2xl bg-white border border-amber-200 py-3">
                  <p className="text-2xl font-black text-amber-700">{fcTopics.length}</p>
                  <p className="text-[10px] font-bold text-amber-500 uppercase">Temas</p>
                </div>
                <div className="rounded-2xl bg-white border border-amber-200 py-3">
                  <p className="text-2xl font-black text-amber-700">{fcDecks.length}</p>
                  <p className="text-[10px] font-bold text-amber-500 uppercase">Mazos</p>
                </div>
              </div>
              <button
                onClick={() => setPanel("flashcards")}
                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm flex items-center justify-center gap-2 transition-colors shadow-md shadow-amber-500/25"
              >
                <Plus className="w-5 h-5" /> Gestionar Flashcards
              </button>
            </div>
          </div>

          {/* ─── CUADRO 2: CASOS CLÍNICOS ─── */}
          <div className="rounded-3xl border-2 border-rose-200 bg-gradient-to-br from-rose-50 to-pink-50 overflow-hidden shadow-sm hover:shadow-lg transition-shadow">
            <div className="bg-gradient-to-r from-rose-600 to-pink-500 px-6 py-5 text-white">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center text-2xl">🩺</div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-rose-100">Módulo</p>
                  <h2 className="text-xl font-black">Casos Clínicos</h2>
                </div>
              </div>
              <p className="text-rose-100 text-xs mt-3 leading-relaxed">
                Crea escenarios clínicos con preguntas de opción múltiple. Los alumnos practican razonamiento clínico con casos reales.
              </p>
            </div>
            <div className="px-6 py-5 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-2xl bg-white border border-rose-200 py-3">
                  <p className="text-2xl font-black text-rose-700">{ccTopics.length}</p>
                  <p className="text-[10px] font-bold text-rose-500 uppercase">Temas</p>
                </div>
                <div className="rounded-2xl bg-white border border-rose-200 py-3">
                  <p className="text-2xl font-black text-rose-700">
                    {Object.values(ccQuestions).reduce((s, arr) => s + arr.length, 0) || "—"}
                  </p>
                  <p className="text-[10px] font-bold text-rose-500 uppercase">Preguntas</p>
                </div>
              </div>
              <button
                onClick={() => setPanel("clinical")}
                className="w-full py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm flex items-center justify-center gap-2 transition-colors shadow-md shadow-rose-600/25"
              >
                <Plus className="w-5 h-5" /> Gestionar Casos Clínicos
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PANEL FLASHCARDS
  // ─────────────────────────────────────────────────────────────────────────
  if (panel === "flashcards") {
    const selDeckInfo = fcDecks.find((d: any) => d.id === fcSelDeck);

    const saveFcTopic = async () => {
      if (!fcTopicForm.thematicArea || !fcTopicForm.name.trim()) { flash("Completa área y nombre."); return; }
      const careerIds = fcTopicForm.careerIds.length ? fcTopicForm.careerIds : [null];
      await Promise.all(careerIds.map(careerId => api.adminCreateFlashcardTopic(token!, { ...fcTopicForm, careerId })));
      flash(`✅ Tema creado para ${careerIds[0] === null ? "todas las carreras" : `${careerIds.length} carrera(s)`}.`);
      setFcTopicForm({ careerIds: [], groupIds: [], thematicArea: "", name: "", description: "", sortOrder: 0 }); reload();
    };
    const updFcTopic = async () => {
      if (!fcEditTopic) return;
      await api.adminUpdateFlashcardTopic(token!, fcEditTopic.id, {
        ...fcEditTopic,
        careerId: fcEditTopic.careerId || null,
        audienceGroupIds: fcEditTopic.audienceGroupIds || [],
      });
      flash("✅ Tema actualizado."); setFcEditTopic(null); reload();
    };
    const delFcTopic = async (id: string, name: string) => {
      if (!confirm(`¿Eliminar el tema "${name}"?`)) return;
      await api.adminDeleteFlashcardTopic(token!, id); flash("Tema eliminado."); reload();
    };
    const saveFcDeck = async () => {
      if (!fcSelTopic || !fcDeckForm.title.trim()) { flash("Selecciona un tema y escribe el título."); return; }
      await api.adminCreateFlashcardDeck(token!, { ...fcDeckForm, topicId: fcSelTopic });
      flash("✅ Mazo creado."); setFcDeckForm({ topicId: "", title: "", description: "", category: "" }); reload();
    };
    const delFcDeck = async (id: string, title: string) => {
      if (!confirm(`¿Eliminar el mazo "${title}"?`)) return;
      await api.adminDeleteFlashcardDeck(token!, id); flash("Mazo eliminado."); reload();
      if (fcSelDeck === id) { setFcSelDeck(null); setFcCards([]); }
    };
    const saveFcCard = async () => {
      if (!fcSelDeck) return;
      if (!fcCardForm.question.trim() || !fcCardForm.correctAnswer.trim()) { flash("Pregunta y respuesta son obligatorias."); return; }
      if (fcEditCard) { await api.adminUpdateFlashcard(token!, fcEditCard.id, fcCardForm); flash("✅ Flashcard actualizada."); }
      else { await api.adminCreateFlashcard(token!, fcSelDeck, fcCardForm); flash("✅ Flashcard creada."); }
      setFcCardForm(emptyCard()); setFcEditCard(null); setFcShowForm(false); loadFcCards(fcSelDeck);
    };
    const delFcCard = async (id: string) => {
      if (!confirm("¿Eliminar esta flashcard?")) return;
      await api.adminDeleteFlashcard(token!, id); flash("Eliminada.");
      if (fcSelDeck) loadFcCards(fcSelDeck);
    };
    const startEditCard = (c: any) => {
      setFcCardForm({ question: c.question || "", correctAnswer: c.correctAnswer || c.correct_answer || "", explanation: c.explanation || "", imageUrl: c.imageUrl || c.image_url || "", imageWidth: c.imageWidth || c.image_width || 800, imageHeight: c.imageHeight || c.image_height || 500, imageFit: c.imageFit || c.image_fit || "contain", imageAlt: c.imageAlt || c.image_alt || "", difficulty: c.difficulty || "Intermedio", cardOrder: c.cardOrder || c.card_order || 0, status: c.status || "active" });
      setFcEditCard(c); setFcShowForm(true); setFcImgErr(false);
    };

    return (
      <div className="space-y-5">
        {msg && <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{msg}</div>}

        {/* Header */}
        <div className="flex items-center gap-3">
          <button onClick={() => setPanel(null)} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors" title="Volver">
            <ChevronRight className="w-4 h-4 rotate-180" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🧠</span>
            <div>
              <h2 className="text-lg font-black text-slate-900">Flashcards</h2>
              <p className="text-xs text-slate-500">{fcTopics.length} temas · {fcDecks.length} mazos</p>
            </div>
          </div>
        </div>

        {/* 1. Temas */}
        <SectionCard title="📚 Temas" subtitle="Carrera → Área → Tema">
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2 mb-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Nuevo tema</p>
            <CareerChoices selectedIds={fcTopicForm.careerIds} onChange={careerIds => setFcTopicForm({ ...fcTopicForm, careerIds })} color="amber" />
            <GroupChoices selectedIds={fcTopicForm.groupIds} onChange={groupIds => setFcTopicForm({ ...fcTopicForm, groupIds })} color="amber" />
            <div className="grid sm:grid-cols-2 gap-2">
              <select className={inputCls} value={fcTopicForm.thematicArea} onChange={e => setFcTopicForm({ ...fcTopicForm, thematicArea: e.target.value })}>
                <option value="">Área *</option>
                {THEMATIC_AREAS.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <input className={inputCls} placeholder="Nombre del tema *" value={fcTopicForm.name} onChange={e => setFcTopicForm({ ...fcTopicForm, name: e.target.value })} />
            </div>
            <input className={inputCls} placeholder="Descripción (opcional)" value={fcTopicForm.description} onChange={e => setFcTopicForm({ ...fcTopicForm, description: e.target.value })} />
            <button onClick={saveFcTopic} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors">+ Crear tema</button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {fcTopics.length === 0 ? <p className="text-xs text-slate-400 text-center py-4">Sin temas.</p> : fcTopics.map((t: any) => (
              <div key={t.id} className={`rounded-xl border p-2.5 flex items-center gap-2 cursor-pointer transition-all ${fcSelTopic === t.id ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white hover:border-amber-300"}`}>
                {fcEditTopic?.id === t.id ? (
                  <div className="flex-1 space-y-2" onClick={e => e.stopPropagation()}>
                    <div className="grid sm:grid-cols-2 gap-2">
                      <select className={inputCls} value={fcEditTopic.careerId || ""} onChange={e => setFcEditTopic({ ...fcEditTopic, careerId: e.target.value })}>
                        <option value="">Todas las carreras</option>{careers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <select className={inputCls} value={fcEditTopic.thematicArea || ""} onChange={e => setFcEditTopic({ ...fcEditTopic, thematicArea: e.target.value })}>
                        {THEMATIC_AREAS.map(a => <option key={a} value={a}>{a}</option>)}
                      </select>
                      <input className={inputCls} placeholder="Nombre" value={fcEditTopic.name || ""} onChange={e => setFcEditTopic({ ...fcEditTopic, name: e.target.value })} />
                      <select className={inputCls} value={fcEditTopic.status || "active"} onChange={e => setFcEditTopic({ ...fcEditTopic, status: e.target.value })}><option value="active">Activo</option><option value="hidden">Oculto</option></select>
                    </div>
                    <input className={inputCls} placeholder="Descripción" value={fcEditTopic.description || ""} onChange={e => setFcEditTopic({ ...fcEditTopic, description: e.target.value })} />
                    <GroupChoices selectedIds={fcEditTopic.audienceGroupIds || []} onChange={audienceGroupIds => setFcEditTopic({ ...fcEditTopic, audienceGroupIds })} color="amber" />
                    <div className="flex gap-2"><button onClick={updFcTopic} className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">Guardar cambios</button><button onClick={() => setFcEditTopic(null)} className="px-3 py-2 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold">Cancelar</button></div>
                  </div>
                ) : (
                  <>
                    <div className="flex-1 min-w-0" onClick={() => setFcSelTopic(fcSelTopic === t.id ? null : t.id)}>
                      <p className="text-xs font-bold text-slate-800 truncate">{t.name}</p>
                      <p className="text-[10px] text-slate-400">{t.careerName || ""} · {t.thematicArea}</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => setFcEditTopic({ ...t })} className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500"><Pencil className="w-3 h-3" /></button>
                      <button onClick={() => delFcTopic(t.id, t.name)} className="p-1 rounded-lg bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
                      <button onClick={() => { setFcSelTopic(t.id); setFcSelDeck(null); setFcCards([]); }} className="p-1 rounded-lg bg-amber-50 text-amber-600 font-bold text-[10px]">Mazos →</button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </SectionCard>

        {/* 2. Mazos */}
        {fcSelTopic && (
          <SectionCard title="🃏 Mazos" subtitle={`Tema: ${fcTopics.find(t => t.id === fcSelTopic)?.name || ""}`}>
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2 mb-3">
              <input className={inputCls} placeholder="Título del mazo *" value={fcDeckForm.title} onChange={e => setFcDeckForm({ ...fcDeckForm, title: e.target.value })} />
              <input className={inputCls} placeholder="Descripción (opcional)" value={fcDeckForm.description} onChange={e => setFcDeckForm({ ...fcDeckForm, description: e.target.value })} />
              <button onClick={saveFcDeck} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">+ Crear mazo</button>
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {fcDecks.filter((d: any) => d.topicId === fcSelTopic || d.topic_id === fcSelTopic).length === 0
                ? <p className="text-xs text-slate-400 text-center py-3">Sin mazos.</p>
                : fcDecks.filter((d: any) => d.topicId === fcSelTopic || d.topic_id === fcSelTopic).map((d: any) => (
                  <div key={d.id} className={`rounded-xl border p-2.5 flex items-center gap-2 cursor-pointer transition-all ${fcSelDeck === d.id ? "border-amber-400 bg-amber-50" : "border-slate-200 bg-white hover:border-amber-300"}`}
                    onClick={() => { setFcSelDeck(d.id); loadFcCards(d.id); setFcShowForm(false); }}>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{d.title}</p>
                      <p className="text-[10px] text-slate-400">{d.totalCards || d.total_cards || 0} flashcards</p>
                    </div>
                    <div className="flex gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      <button onClick={() => delFcDeck(d.id, d.title)} className="p-1 rounded-lg bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
            </div>
          </SectionCard>
        )}

        {/* 3. Flashcards del mazo */}
        {fcSelDeck && (
          <SectionCard title={`🧠 Flashcards — ${selDeckInfo?.title || ""}`} subtitle={`${fcCards.length} tarjetas`}>
            {!fcShowForm && (
              <button onClick={() => { setFcCardForm(emptyCard()); setFcEditCard(null); setFcShowForm(true); setFcImgErr(false); }}
                className="mb-3 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Agregar flashcard
              </button>
            )}

            {fcShowForm && (
              <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/40 p-4 space-y-3 mb-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-amber-900">{fcEditCard ? "✏️ Editar flashcard" : "➕ Nueva flashcard"}</p>
                  <button onClick={() => { setFcShowForm(false); setFcEditCard(null); setFcCardForm(emptyCard()); }} className="text-slate-400 hover:text-slate-600 font-black">✕</button>
                </div>
                {/* Imagen */}
                <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">🖼️ Imagen (opcional)</p>
                  <input className={inputCls} placeholder="URL de imagen (https://...)" value={fcCardForm.imageUrl} onChange={e => { setFcCardForm({ ...fcCardForm, imageUrl: e.target.value }); setFcImgErr(false); }} />
                  {fcCardForm.imageUrl && !fcImgErr && (
                    <img src={fcCardForm.imageUrl} alt="preview" style={{ maxWidth: "100%", maxHeight: 160, objectFit: "contain" }} onError={() => setFcImgErr(true)} className="rounded-lg border border-slate-200" />
                  )}
                  {fcImgErr && <p className="text-xs text-rose-500 font-semibold">⚠️ No se pudo cargar la imagen.</p>}
                  <div className="grid grid-cols-3 gap-2">
                    <div><label className="text-[10px] font-bold text-slate-500 block mb-1">Ancho px</label><input type="number" className={inputCls} value={fcCardForm.imageWidth} onChange={e => setFcCardForm({ ...fcCardForm, imageWidth: Number(e.target.value) })} /></div>
                    <div><label className="text-[10px] font-bold text-slate-500 block mb-1">Alto px</label><input type="number" className={inputCls} value={fcCardForm.imageHeight} onChange={e => setFcCardForm({ ...fcCardForm, imageHeight: Number(e.target.value) })} /></div>
                    <div><label className="text-[10px] font-bold text-slate-500 block mb-1">Ajuste</label>
                      <select className={inputCls} value={fcCardForm.imageFit} onChange={e => setFcCardForm({ ...fcCardForm, imageFit: e.target.value })}>
                        <option value="contain">Contener</option>
                        <option value="cover">Cubrir</option>
                      </select>
                    </div>
                  </div>
                </div>
                {/* Pregunta y respuesta */}
                <div className="space-y-2">
                  <textarea className={`${inputCls} min-h-[70px] resize-y`} placeholder="Pregunta *" value={fcCardForm.question} onChange={e => setFcCardForm({ ...fcCardForm, question: e.target.value })} />
                  <input className={inputCls} placeholder="Respuesta correcta *  (separa con | para aceptar variantes: ej. Obligatoria | D. Obligatoria)" value={fcCardForm.correctAnswer} onChange={e => setFcCardForm({ ...fcCardForm, correctAnswer: e.target.value })} />
                  <textarea className={`${inputCls} min-h-[55px] resize-y`} placeholder="Retroalimentación / Explicación" value={fcCardForm.explanation} onChange={e => setFcCardForm({ ...fcCardForm, explanation: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-[10px] font-bold text-slate-500 block mb-1">Dificultad</label>
                    <select className={inputCls} value={fcCardForm.difficulty} onChange={e => setFcCardForm({ ...fcCardForm, difficulty: e.target.value })}>
                      <option value="Basico">Básico</option><option value="Intermedio">Intermedio</option><option value="Avanzado">Avanzado</option>
                    </select>
                  </div>
                  <div><label className="text-[10px] font-bold text-slate-500 block mb-1">Orden</label><input type="number" className={inputCls} value={fcCardForm.cardOrder} onChange={e => setFcCardForm({ ...fcCardForm, cardOrder: Number(e.target.value) })} /></div>
                </div>
                <div className="flex gap-2">
                  <button onClick={saveFcCard} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors">{fcEditCard ? "💾 Guardar cambios" : "✅ Crear flashcard"}</button>
                  <button onClick={() => { setFcShowForm(false); setFcEditCard(null); setFcCardForm(emptyCard()); }} className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors">Cancelar</button>
                </div>
              </div>
            )}

            {fcCardsLoading ? (
              <div className="text-center py-6 text-xs text-slate-400">Cargando…</div>
            ) : fcCards.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400"><p className="text-xl mb-1">🧠</p><p>Sin flashcards. Pulsa "Agregar flashcard".</p></div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {fcCards.map((c: any, i: number) => (
                  <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-3 flex items-start gap-2">
                    <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-700 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-800 leading-snug">{c.question}</p>
                      <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">✓ {c.correctAnswer || c.correct_answer}</p>
                      {c.explanation && <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{c.explanation}</p>}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      {(c.imageUrl || c.image_url) && <span className="p-1 rounded bg-blue-50 text-blue-400" title="Tiene imagen"><Image className="w-3 h-3" /></span>}
                      <button onClick={() => startEditCard(c)} className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-500"><Pencil className="w-3 h-3" /></button>
                      <button onClick={() => delFcCard(c.id)} className="p-1 rounded bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        )}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // PANEL CASOS CLÍNICOS
  // ─────────────────────────────────────────────────────────────────────────
  if (panel === "clinical") {
    const saveCcTopic = async () => {
      if (!ccTopicForm.thematicArea || !ccTopicForm.name.trim()) { flash("Completa área y nombre."); return; }
      const careerIds = ccTopicForm.careerIds.length ? ccTopicForm.careerIds : [null];
      await Promise.all(careerIds.map(careerId => api.adminCreateClinicalTopic(token!, { ...ccTopicForm, careerId })));
      flash(`✅ Tema creado para ${careerIds[0] === null ? "todas las carreras" : `${careerIds.length} carrera(s)`}.`);
      setCcTopicForm({ careerIds: [], groupIds: [], thematicArea: "", name: "", description: "", sortOrder: 0 }); reload();
    };
    const delCcTopic = async (id: string, name: string) => {
      if (!confirm(`¿Eliminar el tema "${name}"?`)) return;
      await api.adminDeleteClinicalTopic(token!, id); flash("Tema eliminado."); reload();
    };
    const updCcTopic = async () => {
      if (!ccEditTopic) return;
      await api.adminUpdateClinicalTopic(token!, ccEditTopic.id, {
        ...ccEditTopic,
        careerId: ccEditTopic.careerId || null,
        audienceGroupIds: ccEditTopic.audienceGroupIds || [],
      });
      flash("✅ Tema actualizado."); setCcEditTopic(null); reload();
    };

    const parsed = parseGift(ccGiftText);

    return (
      <div className="space-y-5">
        {msg && <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{msg}</div>}

        {/* Header */}
        <div className="flex items-center gap-3">
          <button onClick={() => setPanel(null)} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors">
            <ChevronRight className="w-4 h-4 rotate-180" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-2xl">🩺</span>
            <div>
              <h2 className="text-lg font-black text-slate-900">Casos Clínicos</h2>
              <p className="text-xs text-slate-500">{ccTopics.length} temas creados</p>
            </div>
          </div>
        </div>

        {/* Temas de casos clínicos */}
        <SectionCard title="📋 Temas de Casos Clínicos" subtitle="Carrera → Área → Tema">
          <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2 mb-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Nuevo tema</p>
            <CareerChoices selectedIds={ccTopicForm.careerIds} onChange={careerIds => setCcTopicForm({ ...ccTopicForm, careerIds })} color="rose" />
            <GroupChoices selectedIds={ccTopicForm.groupIds} onChange={groupIds => setCcTopicForm({ ...ccTopicForm, groupIds })} color="rose" />
            <div className="grid sm:grid-cols-2 gap-2">
              <select className={inputCls} value={ccTopicForm.thematicArea} onChange={e => setCcTopicForm({ ...ccTopicForm, thematicArea: e.target.value })}>
                <option value="">Área *</option>
                {THEMATIC_AREAS.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <input className={inputCls} placeholder="Nombre del tema *" value={ccTopicForm.name} onChange={e => setCcTopicForm({ ...ccTopicForm, name: e.target.value })} />
            </div>
            <input className={inputCls} placeholder="Descripción (opcional)" value={ccTopicForm.description} onChange={e => setCcTopicForm({ ...ccTopicForm, description: e.target.value })} />
            <button onClick={saveCcTopic} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors">+ Crear tema</button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {ccTopics.length === 0 ? <p className="text-xs text-slate-400 text-center py-4">Sin temas.</p>
              : ccTopics.map((t: any) => (
                <div key={t.id} className={`rounded-xl border p-2.5 flex items-center gap-2 cursor-pointer transition-all ${ccSelTopic === t.id ? "border-rose-400 bg-rose-50" : "border-slate-200 bg-white hover:border-rose-300"}`}>
                  {ccEditTopic?.id === t.id ? (
                    <div className="flex-1 space-y-2" onClick={e => e.stopPropagation()}>
                      <div className="grid sm:grid-cols-2 gap-2">
                        <select className={inputCls} value={ccEditTopic.careerId || ""} onChange={e => setCcEditTopic({ ...ccEditTopic, careerId: e.target.value })}>
                          <option value="">Todas las carreras</option>{careers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        <select className={inputCls} value={ccEditTopic.thematicArea || ""} onChange={e => setCcEditTopic({ ...ccEditTopic, thematicArea: e.target.value })}>
                          {THEMATIC_AREAS.map(a => <option key={a} value={a}>{a}</option>)}
                        </select>
                        <input className={inputCls} placeholder="Nombre" value={ccEditTopic.name || ""} onChange={e => setCcEditTopic({ ...ccEditTopic, name: e.target.value })} />
                        <select className={inputCls} value={ccEditTopic.status || "active"} onChange={e => setCcEditTopic({ ...ccEditTopic, status: e.target.value })}><option value="active">Activo</option><option value="hidden">Oculto</option></select>
                      </div>
                      <input className={inputCls} placeholder="Descripción" value={ccEditTopic.description || ""} onChange={e => setCcEditTopic({ ...ccEditTopic, description: e.target.value })} />
                      <GroupChoices selectedIds={ccEditTopic.audienceGroupIds || []} onChange={audienceGroupIds => setCcEditTopic({ ...ccEditTopic, audienceGroupIds })} color="rose" />
                      <div className="flex gap-2"><button onClick={updCcTopic} className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">Guardar cambios</button><button onClick={() => setCcEditTopic(null)} className="px-3 py-2 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold">Cancelar</button></div>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 min-w-0" onClick={() => loadCcQuestions(t.id)}>
                        <p className="text-xs font-bold text-slate-800 truncate">{t.name}</p>
                        <p className="text-[10px] text-slate-400">{t.careerName || ""} · {t.thematicArea} · {(ccQuestions[t.id] || []).length} preguntas</p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button onClick={() => setCcEditTopic({ ...t })} className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-500"><Pencil className="w-3 h-3" /></button>
                        <button onClick={() => delCcTopic(t.id, t.name)} className="p-1 rounded bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
                        <button onClick={() => loadCcQuestions(t.id)} className="p-1 rounded bg-blue-50 text-blue-500 text-[10px] font-bold">Ver →</button>
                      </div>
                    </>
                  )}
                </div>
              ))}
          </div>
        </SectionCard>

        {/* Preguntas del tema seleccionado */}
        {ccSelTopic && (
          <SectionCard title={`📋 Preguntas — ${ccTopics.find(t => t.id === ccSelTopic)?.name || ""}`} subtitle="Gestión de preguntas del caso clínico">
            <div className="space-y-1.5 max-h-48 overflow-y-auto mb-3">
              {(ccQuestions[ccSelTopic] || []).length === 0
                ? <p className="text-xs text-slate-400 text-center py-3">Sin preguntas. Importa vía GIFT abajo.</p>
                : (ccQuestions[ccSelTopic] || []).map((q: any) => (
                  <div key={q.id} className="flex items-start justify-between gap-2 p-2 rounded-lg border border-slate-100 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-700 line-clamp-2">{q.questionText || q.prompt}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">✓ {q.correctAnswer}</p>
                    </div>
                    <button onClick={async () => {
                      if (!confirm("¿Eliminar esta pregunta?")) return;
                      await api.adminDeleteClinicalQuestion(token!, q.id);
                      setCcQuestions(prev => ({ ...prev, [ccSelTopic]: (prev[ccSelTopic] || []).filter((x: any) => x.id !== q.id) }));
                      flash("Pregunta eliminada.");
                    }} className="shrink-0 p-1 rounded bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
                  </div>
                ))}
            </div>

            {/* GIFT Import */}
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <p className="text-[11px] font-bold text-slate-700">📤 Importar preguntas (formato GIFT)</p>
              <textarea
                className={`${inputCls} min-h-[120px] font-mono text-xs resize-y`}
                placeholder={"::P1:: La pregunta... {\n~A. Incorrecta\n~B. Incorrecta\n=C. Correcta\n~D. Incorrecta\n}"}
                value={ccGiftText}
                onChange={e => { setCcGiftText(e.target.value); setCcGiftPreview([]); }}
              />
              {ccGiftText.trim() && (
                <div className="text-xs space-y-1">
                  <p className={parsed.errors.length === 0 ? "text-emerald-700 font-bold" : "text-rose-600 font-bold"}>
                    {parsed.questions.length} preguntas · {parsed.errors.length} errores
                  </p>
                  {parsed.errors.slice(0, 5).map((e: any, i: number) => <p key={i} className="text-rose-500">❌ {typeof e === "string" ? e : e.reason || JSON.stringify(e)}</p>)}
                </div>
              )}
              <button
                disabled={!ccGiftText.trim() || parsed.errors.length > 0}
                onClick={async () => {
                  if (!ccSelTopic) return;
                  try {
                    const items = parsed.questions.map((q: any) => ({
                      questionText: q.prompt, options: q.options, correctAnswer: q.correctAnswer,
                      explanation: q.explanation || "", legalBasis: q.legalBasis || "",
                      thematicArea: ccTopics.find(t => t.id === ccSelTopic)?.thematicArea || "", difficulty: "Intermedio",
                    }));
                    await api.adminImportClinicalQuestions(token!, ccSelTopic, items);
                    flash(`✅ ${items.length} preguntas importadas.`); setCcGiftText("");
                    await loadCcQuestions(ccSelTopic);
                  } catch { flash("Error al importar."); }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Importar {parsed.questions.length} preguntas
              </button>
            </div>
          </SectionCard>
        )}
      </div>
    );
  }

  return null;
};

// ================= CMS DASHBOARD =================
export const AdminCms: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [banner, setBanner] = useState<any>({ title: "", subtitle: "", ctaLabel: "", ctaTarget: "classes" });
  const [msgs, setMsgs] = useState<any>({ welcomePhrase: "", motivationalPhrase: "", specialMessage: "" });
  const [next, setNext] = useState<any>({ title: "", scheduleText: "", description: "", targetTab: "banqueo" });

  useEffect(() => { api.adminGetCms(token!).then(r => { setBanner(r.banner); setMsgs(r.messages); setNext(r.nextActivity); }).catch(() => {}); }, [token]);

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-4 py-3">{msg}</div>}
      <SectionCard title="🪄 Banner principal">
        <div className="space-y-2">
          <input className={inputCls} placeholder="Título" value={banner.title} onChange={e => setBanner({ ...banner, title: e.target.value })} />
          <input className={inputCls} placeholder="Subtítulo" value={banner.subtitle} onChange={e => setBanner({ ...banner, subtitle: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Texto del botón" value={banner.ctaLabel} onChange={e => setBanner({ ...banner, ctaLabel: e.target.value })} />
            <input className={inputCls} placeholder="Destino (tab)" value={banner.ctaTarget} onChange={e => setBanner({ ...banner, ctaTarget: e.target.value })} />
          </div>
          <button onClick={async () => { await api.adminSaveCmsBanner(token!, banner); flash("Banner actualizado."); }} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Guardar banner</button>
        </div>
      </SectionCard>
      <SectionCard title="💬 Mensajes del panel">
        <div className="space-y-2">
          <input className={inputCls} placeholder="Bienvenida" value={msgs.welcomePhrase || ""} onChange={e => setMsgs({ ...msgs, welcomePhrase: e.target.value })} />
          <input className={inputCls} placeholder="Frase motivacional" value={msgs.motivationalPhrase || ""} onChange={e => setMsgs({ ...msgs, motivationalPhrase: e.target.value })} />
          <input className={inputCls} placeholder="Mensaje especial" value={msgs.specialMessage || ""} onChange={e => setMsgs({ ...msgs, specialMessage: e.target.value })} />
          <button onClick={async () => { await api.adminSaveCmsMessages(token!, msgs); flash("Mensajes actualizados."); }} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Guardar mensajes</button>
        </div>
      </SectionCard>
      <SectionCard title="📅 Próxima actividad">
        <div className="space-y-2">
          <input className={inputCls} placeholder="Título" value={next.title || ""} onChange={e => setNext({ ...next, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Horario (Hoy — 8pm)" value={next.scheduleText || ""} onChange={e => setNext({ ...next, scheduleText: e.target.value })} />
            <input className={inputCls} placeholder="Destino (tab)" value={next.targetTab || ""} onChange={e => setNext({ ...next, targetTab: e.target.value })} />
          </div>
          <input className={inputCls} placeholder="Descripción" value={next.description || ""} onChange={e => setNext({ ...next, description: e.target.value })} />
          <button onClick={async () => { await api.adminSaveCmsNext(token!, next); flash("Próxima actividad actualizada."); }} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Guardar actividad</button>
        </div>
      </SectionCard>
    </div>
  );
};

// ================= IMÁGENES DEL ACCESO =================
const LOGIN_IMAGE_SLOTS = [
  { key: "hero", label: "Portada principal", detail: "Panel izquierdo de bienvenida", dimensions: "1600 × 2000 px", kind: "hero" },
  { key: "enfermeria", label: "Enfermería", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "odontologia", label: "Odontología", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "obstetricia", label: "Obstetricia", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "farmacia-bioquimica", label: "Farmacia y Bioquímica", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "biologia", label: "Biología", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "nutricion", label: "Nutrición", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "tecnologia-medica", label: "Tecnología Médica", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "medicina", label: "Medicina", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "trabajo-social", label: "Trabajo Social", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
  { key: "psicologia", label: "Psicología", detail: "Tarjeta y acceso", dimensions: "1600 × 1200 px", kind: "career" },
] as const;

const fallbackLoginImage = (key: string, kind: string) => kind === "hero"
  ? "/encaps-hero-careers-v1.png"
  : "/encaps-career-cards-v1.png";

export const AdminLoginImages: React.FC<{ token: string }> = ({ token }) => {
  const [assets, setAssets] = useState<Record<string, { updatedAt: string }>>({});
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    try {
      const response = await api.adminListLoginImages(token);
      setReady(response.ready);
      setAssets(Object.fromEntries((response.assets || []).map((asset) => [asset.key, { updatedAt: asset.updatedAt }])));
    } catch {
      setNotice("No se pudo cargar el gestor de imágenes.");
    }
  };

  useEffect(() => { load(); }, [token]);

  const getUrl = (slot: typeof LOGIN_IMAGE_SLOTS[number]) => {
    const asset = assets[slot.key];
    return asset ? `/api/public/login-images/${slot.key}?v=${encodeURIComponent(asset.updatedAt)}` : fallbackLoginImage(slot.key, slot.kind);
  };

  const upload = async (slot: typeof LOGIN_IMAGE_SLOTS[number], file: File | null) => {
    if (!file) return;
    setNotice("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setNotice("Formato no permitido. Usa JPG, PNG o WebP.");
      return;
    }
    if (file.size > 2_500_000) {
      setNotice("La imagen supera 2.5 MB. Optimízala antes de subirla.");
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(file);
      });
      setBusy(slot.key);
      const response = await api.adminSaveLoginImage(token, slot.key, dataUrl);
      setAssets((current) => ({ ...current, [slot.key]: { updatedAt: String(Date.now()) } }));
      setNotice(`Imagen de ${slot.label} guardada y publicada.`);
      // La URL devuelta trae una versión nueva, para refrescar la miniatura de inmediato.
      void response;
    } catch (err: any) {
      setNotice(err?.message || "No se pudo guardar la imagen.");
    } finally {
      setBusy("");
    }
  };

  const restoreDefault = async (slot: typeof LOGIN_IMAGE_SLOTS[number]) => {
    if (!window.confirm(`¿Restaurar la imagen predeterminada de ${slot.label}?`)) return;
    try {
      setBusy(slot.key);
      await api.adminRestoreLoginImage(token, slot.key);
      setAssets((current) => {
        const next = { ...current };
        delete next[slot.key];
        return next;
      });
      setNotice(`Se restauró la imagen predeterminada de ${slot.label}.`);
    } catch (err: any) {
      setNotice(err?.message || "No se pudo restaurar la imagen.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4">
      <SectionCard title="🖼️ Imágenes de bienvenida y acceso" subtitle="Estas son las únicas imágenes que cambian la portada, las carreras y las pantallas de iniciar sesión o registro.">
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-relaxed text-sky-900">
          <b>Formatos:</b> JPG, PNG o WebP. <b>Peso máximo:</b> 2.5 MB por imagen. Diseña la portada en <b>1600 × 2000 px</b> y cada carrera en <b>1600 × 1200 px</b>. Las fotografías se ajustan sin deformarse.
        </div>
        {ready === false && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
            Falta preparar la tabla de imágenes. Ejecuta una sola vez el archivo <code>sql/login_visual_assets_migration.sql</code> en el SQL Editor de Supabase y vuelve a cargar este panel.
          </div>
        )}
        {notice && <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">{notice}</div>}
      </SectionCard>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {LOGIN_IMAGE_SLOTS.map((slot) => {
          const custom = Boolean(assets[slot.key]);
          return (
            <article key={slot.key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div
                className={`h-36 bg-cover bg-center ${slot.kind === "hero" ? "bg-[65%_center]" : ""}`}
                style={slot.kind === "career" && !custom
                  ? { backgroundImage: `url('${getUrl(slot)}')`, backgroundSize: "500% 200%", backgroundPosition: ({ enfermeria: "0% 0%", odontologia: "25% 0%", obstetricia: "50% 0%", "farmacia-bioquimica": "75% 0%", biologia: "100% 0%", nutricion: "0% 100%", "tecnologia-medica": "25% 100%", medicina: "50% 100%", "trabajo-social": "75% 100%", psicologia: "100% 100%" } as Record<string, string>)[slot.key] || "0% 0%" }
                  : { backgroundImage: `url('${getUrl(slot)}')` }}
              />
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{slot.label}</h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">{slot.detail} · {slot.dimensions}</p>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${custom ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>{custom ? "Personalizada" : "Predeterminada"}</span>
                </div>
                <div className="mt-4 flex gap-2">
                  <label className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white transition-colors hover:bg-emerald-700 ${busy === slot.key || ready === false ? "pointer-events-none opacity-50" : ""}`}>
                    {busy === slot.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Subir imagen
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { void upload(slot, event.target.files?.[0] || null); event.currentTarget.value = ""; }} />
                  </label>
                  {custom && <button type="button" onClick={() => { void restoreDefault(slot); }} disabled={busy === slot.key} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50" title="Restaurar predeterminada"><RotateCcw className="h-3.5 w-3.5" /></button>}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

// ================= RESPALDO MANUAL =================
// La exportación se hace bajo demanda para que el administrador pueda guardar
// una copia antes de realizar cambios relevantes, sin depender de un disco
// local del servidor ni exponer datos privados fuera de la sesión admin.
export const AdminBackups: React.FC<{ token: string }> = ({ token }) => {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const download = async () => {
    try {
      setBusy(true);
      setNotice("");
      const backup = await api.adminCreateBackup(token);
      const createdAt = typeof backup.createdAt === "string" ? backup.createdAt : new Date().toISOString();
      const filename = `cayces-premium-respaldo-${createdAt.slice(0, 10)}.json`;
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      const unavailable = Array.isArray(backup.unavailable) ? backup.unavailable : [];
      setNotice(unavailable.length
        ? `Respaldo descargado. Algunos módulos no estaban disponibles: ${unavailable.join(", ")}.`
        : "Respaldo descargado correctamente. Guárdalo en un lugar seguro.");
    } catch (error: any) {
      setNotice(error?.message || "No se pudo crear el respaldo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard title="💾 Respaldo manual" subtitle="Genera una copia descargable antes de cambios importantes en el panel.">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950">
        Incluye usuarios sin contraseñas, carreras, grupos, docentes y contenido académico. No exporta contraseñas, sesiones, códigos de activación ni los binarios de imágenes. Conserva el archivo fuera del equipo y no lo compartas por mensajería.
      </div>
      {notice && <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">{notice}</div>}
      <button type="button" onClick={() => { void download(); }} disabled={busy} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        {busy ? "Preparando respaldo…" : "Descargar respaldo JSON"}
      </button>
    </SectionCard>
  );
};

// ================= PRUEBAS GRATUITAS =================
const trialEmptyForm = () => ({
  userId: "", status: "pending", durationDays: 7, assignedClassKey: "", assignedFlashcardDeckKey: "",
  assignedClinicalTopicId: "", assignedH5pContentKey: "", assignedBanqueoSessionId: "", assignedExamKey: "", adminNote: "",
});

export const AdminFreeTrials: React.FC<{ token: string }> = ({ token }) => {
  const [data, setData] = useState<any>({ trials: [], settings: null, options: {} });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromFilter, setFromFilter] = useState("");
  const [toFilter, setToFilter] = useState("");
  const [form, setForm] = useState<any>(null);
  const [settings, setSettings] = useState<any>({ defaultDurationDays: 7 });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = async (filters = { search, status: statusFilter, from: fromFilter, to: toFilter }) => {
    try {
      const response = await api.adminListFreeTrials(token, filters);
      setData(response);
      setSettings(response.settings ? {
        defaultClassKey: response.settings.default_class_key || "",
        defaultFlashcardDeckKey: response.settings.default_flashcard_deck_key || "",
        defaultClinicalTopicId: response.settings.default_clinical_topic_id || "",
        defaultH5pContentKey: response.settings.default_h5p_content_key || "",
        defaultBanqueoSessionId: response.settings.default_banqueo_session_id ? String(response.settings.default_banqueo_session_id) : "",
        defaultExamKey: response.settings.default_exam_key || "",
        defaultDurationDays: response.settings.default_duration_days || 7,
      } : { defaultDurationDays: 7 });
    } catch (error: any) { setNotice(error?.message || "No se pudieron cargar las pruebas gratuitas."); }
  };
  useEffect(() => { void load({ search: "", status: "", from: "", to: "" }); }, [token]);

  const saveSettings = async () => {
    try { setBusy(true); await api.adminSaveFreeTrialSettings(token, settings); setNotice("Configuración general de prueba gratuita guardada."); await load(); }
    catch (error: any) { setNotice(error?.message || "No se pudo guardar la configuración."); }
    finally { setBusy(false); }
  };
  const openTrial = (item?: any) => setForm(item ? {
    userId: item.userId, status: item.status, durationDays: 7,
    assignedClassKey: item.assignedClassKey || "", assignedFlashcardDeckKey: item.assignedFlashcardDeckKey || "",
    assignedClinicalTopicId: item.assignedClinicalTopicId || "", assignedH5pContentKey: item.assignedH5pContentKey || "",
    assignedBanqueoSessionId: item.assignedBanqueoSessionId || "", assignedExamKey: item.assignedExamKey || "", adminNote: item.adminNote || "",
  } : trialEmptyForm());
  const giveTrialToUser = (user: any) => {
    const existing = (data.trials || []).find((item: any) => String(item.userId) === String(user.id));
    if (existing) { openTrial(existing); return; }
    setForm({ ...trialEmptyForm(), userId: String(user.id), status: "active", durationDays: Number(settings.defaultDurationDays) || 7 });
  };
  const saveTrial = async () => {
    if (!form?.userId) { setNotice("Selecciona un usuario para la prueba."); return; }
    try { setBusy(true); await api.adminSaveFreeTrialAccount(token, form.userId, form); setForm(null); setNotice("Prueba gratuita actualizada."); await load(); }
    catch (error: any) { setNotice(error?.message || "No se pudo actualizar la prueba."); }
    finally { setBusy(false); }
  };
  const options = data.options || {};
  const select = (label: string, field: string, entries: any[], valueKey: string, labelKey = "title") => (
    <label className="block text-xs font-bold text-slate-600">{label}
      <select className={`${inputCls} mt-1`} value={form?.[field] || ""} onChange={e => setForm({ ...form, [field]: e.target.value })}>
        <option value="">Usar configuración general</option>
        {entries.map((item: any) => <option key={String(item[valueKey])} value={String(item[valueKey])}>{item[labelKey] || item.name || item.full_name || item[valueKey]}</option>)}
      </select>
    </label>
  );
  const settingsSelect = (label: string, field: string, entries: any[], valueKey: string, labelKey = "title") => (
    <label className="block text-xs font-bold text-slate-600">{label}
      <select className={`${inputCls} mt-1`} value={settings[field] || ""} onChange={e => setSettings({ ...settings, [field]: e.target.value })}>
        <option value="">Sin contenido habilitado</option>
        {entries.map((item: any) => <option key={String(item[valueKey])} value={String(item[valueKey])}>{item[labelKey] || item.name || item[valueKey]}</option>)}
      </select>
    </label>
  );

  if (data.ready === false) return <SectionCard title="🎁 Pruebas gratuitas"><div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Ejecuta una vez <code>sql/free_trial_migration.sql</code> en Supabase y vuelve a cargar este panel.</div></SectionCard>;
  return <div className="space-y-4">
    <SectionCard title="🎁 Configuración general de prueba" subtitle="Elige el único contenido disponible por módulo. Una cuenta completa no se ve afectada.">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {settingsSelect("Clase/video", "defaultClassKey", options.classes || [], "classKey")}
        {settingsSelect("Mazo de flashcards", "defaultFlashcardDeckKey", options.decks || [], "deckKey")}
        {settingsSelect("Tema de caso clínico", "defaultClinicalTopicId", options.topics || [], "id", "name")}
        {settingsSelect("Juego interactivo", "defaultH5pContentKey", options.h5p || [], "contentKey")}
        {settingsSelect("Jueves de Banqueo", "defaultBanqueoSessionId", options.banqueo || [], "id")}
        {settingsSelect("Simulacro", "defaultExamKey", options.exams || [], "examKey")}
        <label className="block text-xs font-bold text-slate-600">Duración en días<input type="number" min="1" max="90" className={`${inputCls} mt-1`} value={settings.defaultDurationDays || 7} onChange={e => setSettings({ ...settings, defaultDurationDays: Number(e.target.value) })} /></label>
      </div>
      {!((options.h5p || []).length) && <p className="mt-3 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-900">Aún no hay mini-juegos publicados. Crea o publica uno desde <b>🎮 Actividades</b> para poder seleccionarlo como prueba gratuita.</p>}
      <button type="button" onClick={() => { void saveSettings(); }} disabled={busy} className="mt-4 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white disabled:opacity-60">Guardar configuración general</button>
    </SectionCard>
    <SectionCard title="Solicitudes y cuentas de prueba" subtitle="Activa, desactiva, finaliza o personaliza cada prueba.">
      <div className="flex flex-wrap gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="Buscar nombre, correo o teléfono" value={search} onChange={e => setSearch(e.target.value)} />
        <select className={`${inputCls} max-w-[170px]`} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option value="">Todos los estados</option><option value="pending">Pendiente</option><option value="active">Activa</option><option value="finished">Finalizada</option><option value="disabled">Desactivada</option></select><input type="date" aria-label="Solicitada desde" className={`${inputCls} max-w-[160px]`} value={fromFilter} onChange={e => setFromFilter(e.target.value)} /><input type="date" aria-label="Solicitada hasta" className={`${inputCls} max-w-[160px]`} value={toFilter} onChange={e => setToFilter(e.target.value)} />
        <button type="button" onClick={() => { void load(); }} className="rounded-xl border border-slate-200 px-3 text-xs font-bold hover:bg-slate-50">Buscar</button>
        <button type="button" onClick={() => openTrial()} className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-extrabold text-white">🎁 Dar prueba gratuita</button>
      </div>
      {notice && <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">{notice}</p>}
      <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3"><div className="mb-2 flex items-center justify-between gap-3"><p className="text-xs font-extrabold text-slate-800">Alumnos disponibles para prueba</p><span className="text-[10px] font-bold text-slate-500">Selecciona uno para otorgarla</span></div><div className="grid gap-2 md:grid-cols-2">{(options.users || []).filter((user: any) => !Number(user.is_admin)).filter((user: any) => { const text = `${user.full_name || ""} ${user.email || ""} ${user.phone || ""}`.toLowerCase(); return !search || text.includes(search.toLowerCase()); }).map((user: any) => { const existing = (data.trials || []).find((item: any) => String(item.userId) === String(user.id)); return <article key={user.id} className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"><div className="min-w-0"><p className="truncate text-xs font-extrabold text-slate-900">{user.full_name}</p><p className="truncate text-[10px] text-slate-500">{user.career_name || "Sin carrera"} · {user.phone || user.email}</p></div><button type="button" onClick={() => giveTrialToUser(user)} className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-extrabold transition-colors ${existing ? "border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}>{existing ? "Ver prueba" : "🎁 Dar prueba"}</button></article>; })}{!(options.users || []).filter((user: any) => !Number(user.is_admin)).length && <p className="col-span-full py-3 text-center text-xs text-slate-500">No hay alumnos registrados disponibles.</p>}</div></div>
      <div className="mt-4 space-y-2">{(data.trials || []).map((item: any) => <article key={item.userId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3"><div><p className="text-sm font-extrabold text-slate-900">{item.fullName}</p><p className="text-xs text-slate-500">{item.phone} · {item.careerName} · último acceso: {item.lastAccessAt ? new Date(item.lastAccessAt).toLocaleString("es-PE") : "Aún no"}</p><p className="mt-1 text-[10px] text-slate-400">Abrió: {item.openedContent?.length || 0} contenido(s)</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold uppercase text-slate-700">{item.effectiveStatus}</span><button type="button" onClick={() => openTrial(item)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50">Editar</button></div></article>)}{!(data.trials || []).length && <p className="py-6 text-center text-sm text-slate-500">Aún no hay solicitudes de prueba.</p>}</div>
    </SectionCard>
    {form && <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm"><div className="mx-auto my-8 max-w-3xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-center justify-between gap-3"><h3 className="text-lg font-black text-slate-900">Configurar prueba individual</h3><button type="button" onClick={() => setForm(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></div><div className="mt-5 grid gap-3 md:grid-cols-2"><label className="block text-xs font-bold text-slate-600">Usuario<select className={`${inputCls} mt-1`} value={form.userId} onChange={e => setForm({ ...form, userId: e.target.value })}><option value="">Selecciona usuario</option>{(options.users || []).map((u: any) => <option key={u.id} value={u.id}>{u.full_name} · {u.phone}</option>)}</select></label><label className="block text-xs font-bold text-slate-600">Estado<select className={`${inputCls} mt-1`} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option value="pending">Pendiente</option><option value="active">Activa</option><option value="finished">Finalizada</option><option value="disabled">Desactivada</option></select></label><label className="block text-xs font-bold text-slate-600">Extender por días<input type="number" min="1" max="90" className={`${inputCls} mt-1`} value={form.durationDays} onChange={e => setForm({ ...form, durationDays: Number(e.target.value) })} /></label>{select("Clase/video", "assignedClassKey", options.classes || [], "classKey")}{select("Mazo flashcards", "assignedFlashcardDeckKey", options.decks || [], "deckKey")}{select("Tema clínico", "assignedClinicalTopicId", options.topics || [], "id", "name")}{select("Juego", "assignedH5pContentKey", options.h5p || [], "contentKey")}{select("Banqueo", "assignedBanqueoSessionId", options.banqueo || [], "id")}{select("Simulacro", "assignedExamKey", options.exams || [], "examKey")}</div><label className="mt-3 block text-xs font-bold text-slate-600">Nota interna<textarea className={`${inputCls} mt-1 min-h-20`} value={form.adminNote} onChange={e => setForm({ ...form, adminNote: e.target.value })} /></label><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setForm(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold">Cancelar</button><button type="button" onClick={() => { void saveTrial(); }} disabled={busy} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60">Guardar prueba</button></div></div></div>}
  </div>;
};

// ================= NORMATECA MINSA =================
// El director decide qué recursos H5P se muestran, a qué carreras y cuáles se eliminan.
// "Eliminar" quita el recurso del aula para todos (se puede restaurar desde la lista de eliminados).
type NormaConf = Record<string, { deleted?: boolean; hidden?: boolean; careers?: string[] }>;

export const AdminNormateca: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [recursos, setRecursos] = useState<any[]>([]);
  const [conf, setConf] = useState<NormaConf>({});
  const [careers, setCareers] = useState<Array<{ slug: string; name: string }>>([]);
  const [base, setBase] = useState("");
  const [q, setQ] = useState("");
  const [area, setArea] = useState("Todas");
  const [editCareers, setEditCareers] = useState<any | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);

  const load = async () => {
    try {
      const r = await api.adminGetNormateca(token);
      setRecursos(r.recursos || []); setConf(r.config || {}); setBase(r.base || ""); setDirty(false);
    } catch { flash("No se pudo cargar la Normateca."); }
  };
  useEffect(() => {
    load();
    api.getCareers().then((r: any) => setCareers((r.careers || []).map((c: any) => ({ slug: String(c.slug), name: String(c.name) })))).catch(() => {});
  }, [token]);

  const patch = (id: number, v: Partial<{ deleted: boolean; hidden: boolean; careers: string[] }>) => {
    setConf((c) => ({ ...c, [id]: { ...(c[id] || {}), ...v } }));
    setDirty(true);
  };
  const save = async () => {
    setBusy(true);
    try { const r = await api.adminSaveNormateca(token, conf); setConf(r.config || {}); setDirty(false); flash("✅ Normateca actualizada. Los alumnos verán los cambios al recargar."); }
    catch { flash("❌ No se pudo guardar."); }
    setBusy(false);
  };

  const areas = ["Todas", ...Array.from(new Set(recursos.map((r) => r.area)))];
  const term = q.trim().toLowerCase();
  const visibles = recursos.filter((r) => !conf[r.id]?.deleted && (area === "Todas" || r.area === area) && (!term || String(r.titulo).toLowerCase().includes(term)));
  const eliminados = recursos.filter((r) => conf[r.id]?.deleted);
  const careerName = (slug: string) => careers.find((c) => c.slug === slug)?.name || slug;

  return (
    <div className="space-y-4">
      <SectionCard
        title="📘 Normateca MINSA"
        subtitle={`${recursos.length - eliminados.length} recursos activos · ${eliminados.length} eliminados. Controla qué ve cada carrera.`}
        action={<button type="button" onClick={save} disabled={!dirty || busy} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Guardar cambios</button>}
      >
        {msg && <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">{msg}</p>}
        {dirty && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">Tienes cambios sin guardar.</p>}
        <div className="mb-3 flex flex-col gap-2 md:flex-row">
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className={`${inputCls} pl-9`} placeholder="Buscar recurso..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className={`${inputCls} md:w-72`} value={area} onChange={(e) => setArea(e.target.value)}>{areas.map((a) => <option key={a}>{a}</option>)}</select>
        </div>
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {visibles.map((r) => {
            const c = conf[r.id] || {};
            return (
              <div key={r.id} className="flex flex-col gap-2 p-3 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-bold ${c.hidden ? "text-slate-400 line-through" : "text-slate-800"}`}>{r.titulo}</p>
                  <p className="text-[11px] text-slate-500">
                    {r.area} · {c.careers?.length ? <span className="font-bold text-violet-700">Solo: {c.careers.map(careerName).join(", ")}</span> : "Todas las carreras"}
                    {c.hidden && <span className="ml-1 font-bold text-amber-700">· Oculto</span>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {base && <a href={`${base}/player.html?id=${r.id}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"><Eye className="inline h-3.5 w-3.5" /> Ver</a>}
                  <button type="button" onClick={() => patch(r.id, { hidden: !c.hidden })} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50">{c.hidden ? "Mostrar" : "Ocultar"}</button>
                  <button type="button" onClick={() => setEditCareers(r)} className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-100">Carreras</button>
                  <button type="button" onClick={() => { if (window.confirm(`¿Eliminar "${r.titulo}" de la Normateca? Podrás restaurarlo desde "Eliminados".`)) patch(r.id, { deleted: true }); }} className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"><Trash2 className="inline h-3.5 w-3.5" /> Eliminar</button>
                </div>
              </div>
            );
          })}
          {!visibles.length && <p className="p-4 text-center text-xs text-slate-400">No hay recursos con ese filtro.</p>}
        </div>
        {eliminados.length > 0 && (
          <div className="mt-4">
            <button type="button" onClick={() => setShowDeleted(!showDeleted)} className="text-xs font-bold text-slate-500">{showDeleted ? "▾" : "▸"} Eliminados ({eliminados.length})</button>
            {showDeleted && (
              <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-rose-100 bg-rose-50/30">
                {eliminados.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 p-3">
                    <p className="text-sm text-slate-500">{r.titulo} <span className="text-[11px]">· {r.area}</span></p>
                    <button type="button" onClick={() => patch(r.id, { deleted: false })} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600"><RotateCcw className="inline h-3.5 w-3.5" /> Restaurar</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {editCareers && (() => {
        const sel = conf[editCareers.id]?.careers || [];
        const toggle = (slug: string) => patch(editCareers.id, { careers: sel.includes(slug) ? sel.filter((s) => s !== slug) : [...sel, slug] });
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div><h3 className="text-base font-black text-slate-900">Carreras con acceso</h3><p className="mt-0.5 text-xs text-slate-500">{editCareers.titulo}</p></div>
                <button type="button" onClick={() => setEditCareers(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
              </div>
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">Sin ninguna marcada, el recurso lo ven <b>todas las carreras</b>. Si marcas alguna, solo esas lo verán.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {careers.map((c) => (
                  <label key={c.slug} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${sel.includes(c.slug) ? "border-violet-300 bg-violet-50 text-violet-800" : "border-slate-200 text-slate-600"}`}>
                    <input type="checkbox" checked={sel.includes(c.slug)} onChange={() => toggle(c.slug)} /> {c.name}
                  </label>
                ))}
              </div>
              <div className="mt-4 flex justify-between gap-2">
                <button type="button" onClick={() => patch(editCareers.id, { careers: [] })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600">Todas las carreras</button>
                <button type="button" onClick={() => setEditCareers(null)} className="rounded-xl bg-[#174063] px-4 py-2 text-xs font-extrabold text-white">Listo</button>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">Recuerda pulsar <b>Guardar cambios</b> al terminar.</p>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
