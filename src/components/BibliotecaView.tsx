import React from "react";

// Normas MINSA: rutas interactivas por Dirección del MINSA (/bibliografia/),
// publicadas como páginas estáticas dentro del mismo dominio del aula.
// `path` permite abrir directo una ruta (p. ej. /dmuni/) desde una sugerencia.
interface BibliotecaViewProps {
  items?: unknown[];
  onOpenItem?: (item: unknown) => void;
  path?: string | null;
}

export const BibliotecaView: React.FC<BibliotecaViewProps> = ({ path }) => (
  <div className="w-full max-w-[1400px] mx-auto">
    <iframe key={path || "bib"} src={path || "/bibliografia/"} title="Normas MINSA · CAYCES HUB" allow="fullscreen" className="hub-frame" />
  </div>
);
