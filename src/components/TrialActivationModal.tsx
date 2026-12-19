import React from "react";
import { LockKeyhole, MessageCircle, X, ArrowRight, Sparkles } from "lucide-react";

interface TrialActivationModalProps {
  open: boolean;
  onClose: () => void;
  fullName: string;
  assignedClassTitle?: string;
  onContinueClass?: () => void;
}

// Ventana única para cada intento de abrir contenido restringido. El servidor
// ya negó el recurso; esta pieza únicamente comunica el siguiente paso de una
// forma clara y consistente para el alumno.
export const TrialActivationModal: React.FC<TrialActivationModalProps> = ({
  open, onClose, fullName, assignedClassTitle, onContinueClass,
}) => {
  if (!open) return null;
  const message = `Hola, soy ${fullName}. Actualmente tengo una prueba gratuita y quiero activar mi cuenta completa en CAYCES.`;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="trial-lock-title">
      <section className="relative w-full max-w-2xl overflow-hidden rounded-[2rem] border border-white/15 bg-white shadow-2xl">
        <button type="button" onClick={onClose} aria-label="Cerrar" className="absolute right-4 top-4 z-20 rounded-xl bg-white/15 p-2 text-white transition-colors hover:bg-white/25"><X className="h-5 w-5" /></button>
        <div className="relative min-h-[250px] overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-6 sm:p-8">
          <div className="relative z-10 max-w-sm">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1.5 text-[10px] font-extrabold tracking-[0.14em] text-amber-200"><LockKeyhole className="h-3.5 w-3.5" /> CONTENIDO PREMIUM</span>
            <h2 id="trial-lock-title" className="mt-4 text-2xl font-black tracking-tight text-white sm:text-3xl">Activa tu cuenta completa</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">Este contenido forma parte de la experiencia completa de CAYCES. Activa tu cuenta para continuar aprendiendo y acceder a todas las clases, flashcards, casos, juegos y simulacros.</p>
          </div>
          <img src="/cayces-wolf-support.png" alt="Lobito CAYCES te acompaña" className="pointer-events-none absolute -bottom-12 -right-3 h-[285px] max-w-[52%] object-contain object-bottom drop-shadow-[0_18px_20px_rgba(0,0,0,0.45)] sm:-bottom-16 sm:right-5 sm:h-[350px]" />
        </div>
        <div className="space-y-3 p-5 sm:p-6">
          {assignedClassTitle && onContinueClass && <button type="button" onClick={onContinueClass} className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-3 text-sm font-extrabold text-emerald-800 transition-colors hover:bg-emerald-100"><ArrowRight className="h-4 w-4" /> Continuar viendo: {assignedClassTitle}</button>}
          <a href={`https://wa.me/51973020673?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16a34a] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/20 transition-all hover:-translate-y-0.5 hover:bg-[#15803d]"><MessageCircle className="h-5 w-5" /> Activar mi cuenta por WhatsApp <Sparkles className="h-4 w-4" /></a>
          <button type="button" onClick={onClose} className="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800">Seguir explorando la plataforma</button>
        </div>
      </section>
    </div>
  );
};
