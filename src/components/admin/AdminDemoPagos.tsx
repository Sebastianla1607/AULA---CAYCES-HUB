import React, { useEffect, useState } from "react";
import { CreditCard, QrCode, MessageCircle, Save, Clock3 } from "lucide-react";
import { api } from "../../lib/api";

// Configuración del panel que ve un alumno cuando termina su DEMO de 48 h,
// y lista de alumnos en demo con su tiempo restante.

const inputCls = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

const FIELDS: Array<{ key: string; label: string; placeholder: string; area?: boolean }> = [
  { key: "payment_title", label: "Título del panel", placeholder: "¡Sigue preparándote con CAYCES!" },
  { key: "payment_message", label: "Mensaje", placeholder: "Completa tu inscripción para recuperar el acceso completo…", area: true },
  { key: "payment_amount", label: "Monto / plan (opcional)", placeholder: "Inscripción periodo 2027-I: S/ 000" },
  { key: "payment_yape_number", label: "Número de Yape", placeholder: "9XX XXX XXX" },
  { key: "payment_yape_holder", label: "Titular de Yape", placeholder: "Nombre que aparece en Yape" },
  { key: "payment_bank_name", label: "Banco", placeholder: "Ej. BCP / Interbank / BBVA" },
  { key: "payment_account", label: "N.º de cuenta (opcional)", placeholder: "" },
  { key: "payment_cci", label: "CCI empresarial", placeholder: "20 dígitos" },
  { key: "payment_holder", label: "Titular de la cuenta", placeholder: "Corporación CAYCES EIRL" },
  { key: "payment_ruc", label: "RUC (opcional)", placeholder: "" },
  { key: "payment_whatsapp", label: "WhatsApp de CAYCES", placeholder: "9XX XXX XXX" },
  { key: "payment_whatsapp_message", label: "Mensaje automático de WhatsApp", placeholder: "Hola CAYCES, soy {nombre} ({carrera}). Terminé mi demo y quiero inscribirme…", area: true },
];

export const AdminDemoPagos: React.FC<{ token: string }> = ({ token }) => {
  const [data, setData] = useState<Record<string, string>>({});
  const [users, setUsers] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };

  useEffect(() => {
    api.adminGetPaymentSettings(token).then((r) => setData(r.payment || {})).catch(() => {});
    api.adminListUsers(token).then((r: any) => setUsers(r.users || [])).catch(() => {});
  }, [token]);

  const onQr = (file: File | null) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { flash("El QR debe ser PNG, JPG o WEBP."); return; }
    if (file.size > 1_500_000) { flash("La imagen del QR es muy pesada (máx. 1.5 MB)."); return; }
    const r = new FileReader();
    r.onload = () => setData((d) => ({ ...d, payment_yape_qr: String(r.result || "") }));
    r.readAsDataURL(file);
  };

  const save = async () => {
    setSaving(true);
    try { await api.adminSavePaymentSettings(token, data); flash("Datos de pago guardados ✓"); }
    catch (e: any) { flash(e?.message || "No se pudo guardar."); }
    finally { setSaving(false); }
  };

  const demos = users.filter((u) => u.access_type === "demo").map((u) => {
    const ms = u.demo_seconds_left === null || u.demo_seconds_left === undefined ? -1 : Number(u.demo_seconds_left) * 1000;
    return { ...u, ms };
  }).sort((a, b) => b.ms - a.ms);

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-4 py-3">{msg}</div>}

      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2"><Clock3 className="w-4 h-4 text-amber-600" /> Alumnos en DEMO ({demos.length})</h3>
        <p className="text-[11px] text-slate-500">La demo dura 48 h desde que la apruebas. Tienen acceso a todo menos “Mis clases”. Al terminar solo ven el panel de pago de abajo. Para convertir a inscrito: Usuarios → editar → “Convertir en inscrito”.</p>
        {demos.length === 0 && <p className="text-xs text-slate-400">Nadie en demo por ahora.</p>}
        <div className="grid gap-1.5 md:grid-cols-2">
          {demos.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-800 truncate">{u.full_name}</p>
                <p className="text-[11px] text-slate-400 truncate">{u.career_name} · {u.phone}</p>
              </div>
              <span className={`shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${u.ms > 0 ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-700"}`}>
                {u.ms > 0 ? `${Math.floor(u.ms / 3600000)} h ${Math.floor((u.ms % 3600000) / 60000)} min` : "vencida"}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2"><CreditCard className="w-4 h-4 text-[#0a8fa8]" /> Panel de pago (demo vencida)</h3>
            <p className="text-[11px] text-slate-500">Esto ve el alumno cuando termina su demo. Usa {"{nombre}"} y {"{carrera}"} en el mensaje de WhatsApp.</p>
          </div>
          <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50">
            <Save className="w-4 h-4" /> {saving ? "Guardando…" : "Guardar"}
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          <div className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700 flex items-center gap-1.5"><QrCode className="w-4 h-4" /> QR de Yape</p>
            <div className="aspect-square rounded-xl border-2 border-dashed border-violet-200 bg-violet-50/50 flex items-center justify-center overflow-hidden">
              {data.payment_yape_qr ? <img src={data.payment_yape_qr} alt="QR de Yape" className="w-full h-full object-contain bg-white" /> : <span className="text-xs text-violet-400 text-center px-3">Sube la imagen de tu QR de Yape</span>}
            </div>
            <label className="block text-center px-3 py-2 rounded-lg bg-violet-600 text-white text-xs font-extrabold hover:bg-violet-500">
              {data.payment_yape_qr ? "Cambiar QR" : "Subir QR"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onQr(e.target.files?.[0] || null)} />
            </label>
            {data.payment_yape_qr && <button type="button" onClick={() => setData((d) => ({ ...d, payment_yape_qr: "" }))} className="w-full text-[11px] font-bold text-rose-600">Quitar QR</button>}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={f.key} className={`text-[11px] font-bold text-slate-600 ${f.area ? "sm:col-span-2" : ""}`}>
                {f.label}
                {f.area ? (
                  <textarea className={`${inputCls} mt-1 h-16 resize-none`} placeholder={f.placeholder} value={data[f.key] || ""} onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))} />
                ) : (
                  <input className={`${inputCls} mt-1`} placeholder={f.placeholder} value={data[f.key] || ""} onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))} />
                )}
              </label>
            ))}
            <p className="sm:col-span-2 text-[11px] text-emerald-700 flex items-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" /> El botón “Enviar por WhatsApp” abrirá un chat con tu número y el mensaje ya escrito.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
