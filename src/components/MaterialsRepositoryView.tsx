import React, { useState } from "react";
import {
  BookOpen,
  Search,
  Sparkles,
  Filter,
  FileText,
  CheckCircle,
  Eye,
  X,
  Shield,
  Layers,
  Library,
  FileStack,
  Globe,
  CalendarDays,
  ArrowRight,
  BookMarked,
  BadgeCheck,
} from "lucide-react";
import { MaterialDocument, ThematicArea, ThematicSegment } from "../types";

interface MaterialsRepositoryViewProps {
  documents: MaterialDocument[];
  thematicAreaNames?: ThematicArea[];
  selectedThematicSegment?: ThematicSegment;
  onGenerateExamFromDoc: (doc: MaterialDocument) => void;
  openedDocId?: string | null;
  onCloseDoc?: () => void;
}

export const MaterialsRepositoryView: React.FC<MaterialsRepositoryViewProps> = ({
  documents,
  thematicAreaNames = [],
  selectedThematicSegment = "Todos",
  onGenerateExamFromDoc,
  openedDocId,
  onCloseDoc,
}) => {
  const [selectedArea, setSelectedArea] = useState<ThematicArea | "Todas">("Todas");
  const [selectedSegmentation, setSelectedSegmentation] = useState<"Todas" | "Transversal" | "Específico">(
    selectedThematicSegment === "Transversal (85%)"
      ? "Transversal"
      : selectedThematicSegment === "Específico (15%)"
      ? "Específico"
      : "Todas"
  );
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [viewingDoc, setViewingDoc] = useState<MaterialDocument | null>(
    openedDocId ? documents.find((d) => d.id === openedDocId) || null : null
  );

  // Sync if openedDocId changes from external props
  React.useEffect(() => {
    if (openedDocId) {
      const doc = documents.find((d) => d.id === openedDocId);
      if (doc) setViewingDoc(doc);
    }
  }, [openedDocId, documents]);

  // Filter documents
  const filteredDocs = documents.filter((doc) => {
    const matchesArea = selectedArea === "Todas" || doc.thematicArea === selectedArea;
    const matchesSearch =
      searchTerm === "" ||
      doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.thematicArea.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesSeg =
      selectedSegmentation === "Todas" ||
      (selectedSegmentation === "Transversal" && doc.segmentation?.includes("Transversal")) ||
      (selectedSegmentation === "Específico" && doc.segmentation?.includes("Específico"));

    return matchesArea && matchesSearch && matchesSeg;
  });

  const totalDownloads = documents.reduce((a, d) => a + (d.downloadsCount || 0), 0);
  const transversalCount = documents.filter((d) => d.segmentation?.includes("Transversal")).length;
  const specificCount = documents.filter((d) => d.segmentation?.includes("Específico")).length;

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-6 md:p-8 text-white border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-1/4 -mb-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-500/30 text-blue-300 text-xs font-semibold">
              <BookOpen className="w-3.5 h-3.5" />
              Bibliografía Oficial y Normas MINSA
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Base Legal</h1>
            <p className="text-slate-300 text-sm leading-relaxed">
              Normas técnicas, leyes, consensos y guías publicadas por el equipo docente. Abre la vista previa, revisa los artículos clave y genera exámenes directamente desde cada norma.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-blue-500/20 text-blue-300">
                <FileStack className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Normas</p>
                <p className="text-lg font-extrabold text-white">{documents.length}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300">
                <BookMarked className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Transversal</p>
                <p className="text-lg font-extrabold text-white">{transversalCount}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-purple-500/20 text-purple-300">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Específico</p>
                <p className="text-lg font-extrabold text-white">{specificCount}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300">
                <ArrowRight className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Lecturas</p>
                <p className="text-lg font-extrabold text-white">{totalDownloads.toLocaleString("es-PE")}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-3xl p-5 shadow-xs border border-slate-200/80 space-y-4">
        <div className="flex flex-col md:flex-row gap-4 justify-between">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              id="search-docs-input"
              type="text"
              placeholder="Buscar norma, NTS, ley o tema..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          {/* Segmentation Filter (Transversal vs Específico) */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
            {(["Todas", "Transversal", "Específico"] as const).map((seg) => (
              <button
                key={seg}
                onClick={() => setSelectedSegmentation(seg)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  selectedSegmentation === seg
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {seg === "Todas" ? "Todas" : seg === "Transversal" ? "Transversal (85%)" : "Específico (15%)"}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-Thematic Areas Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 text-xs">
          <span className="text-slate-400 font-bold text-[11px] uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Área:
          </span>
          <button
            onClick={() => setSelectedArea("Todas")}
            className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 ${
              selectedArea === "Todas"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Todas las Áreas
          </button>
          {thematicAreaNames.map((area) => (
            <button
              key={area}
              onClick={() => setSelectedArea(area)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all shrink-0 ${
                selectedArea === area
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {area}
            </button>
          ))}
        </div>
      </div>

      {/* Documents Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-slate-500 font-semibold px-1">
          <span className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-blue-600" />
            Mostrando {filteredDocs.length} de {documents.length} documentos publicados
          </span>
          <span className="hidden sm:inline">Haz clic en "Vista Previa" para leer o "Generar Examen"</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDocs.map((doc) => {
            const isSpecificSeg = doc.segmentation?.includes("Específico");

            return (
              <div
                key={doc.id}
                id={`doc-card-${doc.id}`}
                className="bg-white rounded-3xl p-6 shadow-xs hover:shadow-md border border-slate-200/80 hover:border-blue-300 transition-all flex flex-col justify-between group space-y-4"
              >
                <div className="space-y-3">
                  {/* Tags & Code */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200/60">
                      {doc.code}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                        isSpecificSeg
                          ? "bg-purple-100 text-purple-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {doc.segmentation || "Transversal (85%)"}
                    </span>
                  </div>

                  {/* Title */}
                  <h3
                    onClick={() => setViewingDoc(doc)}
                    className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors cursor-pointer line-clamp-2"
                  >
                    {doc.title}
                  </h3>

                  {/* Summary */}
                  <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                    {doc.summary}
                  </p>
                </div>

                {/* Footer Controls */}
                <div className="space-y-3 pt-4 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <BadgeCheck className="w-3.5 h-3.5 text-blue-500" />
                      {doc.officialIssuer}
                    </span>
                    <span className="flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {doc.year} • {doc.pages} págs.
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      id={`preview-doc-btn-${doc.id}`}
                      onClick={() => setViewingDoc(doc)}
                      className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-600" />
                      <span>Vista Previa</span>
                    </button>

                    <button
                      id={`gen-exam-doc-btn-${doc.id}`}
                      onClick={() => onGenerateExamFromDoc(doc)}
                      className="py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-purple-200" />
                      <span>Generar Examen</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal: Document Preview (Vista Previa al dar clic) */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95">
            {/* Header */}
            <div className="p-6 border-b border-slate-100 flex items-start justify-between bg-slate-50">
              <div className="space-y-1 pr-4">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-extrabold uppercase tracking-wider">
                    {viewingDoc.code}
                  </span>
                  <span className="text-xs text-slate-400 font-semibold">
                    {viewingDoc.officialIssuer} • {viewingDoc.year}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 leading-snug">
                  {viewingDoc.title}
                </h2>
              </div>
              <button
                id="close-doc-preview-btn"
                onClick={() => {
                  setViewingDoc(null);
                  if (onCloseDoc) onCloseDoc();
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs sm:text-sm text-slate-700 leading-relaxed">
              {/* Summary Block */}
              <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-100 space-y-2">
                <h4 className="font-bold text-blue-900 text-xs flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-blue-600" />
                  Resumen Normativo Oficial
                </h4>
                <p className="text-slate-600 text-xs leading-relaxed">
                  {viewingDoc.summary}
                </p>
              </div>

              {/* Key Articles / Concepts */}
              {viewingDoc.keyArticles && viewingDoc.keyArticles.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-400">
                    Artículos y puntos clave para CAYCES Premium
                  </h4>
                  <ul className="space-y-2">
                    {viewingDoc.keyArticles.map((art, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-150">
                        <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{art}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Full Text Snippet */}
              {viewingDoc.fullTextSnippet && (
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider text-slate-400">
                    Extracto del Documento
                  </h4>
                  <div className="p-4 bg-slate-900 text-slate-200 rounded-2xl font-mono text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed">
                    {viewingDoc.fullTextSnippet}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
              <button
                onClick={() => {
                  setViewingDoc(null);
                  if (onCloseDoc) onCloseDoc();
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-100 cursor-pointer"
              >
                Cerrar
              </button>

              <button
                onClick={() => {
                  const doc = viewingDoc;
                  setViewingDoc(null);
                  if (onCloseDoc) onCloseDoc();
                  onGenerateExamFromDoc(doc);
                }}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-purple-700/20 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Generar Examen con este Documento</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
