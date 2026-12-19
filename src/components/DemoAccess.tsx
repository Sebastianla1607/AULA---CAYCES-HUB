import React, { useEffect, useMemo, useState } from "react";
import { Clock3, Lock, MessageCircle, Copy, CheckCircle2, LogOut, Sparkles } from "lucide-react";
import { api } from "../lib/api";

// ------------------------------------------------------------------
// ACCESO DEMO (48 h)
// - DemoCountdown: contador regresivo visible solo para alumnos demo.
// - DemoExpiredPanel: única pantalla disponible cuando la demo terminó
//   (QR de Yape, CCI empresarial y botón a WhatsApp, configurables en
//   Administración → 💳 Demo y pagos).
// - MisClasesLocked: aviso de que "Mis clases" es exclusivo de inscritos.
// ------------------------------------------------------------------

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function formatRemaining(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return { h, m, s, label: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` };
}

export const DemoCountdown: React.FC<{ expiresAt: string; onExpire: () => void; compact?: boolean }> = ({ expiresAt, onExpire, compact }) => {
  const now = useNow(1000);
  const end = useMemo(() => new Date(expiresAt).getTime(), [expiresAt]);
  const left = end - now;
  const { label, h } = formatRemaining(left);
  useEffect(() => {
    if (left <= 0) onExpire();
  }, [left <= 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const urgent = h < 6;
  const pct = Math.max(0, Math.min(100, (left / (48 * 3600 * 1000)) * 100));
  return (
    <div
      className={`hub-demo-timer flex items-center gap-2.5 rounded-2xl border px-3 py-1.5 ${urgent ? "bg-rose-50 border-rose-200 text-rose-700" : "bg-amber-50 border-amber-200 text-amber-800"}`}
      title="Tiempo restante de tu acceso demo"
      role="timer"
      aria-live="off"
    >
      <Clock3 className={`w-4 h-4 shrink-0 ${urgent ? "animate-pulse" : ""}`} />
      <div className="leading-tight">
        {!compact && <p className="text-[9px] font-extrabold uppercase tracking-wider opacity-80">Acceso demo</p>}
        <p className="text-sm font-black tabular-nums">{label}</p>
      </div>
      {!compact && (
        <div className="hidden sm:block w-16 h-1.5 rounded-full bg-white/80 overflow-hidden">
          <div className={`h-full ${urgent ? "bg-rose-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
};

function waLink(number: string, message: string) {
  const digits = String(number || "").replace(/\D/g, "");
  const full = digits.length === 9 ? `51${digits}` : digits; // Perú por defecto
  return full ? `https://wa.me/${full}?text=${encodeURIComponent(message)}` : "";
}

const CopyBtn: React.FC<{ value: string }> = ({ value }) => {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => { setOk(true); setTimeout(() => setOk(false), 1600); }).catch(() => {});
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
    >
      {ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {ok ? "Copiado" : "Copiar"}
    </button>
  );
};

export const DemoExpiredPanel: React.FC<{ token: string; fullName: string; careerName?: string; onLogout: () => void }> = ({ token, fullName, careerName, onLogout }) => {
  const [p, setP] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.getPaymentInfo(token).then((r) => setP(r.payment || {})).catch((e) => setError(e?.message || "No se pudieron cargar los datos de pago."));
  }, [token]);

  const message = (p?.payment_whatsapp_message || "Hola CAYCES, soy {nombre} ({carrera}). Terminé mi demo y quiero completar mi inscripción. Adjunto mi comprobante de pago.")
    .replace("{nombre}", fullName || "")
    .replace("{carrera}", careerName || "");
  const wa = p ? waLink(p.payment_whatsapp || "", message) : "";

  return (
    <div className="min-h-screen w-full hub-app-bg flex items-start sm:items-center justify-center p-4 sm:p-8 overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="relative bg-gradient-to-br from-[#0f2e48] via-[#174063] to-[#0a8fa8] px-6 sm:px-8 py-7 text-white overflow-hidden">
          <img src="/brand/emblema-blanco.png" alt="" aria-hidden="true" className="absolute -right-6 -top-6 w-44 opacity-10" />
          <img src="/cayces-wolf-support.png" alt="" aria-hidden="true" className="absolute right-4 bottom-0 h-32 sm:h-40 hidden sm:block" />
          <div className="relative max-w-md">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
              <Lock className="w-3.5 h-3.5" /> Tu demo de 48 horas terminó
            </span>
            <h1 className="mt-3 text-2xl sm:text-3xl font-black leading-tight">
              {p?.payment_title || `¡${(fullName || "").split(" ")[0] || "Hola"}, sigue preparándote con CAYCES!`}
            </h1>
            <p className="mt-2 text-sm text-cyan-50/90">
              {p?.payment_message || "Completa tu inscripción para recuperar el acceso completo al aula: clases de los docentes, exámenes post clase, simulacros y todos los recursos."}
            </p>
            {p?.payment_amount && (
              <p className="mt-3 inline-block rounded-xl bg-white text-[#174063] px-3 py-1.5 text-sm font-black">{p.payment_amount}</p>
            )}
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-5">
          {error && <p className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm font-semibold text-rose-700">{error}</p>}
          {!p && !error && <p className="text-sm text-slate-500">Cargando datos de pago…</p>}
          {p && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-4 text-center">
                <p className="text-xs font-extrabold uppercase tracking-wider text-violet-700">Paga con Yape o Plin</p>
                {p.payment_yape_qr ? (
                  <img src={p.payment_yape_qr} alt="Código QR de Yape de CAYCES" className="mx-auto mt-3 w-52 h-52 object-cover rounded-2xl shadow-lg ring-1 ring-cyan-100" />
                ) : (
                  <p className="mt-3 text-xs text-slate-500">El QR estará disponible pronto. Escríbenos por WhatsApp.</p>
                )}
                {p.payment_yape_number && (
                  <p className="mt-2 text-sm font-bold text-slate-700">Yape / Plin: {p.payment_yape_number} <CopyBtn value={p.payment_yape_number.replace(/\s/g, "")} /></p>
                )}
                {p.payment_yape_holder && <p className="text-xs text-slate-500">A nombre de: {p.payment_yape_holder}</p>}
              </div>
              <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-sky-700">Transferencia bancaria</p>
                {p.payment_bank_name && <p className="text-sm font-bold text-slate-800">{p.payment_bank_name}</p>}
                {p.payment_account && (
                  <div className="text-xs text-slate-600">Cuenta: <span className="font-bold text-slate-800 tabular-nums">{p.payment_account}</span> <CopyBtn value={p.payment_account.replace(/\s/g, "")} /></div>
                )}
                {p.payment_cci ? (
                  <div className="text-xs text-slate-600">CCI: <span className="font-bold text-slate-800 tabular-nums break-all">{p.payment_cci}</span> <CopyBtn value={p.payment_cci.replace(/\s/g, "")} /></div>
                ) : (
                  <p className="text-xs text-slate-500">Solicita los datos bancarios por WhatsApp.</p>
                )}
                {p.payment_holder && <p className="text-xs text-slate-600">Titular: <b>{p.payment_holder}</b></p>}
                {p.payment_ruc && <p className="text-xs text-slate-600">RUC: <b>{p.payment_ruc}</b></p>}
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <p className="text-sm font-extrabold text-emerald-900">¿Ya pagaste?</p>
              <p className="text-xs text-emerald-800">Envía tu comprobante por WhatsApp y activamos tu acceso completo.</p>
            </div>
            {wa ? (
              <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-500">
                <MessageCircle className="w-4 h-4" /> Enviar por WhatsApp
              </a>
            ) : (
              <span className="text-xs font-semibold text-emerald-800">WhatsApp de CAYCES pendiente de configurar.</span>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <img src="/brand/emblema-azul.png" alt="" aria-hidden="true" className="w-5 h-5 object-contain opacity-70" />
              CAYCES HUB · Corporación CAYCES
            </div>
            <button type="button" onClick={onLogout} className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800">
              <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const MisClasesLocked: React.FC = () => (
  <div className="max-w-2xl mx-auto mt-6 rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden">
    <div className="relative bg-gradient-to-br from-[#174063] to-[#0a8fa8] p-7 text-white">
      <img src="/brand/emblema-blanco.png" alt="" aria-hidden="true" className="absolute right-4 top-4 w-20 opacity-15" />
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
        <Lock className="w-3.5 h-3.5" /> Exclusivo para inscritos
      </span>
      <h2 className="mt-3 text-2xl font-black">Mis clases</h2>
      <p className="mt-1 text-sm text-cyan-50/90">Aquí están las clases en vivo y grabadas de nuestros docentes especialistas, con su examen post clase.</p>
    </div>
    <div className="p-6 flex items-center gap-4">
      <img src="/cayces-hub-lobo.png" alt="" aria-hidden="true" className="w-24 h-auto shrink-0" />
      <div className="space-y-1.5">
        <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-amber-500" /> Disponible al completar tu inscripción.</p>
        <p className="text-xs text-slate-500">Mientras tanto, aprovecha tu demo: Videoteca, simulacros, banqueos y Normas MINSA.</p>
      </div>
    </div>
  </div>
);
