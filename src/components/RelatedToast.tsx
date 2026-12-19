import React, { useEffect, useRef, useState } from "react";
import { BookOpenCheck, Compass, Landmark, PlayCircle, X } from "lucide-react";
import type { Suggestion } from "../lib/related";

// Ventana emergente "Continúa tu ruta": aparece unos segundos con sugerencias
// del mismo tema en otras secciones. Se cierra sola, con la X o al elegir una.
const DURATION_MS = 12000;
const OFF_KEY = "cayces_rutas_off";

export const rutasDesactivadas = () => {
  try {
    return localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return false;
  }
};

const kindMeta = {
  clase: { label: "Clase", icon: PlayCircle, cls: "bg-cyan-50 text-cyan-700" },
  normateca: { label: "Normateca", icon: BookOpenCheck, cls: "bg-sky-50 text-sky-800" },
  ruta: { label: "Normas MINSA", icon: Landmark, cls: "bg-emerald-50 text-emerald-700" },
} as const;

interface Props {
  topic: string;
  items: Suggestion[];
  onOpen: (s: Suggestion) => void;
  onClose: () => void;
}

export const RelatedToast: React.FC<Props> = ({ topic, items, onOpen, onClose }) => {
  const [paused, setPaused] = useState(false);
  const [left, setLeft] = useState(DURATION_MS);
  const last = useRef(Date.now());

  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      const dt = now - last.current;
      last.current = now;
      if (paused) return;
      setLeft((l) => {
        const n = l - dt;
        if (n <= 0) onClose();
        return n;
      });
    }, 200);
    return () => clearInterval(t);
  }, [paused, onClose]);

  const turnOff = () => {
    try {
      localStorage.setItem(OFF_KEY, "1");
    } catch {}
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-label="Sugerencias de estudio"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="fixed bottom-4 right-4 z-[60] w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl animate-[fadeSlideIn_.35s_ease-out]"
    >
      <div className="flex items-start gap-3 bg-gradient-to-r from-[#174063] to-[#00B9D3] px-4 py-3 text-white">
        <Compass className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-white/80">Continúa tu ruta</p>
          <p className="text-sm font-black leading-snug">{topic}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar sugerencias" className="rounded-lg p-1 text-white/90 hover:bg-white/15">
          <X className="h-4 w-4" />
        </button>
      </div>
      <ul className="divide-y divide-slate-100">
        {items.map((s) => {
          const meta = kindMeta[s.item.kind];
          const Icon = meta.icon;
          return (
            <li key={s.item.key}>
              <button
                type="button"
                onClick={() => onOpen(s)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50"
              >
                <span className={`shrink-0 rounded-lg p-1.5 ${meta.cls}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-slate-800">{s.item.title}</span>
                  <span className="text-[11px] font-semibold text-slate-400">{meta.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between px-4 py-2 text-[11px]">
        <button type="button" onClick={turnOff} className="font-semibold text-slate-400 hover:text-slate-600">
          No mostrar más sugerencias
        </button>
        <span className="text-slate-300">{paused ? "En pausa" : `${Math.ceil(Math.max(left, 0) / 1000)} s`}</span>
      </div>
      <div className="h-1 bg-slate-100">
        <div className="h-full bg-[#00B9D3] transition-[width] duration-200" style={{ width: `${(Math.max(left, 0) / DURATION_MS) * 100}%` }} />
      </div>
    </div>
  );
};
