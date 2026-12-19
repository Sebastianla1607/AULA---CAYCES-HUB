import React, { useState } from "react";
import {
  Layers3,
  Stethoscope,
  Gamepad2,
  ArrowLeft,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { FlashcardsView } from "./FlashcardsView";
import { H5PPlayerView } from "./H5PPlayerView";
import { ClinicalCasesPlayer } from "./ClinicalCasesPlayer";
import {
  FlashcardDeck,
  Flashcard,
  FlashcardTopic,
  H5PContent,
  ClinicalArea,
  ClinicalBatch,
} from "../types";

interface AprendeJugandoViewProps {
  token: string;
  decks: FlashcardDeck[];
  flashcardTopics: FlashcardTopic[];
  onReviewCard?: (deckId: string, card: Flashcard, known: boolean) => void;
  clinicalAreas: ClinicalArea[];
  clinicalBatches: ClinicalBatch[];
  h5pContents: H5PContent[];
  onUploadContent?: (content: H5PContent) => void;
  /** Si viene del Dashboard con un módulo específico, abre esa sección directamente */
  initialSection?: "tarjetas" | "casos" | "juegos";
}

type Section = "menu" | "tarjetas" | "casos" | "juegos";

export const AprendeJugandoView: React.FC<AprendeJugandoViewProps> = ({
  token,
  decks,
  flashcardTopics,
  onReviewCard,
  clinicalAreas,
  clinicalBatches,
  h5pContents,
  onUploadContent,
  initialSection,
}) => {
  const [section, setSection] = useState<Section>(initialSection ?? "menu");

  const sections = [
    {
      id: "tarjetas" as Section,
      title: "Tarjetas Didácticas",
      description: "Repasa y memoriza conceptos clave con flashcards de repetición espaciada.",
      icon: Layers3,
      grad: "from-amber-500 to-orange-400",
      badge: `${decks.reduce((a, d) => a + d.cards.length, 0)} tarjetas`,
      badgeCls: "bg-amber-50 text-amber-700 border border-amber-200",
    },
    {
      id: "casos" as Section,
      title: "Casos Clínicos",
      description: "Resuelve lotes de preguntas clínicas tipo ENAM con cronómetro y retroalimentación inmediata.",
      icon: Stethoscope,
      grad: "from-rose-600 to-red-500",
      badge: `${clinicalBatches.length} lotes`,
      badgeCls: "bg-rose-50 text-rose-700 border border-rose-200",
    },
    {
      id: "juegos" as Section,
      title: "Mini-Juegos",
      description: "Divierte y aprende con juegos interactivos: quizzes, arrastra y suelta y más.",
      icon: Gamepad2,
      grad: "from-violet-600 to-purple-500",
      badge: `${h5pContents.length} juegos`,
      badgeCls: "bg-violet-50 text-violet-700 border border-violet-200",
    },
  ];

  // ── TARJETAS ──────────────────────────────────────────────────────────────
  if (section === "tarjetas") {
    return (
      <div className="relative">
        <button
          onClick={() => setSection("menu")}
          className="mb-4 flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-amber-700 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Volver a Aprende Jugando
        </button>
        <FlashcardsView token={token} decks={decks} flashcardTopics={flashcardTopics} onReviewCard={onReviewCard} />
      </div>
    );
  }

  // ── CASOS CLÍNICOS ────────────────────────────────────────────────────────
  if (section === "casos") {
    return (
      <div className="relative">
        <button
          onClick={() => setSection("menu")}
          className="mb-4 flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-rose-700 transition-colors cursor-pointer z-10"
        >
          <ArrowLeft className="w-4 h-4" /> Volver a Aprende Jugando
        </button>
        <ClinicalCasesPlayer />
      </div>
    );
  }

  // ── MINI-JUEGOS ───────────────────────────────────────────────────────────
  if (section === "juegos") {
    return (
      <div className="relative">
        <button
          onClick={() => setSection("menu")}
          className="mb-4 flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-violet-700 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Volver a Aprende Jugando
        </button>
        <H5PPlayerView contents={h5pContents} onUploadContent={onUploadContent} />
      </div>
    );
  }

  // ── MENÚ PRINCIPAL ────────────────────────────────────────────────────────
  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-850 to-violet-950 p-6 md:p-8 text-white border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-violet-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 -mb-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-300 text-xs font-semibold">
            <Gamepad2 className="w-3.5 h-3.5" />
            Aprende Jugando
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Entrena jugando</h1>
          <p className="text-slate-300 text-sm leading-relaxed max-w-2xl">
            Elige una sección: repasa con tarjetas didácticas, resuelve casos clínicos con cronómetro o
            diviértete con los mini-juegos.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {sections.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.id}
              onClick={() => setSection(s.id)}
              className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
            >
              <div className={`relative h-28 bg-gradient-to-br ${s.grad} p-5 flex items-start justify-between`}>
                <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                  <Icon className="w-6 h-6" />
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${s.badgeCls}`}>
                  {s.badge}
                </span>
                <div className="absolute -bottom-5 right-5 w-10 h-10 rounded-2xl bg-white shadow-md flex items-center justify-center border border-slate-100 group-hover:bg-slate-50">
                  <ChevronRight className="w-5 h-5 text-slate-500 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
              <div className="p-5 pt-8 flex flex-col flex-1 space-y-3">
                <h3 className="text-lg font-extrabold text-slate-900 leading-snug">{s.title}</h3>
                <p className="text-xs text-slate-500 leading-relaxed">{s.description}</p>
                <button className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-auto">
                  <Sparkles className="w-3.5 h-3.5" /> Entrar
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
