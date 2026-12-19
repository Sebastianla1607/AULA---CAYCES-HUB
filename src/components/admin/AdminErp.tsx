import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom";
import {
  Search, Plus, Download, Upload, Trash2, Pencil, Eye, Copy,
  Users, GraduationCap, ClipboardList, ShieldCheck, Activity,
  Video, ChevronDown, ChevronUp, X, CheckCircle2,
} from "lucide-react";
import { api } from "../../lib/api";
import { inputCls, SectionCard } from "./AdminSections";
import {
  readSpreadsheetFile, validateImportedRows, downloadQuestionTemplateXlsx, toApiPayload,
  normalizePrompt, type ImportedQuestionRow,
} from "../../lib/xlsxQuestionImport";

// ================= utilidades CSV =================
function downloadCSV(filename: string, rows: Array<Record<string, any>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(","), ...rows.map(r => headers.map(h => esc(r[h])).join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  URL.revokeObjectURL(a.href);
}

function parseCSV(text: string): Array<Record<string, string>> {
  const lines = text.replace(/\r/g, "").split("\n").filter(l => l.trim());
  if (lines.length < 2) return [];
  const splitLine = (line: string) => {
    const out: string[] = []; let cur = ""; let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const headers = splitLine(lines[0]);
  return lines.slice(1).map(line => {
    const cells = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = cells[i] ?? ""; });
    return obj;
  });
}

const PLANTILLA_ALUMNOS = `fullName,email,password,careerSlug,phone
Juan Pérez,juan@ejemplo.com,clave123,medicina,999111222
María López,maria@ejemplo.com,clave123,enfermeria,999333444`;

const AlertOk = ({ children }: any) => (
  <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-4 py-3">{children}</div>
);

function useMsg() {
  const [msg, setMsg] = useState("");
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };
  return { msg, flash };
}

// ================= USUARIOS (ERP) =================
export const AdminUsuariosFull: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [students, setStudents] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [careers, setCareers] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [bulkGroup, setBulkGroup] = useState("");
  const [edit, setEdit] = useState<any | null>(null);
  const [editGroup, setEditGroup] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<Array<Record<string, string>>>([]);
  const [approveGroup, setApproveGroup] = useState<Record<string, string>>({});

  const approve = async (s: any, mode: "inscrito" | "demo") => {
    try {
      const r = await api.adminApproveUser(token!, s.id, mode, approveGroup[s.id] || undefined);
      const g = groups.find((x: any) => String(x.id) === String(r.assignedGroup || ""));
      flash(mode === "demo"
        ? `🎁 ${s.full_name} aceptado como DEMO (48 h)${g ? ` · grupo ${g.name}` : ""}.`
        : `✅ ${s.full_name} aceptado como INSCRITO${g ? ` · grupo ${g.name}` : ""}.`);
      reload();
    } catch (err: any) { flash(err?.message || "No se pudo aprobar."); }
  };

  const demoLeft = (s: any) => {
    if (s.access_type !== "demo") return null;
    const ms = s.demo_seconds_left === null || s.demo_seconds_left === undefined ? -1 : Number(s.demo_seconds_left) * 1000;
    if (ms <= 0) return "demo vencida";
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return `demo · ${h} h ${m} min`;
  };

  const reload = async () => {
    try {
      const [usersRes, groupsRes, areasRes, careersRes] = await Promise.all([
        api.adminListUsers(token!),
        api.adminListGroups(token!),
        api.adminListAreas(token!),
        api.getCareers(),
      ]);
      setStudents(usersRes.users || []);
      setGroups(groupsRes.groups || []);
      setAreasSafe(areasRes.areas || []);
      setCareers(careersRes.careers || []);
    } catch (e) {
      console.error("reload admin users:", e);
    }
  };
  const [areasSafe, setAreasSafe] = useState<any[]>(() => []);
  useEffect(() => { reload(); }, [token]);

  // resolver slug de carrera por id para plantilla
  const careerSlugOf = (careerName: string) => String(careerName || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  const filtered = useMemo(() => students.filter(s => !search || `${s.full_name} ${s.email}`.toLowerCase().includes(search.toLowerCase())), [students, search]);

  // Un grupo puede estar asociado a varias carreras. No se debe usar solo
  // careerId (la carrera primaria heredada) al editar un alumno.
  const groupIsAvailableForCareer = (group: any, careerId: unknown) => {
    if (!careerId) return true;
    const groupCareerIds = Array.isArray(group.careerIds) && group.careerIds.length
      ? group.careerIds
      : [group.careerId];
    return groupCareerIds.some((id: unknown) => String(id) === String(careerId));
  };

  const toggleSel = (id: string) => setSel(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);

  const bulkStatus = async (status: string) => {
    try {
      for (const id of sel) await api.adminSetUserStatus(token!, id, status);
      flash(`${sel.length} alumno(s) actualizados.`); setSel([]); reload();
    } catch (err: any) {
      flash(err?.message || "No se pudo actualizar el estado.");
    }
  };
  const bulkGroupChange = async () => {
    if (!bulkGroup) return flash("Elige grupo destino.");
    try {
      for (const id of sel) await api.adminSetUserGroup(token!, id, bulkGroup);
      flash(`Grupo aplicado a ${sel.length} alumno(s).`); setSel([]); setBulkGroup(""); reload();
    } catch (err: any) {
      flash(err?.message || "No se pudo aplicar el grupo.");
    }
  };
  const bulkDelete = async () => {
    if (!window.confirm(`¿Eliminar ${sel.length} usuario(s)? Se borra su progreso.`)) return;
    try {
      for (const id of sel) await api.adminDeleteUser(token!, id);
      flash(`${sel.length} eliminados.`); setSel([]); reload();
    } catch (err: any) {
      flash(err?.message || "No se pudo eliminar.");
    }
  };

  const doImport = async () => {
    const rows = preview.map(r => ({
      fullName: r.fullName || r.nombre || "",
      email: r.email || r.correo || "",
      password: r.password || r.clave || "aula123",
      phone: r.phone || r.telefono || "",
      careerSlug: r.careerSlug || r.carrera || "",
    })).filter(r => r.fullName && r.email);
    if (!rows.length) return flash("Nada válido que importar.");
    try {
      const r = await api.adminBulkCreateUsers(token!, rows);
      flash(`${r.created} alumnos creados.${r.errors?.length ? ` Errores: ${r.errors.join(" · ")}` : ""}`);
      setImportOpen(false); setCsvText(""); setPreview([]); reload();
    } catch (err: any) {
      flash(err?.message || "No se pudo importar el CSV.");
    }
  };

  const saveEdit = async () => {
    if (!edit) return;
    try {
      await api.adminEditUser(token!, edit.id, {
        fullName: edit.full_name, email: edit.email, phone: edit.phone,
        status: edit.status, role: edit.role, careerId: edit.career_id,
      });
      if (editGroup) {
        try { await api.adminSetUserGroup(token!, edit.id, editGroup); } catch {}
      }
      flash("Usuario actualizado." + (editGroup ? " Grupo asignado." : ""));
      setEdit(null); setEditGroup(""); reload();
    } catch (err: any) {
      flash(err?.message || "No se pudo actualizar el usuario.");
    }
  };

  return (
    <div className="space-y-3">
      {msg && <AlertOk>{msg}</AlertOk>}

      {/* ===== ALUMNOS PENDIENTES DE ACTIVACIÓN (destacado) ===== */}
      {(() => {
        const pending = students.filter(s => s.status === "pending");
        if (pending.length === 0) return null;
        return (
          <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-4 space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 flex items-center justify-center text-base">⏳</div>
              <div>
                <p className="text-sm font-extrabold text-amber-800">
                  {pending.length} alumno(s) esperando tu aprobación
                </p>
                <p className="text-[11px] text-amber-600">Acepta como <b>Inscrito</b> (acceso completo) o como <b>Demo 48 h</b> (todo menos Mis clases), o bloquea.</p>
              </div>
            </div>
            <div className="space-y-1.5">
              {pending.map(s => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-amber-200">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-900 truncate">{s.full_name}
                      {s.demo_requested_at && <span className="ml-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 align-middle">🎁 pidió demo</span>}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">{s.email} · {s.career_name} · {s.phone}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      value={approveGroup[s.id] || ""}
                      onChange={(e) => setApproveGroup((m) => ({ ...m, [s.id]: e.target.value }))}
                      className="text-[11px] font-semibold border border-amber-200 rounded-lg px-1.5 py-1.5 bg-white text-slate-600 max-w-[170px]"
                      title="Grupo al que entra"
                    >
                      <option value="">Grupo: automático</option>
                      {groups.filter((g: any) => (!g.status || g.status === "active") && groupIsAvailableForCareer(g, s.career_id)).map((g: any) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => approve(s, "inscrito")}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                      title="Acceso completo"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Inscrito
                    </button>
                    <button
                      onClick={() => approve(s, "demo")}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-amber-500 hover:bg-amber-400 text-white transition-colors"
                      title="48 horas: todo menos Mis clases"
                    >
                      🎁 Demo 48 h
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await api.adminSetUserStatus(token!, s.id, "blocked");
                          flash(`${s.full_name} bloqueado.`);
                          reload();
                        } catch { flash("Error al bloquear."); }
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" /> Bloquear
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      <SectionCard
        title={`Gestión de usuarios (${filtered.length})`}        subtitle="Crear · editar · roles · estados · contraseñas · importación masiva"
        action={
          <div className="flex flex-wrap gap-1.5">
            <button onClick={() => setCreateOpen(true)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white"><Plus className="w-3.5 h-3.5" /> Crear</button>
            <button onClick={() => { setImportOpen(true); setCsvText(""); setPreview([]); }} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"><Upload className="w-3.5 h-3.5" /> Importar CSV</button>
            <button onClick={() => downloadCSV("alumnos.csv", filtered.map(s => ({ fullName: s.full_name, email: s.email, phone: s.phone, status: s.status, career: s.career_name })))} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 border border-slate-200"><Download className="w-3.5 h-3.5" /> Exportar</button>
          </div>
        }>
        {sel.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-blue-50 border border-blue-200">
            <span className="text-xs font-extrabold text-blue-800">{sel.length} seleccionado(s):</span>
            <select value={bulkGroup} onChange={e => setBulkGroup(e.target.value)} className="text-[11px] font-semibold border border-blue-200 rounded-lg px-2 py-1.5 bg-white">
              <option value="">Cambiar grupo…</option>
              {groups.map(g => (<option key={g.id} value={g.id}>{g.careerNames || g.careerName} · {g.name}</option>))}
            </select>
            <button onClick={bulkGroupChange} className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white border border-blue-200">Aplicar grupo</button>
            <button onClick={() => bulkStatus("active")} className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white">Activar</button>
            <button onClick={() => bulkStatus("blocked")} className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-500 text-white">Bloquear</button>
            <button onClick={bulkDelete} className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 text-white">Eliminar</button>
            <button onClick={() => setSel([])} className="text-[11px] font-bold text-blue-700 underline">cancelar</button>
          </div>
        )}
        <div className="relative mb-3">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={`${inputCls} pl-9`} placeholder="Buscar por nombre o correo…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="space-y-1.5 max-h-[52vh] overflow-y-auto pr-1">
          {filtered.map((s: any) => (
            <div key={s.id} className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border ${sel.includes(s.id) ? "border-blue-300 bg-blue-50/50" : "border-slate-200 bg-white"}`}>
              <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                <input type="checkbox" checked={sel.includes(s.id)} onChange={() => toggleSel(s.id)} className="accent-blue-600 w-4 h-4" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {s.full_name}
                    {Number(s.is_admin) === 1 && <span className="ml-1.5 text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 align-middle">ADMIN</span>}
                    <span className={`ml-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full align-middle ${
                      s.status === "active" ? "bg-emerald-50 text-emerald-700" :
                      s.status === "blocked" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-700"}`}>
                      {s.status}
                    </span>
                    {demoLeft(s) && <span className={`ml-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full align-middle ${demoLeft(s) === "demo vencida" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}>🎁 {demoLeft(s)}</span>}
                    {s.status === "active" && s.access_type !== "demo" && Number(s.is_admin) !== 1 && <span className="ml-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full align-middle bg-cyan-50 text-cyan-800">inscrito</span>}
                    {false && s.free_trial_status && <span className={`ml-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full align-middle ${s.free_trial_status === "active" ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-600"}`}>🎁 prueba {s.free_trial_status}</span>}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">{s.email} · {s.career_name}</p>
                </div>
              </label>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={async () => {
                  const base = { ...s, role: Number(s.is_admin) === 1 ? "admin" : "student" };
                  setEdit(base);
                  try {
                    const d = await api.adminUserDetail(token!, s.id);
                    setEditGroup(d?.detail?.group ? String(d.detail.group.id) : "");
                  } catch { setEditGroup(""); }
                }} title="Editar" className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200"><Pencil className="w-3.5 h-3.5 text-slate-600" /></button>
                <button onClick={async () => { const np = window.prompt(`Nueva contraseña para ${s.full_name}:`); if (!np || np.length < 6) return; try { await api.adminSetPassword(token!, s.id, np); flash("Contraseña restablecida."); } catch (err: any) { flash(err?.message || "No se pudo restablecer la contraseña."); } }} title="Resetear contraseña" className="p-1.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100"><KeyRoundSm /></button>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* crear */}
      {createOpen && <CreateUserModal token={token!} careers={careers} onClose={() => setCreateOpen(false)} onDone={(m) => { flash(m); setCreateOpen(false); reload(); }} />}

      {/* editar */}
      {edit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold">Editar usuario</h3><button type="button" onClick={() => setEdit(null)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <input className={inputCls} placeholder="Nombre" value={edit.full_name || ""} onChange={e => setEdit({ ...edit, full_name: e.target.value })} />
            <input className={inputCls} placeholder="Correo" value={edit.email || ""} onChange={e => setEdit({ ...edit, email: e.target.value })} />
            <input className={inputCls} placeholder="Teléfono" value={edit.phone || ""} onChange={e => setEdit({ ...edit, phone: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className={inputCls} value={edit.career_id || ""} onChange={e => setEdit({ ...edit, career_id: e.target.value })}>
                <option value="">Carrera…</option>
                {(careers.length ? careers : []).map((c: any) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              <select className={inputCls} value={edit.role} onChange={e => setEdit({ ...edit, role: e.target.value })}><option value="student">Alumno</option><option value="admin">Administrador</option></select>
            </div>
            <select className={inputCls} value={edit.status} onChange={e => setEdit({ ...edit, status: e.target.value })}><option value="active">Activo</option><option value="pending">Pendiente</option><option value="blocked">Bloqueado</option></select>
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">Tipo de acceso: {edit.access_type === "demo" ? `🎁 Demo${demoLeft(edit) ? ` (${demoLeft(edit)})` : ""}` : "✅ Inscrito (completo)"}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={async () => { try { await api.adminSetUserAccess(token!, edit.id, "full"); flash(`${edit.full_name}: ahora es INSCRITO.`); setEdit({ ...edit, access_type: "full", demo_expires_at: null }); reload(); } catch (e: any) { flash(e?.message || "Error"); } }}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-emerald-600 text-white">Convertir en inscrito</button>
                <button type="button" onClick={async () => { try { await api.adminSetUserAccess(token!, edit.id, "demo", 48); flash(`${edit.full_name}: demo de 48 h (re)iniciada.`); reload(); setEdit(null); } catch (e: any) { flash(e?.message || "Error"); } }}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold bg-amber-500 text-white">{edit.access_type === "demo" ? "Reiniciar 48 h" : "Pasar a demo 48 h"}</button>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Grupo del alumno</p>
              <select className={inputCls} value={editGroup} onChange={e => setEditGroup(e.target.value)}>
                <option value="">— Sin grupo (no verá contenido) —</option>
                {groups
                  .filter(g => groupIsAvailableForCareer(g, edit.career_id))
                  .map(g => (
                    <option key={g.id} value={g.id}>
                      {g.careerNames || g.careerName ? `${g.careerNames || g.careerName} · ` : ""}{g.name}
                    </option>
                  ))}
              </select>
              <p className="text-[10px] text-slate-400">El alumno hereda los permisos de contenido del grupo. Se administra también desde 👥 Grupos.</p>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setEdit(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
              <button onClick={saveEdit} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* importar CSV */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold">Importar alumnos (CSV)</h3><button type="button" onClick={() => setImportOpen(false)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <div className="flex gap-2">
              <button onClick={() => { const blob = new Blob(["\uFEFF" + PLANTILLA_ALUMNOS], { type: "text/csv;charset=utf-8" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "plantilla_alumnos.csv"; a.click(); }} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 border border-slate-200"><Download className="w-3.5 h-3.5" /> Descargar plantilla</button>
            </div>
            <textarea className={`${inputCls} h-32 resize-y font-mono text-[11px]`} placeholder="Pega tu CSV aquí…" value={csvText} onChange={e => { setCsvText(e.target.value); setPreview(parseCSV(e.target.value)); }} />
            {preview.length > 0 && (
              <div className="rounded-xl border border-slate-200 max-h-40 overflow-y-auto text-[11px]">
                <table className="w-full"><thead><tr className="bg-slate-50">{Object.keys(preview[0]).map(h => <th key={h} className="px-2 py-1.5 text-left font-extrabold">{h}</th>)}</tr></thead>
                  <tbody>{preview.map((r, i) => <tr key={i} className="border-t border-slate-100">{Object.values(r).map((v, j) => <td key={j} className="px-2 py-1">{v}</td>)}</tr>)}</tbody></table>
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={() => { setImportOpen(false); }} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
              <button onClick={doImport} disabled={!preview.length} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold disabled:opacity-40">Importar {preview.length || ""}</button>
            </div>
          </div>
        </div>
      )}
     </div>
  );
};

const KeyRoundSm = () => <KeyRoundIcon />;
const KeyRoundIcon = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>;

const CreateUserModal: React.FC<{ token: string; careers: any[]; onClose: () => void; onDone: (m: string) => void }> = ({ token, careers, onClose, onDone }) => {
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "", careerSlug: "", role: "student", groupId: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [groups, setGroups] = useState<any[]>([]);
  useEffect(() => {
    const first = careers[0];
    if (first) setF(p => ({ ...p, careerSlug: String(first.slug) }));
  }, [careers]);
  useEffect(() => {
    api.adminListGroups(token).then((r: any) => setGroups(r.groups || [])).catch(() => {});
  }, [token]);
  // Grupos activos de la carrera elegida; por defecto, el más reciente (última letra).
  const careerId = String(careers.find((c: any) => String(c.slug) === f.careerSlug)?.id || "");
  const careerGroups = groups
    .filter((g: any) => g.status !== "inactive" && (g.careerIds || [String(g.careerId)]).map(String).includes(careerId))
    .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name), "es"));
  useEffect(() => {
    setF(p => (careerGroups.some((g: any) => String(g.id) === p.groupId) ? p : { ...p, groupId: careerGroups.length ? String(careerGroups[careerGroups.length - 1].id) : "" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [careerId, groups.length]);

  const modalContent = !careers.length ? (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 space-y-3 text-center">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-semibold text-slate-700">Cargando carreras…</p>
      </div>
    </div>
  ) : (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 space-y-3">
        <div className="flex items-center justify-between"><h3 className="text-base font-extrabold">Crear usuario</h3><button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
        {error && <p role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
        <input className={inputCls} placeholder="Nombre completo *" value={f.fullName} onChange={e => { setF({ ...f, fullName: e.target.value }); setError(""); }} />
        <input className={inputCls} placeholder="Correo *" value={f.email} onChange={e => { setF({ ...f, email: e.target.value }); setError(""); }} />
        <input className={inputCls} placeholder="Teléfono" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <select className={inputCls} value={f.careerSlug} onChange={e => setF({ ...f, careerSlug: e.target.value })}>{careers.map((c: any) => (<option key={c.slug} value={c.slug}>{c.name}</option>))}</select>
          <select className={inputCls} value={f.role} onChange={e => setF({ ...f, role: e.target.value })}><option value="student">Alumno</option><option value="admin">Administrador</option></select>
        </div>
        {f.role === "student" && (
          <label className="block text-[11px] font-bold text-slate-500">Grupo de la carrera
            <select className={inputCls} value={f.groupId} onChange={e => setF({ ...f, groupId: e.target.value })}>
              <option value="">Sin grupo (lo asigno después)</option>
              {careerGroups.map((g: any) => (<option key={g.id} value={g.id}>{g.name} · {g.studentsCount} alumno(s)</option>))}
            </select>
          </label>
        )}
        <input className={inputCls} placeholder="Contraseña (mín. 6) *" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} />
        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
          <button disabled={saving} onClick={async () => {
            if (!f.fullName.trim() || !f.email.trim() || !f.password) { setError("Completa nombre, correo y contraseña."); return; }
            if (!f.careerSlug) { setError("Selecciona una carrera."); return; }
            setSaving(true); setError("");
            try {
              const r = await api.adminBulkCreateUsers(token, [{ ...f, groupId: f.role === "student" ? f.groupId : "" }]);
              const grupo = careerGroups.find((g: any) => String(g.id) === f.groupId)?.name;
              if (r.created && r.errors?.length) onDone(`Usuario creado. ${r.errors.join(" · ")}`);
              else if (r.created) onDone(grupo && f.role === "student" ? `Usuario creado e inscrito en ${grupo}.` : "Usuario creado y activo.");
              else setError(r.errors?.join(" · ") || "No se pudo crear el usuario.");
            } catch (err: any) {
              setError(err?.message || "No se pudo crear el usuario (error de red o servidor).");
            } finally {
              setSaving(false);
            }
          }} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold disabled:opacity-50">{saving ? "Creando…" : "Crear"}</button>
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(modalContent, document.body);
};

// ================= CARRERAS =================
const CAREER_ICONS = ["Stethoscope", "HeartPulse", "Smile", "Baby", "Pill", "Dna", "Apple", "Microscope", "HandHeart", "Brain"];

export const AdminCarreras: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [careers, setCareers] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewingStudents, setViewingStudents] = useState<any | null>(null);
  const [form, setForm] = useState({ name: "", shortName: "", icon: "Stethoscope", color: "#13aacd", gradient: "from-cyan-600 to-sky-400", description: "" });

  const reload = async () => {
    setLoading(true);
    try {
      const [careersRes, groupsRes, usersRes] = await Promise.all([
        api.adminListCareers(token!),
        api.adminListGroups(token!),
        api.adminListUsers(token!),
      ]);
      setCareers(careersRes.careers || []);
      setGroups(groupsRes.groups || []);
      setStudents(usersRes.users || []);
    } catch (e) {
      console.error("reload careers:", e);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { reload(); }, [token]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: "", shortName: "", icon: "Stethoscope", color: "#13aacd", gradient: "from-cyan-600 to-sky-400", description: "" });
    setFormOpen(true);
  };
  const openEdit = (c: any) => {
    setEditing(c);
    setForm({ name: c.name || "", shortName: c.shortName || "", icon: c.icon || "Stethoscope", color: c.color || "#13aacd", gradient: c.gradient || "from-cyan-600 to-sky-400", description: c.description || "" });
    setFormOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) { flash("El nombre de la carrera es obligatorio."); return; }
    try {
      if (editing) await api.adminUpdateCareer(token!, editing.id, form);
      else await api.adminCreateCareer(token!, form);
      setFormOpen(false);
      await reload();
      flash(editing ? "Carrera actualizada." : "Carrera creada.");
    } catch (e: any) {
      flash(e?.message || "No se pudo guardar la carrera.");
    }
  };

  const remove = async (c: any) => {
    if (!window.confirm(`¿Eliminar la carrera "${c.name}"? Solo se puede si no tiene alumnos ni grupos.`)) return;
    try {
      await api.adminDeleteCareer(token!, c.id);
      await reload();
      flash("Carrera eliminada.");
    } catch (e: any) {
      flash(e?.message || "No se pudo eliminar la carrera.");
    }
  };

  return (
    <div className="space-y-3">
      {msg && <AlertOk>{msg}</AlertOk>}
      <SectionCard title={`🎓 Carreras (${careers.length})`} subtitle="Cada carrera administra su propio contenido, grupos y alumnos"
        action={<button onClick={openCreate} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white"><Plus className="w-3.5 h-3.5" /> Nueva carrera</button>}>
        {loading && <p className="text-xs text-slate-400">Cargando…</p>}
        {!loading && careers.length === 0 && (
          <p className="text-xs text-slate-400 text-center py-6">
            No hay carreras registradas. Si esperabas ver las 10 carreras del sistema, corre el seed
            <code className="mx-1 px-1.5 py-0.5 rounded bg-slate-100">sql/supabase_completo.sql</code>
            en Supabase, o créalas manualmente aquí.
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {careers.map((c: any) => {
            const gCount = c.groupsCount ?? groups.filter((g: any) => g.careerId === c.id).length;
            const sCount = c.studentsCount ?? students.filter((s: any) => String(s.career_id) === String(c.id)).length;
            return (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 truncate">{c.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{c.slug}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openEdit(c)} title="Editar" className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200"><Pencil className="w-3.5 h-3.5 text-slate-600" /></button>
                    <button onClick={() => remove(c)} title="Eliminar" className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100"><Trash2 className="w-3.5 h-3.5 text-rose-500" /></button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 font-semibold">{gCount} grupo(s) · {sCount} alumno(s)</p>
                {c.description && <p className="text-[11px] text-slate-400 line-clamp-2">{c.description}</p>}
                <button
                  onClick={() => setViewingStudents(c)}
                  className="mt-1 w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100">
                  <Eye className="w-3.5 h-3.5" /> Ver alumnos ({sCount})
                </button>
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Ver alumnos de la carrera (solo lectura) */}
      {viewingStudents && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-3">
            <h3 className="text-base font-extrabold text-slate-900">Alumnos de {viewingStudents.name}</h3>
            {(() => {
              const list = students.filter((s: any) => String(s.career_id) === String(viewingStudents.id));
              return (
                <>
                  <p className="text-xs text-slate-500">Total de alumnos: <b>{list.length}</b> · Vista de consulta (los alumnos se editan desde 👤 Usuarios y los grupos desde 👥 Grupos)</p>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {list.length === 0 && <p className="text-xs text-slate-400 text-center py-6">Sin alumnos registrados en esta carrera.</p>}
                    {list.map((s: any) => (
                      <div key={s.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800 truncate">{s.full_name}</p>
                          <p className="text-[11px] text-slate-400 truncate">{s.email}</p>
                        </div>
                        <span className={`shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                          s.status === "active" ? "bg-emerald-50 text-emerald-700" :
                          s.status === "blocked" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-700"}`}>
                          {s.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              );
            })()}
            <button onClick={() => setViewingStudents(null)} className="w-full py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">Cerrar</button>
          </div>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-slate-900">{editing ? "Editar carrera" : "Nueva carrera"}</h3><button type="button" onClick={() => setFormOpen(false)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <input className={inputCls} placeholder="Nombre (ej. Enfermería)" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            <input className={inputCls} placeholder="Nombre corto (opcional)" value={form.shortName} onChange={e => setForm({ ...form, shortName: e.target.value })} />
            <select className={inputCls} value={form.icon} onChange={e => setForm({ ...form, icon: e.target.value })}>
              {CAREER_ICONS.map(i => <option key={i} value={i}>{i}</option>)}
            </select>
            <input type="color" className="w-full h-10 rounded-xl border border-slate-200" value={form.color} onChange={e => setForm({ ...form, color: e.target.value })} />
            <textarea className={`${inputCls} h-20 resize-none`} placeholder="Descripción (opcional)" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            <div className="flex gap-2 pt-1">
              <button onClick={() => setFormOpen(false)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
              <button onClick={save} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ================= IMPORTAR PREGUNTAS (Excel/CSV con preview) =================
const StatusBadge: React.FC<{ status: ImportedQuestionRow["status"] }> = ({ status }) => {
  const map = {
    ok: { label: "Nueva", cls: "bg-emerald-100 text-emerald-700" },
    duplicate: { label: "Duplicada", cls: "bg-amber-100 text-amber-700" },
    error: { label: "Error", cls: "bg-rose-100 text-rose-700" },
  } as const;
  const s = map[status];
  return <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${s.cls}`}>{s.label}</span>;
};

const QuestionImportModal: React.FC<{
  token: string;
  existingQuestions: any[];
  onClose: () => void;
  onImported: (r: { inserted: number; updated: number }) => void;
}> = ({ token, existingQuestions, onClose, onImported }) => {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ImportedQuestionRow[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const existingPrompts = useMemo(
    () => new Set(existingQuestions.map((q: any) => normalizePrompt(q.prompt))),
    [existingQuestions]
  );

  const handleFile = async (file: File) => {
    setError(""); setFileName(file.name);
    try {
      const raw = await readSpreadsheetFile(file);
      if (raw.length === 0) { setError("El archivo no tiene filas de datos."); setRows([]); return; }
      const validated = validateImportedRows(raw, existingPrompts);
      setRows(validated);
      setSelected(new Set(validated.filter(r => r.status === "ok").map(r => r.rowIndex)));
    } catch (e) {
      console.error(e);
      setError("No se pudo leer el archivo. Verifica que sea .xlsx, .xls o .csv.");
      setRows([]);
    }
  };

  const counts = useMemo(() => ({
    ok: rows.filter(r => r.status === "ok").length,
    duplicate: rows.filter(r => r.status === "duplicate").length,
    error: rows.filter(r => r.status === "error").length,
  }), [rows]);

  const toggle = (i: number) => setSelected(p => { const n = new Set(p); n.has(i) ? n.delete(i) : n.add(i); return n; });

  const doImport = async () => {
    const toSend = rows.filter(r => selected.has(r.rowIndex) && r.status !== "error");
    if (toSend.length === 0) return;
    setBusy(true);
    try {
      const r = await api.adminAddSimulacroQuestions(token, toApiPayload(toSend));
      onImported({ inserted: r.inserted || 0, updated: r.updated || 0 });
      onClose();
    } catch (e: any) {
      setError(e?.message || "No se pudo importar. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Importar preguntas desde Excel</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">Sube .xlsx, .xls o .csv · valida y detecta duplicados antes de guardar</p>
          </div>
          <button onClick={downloadQuestionTemplateXlsx} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 border border-slate-200 shrink-0"><Download className="w-3.5 h-3.5" /> Plantilla .xlsx</button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto flex-1">
          <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-slate-200 rounded-2xl py-6 cursor-pointer hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors">
            <Upload className="w-6 h-6 text-slate-400" />
            <span className="text-xs font-bold text-slate-600">{fileName || "Haz clic para elegir un archivo"}</span>
            <span className="text-[10px] text-slate-400">.xlsx · .xls · .csv</span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
          </label>

          {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-4 py-2.5">{error}</div>}

          {rows.length > 0 && (
            <>
              <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">{counts.ok} nuevas</span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700">{counts.duplicate} duplicadas (ya están en el banco)</span>
                <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700">{counts.error} con error</span>
                <span className="ml-auto px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">{selected.size} seleccionadas para importar</span>
              </div>

              <div className="rounded-xl border border-slate-200 max-h-[38vh] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 sticky top-0"><tr>
                    <th className="px-2 py-2 w-8"></th>
                    <th className="px-2 py-2 text-left font-extrabold text-slate-500">#</th>
                    <th className="px-2 py-2 text-left font-extrabold text-slate-500">Pregunta</th>
                    <th className="px-2 py-2 text-left font-extrabold text-slate-500">Correcta</th>
                    <th className="px-2 py-2 text-left font-extrabold text-slate-500">Estado</th>
                  </tr></thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.rowIndex} className={`border-t border-slate-100 ${r.status === "error" ? "opacity-60" : ""}`}>
                        <td className="px-2 py-2"><input type="checkbox" disabled={r.status === "error"} checked={selected.has(r.rowIndex)} onChange={() => toggle(r.rowIndex)} className="accent-indigo-600" /></td>
                        <td className="px-2 py-2 text-slate-400">{r.rowIndex}</td>
                        <td className="px-2 py-2 text-slate-800 max-w-[260px] truncate" title={r.prompt}>{r.prompt || <span className="italic text-rose-400">(vacío)</span>}</td>
                        <td className="px-2 py-2 text-slate-500 truncate max-w-[110px]">{r.correctAnswer || "—"}</td>
                        <td className="px-2 py-2">
                          <StatusBadge status={r.status} />
                          {r.errors.length > 0 && <span className="block text-[10px] text-rose-500 mt-0.5">{r.errors.join(" ")}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="p-5 border-t border-slate-100 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">Cancelar</button>
          <button onClick={doImport} disabled={busy || selected.size === 0} className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold disabled:opacity-40">
            {busy ? "Importando…" : `Importar ${selected.size} pregunta(s)`}
          </button>
        </div>
      </div>
    </div>
  );
};

// ================= BANCO DE PREGUNTAS =================
export const AdminBancoPreguntas: React.FC<{ token: string }> = ({ token }) => {
  const { msg, flash } = useMsg();
  const [src, setSrc] = useState<"sim" | "global" | "clases">("sim");
  const [questions, setQuestions] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [classKey, setClassKey] = useState("");
  const [classes, setClasses] = useState<any[]>([]);
  const [classExam, setClassExam] = useState<any | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const loadSim = async () => { const r = await api.adminSimulacroQuestions(token!); setQuestions(r.questions || []); };
  useEffect(() => {
    setSel([]);
    if (src === "sim") loadSim();
    if (src === "clases") api.adminListClasses(token!).then(r => setClasses(r.classes || []));
    if (src === "global") api.adminListGlobalExams(token!).then(r => setQuestions((r.exams || []).map((e: any) => ({ id: e.examKey, prompt: `[${e.questionsCount} preg] ${e.title}`, _isExam: true }))));
  }, [src, token]);

  const filtered = questions.filter(q => !search || String(q.prompt).toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-3">
      {msg && <AlertOk>{msg}</AlertOk>}
      <div className="flex flex-wrap items-center gap-1.5">
        {[["sim", "🧠 Simulacro CAYCES Premium"], ["global", "📅 Exámenes del día"], ["clases", "📚 Preguntas de clases"]].map(([id, label]) => (
          <button key={id} onClick={() => setSrc(id as any)} className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-all ${src === id ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-600"}`}>{label}</button>
        ))}
      </div>

      {src === "sim" && (
        <SectionCard title={`Banco Simulacro (${questions.length})`} subtitle="Selecciona para eliminar en lote · importa/exporta CSV"
          action={
            <div className="flex gap-1.5">
              <button onClick={() => setImportOpen(true)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"><Upload className="w-3.5 h-3.5" /> Importar Excel</button>
              <button onClick={() => downloadCSV("banco_simulacro.csv", questions.map(q => ({ prompt: q.prompt, correctAnswer: q.correctAnswer, thematicArea: q.thematicArea, difficulty: q.difficulty })))} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 border border-slate-200"><Download className="w-3.5 h-3.5" /> Exportar</button>
              {sel.length > 0 && <button onClick={async () => { for (const k of sel) await api.adminDeleteSimulacroQuestion(token!, k); flash(`${sel.length} eliminadas.`); setSel([]); loadSim(); }} className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-600 text-white">Eliminar ({sel.length})</button>}
            </div>
          }>
          <div className="relative mb-3"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${inputCls} pl-9`} placeholder="Buscar pregunta…" value={search} onChange={e => setSearch(e.target.value)} /></div>
          <div className="space-y-1.5 max-h-[52vh] overflow-y-auto pr-1">
            {filtered.map((q: any, i: number) => (
              <label key={q.id || i} className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${sel.includes(q.id) ? "border-rose-300 bg-rose-50/50" : "border-slate-200 bg-white"}`}>
                <input type="checkbox" checked={sel.includes(q.id)} onChange={() => setSel(p => p.includes(q.id) ? p.filter(x => x !== q.id) : [...p, q.id])} className="mt-0.5 accent-rose-500" />
                <span className="flex-1 min-w-0"><b>{i + 1}.</b> <span className="text-slate-800">{q.prompt}</span>
                  <span className="block text-[10px] text-slate-400 mt-0.5">{q.thematicArea} · {q.difficulty} · ✔ {q.correctAnswer || "—"}</span></span>
              </label>
            ))}
            {filtered.length === 0 && <p className="text-xs text-slate-400 text-center py-6">Sin preguntas. Usa "Plantilla" → llenar → "Importar CSV".</p>}
          </div>
        </SectionCard>
      )}

      {src === "global" && (
        <SectionCard title="Exámenes del día" subtitle="Crea/publica desde 🧠 Simulacros · aquí eliminas">
          <div className="space-y-1.5">
            {filtered.map((e: any) => (
              <div key={e.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 text-xs">
                <span className="truncate font-semibold">{String(e.prompt)}</span>
                <button onClick={async () => { await api.adminDeleteGlobalExam(token!, String(e.id)); flash("Eliminado."); const r = await api.adminListGlobalExams(token!); setQuestions((r.exams || []).map((x: any) => ({ id: x.examKey, prompt: `[${x.questionsCount} preg] ${x.title}` }))); }} className="shrink-0 p-1.5 rounded bg-rose-50 text-rose-500"><Trash2 className="w-3 h-3" /></button>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {src === "clases" && (
        <SectionCard title="Preguntas por clase" subtitle="Consulta y exporta el examen de cada clase">
          <select className={`${inputCls} mb-3`} value={classKey} onChange={e => { setClassKey(e.target.value); if (e.target.value) api.adminGetClass(token!, e.target.value).then(r => setClassExam(r.class?.classExam || null)); else setClassExam(null); }}>
            <option value="">Selecciona clase…</option>
            {classes.map(c => (<option key={c.classKey} value={c.classKey}>{c.title}</option>))}
          </select>
          {classExam ? (
            <>
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs font-bold">{classExam.title} · {classExam.questions.length} preguntas</p>
                <button onClick={() => downloadCSV(`preguntas_${classKey}.csv`, classExam.questions.map((q: any, i: number) => ({ n: i + 1, prompt: q.prompt, options: (q.options || []).join(" | "), correctAnswer: q.correctAnswer, difficulty: q.difficulty, legalBasis: q.legalBasis })))} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 border border-slate-200"><Download className="w-3.5 h-3.5" /> Exportar CSV</button>
              </div>
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {classExam.questions.map((q: any, i: number) => (
                  <div key={i} className="p-2.5 rounded-xl border border-slate-200 text-xs"><b>{i + 1}.</b> {q.prompt}<span className="block text-[10px] text-slate-400 mt-1">✔ {q.correctAnswer} · {q.difficulty}</span></div>
                ))}
              </div>
            </>
          ) : <p className="text-xs text-slate-400">Sin examen o sin selección.</p>}
        </SectionCard>
      )}

      {importOpen && (
        <QuestionImportModal
          token={token!}
          existingQuestions={questions}
          onClose={() => setImportOpen(false)}
          onImported={({ inserted, updated }) => {
            flash(`${inserted} preguntas nuevas · ${updated} actualizadas (ya existían).`);
            loadSim();
          }}
        />
      )}
    </div>
  );
};

// ================= REPORTES =================
export const AdminReportes: React.FC<{ token: string }> = ({ token }) => {
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  useEffect(() => { api.adminAllResults(token!).then(r => setRows(r.results || [])).catch(() => {}); }, [token]);
  const filtered = rows.filter(r => !search || `${r.userName} ${r.email} ${r.title}`.toLowerCase().includes(search.toLowerCase()));
  const avg = filtered.length ? Math.round(filtered.reduce((a, r) => a + (r.percentage || 0), 0) / filtered.length) : 0;
  const passed = filtered.filter(r => r.passed).length;
  return (
    <SectionCard title={`📊 Resultados globales (${filtered.length} intentos)`} subtitle={`Promedio: ${avg}% · Aprobados: ${passed}/${filtered.length}`}
      action={<button onClick={() => downloadCSV("resultados.csv", filtered)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 border border-slate-200"><Download className="w-3.5 h-3.5" /> Exportar Excel/CSV</button>}>
      <div className="relative mb-3"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${inputCls} pl-9`} placeholder="Buscar alumno o examen…" value={search} onChange={e => setSearch(e.target.value)} /></div>
      <div className="overflow-x-auto max-h-[56vh] overflow-y-auto rounded-xl border border-slate-200">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 sticky top-0"><tr>{["Alumno", "Examen", "Puntaje", "%", "Estado", "Fecha"].map(h => <th key={h} className="px-3 py-2 text-left font-extrabold text-slate-500 uppercase tracking-wider">{h}</th>)}</tr></thead>
          <tbody>
            {filtered.map((r, i) => (
              <tr key={i} className="border-t border-slate-100 hover:bg-slate-50/60">
                <td className="px-3 py-2 font-bold text-slate-800">{r.userName}</td>
                <td className="px-3 py-2 text-slate-600 truncate max-w-[240px]">{r.title}</td>
                <td className="px-3 py-2">{r.score}</td>
                <td className={`px-3 py-2 font-extrabold ${r.passed ? "text-emerald-600" : "text-rose-500"}`}>{r.percentage}%</td>
                <td className="px-3 py-2">{r.passed ? "✅ Aprobado" : "❌ Desaprobado"}</td>
                <td className="px-3 py-2 text-slate-400">{new Date(r.completedAt).toLocaleDateString("es-PE")}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-400">Sin intentos registrados aún.</td></tr>}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
};

// ================= AUDITORÍA =================
export const AdminAuditLogView: React.FC<{ token: string }> = ({ token }) => {
  const [entries, setEntries] = useState<any[]>([]);
  const [action, setAction] = useState("");
  const load = async () => { const r = await api.adminGetAuditLog(token!, 150); setEntries(r.entries || []); };
  useEffect(() => { load(); }, [token]);
  const actions = useMemo(() => Array.from(new Set(entries.map(e => e.action))).sort(), [entries]);
  const filtered = entries.filter(e => !action || e.action === action);
  return (
    <SectionCard title={`🛡️ Auditoría (${filtered.length})`} subtitle="Registro automático de acciones y accesos denegados"
      action={
        <div className="flex gap-1.5">
          <select className="text-[11px] font-semibold border border-slate-200 rounded-lg px-2 py-1.5 bg-white" value={action} onChange={e => setAction(e.target.value)}>
            <option value="">Todas las acciones</option>
            {actions.map(a => <option key={a}>{a}</option>)}
          </select>
          <button onClick={load} className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 border border-slate-200">Refrescar</button>
        </div>
      }>
      <div className="space-y-1 max-h-[60vh] overflow-y-auto">
        {filtered.map(e => (
          <div key={e.id} className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-slate-100 text-[11px]">
            <span className={`font-mono font-bold px-1.5 py-0.5 rounded ${String(e.action).includes("denied") ? "bg-rose-100 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{e.action}</span>
            <span className="font-semibold text-slate-700">{e.userEmail || e.userId || "sistema"}</span>
            <span className="text-slate-400">{e.entity}{e.entityId ? `#${e.entityId}` : ""}</span>
            {e.meta ? <code className="text-slate-400 truncate max-w-[220px]">{JSON.stringify(e.meta)}</code> : null}
            <span className="ml-auto text-slate-400">{new Date(e.createdAt).toLocaleString("es-PE")}</span>
          </div>
        ))}
        {filtered.length === 0 && <p className="text-xs text-slate-400 text-center py-6">Sin registros.</p>}
      </div>
    </SectionCard>
  );
};

void Copy; void Users; void GraduationCap; void ClipboardList; void ShieldCheck; void Activity;

// ================= DOCENTES 👨‍🏫 =================
const EMPTY_TEACHER = { id: 0, name: "", specialty: "", avatarUrl: "", bio: "", status: "active" };

export const AdminTeachers: React.FC<{ token: string; onChanged?: () => void }> = ({ token, onChanged }) => {
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_TEACHER });

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };

  const load = async () => {
    setLoading(true);
    try { const r = await api.adminListTeachers(token); setTeachers(r.teachers || []); }
    catch { flash("No se pudieron cargar los docentes."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [token]);

  const openNew = () => { setForm({ ...EMPTY_TEACHER }); setOpen(true); };
  const openEdit = (t: any) => { setForm({ id: t.id, name: t.name, specialty: t.specialty, avatarUrl: t.avatarUrl, bio: t.bio, status: t.status }); setOpen(true); };

  const save = async () => {
    if (!form.name.trim()) { flash("El nombre es obligatorio."); return; }
    try {
      if (form.id) {
        await api.adminUpdateTeacher(token, form.id, { name: form.name, specialty: form.specialty, avatarUrl: form.avatarUrl, bio: form.bio, status: form.status });
        flash("Docente actualizado ✓");
      } else {
        await api.adminCreateTeacher(token, { name: form.name, specialty: form.specialty, avatarUrl: form.avatarUrl, bio: form.bio, status: form.status });
        flash("Docente creado ✓");
      }
      setOpen(false); load(); onChanged?.();
    } catch { flash("No se pudo guardar el docente."); }
  };

  const del = async (id: number, name: string) => {
    if (!confirm(`¿Eliminar al docente "${name}"?`)) return;
    try { await api.adminDeleteTeacher(token, id); flash("Docente eliminado."); load(); onChanged?.(); }
    catch { flash("No se pudo eliminar."); }
  };

  return (
    <SectionCard
      title={`👨‍🏫 Docentes (${teachers.length})`}
      subtitle="Crea los docentes aquí y luego asígnalos a cada clase desde el formulario de clases"
      action={<button onClick={openNew} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-500"><Plus className="w-4 h-4" /> Nuevo docente</button>}
    >
      {msg && <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">{msg}</div>}
      {loading && <p className="text-xs text-slate-400 text-center py-4">Cargando…</p>}

      {teachers.length === 0 && !loading && (
        <div className="rounded-xl border border-dashed border-indigo-200 bg-indigo-50/40 p-8 text-center space-y-2">
          <Users className="w-10 h-10 text-indigo-300 mx-auto" />
          <p className="text-sm font-extrabold text-slate-800">Sin docentes todavía</p>
          <p className="text-xs text-slate-500">Agrega los docentes aquí. Luego, al crear una clase, podrás elegirlos desde un selector.</p>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {teachers.map(t => (
          <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
            {t.avatarUrl ? (
              <img src={t.avatarUrl} alt={t.name} className="w-11 h-11 rounded-full object-cover border-2 border-indigo-100 shrink-0" />
            ) : (
              <div className="w-11 h-11 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-extrabold text-base shrink-0">
                {t.name?.[0]?.toUpperCase() || "?"}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-extrabold text-slate-900 truncate">{t.name}</p>
              {t.specialty && <p className="text-[11px] text-slate-500 truncate">{t.specialty}</p>}
              {t.bio && <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{t.bio}</p>}
              <span className={`mt-1 inline-block text-[10px] font-bold px-1.5 py-0.5 rounded-full ${t.status === "active" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-500"}`}>
                {t.status === "active" ? "Activo" : "Inactivo"}
              </span>
            </div>
            <div className="flex flex-col gap-1 shrink-0">
              <button onClick={() => openEdit(t)} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600" title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
              <button onClick={() => del(t.id, t.name)} className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">{form.id ? "Editar docente" : "Nuevo docente"}</h3>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>

            {/* Preview avatar */}
            <div className="flex items-center gap-4">
              {form.avatarUrl ? (
                <img src={form.avatarUrl} alt="preview" className="w-16 h-16 rounded-full object-cover border-2 border-indigo-200" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 font-extrabold text-xl">
                  {form.name?.[0]?.toUpperCase() || "?"}
                </div>
              )}
              <div className="flex-1">
                <input className={inputCls} placeholder="Nombre completo *" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </div>
            </div>

            <input className={inputCls} placeholder="Especialidad (ej: Médico Salubrista, Q.F. Clínico)" value={form.specialty} onChange={e => setForm({ ...form, specialty: e.target.value })} />
            <input className={inputCls} placeholder="URL de foto de perfil (avatar)" value={form.avatarUrl} onChange={e => setForm({ ...form, avatarUrl: e.target.value })} />
            <p className="text-[10px] text-slate-400 -mt-2">Pega el link directo de la imagen (Google Drive público, Cloudinary, etc.)</p>
            <textarea className={`${inputCls} h-16 resize-none`} placeholder="Breve bio o presentación (opcional)" value={form.bio} onChange={e => setForm({ ...form, bio: e.target.value })} />
            <select className={inputCls} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>

            <div className="flex gap-2 pt-1">
              <button onClick={save} className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-extrabold">
                {form.id ? "Guardar cambios" : "Crear docente"}
              </button>
              <button onClick={() => setOpen(false)} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
};

// ================= BANQUEO: SESIONES DE VIDEO 🔥 =================
const EMPTY_SESSION = {
  id: 0, title: "", description: "", videoUrl: "", poster: "",
  durationMinutes: 0,
  lecturer: "", role: "", status: "active",
  audienceCareerIds: [] as string[], audienceGroupIds: [] as string[],
  baseLegal: [] as Array<{ title: string; code: string; type: string; url: string; size: string }>,
};

export const AdminBanqueoSesiones: React.FC<{ token: string }> = ({ token }) => {
  const [sessions, setSessions] = useState<any[]>([]);
  const [careers, setCareers] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<typeof EMPTY_SESSION>({ ...EMPTY_SESSION });
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };

  useEffect(() => {
    Promise.all([api.getCareers(), api.adminListTeachers(token!), api.adminListGroups(token!)])
      .then(([careerResult, teacherResult, groupResult]) => {
        setCareers(Array.isArray(careerResult) ? careerResult : (careerResult.careers || []));
        setTeachers(teacherResult.teachers || []);
        setGroups(groupResult.groups || []);
      }).catch(() => {});
  }, [token]);

  const load = async () => {
    setLoading(true);
    try { const r = await api.adminListBanqueoSessions(token); setSessions(r.sessions || []); }
    catch { flash("No se pudieron cargar las sesiones."); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [token]);

  const openNew = () => { setForm({ ...EMPTY_SESSION }); setOpen(true); };
  const openEdit = (s: any) => {
    setForm({
      id: s.id, title: s.title, description: s.description,
      videoUrl: s.videoUrl, poster: s.poster,
      durationMinutes: Number(s.durationMinutes || 0),
      lecturer: s.lecturer, role: s.role,
      status: s.status,
      audienceCareerIds: Array.isArray(s.audienceCareerIds) ? s.audienceCareerIds.map(String) : [],
      audienceGroupIds: Array.isArray(s.audienceGroupIds) ? s.audienceGroupIds.map(String) : [],
      baseLegal: Array.isArray(s.baseLegal) ? s.baseLegal.map((d: any) => ({ ...d })) : [],
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.title.trim()) { flash("El título es obligatorio."); return; }
    const payload = {
      title: form.title.trim(), description: form.description,
      videoUrl: form.videoUrl, posterUrl: form.poster,
      durationMinutes: Number(form.durationMinutes || 0),
      lecturer: form.lecturer, lecturerRole: form.role,
      baseLegal: form.baseLegal,
      status: form.status,
      audienceCareerIds: form.audienceCareerIds,
      audienceGroupIds: form.audienceGroupIds,
    };
    try {
      if (form.id) {
        await api.adminUpdateBanqueoSession(token, form.id, payload);
        flash("Sesión actualizada ✓");
      } else {
        await api.adminCreateBanqueoSession(token, payload);
        flash("Sesión creada ✓");
      }
      setOpen(false); load();
    } catch { flash("No se pudo guardar la sesión."); }
  };

  const del = async (id: number, title: string) => {
    if (!confirm(`¿Eliminar la sesión "${title}"? Esta acción no se puede deshacer.`)) return;
    try { await api.adminDeleteBanqueoSession(token, id); flash("Sesión eliminada."); load(); }
    catch { flash("No se pudo eliminar."); }
  };

  const setDoc = (i: number, field: string, v: string) => {
    const docs = form.baseLegal.map((d, idx) => idx === i ? { ...d, [field]: v } : d);
    setForm({ ...form, baseLegal: docs });
  };
  const addDoc = () => setForm({ ...form, baseLegal: [...form.baseLegal, { title: "", code: "", type: "NTS", url: "#", size: "" }] });
  const removeDoc = (i: number) => { const docs = [...form.baseLegal]; docs.splice(i, 1); setForm({ ...form, baseLegal: docs }); };

  return (
    <SectionCard
      title={`🔥 Sesiones de Banqueo (${sessions.length})`}
      subtitle="Gestiona los videos de las clases de banqueo que verán los alumnos"
      action={<button onClick={openNew} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-orange-600 hover:bg-orange-500"><Plus className="w-4 h-4" /> Nueva sesión</button>}
    >
      {msg && <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">{msg}</div>}
      {loading && <p className="text-xs text-slate-400 text-center py-4">Cargando…</p>}

      {sessions.length === 0 && !loading && (
        <div className="rounded-xl border border-dashed border-orange-200 bg-orange-50/40 p-8 text-center space-y-2">
          <Video className="w-10 h-10 text-orange-300 mx-auto" />
          <p className="text-sm font-extrabold text-slate-800">Sin sesiones de banqueo todavía</p>
          <p className="text-xs text-slate-500">Crea la primera sesión con el botón "Nueva sesión". Los alumnos la verán en la sección Banqueo.</p>
        </div>
      )}

      <div className="space-y-2">
        {sessions.map(s => (
          <div key={s.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}>
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-orange-500 to-amber-400 flex items-center justify-center text-white text-xs shrink-0">
                {expandedId === s.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-extrabold text-slate-900 truncate">{s.title}</p>
                <div className="flex flex-wrap gap-1.5 mt-0.5">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${s.status === "active" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-500"}`}>{s.status === "active" ? "Publicado" : "Oculto"}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                    {s.audienceCareerIds?.length ? `🎓 ${s.audienceCareerIds.length} carrera(s)` : "🎓 Todas las carreras"}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200">
                    {s.audienceGroupIds?.length ? `👥 ${s.audienceGroupIds.length} grupo(s)` : "👥 Todos los grupos"}
                  </span>
                  <span className="text-[10px] text-slate-400">{s.baseLegal?.length || 0} documentos</span>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={e => { e.stopPropagation(); openEdit(s); }} className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 hover:bg-slate-200 text-slate-600" title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                <button onClick={e => { e.stopPropagation(); del(s.id, s.title); }} className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-600" title="Eliminar"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
            {expandedId === s.id && (
              <div className="border-t border-slate-100 px-4 py-3 bg-slate-50 text-xs space-y-1.5">
                {s.description && <p className="text-slate-600">{s.description}</p>}
                {s.lecturer && <p className="text-slate-500"><b>Docente:</b> {s.lecturer} — {s.role}</p>}
                {s.videoUrl ? <p className="text-slate-500 break-all"><b>Video:</b> <a href={s.videoUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">{s.videoUrl}</a></p> : <p className="text-amber-600 font-bold">⚠️ Sin URL de video todavía</p>}
                {s.poster && <p className="text-slate-500 break-all"><b>Poster:</b> {s.poster}</p>}
              </div>
            )}
          </div>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">{form.id ? "Editar sesión de banqueo" : "Nueva sesión de banqueo"}</h3>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>

            {/* Datos básicos */}
            <div className="grid sm:grid-cols-2 gap-3">
              <input className={`${inputCls} sm:col-span-2`} placeholder="Título de la sesión *" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
              <textarea className={`${inputCls} h-20 resize-y sm:col-span-2`} placeholder="Descripción breve" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>

            {/* Video */}
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5"><Video className="w-3.5 h-3.5 text-orange-500" /> Video y portada</p>
              <input className={inputCls} placeholder="URL del video (YouTube embed, Drive, mp4…) *" value={form.videoUrl} onChange={e => setForm({ ...form, videoUrl: e.target.value })} />
              <p className="text-[10px] text-slate-400">Para YouTube usa el embed: https://www.youtube-nocookie.com/embed/TU_VIDEO_ID</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <input className={inputCls} placeholder="URL de imagen de portada (opcional)" value={form.poster} onChange={e => setForm({ ...form, poster: e.target.value })} />
                <input type="number" min={0} className={inputCls} placeholder="Duración en minutos (0 = auto-detectar)" value={form.durationMinutes || ""} onChange={e => setForm({ ...form, durationMinutes: Math.max(0, Number(e.target.value || 0)) })} />
              </div>
            </div>

            {/* Docente */}
            <div className="grid sm:grid-cols-2 gap-3">
              <select className={inputCls} value={form.lecturer} onChange={e => {
                const teacher = teachers.find(t => t.name === e.target.value);
                setForm({ ...form, lecturer: e.target.value, role: teacher?.specialty || form.role });
              }}>
                <option value="">Selecciona un docente</option>
                {teachers.map(t => <option key={t.id} value={t.name}>{t.name}{t.specialty ? ` — ${t.specialty}` : ""}</option>)}
              </select>
              <input className={inputCls} placeholder="Especialidad / Rol" value={form.role} readOnly />
            </div>

            {/* Estado y visibilidad */}
            <div>
              <select className={inputCls} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                <option value="active">Publicado (visible para alumnos)</option>
                <option value="hidden">Oculto (solo admin)</option>
              </select>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider mb-2 text-blue-800">Carreras que pueden ver esta sesión <span className="font-normal text-slate-400">(deja vacío = todas)</span></p>
              <div className="flex flex-wrap gap-2">
                {careers.map(c => {
                  const id = String(c.id); const checked = form.audienceCareerIds.includes(id);
                  return <label key={id} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer hover:border-blue-400"><input type="checkbox" checked={checked} onChange={() => setForm({ ...form, audienceCareerIds: checked ? form.audienceCareerIds.filter(x => x !== id) : [...form.audienceCareerIds, id] })} />{c.name}</label>;
                })}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <p className="text-[10px] font-extrabold uppercase tracking-wider mb-2 text-emerald-800">¿Para qué grupos estará disponible esta sesión? <span className="font-normal text-slate-400">(deja vacío = todos)</span></p>
              <div className="flex flex-wrap gap-2">
                {groups.filter(g => !g.status || g.status === "active").map(g => {
                  const id = String(g.id); const checked = form.audienceGroupIds.includes(id);
                  const careerLabel = g.careerNames || g.careerName || "";
                  return <label key={id} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer hover:border-emerald-400"><input type="checkbox" checked={checked} onChange={() => setForm({ ...form, audienceGroupIds: checked ? form.audienceGroupIds.filter(x => x !== id) : [...form.audienceGroupIds, id] })} />{careerLabel ? `${careerLabel} · ${g.name}` : g.name}</label>;
                })}
              </div>
            </div>

            {/* Base legal */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Base legal / Documentos</p>
                <button onClick={addDoc} className="text-[11px] font-bold text-orange-600 hover:text-orange-700">+ Agregar documento</button>
              </div>
              {form.baseLegal.map((d, i) => (
                <div key={i} className="grid grid-cols-[1fr_70px_70px_1fr_32px] gap-1.5">
                  <input className={inputCls} placeholder="Título" value={d.title} onChange={e => setDoc(i, "title", e.target.value)} />
                  <input className={inputCls} placeholder="Código" value={d.code} onChange={e => setDoc(i, "code", e.target.value)} />
                  <input className={inputCls} placeholder="Tipo" value={d.type} onChange={e => setDoc(i, "type", e.target.value)} />
                  <input className={inputCls} placeholder="URL (#)" value={d.url} onChange={e => setDoc(i, "url", e.target.value)} />
                  <button onClick={() => removeDoc(i)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>
                </div>
              ))}
              {form.baseLegal.length === 0 && <p className="text-[11px] text-slate-400 italic">Sin documentos. Agrega normativas, leyes o guías de referencia.</p>}
            </div>

            <div className="flex gap-2 pt-2">
              <button onClick={save} className="flex-1 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-extrabold">
                {form.id ? "Guardar cambios" : "Crear sesión"}
              </button>
              <button onClick={() => setOpen(false)} className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
};
