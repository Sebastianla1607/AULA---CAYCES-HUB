import React, { useEffect, useRef, useState } from "react";
import {
  Bold, Italic, Underline, Strikethrough, List, ListOrdered, Quote, Heading1, Heading2,
  Undo2, Redo2, Eraser, CheckSquare, AlignLeft, AlignCenter, Highlighter, Palette, Type, Minus, Download,
} from "lucide-react";

// ------------------------------------------------------------------
// Editor de apuntes enriquecido del alumno.
// Guarda HTML limpio (lista blanca de etiquetas y estilos) en su progreso.
// Los apuntes antiguos en texto plano se convierten automáticamente.
// ------------------------------------------------------------------

const ALLOWED_TAGS = new Set([
  "B", "STRONG", "I", "EM", "U", "S", "STRIKE", "P", "DIV", "BR", "SPAN", "FONT", "H1", "H2", "H3",
  "UL", "OL", "LI", "BLOCKQUOTE", "HR", "MARK", "SUB", "SUP", "CODE",
]);
const ALLOWED_STYLE = /^(color|background-color|font-size|text-align|font-weight|font-style|text-decoration(-line)?|border-left|padding|border-radius|margin)$/i;

export function sanitizeNotesHtml(html: string): string {
  if (typeof window === "undefined" || !html) return "";
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      if (!ALLOWED_TAGS.has(child.tagName)) {
        // conserva el texto, elimina la etiqueta no permitida
        const text = doc.createTextNode(child.textContent || "");
        child.replaceWith(text);
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        if (name === "style") {
          const kept = attr.value
            .split(";")
            .map((d) => d.trim())
            .filter((d) => {
              const [prop, val = ""] = d.split(":");
              return prop && ALLOWED_STYLE.test(prop.trim()) && !/url\(|expression|javascript/i.test(val);
            })
            .join("; ");
          if (kept) child.setAttribute("style", kept);
          else child.removeAttribute("style");
        } else if (name === "color" || name === "size" || name === "data-callout" || name === "data-check") {
          // atributos inofensivos usados por el editor
        } else {
          child.removeAttribute(attr.name);
        }
      }
      walk(child);
    }
  };
  const root = doc.body.firstElementChild as Element;
  walk(root);
  return root.innerHTML;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Apuntes antiguos (texto plano) → HTML. */
export function notesToHtml(value: string): string {
  if (!value) return "";
  if (/<\/?(p|div|br|b|strong|i|em|u|ul|ol|li|h1|h2|h3|span|font|blockquote|mark)\b/i.test(value)) return sanitizeNotesHtml(value);
  return escapeHtml(value).split(/\n/).map((line) => (line ? `<div>${line}</div>` : "<div><br></div>")).join("");
}

const TEXT_COLORS = ["#0f172a", "#174063", "#0a8fa8", "#059669", "#d97706", "#dc2626", "#7c3aed", "#db2777"];
const HIGHLIGHTS = ["#fef08a", "#bbf7d0", "#bae6fd", "#fecaca", "#e9d5ff", "#fed7aa"];
const CALLOUTS: Array<{ id: string; label: string; emoji: string; bg: string; border: string }> = [
  { id: "def", label: "Definición", emoji: "📘", bg: "#eff6ff", border: "#93c5fd" },
  { id: "exam", label: "Dato para el examen", emoji: "⭐", bg: "#fefce8", border: "#fde047" },
  { id: "norma", label: "Norma / base legal", emoji: "⚖️", bg: "#f0fdf4", border: "#86efac" },
  { id: "duda", label: "Duda", emoji: "❓", bg: "#fdf2f8", border: "#f9a8d4" },
];

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  fileTitle?: string;
};

export const RichNotesEditor: React.FC<Props> = ({ value, onChange, placeholder, className, fileTitle }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<null | "color" | "mark" | "size" | "callout">(null);
  const [empty, setEmpty] = useState(!value);
  const lastEmitted = useRef<string>("");

  // Carga inicial / cambio externo (otra clase)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (value === lastEmitted.current) return;
    el.innerHTML = notesToHtml(value);
    setEmpty(!el.textContent?.trim());
  }, [value]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const html = sanitizeNotesHtml(el.innerHTML);
    lastEmitted.current = html;
    setEmpty(!el.textContent?.trim());
    onChange(html);
  };

  const exec = (cmd: string, arg?: string) => {
    ref.current?.focus();
    try { document.execCommand("styleWithCSS", false, cmd === "fontSize" ? "false" : "true"); } catch { /* noop */ }
    document.execCommand(cmd, false, arg);
    setMenu(null);
    emit();
  };

  // Inserta un bloque (recuadro o casilla) como línea propia, después del bloque
  // donde está el cursor, y deja el cursor dentro del bloque nuevo.
  const insertBlock = (block: HTMLElement) => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    let anchor: Node | null = sel && sel.rangeCount ? sel.getRangeAt(0).endContainer : null;
    if (!anchor || !el.contains(anchor)) anchor = null;
    // sube hasta el hijo directo del editor
    while (anchor && anchor.parentNode && anchor.parentNode !== el) anchor = anchor.parentNode;
    if (anchor && anchor.parentNode === el) {
      if (anchor.nodeType === Node.TEXT_NODE) {
        // texto suelto en la raíz: lo envolvemos en un <div> para que el bloque vaya debajo
        const wrap = document.createElement("div");
        el.insertBefore(wrap, anchor);
        wrap.appendChild(anchor);
        anchor = wrap;
      }
      el.insertBefore(block, anchor.nextSibling);
    } else {
      el.appendChild(block);
    }
    const after = document.createElement("div");
    after.appendChild(document.createElement("br"));
    el.insertBefore(after, block.nextSibling);
    const range = document.createRange();
    range.selectNodeContents(block);
    range.collapse(false);
    sel?.removeAllRanges();
    sel?.addRange(range);
    setMenu(null);
    emit();
  };

  const insertCallout = (c: typeof CALLOUTS[number]) => {
    const div = document.createElement("div");
    div.setAttribute("data-callout", c.id);
    div.setAttribute("style", `background-color: ${c.bg}; border-left: 4px solid ${c.border}; padding: 6px 10px; border-radius: 8px; margin: 6px 0`);
    const b = document.createElement("b");
    b.textContent = `${c.emoji} ${c.label}:`;
    div.appendChild(b);
    div.appendChild(document.createTextNode("\u00a0"));
    insertBlock(div);
  };

  const insertCheck = () => {
    const div = document.createElement("div");
    div.setAttribute("data-check", "1");
    div.textContent = "☐\u00a0";
    insertBlock(div);
  };

  // Clic en ☐/☑ alterna la casilla
  const onClickArea = (e: React.MouseEvent) => {
    const sel = window.getSelection();
    const target = e.target as HTMLElement;
    const line = target.closest?.("[data-check]") as HTMLElement | null;
    if (line && sel && sel.anchorOffset <= 1 && line.textContent) {
      const t = line.textContent;
      if (t.startsWith("☐")) line.firstChild && (line.firstChild.textContent = t.replace(/^☐/, "☑"));
      else if (t.startsWith("☑")) line.firstChild && (line.firstChild.textContent = t.replace(/^☑/, "☐"));
      emit();
    }
  };

  const download = () => {
    const html = sanitizeNotesHtml(ref.current?.innerHTML || "");
    const doc = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(fileTitle || "Mis apuntes")}</title>
<style>body{font-family:system-ui,Segoe UI,Arial,sans-serif;max-width:760px;margin:32px auto;padding:0 16px;line-height:1.55;color:#0f172a}h1,h2{color:#174063}blockquote{border-left:4px solid #0a8fa8;margin:8px 0;padding:4px 12px;color:#334155}</style>
</head><body><h1>${escapeHtml(fileTitle || "Mis apuntes")}</h1>${html}<p style="margin-top:32px;color:#64748b;font-size:12px">Apuntes de CAYCES HUB</p></body></html>`;
    const blob = new Blob([doc], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(fileTitle || "apuntes").replace(/[^\p{L}\p{N} _-]+/gu, "").slice(0, 60) || "apuntes"}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const Btn: React.FC<{ title: string; onClick: () => void; children: React.ReactNode; active?: boolean }> = ({ title, onClick, children, active }) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`p-1.5 rounded-md text-slate-600 hover:bg-white hover:text-[#174063] hover:shadow-xs transition ${active ? "bg-white text-[#174063] shadow-xs" : ""}`}
    >
      {children}
    </button>
  );

  const words = (ref.current?.textContent || "").trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className={`flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden ${className || ""}`}>
      <div className="relative flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-1.5 py-1">
        <Btn title="Negrita" onClick={() => exec("bold")}><Bold className="w-3.5 h-3.5" /></Btn>
        <Btn title="Cursiva" onClick={() => exec("italic")}><Italic className="w-3.5 h-3.5" /></Btn>
        <Btn title="Subrayado" onClick={() => exec("underline")}><Underline className="w-3.5 h-3.5" /></Btn>
        <Btn title="Tachado" onClick={() => exec("strikeThrough")}><Strikethrough className="w-3.5 h-3.5" /></Btn>
        <span className="w-px h-4 bg-slate-200 mx-0.5" />
        <Btn title="Título" onClick={() => exec("formatBlock", "H1")}><Heading1 className="w-3.5 h-3.5" /></Btn>
        <Btn title="Subtítulo" onClick={() => exec("formatBlock", "H2")}><Heading2 className="w-3.5 h-3.5" /></Btn>
        <Btn title="Tamaño de letra" onClick={() => setMenu(menu === "size" ? null : "size")} active={menu === "size"}><Type className="w-3.5 h-3.5" /></Btn>
        <Btn title="Color de texto" onClick={() => setMenu(menu === "color" ? null : "color")} active={menu === "color"}><Palette className="w-3.5 h-3.5" /></Btn>
        <Btn title="Resaltar" onClick={() => setMenu(menu === "mark" ? null : "mark")} active={menu === "mark"}><Highlighter className="w-3.5 h-3.5" /></Btn>
        <span className="w-px h-4 bg-slate-200 mx-0.5" />
        <Btn title="Lista con viñetas" onClick={() => exec("insertUnorderedList")}><List className="w-3.5 h-3.5" /></Btn>
        <Btn title="Lista numerada" onClick={() => exec("insertOrderedList")}><ListOrdered className="w-3.5 h-3.5" /></Btn>
        <Btn title="Casilla de tarea" onClick={insertCheck}><CheckSquare className="w-3.5 h-3.5" /></Btn>
        <Btn title="Cita" onClick={() => exec("formatBlock", "BLOCKQUOTE")}><Quote className="w-3.5 h-3.5" /></Btn>
        <Btn title="Línea divisoria" onClick={() => exec("insertHorizontalRule")}><Minus className="w-3.5 h-3.5" /></Btn>
        <Btn title="Alinear a la izquierda" onClick={() => exec("justifyLeft")}><AlignLeft className="w-3.5 h-3.5" /></Btn>
        <Btn title="Centrar" onClick={() => exec("justifyCenter")}><AlignCenter className="w-3.5 h-3.5" /></Btn>
        <span className="w-px h-4 bg-slate-200 mx-0.5" />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setMenu(menu === "callout" ? null : "callout")}
          className={`px-2 py-1 rounded-md text-[10px] font-extrabold text-[#174063] hover:bg-white ${menu === "callout" ? "bg-white shadow-xs" : ""}`}
          title="Insertar recuadro"
        >
          + Recuadro
        </button>
        <span className="ml-auto flex items-center">
          <Btn title="Deshacer" onClick={() => exec("undo")}><Undo2 className="w-3.5 h-3.5" /></Btn>
          <Btn title="Rehacer" onClick={() => exec("redo")}><Redo2 className="w-3.5 h-3.5" /></Btn>
          <Btn title="Quitar formato" onClick={() => exec("removeFormat")}><Eraser className="w-3.5 h-3.5" /></Btn>
          <Btn title="Descargar apuntes" onClick={download}><Download className="w-3.5 h-3.5" /></Btn>
        </span>

        {menu && (
          <div className="absolute left-1.5 top-full z-20 mt-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
            {menu === "color" && (
              <div className="flex gap-1.5">
                {TEXT_COLORS.map((c) => (
                  <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("foreColor", c)}
                    className="w-6 h-6 rounded-full border border-slate-200" style={{ backgroundColor: c }} aria-label={`Color ${c}`} />
                ))}
              </div>
            )}
            {menu === "mark" && (
              <div className="flex gap-1.5">
                {HIGHLIGHTS.map((c) => (
                  <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("hiliteColor", c)}
                    className="w-6 h-6 rounded-md border border-slate-200" style={{ backgroundColor: c }} aria-label={`Resaltado ${c}`} />
                ))}
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("hiliteColor", "transparent")}
                  className="px-2 h-6 rounded-md border border-slate-200 text-[10px] font-bold text-slate-500">Sin</button>
              </div>
            )}
            {menu === "size" && (
              <div className="flex gap-1">
                {[["Pequeña", "2"], ["Normal", "3"], ["Grande", "5"], ["Enorme", "6"]].map(([l, v]) => (
                  <button key={v} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("fontSize", v)}
                    className="px-2 py-1 rounded-md border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-50">{l}</button>
                ))}
              </div>
            )}
            {menu === "callout" && (
              <div className="grid grid-cols-2 gap-1.5">
                {CALLOUTS.map((c) => (
                  <button key={c.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insertCallout(c)}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-left border" style={{ backgroundColor: c.bg, borderColor: c.border }}>
                    {c.emoji} {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="relative flex-1 min-h-[14rem]">
        {empty && (
          <p className="pointer-events-none absolute left-3 top-3 text-xs text-slate-400">{placeholder}</p>
        )}
        <div
          ref={ref}
          contentEditable
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          onClick={onClickArea}
          className="hub-notes h-full min-h-[14rem] max-h-[28rem] overflow-y-auto p-3 text-[13px] leading-relaxed text-slate-800 focus:outline-none"
          aria-label="Editor de apuntes"
          role="textbox"
          aria-multiline="true"
        />
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-3 py-1 text-[10px] text-slate-400">
        <span>{words} palabra(s)</span>
        <span>Consejo: usa “+ Recuadro” para marcar datos clave</span>
      </div>
    </div>
  );
};
