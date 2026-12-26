import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { LiveSession, LiveStatus } from "../lib/liveApi";

export const TZ = "America/Lima";
export const dayKey = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });
export const hhmm = (d: Date | string) =>
  new Date(d).toLocaleTimeString("es-PE", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
export const longDate = (d: Date | string) => {
  const t = new Date(d).toLocaleDateString("es-PE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export const STATUS_STYLE: Record<LiveStatus, { label: string; chip: string; bar: string }> = {
  programada: { label: "Programada", chip: "bg-slate-100 text-slate-700", bar: "bg-[#0a8fa8]" },
  en_vivo: { label: "En vivo", chip: "bg-red-100 text-red-700", bar: "bg-red-600" },
  finalizada: { label: "Finalizada", chip: "bg-cyan-50 text-[#174063]", bar: "bg-slate-300" },
  cancelada: { label: "Cancelada", chip: "bg-amber-50 text-amber-800", bar: "bg-amber-400" },
};

type View = "dia" | "semana" | "mes";
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400_000);
const anchor = (key: string) => new Date(`${key}T12:00:00Z`);
const WD = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];

export const LiveCalendar: React.FC<{
  sessions: LiveSession[];
  onSelect: (s: LiveSession) => void;
  selectedId?: string | null;
}> = ({ sessions, onSelect, selectedId }) => {
  const [view, setView] = useState<View>("semana");
  const [ref, setRef] = useState(() => dayKey(new Date()));
  const today = dayKey(new Date());

  const byDay = useMemo(() => {
    const m = new Map<string, LiveSession[]>();
    for (const s of sessions) {
      const k = dayKey(s.startsAt);
      m.set(k, [...(m.get(k) || []), s].sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
    }
    return m;
  }, [sessions]);

  const a = anchor(ref);
  const dow = (a.getUTCDay() + 6) % 7;
  const monday = addDays(a, -dow);
  const step = (dir: number) => {
    if (view === "dia") setRef(dayKey(addDays(a, dir)));
    else if (view === "semana") setRef(dayKey(addDays(a, 7 * dir)));
    else setRef(dayKey(new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + dir, 1, 12))));
  };

  const days: Date[] =
    view === "dia"
      ? [a]
      : view === "semana"
        ? Array.from({ length: 7 }, (_, i) => addDays(monday, i))
        : (() => {
            const first = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1, 12));
            const start = addDays(first, -((first.getUTCDay() + 6) % 7));
            return Array.from({ length: 42 }, (_, i) => addDays(start, i));
          })();

  const title =
    view === "dia"
      ? longDate(a)
      : view === "semana"
        ? `${monday.toLocaleDateString("es-PE", { timeZone: "UTC", day: "numeric", month: "short" })} – ${addDays(monday, 6).toLocaleDateString("es-PE", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" })}`
        : a.toLocaleDateString("es-PE", { timeZone: "UTC", month: "long", year: "numeric" });

  const pill = (s: LiveSession, compact: boolean) => {
    const st = STATUS_STYLE[s.status];
    const upcoming = s.status === "programada" && new Date(s.startsAt).getTime() - Date.now() < 24 * 3600_000;
    return (
      <button
        key={s.id}
        type="button"
        onClick={() => onSelect(s)}
        className={`group relative block w-full overflow-hidden rounded-lg border text-left transition hover:shadow-sm cursor-pointer ${
          selectedId === s.id ? "border-[#0a8fa8] bg-cyan-50/40" : "border-slate-200 bg-white"
        } ${s.status === "cancelada" ? "opacity-70" : ""}`}
      >
        <span className={`absolute inset-y-0 left-0 w-1 ${st.bar}`} />
        <span className="block py-1.5 pl-3 pr-2">
          <span className={`block truncate text-xs font-semibold text-slate-900 ${s.status === "cancelada" ? "line-through" : ""}`}>
            {s.title}
          </span>
          <span className="block text-[11px] text-slate-500">
            {hhmm(s.startsAt)}–{hhmm(s.endsAt)}
            {!compact && s.teacherName ? ` · ${s.teacherName}` : ""}
          </span>
          {(s.status === "en_vivo" || upcoming) && (
            <span
              className={`mt-0.5 inline-flex items-center gap-1 rounded px-1.5 text-[10px] font-bold ${
                s.status === "en_vivo" ? "bg-red-100 text-red-700" : "bg-cyan-50 text-[#0a8fa8]"
              }`}
            >
              {s.status === "en_vivo" && <span className="h-1.5 w-1.5 rounded-full bg-red-600 animate-ping" />}
              {s.status === "en_vivo" ? "En vivo ahora" : "Próxima"}
            </span>
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Anterior" onClick={() => step(-1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Siguiente" onClick={() => step(1)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer">
            <ChevronRight className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setRef(today)} className="ml-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#0a8fa8] hover:bg-cyan-50 cursor-pointer">
            Hoy
          </button>
          <h3 className="ml-2 text-sm font-semibold capitalize text-slate-900">{title}</h3>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
          {(["dia", "semana", "mes"] as View[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1 capitalize cursor-pointer ${view === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
            >
              {v === "dia" ? "Día" : v === "semana" ? "Semana" : "Mes"}
            </button>
          ))}
        </div>
      </div>

      {view === "dia" ? (
        <div className="space-y-2 p-4">
          {(byDay.get(dayKey(a)) || []).length === 0 && <p className="py-8 text-center text-sm text-slate-500">No hay clases en vivo este día.</p>}
          {(byDay.get(dayKey(a)) || []).map((s) => pill(s, false))}
        </div>
      ) : (
        <div className={view === "mes" ? "overflow-x-auto" : undefined}>
          <div className={`grid ${view === "semana" ? "grid-cols-1 sm:grid-cols-7" : "grid-cols-7 min-w-[640px]"}`}>
            {view === "mes" && WD.map((w) => <div key={w} className="border-b border-slate-100 py-1.5 text-center text-[11px] font-medium text-slate-400">{w}</div>)}
            {days.map((d) => {
              const k = dayKey(d);
              const inMonth = view === "semana" || d.getUTCMonth() === a.getUTCMonth();
              const list = byDay.get(k) || [];
              return (
                <div key={k} className={`border-b border-r border-slate-100 p-1.5 ${inMonth ? "" : "bg-slate-50/60"}`} style={{ minHeight: view === "mes" ? 86 : 140 }}>
                  <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium">
                    {view === "semana" && <span className={`uppercase ${k === today ? "text-[#0a8fa8]" : "text-slate-400"}`}>{WD[(d.getUTCDay() + 6) % 7]}</span>}
                    <span className={k === today ? "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#0a8fa8] px-1 text-white" : inMonth ? "text-slate-600" : "text-slate-300"}>
                      {d.getUTCDate()}
                    </span>
                  </p>
                  <div className="space-y-1">
                    {view === "mes" ? (
                      <>
                        {list.slice(0, 2).map((s) => pill(s, true))}
                        {list.length > 2 && (
                          <button type="button" onClick={() => { setRef(k); setView("dia"); }} className="text-[11px] font-medium text-[#0a8fa8] cursor-pointer">
                            +{list.length - 2} más
                          </button>
                        )}
                      </>
                    ) : (
                      list.map((s) => pill(s, true))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
