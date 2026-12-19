import React, { useState } from "react";
import { Download, Maximize2, X, FileSpreadsheet } from "lucide-react";
import { extractGoogleDriveFileId } from "../lib/classCatalog";

/**
 * Convierte el enlace de las diapositivas en una URL que se puede incrustar:
 * - Google Drive (PDF/PPT) → /preview
 * - Google Slides → /embed
 * - PDF directo (https) → visor del navegador
 * Devuelve null si el enlace no se puede previsualizar (se ofrece solo descarga).
 */
export function getSlidesEmbedUrl(url?: string | null): string | null {
  const raw = String(url || "").trim();
  if (!/^https:\/\//i.test(raw)) return null;
  const slides = raw.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/i);
  if (slides) return `https://docs.google.com/presentation/d/${slides[1]}/embed?start=false&loop=false`;
  const driveId = extractGoogleDriveFileId(raw);
  if (driveId) return `https://drive.google.com/file/d/${driveId}/preview`;
  // PDF alojado en Cloudflare R2: visor propio (PDF.js). El visor nativo de Chrome
  // no abre dentro de marcos con sandbox ("Chrome ha bloqueado esta página").
  const r2 = raw.match(/^(https:\/\/[a-z0-9-]+\.r2\.dev)(\/[A-Za-z0-9._\/-]+\.pdf)$/i);
  if (r2) return `${r2[1]}/visor.html?f=${encodeURIComponent(r2[2])}`;
  if (/\.pdf(\?|#|$)/i.test(raw)) return `${raw.split("#")[0]}#view=FitH&toolbar=0`;
  if (/\.(pptx?|docx?)(\?|$)/i.test(raw)) return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(raw)}`;
  return null;
}

export const SlidesPreview: React.FC<{ url: string; name: string; className?: string; onShowLarge?: () => void }> = ({ url, name, className, onShowLarge }) => {
  const [expanded, setExpanded] = useState(false);
  const embed = getSlidesEmbedUrl(url);

  return (
    <div className={`space-y-2 ${className || ""}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4" />
          </span>
          <p className="text-xs font-bold text-indigo-900 truncate">{name}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {embed && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
              title="Ver en grande"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
            title="Abrir / descargar"
          >
            <Download className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {embed ? (
        <>
          <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border border-indigo-200 bg-slate-100">
            <iframe
              src={embed}
              title={`Vista previa: ${name}`}
              className="absolute inset-0 w-full h-full"
              allow="autoplay; fullscreen"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              loading="lazy"
            />
          </div>
          {onShowLarge && (
            <button type="button" onClick={onShowLarge}
              className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-extrabold text-white hover:bg-indigo-500">
              Ver diapositivas en grande, junto al video
            </button>
          )}
        </>
      ) : (
        <p className="text-[11px] text-slate-500 rounded-lg bg-slate-50 border border-slate-200 p-2.5">
          Este archivo no permite vista previa. Usa el botón de descarga.
        </p>
      )}

      {expanded && embed && (
        <div className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-sm flex flex-col p-3 sm:p-6" role="dialog" aria-label={name}>
          <div className="flex items-center justify-between text-white mb-2">
            <p className="text-sm font-extrabold truncate">{name}</p>
            <button type="button" onClick={() => setExpanded(false)} className="p-2 rounded-lg bg-white/10 hover:bg-white/20" aria-label="Cerrar">
              <X className="w-5 h-5" />
            </button>
          </div>
          <iframe src={embed} title={name} className="flex-1 w-full rounded-xl bg-white" allow="autoplay; fullscreen" sandbox="allow-scripts allow-same-origin allow-presentation" />
        </div>
      )}
    </div>
  );
};
