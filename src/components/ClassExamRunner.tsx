import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FileQuestion,
  CheckCircle,
  XCircle,
  MinusCircle,
  Trophy,
  ClipboardCheck,
  BookOpenCheck,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";
import { ClassExam, ClassExamResult, SimulacroQuestionResult } from "../types";

interface ClassExamRunnerProps {
  exam: ClassExam;
  className: string;
  existingHistory: ClassExamResult[];
  onResult: (result: ClassExamResult) => void;
  onBack: () => void;
}

type Phase = "intro" | "running" | "result";

// ⏱️ EXAMEN DE CLASE = 60 segundos por pregunta (NO cambiar)
const QUESTION_TIME_MS = 60 * 1000;
const QUESTION_TIME_SECONDS = 60;

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function motivationalMessage(pct: number): string {
  if (pct === 100) return "🏆 ¡Perfecto! ¡Dominio absoluto!";
  if (pct >= 90) return "🏆 ¡Excelente trabajo! Lo hiciste muy bien.";
  if (pct >= 80) return "🔥 ¡Muy bien! Sigue así.";
  if (pct >= 60) return "💪 ¡Buen trabajo! Continúa reforzando tus conocimientos.";
  return "📚 Sigue repasando. Cada intento es una oportunidad para mejorar.";
}

export const ClassExamRunner: React.FC<ClassExamRunnerProps> = ({
  exam,
  className,
  existingHistory,
  onResult,
  onBack,
}) => {
  const [phase, setPhase] = useState<Phase>("intro");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [lastResult, setLastResult] = useState<ClassExamResult | null>(null);
  const [detailIndex, setDetailIndex] = useState<number | null>(null);

  // Feedback visual por pregunta
  const [feedbackState, setFeedbackState] = useState<"none" | "correct" | "incorrect">("none");
  const [correctAnswerLabel, setCorrectAnswerLabel] = useState<string>("");

  // Timer
  const [running, setRunning] = useState(false);
  const [endTime, setEndTime] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const finishedRef = useRef(false);
  const advancingRef = useRef(false);

  const totalQuestions = exam.questions.length;
  const currentQuestion = exam.questions[currentIndex];

  const remaining =
    running && endTime ? Math.max(0, Math.ceil((endTime - Date.now()) / 1000)) : QUESTION_TIME_SECONDS;

  // Tick del reloj
  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(iv);
  }, [running]);

  // Auto-avanzar cuando se acabe el tiempo
  useEffect(() => {
    if (!running || remaining > 0 || advancingRef.current) return;
    advancingRef.current = true;
    // pequeño delay para que se vea el 00:00
    setTimeout(() => {
      advancingRef.current = false;
      if (currentIndex < totalQuestions - 1) {
        setFeedbackState("none");
        setCurrentIndex((prev) => prev + 1);
        const now = Date.now();
        setEndTime(now + QUESTION_TIME_MS);
      } else {
        doFinalize();
      }
    }, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, running]);

  const startExam = () => {
    finishedRef.current = false;
    advancingRef.current = false;
    setAnswers({});
    setCurrentIndex(0);
    setFeedbackState("none");
    setLastResult(null);
    const now = Date.now();
    setStartTime(now);
    setEndTime(now + QUESTION_TIME_MS);
    setRunning(true);
    setPhase("running");
  };

  const selectAnswer = (value: string) => {
    if (phase !== "running" || feedbackState !== "none") return;
    const q = exam.questions[currentIndex];
    setAnswers((prev) => ({ ...prev, [q.id]: value }));
    const isCorrect = value === q.correctAnswer;
    setFeedbackState(isCorrect ? "correct" : "incorrect");
    setCorrectAnswerLabel(q.correctAnswer || "");
    // Auto-avanzar tras el feedback (1.5 s)
    setTimeout(() => {
      setFeedbackState("none");
      if (currentIndex < totalQuestions - 1) {
        setCurrentIndex((prev) => prev + 1);
        const now = Date.now();
        setEndTime(now + QUESTION_TIME_MS);
      } else {
        doFinalize();
      }
    }, 1500);
  };

  const buildResult = (): ClassExamResult => {
    const total = exam.questions.length;
    const correctCount = exam.questions.reduce(
      (acc, q) => acc + (answers[q.id] === q.correctAnswer ? 1 : 0),
      0
    );
    const answeredCount = exam.questions.filter((q) => answers[q.id] !== undefined).length;
    const incorrectCount = answeredCount - correctCount;
    const unansweredCount = total - answeredCount;
    const percentage = Math.round((correctCount / total) * 100);
    const elapsed = startTime ? Math.max(0, Math.round((Date.now() - startTime) / 1000)) : 0;
    const timeUsed = Math.min(totalQuestions * QUESTION_TIME_SECONDS, elapsed);

    const questionResults: SimulacroQuestionResult[] = exam.questions.map((q) => {
      const userAnswer = answers[q.id] !== undefined ? answers[q.id] : null;
      const isCorrect = userAnswer !== null && userAnswer === q.correctAnswer;
      return {
        questionId: q.id,
        prompt: q.prompt,
        userAnswer,
        correctAnswer: q.correctAnswer || "",
        isCorrect,
        timeSpentSeconds: QUESTION_TIME_SECONDS,
        explanation: q.explanation,
        legalBasis: q.legalBasis,
        thematicArea: q.thematicArea,
      };
    });

    return {
      classExamId: exam.id,
      classId: exam.classId,
      className,
      score: correctCount,
      totalQuestions: total,
      correctCount,
      incorrectCount,
      unansweredCount,
      percentage,
      timeUsedSeconds: timeUsed,
      passed: percentage >= 60,
      completedAt: new Date().toISOString(),
      questionResults,
    };
  };

  const doFinalize = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setRunning(false);
    const result = buildResult();
    setLastResult(result);
    setPhase("result");
    onResult(result);
    window.scrollTo(0, 0);
  };

  const bestScore = existingHistory.length
    ? Math.max(...existingHistory.map((r) => r.percentage))
    : null;

  const danger = remaining <= 10;

  // ============ INTRO ============
  if (phase === "intro") {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-emerald-600 transition-colors mb-6"
        >
          <ChevronLeft className="w-4 h-4" /> Volver a la clase
        </button>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-slate-900 to-indigo-900 px-8 py-7 text-white">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
                <ClipboardCheck className="w-6 h-6 text-indigo-300" />
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest text-indigo-300 font-bold">
                  Examen de la clase
                </p>
                <h1 className="text-xl font-black tracking-tight">{exam.title || className}</h1>
              </div>
            </div>
            {exam.description && (
              <p className="text-sm text-white/75 mt-2">{exam.description}</p>
            )}
          </div>

          <div className="px-8 py-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50 rounded-xl p-4 text-center border border-slate-200">
                <FileQuestion className="w-6 h-6 text-indigo-500 mx-auto mb-1.5" />
                <p className="text-2xl font-black text-slate-900">{totalQuestions}</p>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">preguntas</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4 text-center border border-slate-200">
                <Clock className="w-6 h-6 text-indigo-500 mx-auto mb-1.5" />
                <p className="text-2xl font-black text-slate-900">1:00</p>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">min por pregunta</p>
              </div>
            </div>

            <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 text-sm text-indigo-800 space-y-1.5">
              <p className="font-bold text-indigo-900 mb-2">📌 Instrucciones</p>
              <p>• Tienes <strong>1 minuto</strong> por pregunta. Al agotarse, avanzas automáticamente.</p>
              <p>• Al responder, recibirás feedback inmediato (verde ✅ / rojo ❌).</p>
              <p>• Completa todas las preguntas para ver tu resultado.</p>
              <p>• <strong>Prepárate para demostrar lo aprendido.</strong></p>
            </div>

            {bestScore !== null && (
              <div className="flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
                <Trophy className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-amber-900">
                    Mejor puntaje anterior: {bestScore}%
                  </p>
                  <p className="text-xs text-amber-700">{existingHistory.length} intento(s) previo(s)</p>
                </div>
              </div>
            )}

            <button
              onClick={startExam}
              className="w-full py-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-base shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2"
            >
              🚀 EMPEZAR EXAMEN
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============ RUNNING ============
  if (phase === "running" && currentQuestion) {
    const progressPct = Math.round((currentIndex / totalQuestions) * 100);
    const answeredId = answers[currentQuestion.id];

    return (
      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Barra superior */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <span className="text-sm font-bold text-slate-600">
            Pregunta {currentIndex + 1} de {totalQuestions}
          </span>
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black tabular-nums text-sm border ${
              danger
                ? "bg-red-50 text-red-700 border-red-200 animate-pulse"
                : "bg-slate-100 text-slate-700 border-slate-200"
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatTime(remaining)}
          </div>
        </div>

        {/* Progreso */}
        <div className="mb-5">
          <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-400 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-400 font-semibold mt-1 text-right">{progressPct}% completado</p>
        </div>

        {/* Feedback visual */}
        {feedbackState !== "none" && (
          <div
            className={`mb-4 rounded-xl px-5 py-3 border-2 font-bold text-sm flex items-center gap-2 transition-all ${
              feedbackState === "correct"
                ? "bg-emerald-50 border-emerald-400 text-emerald-800"
                : "bg-red-50 border-red-400 text-red-800"
            }`}
          >
            {feedbackState === "correct" ? (
              <>
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                🟢 ¡Correcto!
              </>
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                  🔴 Incorrecto
                </div>
                <p className="text-xs mt-1 font-semibold">
                  Respuesta correcta: <strong>{correctAnswerLabel}</strong>
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tarjeta de pregunta */}
        <div key={currentQuestion.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-6">
            <p className="text-base font-semibold text-slate-800 leading-relaxed mb-6">
              {currentQuestion.prompt}
            </p>

            <div className="space-y-3">
              {(currentQuestion.options || []).map((opt) => {
                const isSelected = answeredId === opt;
                const isCorrect = opt === currentQuestion.correctAnswer;
                const showResult = feedbackState !== "none";

                let cls =
                  "w-full text-left px-5 py-4 rounded-xl border-2 transition-all flex items-start gap-3 ";
                if (!showResult) {
                  cls += isSelected
                    ? "border-indigo-500 bg-indigo-50 text-indigo-900"
                    : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 cursor-pointer";
                } else {
                  if (isCorrect) {
                    cls += "border-emerald-500 bg-emerald-50 text-emerald-900";
                  } else if (isSelected && !isCorrect) {
                    cls += "border-red-400 bg-red-50 text-red-900";
                  } else {
                    cls += "border-slate-100 bg-slate-50 text-slate-400";
                  }
                }

                return (
                  <button
                    key={opt}
                    onClick={() => selectAnswer(opt)}
                    disabled={feedbackState !== "none"}
                    className={cls}
                  >
                    <span
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs font-black shrink-0 mt-0.5 ${
                        showResult && isCorrect
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : showResult && isSelected && !isCorrect
                          ? "border-red-500 bg-red-500 text-white"
                          : isSelected
                          ? "border-indigo-500 bg-indigo-500 text-white"
                          : "border-slate-300 text-slate-500"
                      }`}
                    >
                      {String.fromCharCode(65 + (currentQuestion.options || []).indexOf(opt))}
                    </span>
                    <span className="text-sm leading-relaxed">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 font-semibold">
            {feedbackState !== "none"
              ? "Avanzando a la siguiente pregunta…"
              : `Tiempo restante: ${formatTime(remaining)} — Al agotarse avanza automáticamente.`}
          </div>
        </div>
      </div>
    );
  }

  // ============ RESULT ============
  if (phase === "result" && lastResult) {
    const { correctCount, incorrectCount, unansweredCount, percentage, totalQuestions: total } = lastResult;

    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        {/* Encabezado */}
        <div
          className={`rounded-2xl p-8 text-white shadow-lg mb-6 ${
            percentage >= 85
              ? "bg-gradient-to-r from-emerald-700 to-teal-600"
              : percentage >= 60
              ? "bg-gradient-to-r from-indigo-700 to-blue-600"
              : "bg-gradient-to-r from-rose-700 to-red-600"
          }`}
        >
          <div className="text-center">
            <p className="text-[11px] uppercase tracking-widest font-bold text-white/70 mb-2">
              🎉 EXAMEN TERMINADO
            </p>
            <p className="text-5xl font-black tabular-nums mb-2">
              {correctCount}/{total}
            </p>
            <p className="text-white/90 font-bold text-lg">{motivationalMessage(percentage)}</p>
          </div>
        </div>

        {/* Resumen */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center">
            <CheckCircle className="w-6 h-6 text-emerald-600 mx-auto mb-1" />
            <p className="text-2xl font-black text-emerald-700 tabular-nums">{correctCount}</p>
            <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Correctas</p>
          </div>
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-center">
            <XCircle className="w-6 h-6 text-red-600 mx-auto mb-1" />
            <p className="text-2xl font-black text-red-700 tabular-nums">{incorrectCount}</p>
            <p className="text-[10px] font-bold text-red-600 uppercase tracking-wider">Incorrectas</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center">
            <MinusCircle className="w-6 h-6 text-slate-500 mx-auto mb-1" />
            <p className="text-2xl font-black text-slate-700 tabular-nums">{unansweredCount}</p>
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Sin resp.</p>
          </div>
        </div>

        {/* Puntaje */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 mb-6 text-center">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Puntaje final</p>
          <p className="text-4xl font-black text-slate-900 tabular-nums">
            {correctCount}/{total}
          </p>
          <p className="text-sm text-slate-500 mt-1">
            Tiempo usado: {formatTime(lastResult.timeUsedSeconds)}
          </p>
        </div>

        {/* Revisión de respuestas */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              <BookOpenCheck className="w-5 h-5 text-indigo-600" /> Revisión de respuestas
            </h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {lastResult.questionResults.map((r, i) => (
              <button
                key={r.questionId}
                onClick={() => setDetailIndex(i)}
                className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-slate-50 transition-colors"
              >
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-black ${
                    r.isCorrect ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                  }`}
                >
                  {i + 1}
                </span>
                <span className="flex-1 text-sm text-slate-700 line-clamp-1">{r.prompt}</span>
                <span className={`text-[10px] font-bold ${r.isCorrect ? "text-emerald-600" : "text-red-600"}`}>
                  {r.isCorrect ? "✓" : "✗"}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Botones */}
        <div className="flex gap-3">
          <button
            onClick={onBack}
            className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition-colors"
          >
            <ChevronLeft className="w-4 h-4 inline mr-1" /> Volver a la clase
          </button>
          <button
            onClick={startExam}
            className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md shadow-indigo-600/20 transition-colors flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Reintentar examen
          </button>
        </div>

        {/* Modal de detalle */}
        {detailIndex !== null && lastResult.questionResults[detailIndex] && (
          <ResultDetailModal
            item={lastResult.questionResults[detailIndex]}
            index={detailIndex}
            total={lastResult.questionResults.length}
            onClose={() => setDetailIndex(null)}
            onPrev={() => setDetailIndex((d) => (d === null ? null : Math.max(0, d - 1)))}
            onNext={() =>
              setDetailIndex((d) =>
                d === null ? null : Math.min(lastResult.questionResults.length - 1, d + 1)
              )
            }
          />
        )}
      </div>
    );
  }

  return null;
};

// Modal de detalle de respuesta
interface ModalProps {
  item: SimulacroQuestionResult;
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

function ResultDetailModal({ item, index, total, onClose, onPrev, onNext }: ModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[88vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Pregunta {index + 1} de {total}
          </span>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-black"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-5 flex-1 overflow-y-auto space-y-4">
          <p className="text-sm font-semibold text-slate-800 leading-relaxed">{item.prompt}</p>

          <div
            className={`flex items-start gap-3 p-4 rounded-xl border-2 ${
              item.isCorrect ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"
            }`}
          >
            {item.isCorrect ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
            ) : (
              <XCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
            )}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Tu respuesta</p>
              <p className="text-sm font-semibold text-slate-800">
                {item.userAnswer ?? (
                  <span className="text-red-500 italic">Sin respuesta (tiempo agotado)</span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-xl border-2 border-emerald-200 bg-emerald-50">
            <CheckCircle className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Respuesta correcta</p>
              <p className="text-sm font-semibold text-emerald-800">{item.correctAnswer}</p>
            </div>
          </div>

          {item.explanation && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Explicación</p>
              <p className="text-sm text-slate-700 leading-relaxed">{item.explanation}</p>
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-between">
          <button
            onClick={onPrev}
            disabled={index === 0}
            className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold disabled:opacity-40 transition-colors"
          >
            ← Anterior
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
          >
            Cerrar
          </button>
          <button
            onClick={onNext}
            disabled={index === total - 1}
            className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold disabled:opacity-40 transition-colors"
          >
            Siguiente →
          </button>
        </div>
      </div>
    </div>
  );
}
