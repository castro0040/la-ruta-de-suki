"use client";

import { useRef, type PointerEvent, type ReactNode, type RefObject } from "react";

/**
 * Panel lateral en escritorio y, en celular (< 768 px), panel que sube desde abajo con tres alturas:
 * recogido (solo la manija con el título), a la mitad y completo. Se arrastra desde la manija o se toca
 * para pasar a la siguiente altura. Las posiciones viven en globals.css (.main[data-sheet]).
 */
export type SheetLevel = "peek" | "half" | "full";

/** Alto visible del panel recogido; igual que --peek en globals.css. */
export const PEEK = 68;
/** Espacio que queda arriba con el panel completo; igual que --sheet-gap en globals.css. */
const GAP = 8;

const NEXT: Record<SheetLevel, SheetLevel> = { peek: "half", half: "full", full: "peek" };

type Drag = { y0: number; off0: number; off: number; lastY: number; lastT: number; v: number; moved: boolean };

export default function Sheet({
  level,
  onLevel,
  title,
  bodyRef,
  children,
}: {
  level: SheetLevel;
  onLevel: (l: SheetLevel) => void;
  title: string;
  bodyRef: RefObject<HTMLDivElement>;
  children: ReactNode;
}) {
  const el = useRef<HTMLElement>(null);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);

  // Desplazamiento vertical (px) de cada altura, medido con el tamaño actual del panel.
  const snaps = () => {
    const h = el.current?.offsetHeight ?? 0;
    return { full: 0, half: h - (h + GAP) / 2, peek: h - PEEK } as Record<SheetLevel, number>;
  };

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    dragged.current = false;
    if (!el.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    const off = new DOMMatrixReadOnly(getComputedStyle(el.current).transform).m42;
    drag.current = { y0: e.clientY, off0: off, off, lastY: e.clientY, lastT: e.timeStamp, v: 0, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    const node = el.current;
    if (!d || !node) return;
    const dy = e.clientY - d.y0;
    if (!d.moved) {
      if (Math.abs(dy) < 6) return; // menos de 6 px cuenta como toque, no como arrastre
      d.moved = true;
      node.classList.add("dragging");
    }
    d.off = Math.min(snaps().peek, Math.max(0, d.off0 + dy));
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.v = (e.clientY - d.lastY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    node.style.transform = `translateY(${d.off}px)`;
  };

  const onPointerUp = () => {
    const d = drag.current;
    const node = el.current;
    drag.current = null;
    if (!d || !d.moved || !node) return; // fue un toque: lo maneja onClick
    dragged.current = true;
    const s = snaps();
    const levels: SheetLevel[] = ["full", "half", "peek"]; // de arriba hacia abajo
    let next: SheetLevel;
    if (Math.abs(d.v) > 0.45) {
      // Deslizamiento rápido: la siguiente altura en esa dirección.
      next = d.v < 0
        ? [...levels].reverse().find((l) => s[l] < d.off - 1) ?? "full"
        : levels.find((l) => s[l] > d.off + 1) ?? "peek";
    } else {
      next = levels.reduce((a, b) => (Math.abs(s[b] - d.off) < Math.abs(s[a] - d.off) ? b : a));
    }
    // Al quitar el estilo en línea, la transición de CSS lleva el panel a su altura.
    node.classList.remove("dragging");
    node.style.transform = "";
    onLevel(next);
  };

  const onClick = () => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    onLevel(NEXT[level]);
  };

  return (
    <aside className="sheet" ref={el}>
      <button
        className="sheet-handle"
        type="button"
        aria-expanded={level !== "peek"}
        aria-controls="panel-contenido"
        aria-label={`${title}. ${level === "full" ? "Recoger el panel" : "Subir el panel"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
      >
        <span className="grabber" aria-hidden="true" />
        <span className="sheet-title">{title}</span>
      </button>
      <div className="sheet-body" id="panel-contenido" ref={bodyRef} aria-live="polite">
        {children}
      </div>
    </aside>
  );
}
