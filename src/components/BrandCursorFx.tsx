import { useEffect } from "react";

/**
 * Efecto de clic de la marca: al presionar, aparece al instante el emblema de
 * CAYCES con una onda en el punto exacto del puntero. Se crea en el mismo
 * evento `pointerdown` (sin esperar a React) para que quede sincronizado con
 * el clic. Solo en equipos con mouse y respetando "reducir movimiento".
 */
export function BrandCursorFx() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const fine = window.matchMedia?.("(pointer: fine)").matches;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduce) return;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const fx = document.createElement("span");
      fx.className = "hub-click-fx";
      fx.style.left = `${e.clientX}px`;
      fx.style.top = `${e.clientY}px`;
      document.body.appendChild(fx);
      window.setTimeout(() => fx.remove(), 520);
    };
    window.addEventListener("pointerdown", onDown, { passive: true, capture: true });
    return () => window.removeEventListener("pointerdown", onDown, { capture: true } as any);
  }, []);
  return null;
}
