import React, { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import { ArrowLeft, BookOpenCheck, Layers, Maximize2, Presentation, Search, Sparkles } from "lucide-react";

// Normateca MINSA: recursos H5P migrados desde Moodle y alojados en Cloudflare R2.
// El catálogo (normateca.json) y el reproductor (player.html) viven en el mismo cubo.
export const NORMATECA_BASE = "https://pub-4d8814e230ee4088ba774ab96135a11e.r2.dev";

export interface NormaRecurso {
  id: number;
  titulo: string;
  area: string;
  tipo: string;
  mb: number;
}

const AREAS: { nombre: string; tono: string; chip: string }[] = [
  { nombre: "Salud Pública", tono: "from-[#00B9D3] to-[#00BBA7]", chip: "bg-cyan-50 text-cyan-800 border-cyan-200" },
  { nombre: "Gestión de los Servicios de Salud", tono: "from-[#174063] to-[#0a8fa8]", chip: "bg-sky-50 text-sky-900 border-sky-200" },
  { nombre: "Cuidado Integral de la Salud", tono: "from-[#00BBA7] to-[#12b886]", chip: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  { nombre: "Ética e Interculturalidad", tono: "from-[#f59e0b] to-[#f97316]", chip: "bg-amber-50 text-amber-800 border-amber-200" },
  { nombre: "Investigación", tono: "from-[#7c3aed] to-[#a855f7]", chip: "bg-violet-50 text-violet-800 border-violet-200" },
];

const tipoLabel = (tipo: string) =>
  tipo === "H5P.Flashcards" ? "Tarjetas" : tipo === "H5P.ImageHotspots" ? "Imagen interactiva" : "Diapositivas";

const areaMeta = (area: string) => AREAS.find((a) => a.nombre === area) || AREAS[0];

interface NormatecaViewProps {
  token: string | null;
  openId?: number | null; // abrir directo un recurso (desde una sugerencia)
  onOpenResource?: (r: NormaRecurso) => void;
  onCatalog?: (list: NormaRecurso[]) => void;
}

export const NormatecaView: React.FC<NormatecaViewProps> = ({ token, openId, onOpenResource, onCatalog }) => {
  const [recursos, setRecursos] = useState<NormaRecurso[]>([]);
  const [base, setBase] = useState(NORMATECA_BASE);
  const [estado, setEstado] = useState<"cargando" | "ok" | "error">("cargando");
  const [area, setArea] = useState<string>("Todas");
  const [busqueda, setBusqueda] = useState("");
  const [activo, setActivo] = useState<NormaRecurso | null>(null);

  useEffect(() => {
    let vivo = true;
    if (!token) return;
    api
      .getNormateca(token)
      .then((data) => {
        if (!vivo) return;
        const list: NormaRecurso[] = Array.isArray(data?.recursos) ? data.recursos : [];
        if (data?.base) setBase(data.base);
        setRecursos(list);
        setEstado("ok");
        onCatalog?.(list);
      })
      .catch(() => vivo && setEstado("error"));
    return () => {
      vivo = false;
    };
  }, [token]);

  // Apertura directa desde una sugerencia de ruta.
  useEffect(() => {
    if (!openId || !recursos.length) return;
    const r = recursos.find((x) => x.id === openId);
    if (r) abrir(r);
  }, [openId, recursos]);

  const abrir = (r: NormaRecurso) => {
    setActivo(r);
    onOpenResource?.(r);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filtrados = useMemo(() => {
    const t = busqueda.trim().toLowerCase();
    return recursos.filter((r) => (area === "Todas" || r.area === area) && (!t || r.titulo.toLowerCase().includes(t)));
  }, [recursos, area, busqueda]);

  const porArea = useMemo(
    () => AREAS.map((a) => ({ ...a, items: filtrados.filter((r) => r.area === a.nombre) })).filter((g) => g.items.length),
    [filtrados]
  );

  if (activo) {
    const meta = areaMeta(activo.area);
    const src = `${base}/player.html?id=${activo.id}`;
    return (
      <div className="w-full max-w-[1400px] mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActivo(null)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> Volver a la Normateca
          </button>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#174063] px-4 py-2 text-sm font-bold text-white hover:opacity-90"
          >
            <Maximize2 className="h-4 w-4" /> Abrir en pantalla completa
          </a>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-100">
          <span className={`inline-block rounded-full border px-3 py-1 text-xs font-bold ${meta.chip}`}>{activo.area}</span>
          <h2 className="mt-2 text-lg md:text-xl font-black text-[#174063]">{activo.titulo}</h2>
        </div>
        <iframe src={src} title={activo.titulo} allow="fullscreen; autoplay" allowFullScreen className="hub-frame" />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-[#174063] to-[#00B9D3] p-6 md:p-8 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-white/15 p-3">
            <BookOpenCheck className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black">Normateca MINSA</h1>
            <p className="text-sm md:text-base text-white/85">Normativa MINSA interactiva por áreas temáticas</p>
          </div>
        </div>
        {estado === "ok" && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold">
            <Sparkles className="h-4 w-4" /> {recursos.length} recursos para estudiar y resolver
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar una norma, guía o tema..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#00B9D3]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {["Todas", ...AREAS.map((a) => a.nombre)].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setArea(n)}
            className={`rounded-full border px-4 py-1.5 text-xs md:text-sm font-bold transition ${
              area === n ? "border-[#174063] bg-[#174063] text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {n}
            {estado === "ok" && (
              <span className="ml-1.5 opacity-70">
                {n === "Todas" ? recursos.length : recursos.filter((r) => r.area === n).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {estado === "cargando" && <p className="py-12 text-center text-sm text-slate-500">Cargando la Normateca...</p>}
      {estado === "error" && (
        <p className="py-12 text-center text-sm text-rose-600">No se pudo cargar la Normateca. Revisa tu conexión e inténtalo de nuevo.</p>
      )}
      {estado === "ok" && !porArea.length && (
        <p className="py-12 text-center text-sm text-slate-500">No hay recursos que coincidan con tu búsqueda.</p>
      )}

      {porArea.map((g) => (
        <section key={g.nombre} className="space-y-3">
          <div className="flex items-center gap-3">
            <div className={`h-8 w-1.5 rounded-full bg-gradient-to-b ${g.tono}`} />
            <h2 className="text-lg font-black text-[#174063]">{g.nombre}</h2>
            <span className="text-xs font-bold text-slate-400">{g.items.length}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.items.map((r) => {
              const Icono = r.tipo === "H5P.Flashcards" ? Layers : Presentation;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => abrir(r)}
                  className="group flex items-start gap-3 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className={`shrink-0 rounded-xl bg-gradient-to-br ${g.tono} p-2.5 text-white`}>
                    <Icono className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug text-slate-800 group-hover:text-[#174063]">{r.titulo}</p>
                    <p className="mt-1 text-xs text-slate-400">{tipoLabel(r.tipo)}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
