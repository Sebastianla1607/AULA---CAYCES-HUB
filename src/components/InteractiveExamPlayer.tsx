import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Sparkles,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Flag,
  Award,
  BookOpen,
  MessageSquare,
  HelpCircle,
} from "lucide-react";
import { Exam, Question, ThematicArea } from "../types";

interface InteractiveExamPlayerProps {
  exam: Exam;
  onFinishExam: (completedExam: Exam) => void;
  onExit: () => void;
  onQuestionResults?: (results: Array<{ questionId: string; correct: boolean; thematicArea?: string; stem?: string }>) => void;
}

export const InteractiveExamPlayer: React.FC<InteractiveExamPlayerProps> = ({
  exam,
  onFinishExam,
  onExit,
  onQuestionResults,
}) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  // For drag & drop questions: map questionId -> array of ordered step objects with unique IDs
  const [userDragOrders, setUserDragOrders] = useState<Record<string, DragStep[]>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>(exam.timeLimitMinutes * 60);
  const [isExamCompleted, setIsExamCompleted] = useState<boolean>(false);
  const [showImmediateFeedback, setShowImmediateFeedback] = useState<boolean>(false);

  // Always point to the latest submit handler so the countdown never uses a stale closure
  const submitRef = React.useRef<() => Promise<void>>(() => Promise.resolve());

  const questions = Array.isArray(exam.questions) ? exam.questions : [];

  interface DragStep {
  id: string;
  text: string;
}

// Initialize randomized order for drag-and-drop questions
  useEffect(() => {
    const initialOrders: Record<string, DragStep[]> = {};
    questions.forEach((q) => {
      if (q.type === "drag_drop_order" && q.orderedSteps && q.orderedSteps.length > 0) {
        // Shuffle steps so user has to order them, assign unique IDs
        const shuffled = [...q.orderedSteps].sort(() => Math.random() - 0.5);
        initialOrders[q.id] = shuffled.map((text, idx) => ({ id: `${q.id}-step-${idx}`, text }));
      }
    });
    setUserDragOrders(initialOrders);
  }, [exam]);

  // Timer Countdown
  useEffect(() => {
    if (isExamCompleted) return;
    const interval = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isExamCompleted]);

  // Auto-submit exactly when time reaches zero (uses latest answers via ref)
  useEffect(() => {
    if (isExamCompleted) return;
    if (timeLeftSeconds <= 0 && exam.timeLimitMinutes > 0) {
      submitRef.current();
    }
  }, [timeLeftSeconds, isExamCompleted, exam.timeLimitMinutes]);

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const currentQ = questions[currentQuestionIndex];
  const totalQuestions = questions.length;

  // Answer handler for multiple choice / True-False
  const handleSelectOption = (opt: string) => {
    if (isExamCompleted) return;
    setUserAnswers({ ...userAnswers, [currentQ.id]: opt });
  };

  // Reorder steps for Drag & Drop question
  const handleMoveStep = (stepIndex: number, direction: "up" | "down") => {
    if (isExamCompleted) return;
    const currentSteps = (userDragOrders[currentQ.id] || []) as DragStep[];
    if (currentSteps.length === 0) return;
    const newSteps = [...currentSteps];
    const targetIndex = direction === "up" ? stepIndex - 1 : stepIndex + 1;

    if (targetIndex >= 0 && targetIndex < newSteps.length) {
      const temp = newSteps[stepIndex];
      newSteps[stepIndex] = newSteps[targetIndex];
      newSteps[targetIndex] = temp;
      setUserDragOrders({ ...userDragOrders, [currentQ.id]: newSteps });
    }
  };

  const handleToggleFlag = () => {
    setFlaggedQuestions({
      ...flaggedQuestions,
      [currentQ.id]: !flaggedQuestions[currentQ.id],
    });
  };

  // Calculate score and evaluate results
  const handleSubmitExam = async () => {
    setIsExamCompleted(true);

    let correctCount = 0;
    const evaluatedQuestions: Question[] = questions.map((q) => {
      let isCorrect = false;

      if (q.type === "multiple_choice" || q.type === "true_false") {
        const selected = userAnswers[q.id];
        isCorrect = Boolean(selected && selected === q.correctAnswer);
      } else if (q.type === "drag_drop_order" && q.orderedSteps) {
        const userSteps = (userDragOrders[q.id] || []) as DragStep[];
        isCorrect =
          userSteps.length === q.orderedSteps.length &&
          userSteps.every((step, idx) => step.text === q.orderedSteps![idx]);
      }

      if (isCorrect) correctCount++;

      return {
        ...q,
        userSelectedAnswer: userAnswers[q.id],
        userOrderedSteps: q.type === "drag_drop_order" && q.orderedSteps
          ? ((userDragOrders[q.id] || []) as DragStep[]).map((s) => s.text)
          : undefined,
        isCorrect,
        isFlagged: flaggedQuestions[q.id],
      };
    });

    const percentage = Math.round((correctCount / totalQuestions) * 100);
    const scoreOn20Scale = Math.round((percentage / 100) * 20 * 10) / 10;
    const passed = scoreOn20Scale >= 13.0; // Standard passing grade in Peru

    if (passed) {
      try {
        const confetti = (await import("canvas-confetti")).default;
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch (e) {}
    }

    const completedExam: Exam = {
      ...exam,
      questions: evaluatedQuestions,
      percentageScore: percentage,
      totalScore: scoreOn20Scale,
      passed,
      completedAt: new Date().toISOString(),
    };

    onFinishExam(completedExam);

    if (onQuestionResults) {
      onQuestionResults(
        evaluatedQuestions.map((q) => ({
          questionId: q.id,
          correct: Boolean(q.isCorrect),
          thematicArea: (q as any).thematicArea,
          stem: q.prompt,
        }))
      );
    }
  };

  // Keep the countdown handler pointing to the latest answers
  submitRef.current = handleSubmitExam;

  return (
    <div className="max-w-5xl mx-auto pb-16 space-y-6">
      {totalQuestions === 0 && (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h3 className="text-lg font-extrabold text-slate-900">Este examen aún no tiene preguntas</h3>
          <p className="text-sm text-slate-500">El equipo está preparando el contenido. Vuelve más tarde.</p>
          <button
            onClick={onExit}
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-emerald-600 transition-colors cursor-pointer"
          >
            Volver
          </button>
        </div>
      )}
      {totalQuestions > 0 && (<>
      {/* Top Exam Navigation Bar */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-bold flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Salir</span>
          </button>
          <div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
              {exam.thematicArea}
            </span>
            <h2 className="text-sm font-extrabold text-slate-900 truncate max-w-sm">
              {exam.title}
            </h2>
          </div>
        </div>

        {/* Timer & Completion Status */}
        <div className="flex items-center gap-3">
          {!isExamCompleted ? (
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border font-mono text-xs font-bold ${
                timeLeftSeconds < 180
                  ? "bg-rose-50 border-rose-200 text-rose-700 animate-pulse"
                  : "bg-slate-100 border-slate-200 text-slate-800"
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{formatTimer(timeLeftSeconds)}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-bold">
              <Award className="w-4 h-4 text-emerald-700" />
              <span>Simulacro Finalizado</span>
            </div>
          )}

          {!isExamCompleted && (
            <button
              id="submit-exam-now-btn"
              onClick={handleSubmitExam}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
            >
              Entregar y Calificar
            </button>
          )}
        </div>
      </div>

      {/* Results Summary Card if Completed */}
      {isExamCompleted && (
        <div className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-md space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Resultado Oficial del Simulacro
              </span>
              <h3 className="text-2xl font-black text-slate-900 mt-0.5">
                Nota:{" "}
                <span
                  className={
                    exam.totalScore && exam.totalScore >= 13 ? "text-emerald-600" : "text-rose-600"
                  }
                >
                  {exam.totalScore || 0} / 20.0
                </span>
                <span className="text-sm font-semibold text-slate-400 ml-2">
                  ({exam.percentageScore || 0}% de aciertos)
                </span>
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setIsExamCompleted(false);
                  setTimeLeftSeconds(exam.timeLimitMinutes * 60);
                  setUserAnswers({});
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reintentar Examen</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-600">
            Revisa a continuación cada reactivo con su{" "}
            <strong>fundamentación legal y Norma Técnica MINSA aplicable</strong>.
          </p>
        </div>
      )}

      {/* Main Question Interface Card */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-slate-200/80 shadow-xs space-y-6">
        {/* Question Header & Flag */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-slate-900 text-white font-black text-xs flex items-center justify-center font-mono">
              {currentQuestionIndex + 1}
            </span>
            <span className="text-xs font-bold text-slate-500">
              de {totalQuestions} preguntas
            </span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {currentQ.type === "multiple_choice"
                ? "Opción Múltiple"
                : currentQ.type === "true_false"
                ? "Verdadero / Falso"
                : "Secuenciación (Arrastrar y Soltar)"}
            </span>
          </div>

          <button
            onClick={handleToggleFlag}
            className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              flaggedQuestions[currentQ.id]
                ? "bg-amber-100 text-amber-900 border border-amber-300 font-bold"
                : "text-slate-400 hover:text-slate-700 hover:bg-slate-50"
            }`}
            title="Marcar para revisión posterior"
          >
            <Flag className="w-3.5 h-3.5 fill-current" />
            <span className="hidden sm:inline">
              {flaggedQuestions[currentQ.id] ? "Marcada" : "Marcar"}
            </span>
          </button>
        </div>

        {/* Question Prompt */}
        <div className="space-y-2">
          <p className="text-sm sm:text-base font-bold text-slate-900 leading-relaxed">
            {currentQ.prompt}
          </p>
          <div className="text-[11px] text-slate-400 font-medium">
            Área: {currentQ.thematicArea} • Dificultad: {currentQ.difficulty}
          </div>
        </div>

        {/* 1. Multiple Choice / True-False Options */}
        {(currentQ.type === "multiple_choice" || currentQ.type === "true_false") && currentQ.options && (
          <div className="space-y-3 pt-2">
            {currentQ.options.map((option, idx) => {
              const optionLetter = String.fromCharCode(65 + idx); // A, B, C, D
              const isSelected = userAnswers[currentQ.id] === option;
              const isCorrectAnswer = currentQ.correctAnswer === option;

              let optionStyle =
                "bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-slate-300";

              if (isSelected && !isExamCompleted) {
                optionStyle =
                  "bg-emerald-50 border-emerald-500 text-emerald-950 font-bold shadow-xs";
              }

              if (isExamCompleted) {
                if (isCorrectAnswer) {
                  optionStyle =
                    "bg-emerald-100 border-emerald-500 text-emerald-950 font-bold";
                } else if (isSelected && !isCorrectAnswer) {
                  optionStyle = "bg-rose-50 border-rose-400 text-rose-950 font-bold";
                }
              }

              return (
                <div
                  key={idx}
                  onClick={() => handleSelectOption(option)}
                  className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between gap-3 ${optionStyle}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                        isSelected
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {currentQ.type === "true_false" ? (idx === 0 ? "V" : "F") : optionLetter}
                    </span>
                    <span className="text-xs sm:text-sm leading-relaxed">{option}</span>
                  </div>

                  {isExamCompleted && isCorrectAnswer && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                  {isExamCompleted && isSelected && !isCorrectAnswer && (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 2. Drag & Drop Interactive Sequencing Component */}
        {currentQ.type === "drag_drop_order" && (
          <div className="space-y-3 pt-2">
            <div className="p-3 bg-purple-50 border border-purple-200 rounded-2xl text-xs text-purple-950 flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5">
                <GripVertical className="w-4 h-4 text-purple-700" />
                Usa las flechas ▲ ▼ para ordenar secuencialmente el flujo normativo:
              </span>
            </div>

            <div className="space-y-2">
              {(userDragOrders[currentQ.id] || []).map((step, sIdx) => {
                const totalSteps = (userDragOrders[currentQ.id] || []).length;
                const isCorrectPosition =
                  isExamCompleted && currentQ.orderedSteps && currentQ.orderedSteps[sIdx] === step.text;

                return (
                  <div
                    key={step.id}
                    className={`p-3.5 rounded-2xl border-2 transition-all flex items-center justify-between gap-3 ${
                      isExamCompleted
                        ? isCorrectPosition
                          ? "bg-emerald-50 border-emerald-400 text-emerald-950 font-bold"
                          : "bg-rose-50 border-rose-300 text-rose-950"
                        : "bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-xl bg-purple-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {sIdx + 1}
                      </span>
                      <span className="text-xs sm:text-sm leading-relaxed">{step.text}</span>
                    </div>

                    {!isExamCompleted && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          disabled={sIdx === 0}
                          onClick={() => handleMoveStep(sIdx, "up")}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 disabled:opacity-30"
                          title="Subir"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          disabled={sIdx === totalSteps - 1}
                          onClick={() => handleMoveStep(sIdx, "down")}
                          className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 disabled:opacity-30"
                          title="Bajar"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Immediate or Post-Exam Pedagogical & Legal Feedback */}
        {isExamCompleted && (
          <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-3 mt-6 border border-slate-800 animate-in fade-in">
            <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-2">
              <span className="font-extrabold text-emerald-400 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4" />
                Fundamento Legal y Explicación Docente MINSA:
              </span>
              <span className="text-slate-400 font-mono text-[11px]">
                {currentQ.legalBasis}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              {currentQ.explanation}
            </p>
          </div>
        )}

        {/* Question Navigation Grid & Next/Prev Controls */}
        <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
          <button
            disabled={currentQuestionIndex === 0}
            onClick={() => setCurrentQuestionIndex(currentQuestionIndex - 1)}
            className="w-full sm:w-auto px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-30 flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Anterior</span>
          </button>

          {/* Quick Dots / Numbers for Jump */}
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {questions.map((q, idx) => {
              const isAnswered =
                userAnswers[q.id] ||
                (q.type === "drag_drop_order" && userDragOrders[q.id]);
              const isCurrent = currentQuestionIndex === idx;
              const isFlagged = flaggedQuestions[q.id];

              return (
                <button
                  key={idx}
                  onClick={() => setCurrentQuestionIndex(idx)}
                  className={`w-7 h-7 rounded-lg text-xs font-bold transition-all ${
                    isCurrent
                      ? "bg-slate-900 text-white ring-2 ring-emerald-500"
                      : isFlagged
                      ? "bg-amber-100 text-amber-900 border border-amber-300"
                      : isAnswered
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <button
            disabled={currentQuestionIndex === totalQuestions - 1}
            onClick={() => setCurrentQuestionIndex(currentQuestionIndex + 1)}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-30 flex items-center justify-center gap-1.5"
          >
            <span>Siguiente</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      </>)}
    </div>
  );
};
