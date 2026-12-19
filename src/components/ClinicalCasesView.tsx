import React, { useState } from "react";
import {
  Stethoscope,
  ChevronLeft,
  ChevronRight,
  Clock,
  Award,
  Check,
  X,
  ArrowLeft,
  BookOpen,
  User,
  Activity,
  Trophy,
  Gauge,
  Target,
  GraduationCap,
  Scale,
  RotateCcw,
  HeartPulse,
  Sparkles,
} from "lucide-react";
import { ClinicalCase } from "../types";

interface ClinicalCasesViewProps {
  cases: ClinicalCase[];
  onFinishCase?: (clinicalCase: ClinicalCase, score: number) => void;
}

const diffStyles: Record<string, { badge: string; hero: string; btn: string; text: string; bar: string; chip: string }> = {
  Basico: {
    badge: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    hero: "from-emerald-600 to-teal-500",
    btn: "bg-emerald-600 hover:bg-emerald-700",
    text: "text-emerald-700",
    bar: "bg-gradient-to-r from-emerald-500 to-teal-400",
    chip: "bg-emerald-100 text-emerald-700",
  },
  Intermedio: {
    badge: "bg-amber-50 text-amber-700 border border-amber-200",
    hero: "from-amber-500 to-orange-400",
    btn: "bg-amber-600 hover:bg-amber-700",
    text: "text-amber-700",
    bar: "bg-gradient-to-r from-amber-500 to-orange-400",
    chip: "bg-amber-100 text-amber-700",
  },
  Avanzado: {
    badge: "bg-rose-50 text-rose-700 border border-rose-200",
    hero: "from-rose-600 to-red-500",
    btn: "bg-rose-600 hover:bg-rose-700",
    text: "text-rose-700",
    bar: "bg-gradient-to-r from-rose-500 to-red-400",
    chip: "bg-rose-100 text-rose-700",
  },
};

export const ClinicalCasesView: React.FC<ClinicalCasesViewProps> = ({ cases, onFinishCase }) => {
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [showFeedback, setShowFeedback] = useState(false);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [result, setResult] = useState<number | null>(null);

  const activeCase = cases.find((c) => c.id === activeCaseId) || null;

  const handleStartCase = (id: string) => {
    setActiveCaseId(id);
    setStepIndex(0);
    setAnswers({});
    setSelectedAnswer(null);
    setShowFeedback(false);
    setSessionCorrect(0);
    setResult(null);
  };

  const handleExitCase = () => {
    setActiveCaseId(null);
    setResult(null);
  };

  const questionSteps = activeCase ? activeCase.steps.filter((s) => s.type === "question") : [];
  const currentQuestion = questionSteps[stepIndex];

  const handleAnswer = (option: string) => {
    if (showFeedback) return;
    setSelectedAnswer(option);
    setShowFeedback(true);
    if (option === currentQuestion.correctAnswer) {
      setSessionCorrect((c) => c + 1);
    }
  };

  const handleNextStep = () => {
    if (!activeCase || !currentQuestion) return;
    if (selectedAnswer) {
      setAnswers((prev) => ({ ...prev, [currentQuestion.id]: selectedAnswer }));
    }
    if (stepIndex < questionSteps.length - 1) {
      setStepIndex(stepIndex + 1);
      setSelectedAnswer(null);
      setShowFeedback(false);
    } else {
      const total = questionSteps.length;
      const score = Math.round((sessionCorrect / total) * 100);
      if (onFinishCase) onFinishCase(activeCase, score);
      setResult(score);
    }
  };

  const totalCases = cases.length;
  const completedCases = cases.filter((c) => c.isCompleted).length;
  const avgScore = cases.length
    ? Math.round(cases.reduce((a, c) => a + (c.score || 0), 0) / cases.length)
    : 0;

  // Pantalla de resultado final
  if (activeCase && result !== null) {
    const diff = diffStyles[activeCase.difficulty] || diffStyles.Basico;
    const correctCount = Math.round((result / 100) * questionSteps.length);
    return (
      <div className="max-w-3xl mx-auto pb-12 space-y-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-850 to-emerald-950 p-8 text-white shadow-xl">
          <div className="absolute top-0 right-0 -mt-16 -mr-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none"></div>
          <div className="relative z-10 space-y-5 text-center">
            <div className="mx-auto w-20 h-20 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center">
              <Trophy className="w-10 h-10 text-amber-300" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">Caso resuelto</h2>
              <p className="text-slate-300 text-sm mt-1">{activeCase.title}</p>
            </div>
            <div className="flex items-center justify-center gap-8">
              <div className="text-center">
                <p className="text-4xl font-black">{result}%</p>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mt-1">Puntaje</p>
              </div>
              <div className="w-px h-12 bg-white/15"></div>
              <div className="text-center">
                <p className="text-4xl font-black">{correctCount}/{questionSteps.length}</p>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mt-1">Correctas</p>
              </div>
              <div className="w-px h-12 bg-white/15"></div>
              <div className="text-center">
                <p className="text-4xl font-black text-amber-300">+{activeCase.score !== undefined && activeCase.score > 0 ? activeCase.score : result}</p>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mt-1">Puntos</p>
              </div>
            </div>
            <div className="h-2 rounded-full bg-white/20 overflow-hidden">
              <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${result}%` }} />
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => handleStartCase(activeCase.id)}
                className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" /> Repetir caso
              </button>
              <button
                onClick={handleExitCase}
                className="px-5 py-2.5 rounded-xl bg-black/25 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-black/35 cursor-pointer transition-colors"
              >
                Ver más casos
              </button>
            </div>
          </div>
        </div>

        {/* Diagnóstico y tratamiento */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Stethoscope className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">Diagnóstico final</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{activeCase.finalDiagnosis}</p>
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3">
              <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider mb-1">Manejo / Tratamiento</p>
              <p className="text-xs text-emerald-900 font-medium leading-relaxed">{activeCase.treatment}</p>
            </div>
          </div>
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                <Target className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">Objetivos de aprendizaje</h3>
            </div>
            <ul className="space-y-2">
              {activeCase.learningObjectives.map((o, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-slate-600">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{o}</span>
                </li>
              ))}
            </ul>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Scale className="w-3 h-3" /> Base legal
              </p>
              {activeCase.legalBasis.map((l) => (
                <p key={l} className="text-[11px] text-slate-600 font-semibold">{l}</p>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Lista de casos
  if (!activeCase || !currentQuestion) {
    return (
      <div className="space-y-8 max-w-7xl mx-auto pb-12">
        {/* Header */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-850 to-rose-950 p-6 md:p-8 text-white border border-slate-800 shadow-xl">
          <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-rose-500/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute bottom-0 left-1/4 -mb-24 w-72 h-72 bg-teal-500/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold">
                <Stethoscope className="w-3.5 h-3.5" />
                Aprendizaje Basado en Casos
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Casos Clínicos</h1>
              <p className="text-slate-300 text-sm leading-relaxed">
                Enfrenta situaciones reales de la práctica en IPRESS del primer nivel. Toma decisiones paso a paso y aprende del feedback normativo.
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
                <div className="p-2 rounded-xl bg-rose-500/20 text-rose-300">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Casos</p>
                  <p className="text-lg font-extrabold text-white">{totalCases}</p>
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Completados</p>
                  <p className="text-lg font-extrabold text-white">{completedCases}</p>
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300">
                  <Gauge className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Promedio</p>
                  <p className="text-lg font-extrabold text-white">{avgScore}%</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Cases Grid */}
        <div>
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Casos disponibles</h2>
              <p className="text-sm text-slate-500 mt-0.5">Elige un caso y pon a prueba tu criterio clínico.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {cases.map((c) => {
              const diff = diffStyles[c.difficulty] || diffStyles.Basico;
              return (
                <div
                  key={c.id}
                  className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                  onClick={() => handleStartCase(c.id)}
                >
                  {/* Encabezado por dificultad */}
                  <div className={`relative h-24 bg-gradient-to-br ${diff.hero} p-5 flex items-start justify-between`}>
                    <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                      <User className="w-6 h-6" />
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm ${diff.text}`}>
                      {c.difficulty}
                    </span>
                    {c.isCompleted && (
                      <span className="absolute top-3 right-20 flex items-center gap-1 text-[10px] font-extrabold text-white bg-black/25 backdrop-blur-sm px-2 py-1 rounded-full">
                        <Trophy className="w-3 h-3 text-amber-300" /> {c.score}%
                      </span>
                    )}
                    <div className="absolute -bottom-5 left-5 w-10 h-10 rounded-2xl bg-white shadow-md flex items-center justify-center border border-slate-100">
                      <HeartPulse className={`w-5 h-5 ${diff.text}`} />
                    </div>
                  </div>

                  <div className="p-5 pt-8 flex flex-col flex-1 space-y-4">
                    <div className="space-y-1.5">
                      <h3 className="text-base font-extrabold text-slate-900 leading-snug group-hover:text-slate-700 transition-colors">
                        {c.title}
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{c.description}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{c.segmentation}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{c.thematicArea}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Paciente</p>
                        <p className="text-xs font-extrabold text-slate-800 mt-0.5">
                          {c.patientInfo.age} años ({c.patientInfo.gender})
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Preguntas</p>
                        <p className="text-xs font-extrabold text-slate-800 mt-0.5">
                          {c.steps.filter((s) => s.type === "question").length}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                      <span className="flex items-center gap-1">
                        <Activity className="w-3.5 h-3.5" /> {c.patientInfo.chiefComplaint.length > 34 ? `${c.patientInfo.chiefComplaint.slice(0, 34)}...` : c.patientInfo.chiefComplaint}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <Clock className="w-3.5 h-3.5" /> {c.estimatedMinutes} min
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartCase(c.id);
                      }}
                      className={`w-full py-2.5 rounded-xl ${diff.btn} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-auto`}
                    >
                      {c.isCompleted ? (
                        <><RotateCcw className="w-3.5 h-3.5" /> Repetir Caso</>
                      ) : (
                        <><Sparkles className="w-3.5 h-3.5" /> Resolver Caso</>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Modo de resolución del caso
  const patient = activeCase.patientInfo;
  const diff = diffStyles[activeCase.difficulty] || diffStyles.Basico;
  const progressPct = Math.round(((stepIndex + 1) / questionSteps.length) * 100);
  const runningScore = questionSteps.length ? Math.round((sessionCorrect / questionSteps.length) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto pb-12 space-y-6">
      {/* Barra superior */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          onClick={handleExitCase}
          className="text-xs font-bold text-slate-500 hover:text-rose-700 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Salir del caso
        </button>
        <div className="text-center">
          <p className="text-sm font-extrabold text-slate-900 leading-tight">{activeCase.title}</p>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${diff.badge}`}>{activeCase.difficulty}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${diff.chip} flex items-center gap-1`}>
            <Gauge className="w-3 h-3" /> {runningScore}%
          </span>
          <span className="text-xs font-semibold text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> {activeCase.estimatedMinutes} min
          </span>
        </div>
      </div>

      {/* Progreso */}
      <div className="space-y-1.5">
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full rounded-full ${diff.bar} transition-all duration-300`} style={{ width: `${progressPct}%` }} />
        </div>
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
          <span>Pregunta {stepIndex + 1} de {questionSteps.length}</span>
          <span className="flex items-center gap-1">
            <Award className="w-3 h-3" /> +{questionSteps.reduce((a, s) => a + s.points, 0)} pts en juego
          </span>
        </div>
      </div>

      {/* Ficha del paciente */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className={`bg-gradient-to-r ${diff.hero} px-6 py-3 flex items-center justify-between`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center font-extrabold text-lg">
              {patient.age}
            </div>
            <div>
              <p className="text-sm font-extrabold text-white">
                Paciente {patient.gender === "F" ? "mujer" : "hombre"}, {patient.age} años
              </p>
              <p className="text-[11px] text-white/80 font-semibold">{patient.chiefComplaint}</p>
            </div>
          </div>
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-black/20 text-white backdrop-blur-sm">
            Ficha clínica
          </span>
        </div>
        <div className="p-5 space-y-4">
          {patient.vitalSigns && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {Object.entries(patient.vitalSigns).map(([k, v]) => (
                <div key={k} className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-center">
                  <p className="text-[10px] font-bold uppercase text-slate-400">{k}</p>
                  <p className="text-sm font-extrabold text-slate-800 mt-0.5">{v}</p>
                </div>
              ))}
            </div>
          )}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1 flex items-center gap-1">
              <Activity className="w-3 h-3" /> Historia
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">{patient.history}</p>
          </div>
        </div>
      </div>

      {/* Pregunta */}
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className={`w-9 h-9 rounded-xl ${diff.chip} flex items-center justify-center shrink-0`}>
            <Stethoscope className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{currentQuestion.title}</span>
            <h3 className="text-lg font-extrabold text-slate-900 mt-0.5 leading-snug">{currentQuestion.content}</h3>
            {currentQuestion.question && (
              <p className="text-sm font-bold text-slate-700 mt-2">{currentQuestion.question}</p>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {currentQuestion.options?.map((option, idx) => {
            const isSelected = selectedAnswer === option;
            const isCorrect = option === currentQuestion.correctAnswer;
            const showCorrect = showFeedback && isCorrect;
            const showWrong = showFeedback && isSelected && !isCorrect;

            return (
              <button
                key={option}
                onClick={() => handleAnswer(option)}
                disabled={showFeedback}
                className={`w-full text-left p-3.5 rounded-2xl border text-xs font-semibold transition-all cursor-pointer disabled:cursor-default ${
                  showCorrect
                    ? "bg-emerald-50 border-emerald-400 text-emerald-800 shadow-sm"
                    : showWrong
                    ? "bg-red-50 border-red-400 text-red-700 shadow-sm"
                    : isSelected
                    ? "bg-rose-50 border-rose-400 text-rose-800"
                    : "bg-slate-50 border-slate-200 hover:border-rose-400 hover:bg-white text-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="leading-relaxed">
                    <span className={`inline-flex items-center justify-center w-5 h-5 rounded-lg text-[10px] font-extrabold mr-2 ${showCorrect ? "bg-emerald-600 text-white" : showWrong ? "bg-red-500 text-white" : "bg-slate-200 text-slate-600"}`}>
                      {String.fromCharCode(65 + idx)}
                    </span>
                    {option}
                  </span>
                  {showCorrect && <Check className="w-4 h-4 shrink-0" />}
                  {showWrong && <X className="w-4 h-4 shrink-0" />}
                </div>
              </button>
            );
          })}
        </div>

        {showFeedback && (
          <div
            className={`rounded-2xl p-4 space-y-2 ${
              selectedAnswer === currentQuestion.correctAnswer
                ? "bg-emerald-50 border border-emerald-200"
                : "bg-red-50 border border-red-200"
            }`}
          >
            {selectedAnswer === currentQuestion.correctAnswer ? (
              <p className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
                <Award className="w-4 h-4" /> ¡Correcto! +{currentQuestion.points} puntos
              </p>
            ) : (
              <p className="text-xs font-extrabold text-red-600 flex items-center gap-1.5">
                <X className="w-4 h-4" /> Incorrecto. La respuesta correcta es: <span className="font-bold">{currentQuestion.correctAnswer}</span>
              </p>
            )}
            {currentQuestion.explanation && (
              <p className="text-xs text-slate-600 leading-relaxed">{currentQuestion.explanation}</p>
            )}
            {currentQuestion.legalBasis && (
              <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                <BookOpen className="w-3 h-3" /> Fundamento: {currentQuestion.legalBasis}
              </p>
            )}
          </div>
        )}

        {showFeedback && (
          <button
            onClick={handleNextStep}
            className={`w-full py-3 rounded-xl ${diff.btn} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer`}
          >
            {stepIndex < questionSteps.length - 1 ? (
              <>Siguiente pregunta <ChevronRight className="w-4 h-4" /></>
            ) : (
              <>Ver resultado final <GraduationCap className="w-4 h-4" /></>
            )}
          </button>
        )}
      </div>
    </div>
  );
};