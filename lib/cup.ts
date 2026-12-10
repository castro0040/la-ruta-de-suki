// La taza del logo (public/suki-logo.svg) sin la gatita: borde de café arriba, cuerpo que
// termina en punta y asa a la derecha. La usan los pines del mapa y las tarjetas sin foto.

export type CupColors = { body: string; rim: string; stroke: string; mark: string };

// Mismas coordenadas que la taza del logo, recortadas a su tamaño (incluye la sombra).
export const CUP_VIEWBOX = "44 96 126 104";
/** alto / ancho del dibujo */
export const CUP_RATIO = 104 / 126;
/** Posición de la punta (el punto exacto en el mapa), como fracción del ancho y del alto. */
export const CUP_TIP = { x: (100 - 44) / 126, y: (194 - 96) / 104 };

export function cupSvg(c: CupColors, width: number, { shadow = false } = {}): string {
  const height = Math.round(width * CUP_RATIO);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${CUP_VIEWBOX}" aria-hidden="true" focusable="false">` +
    (shadow ? `<ellipse cx="100" cy="194" rx="22" ry="4.5" fill="#2B1D17" opacity=".25"/>` : "") +
    `<path d="M146 122C168 118 170 146 140 150" fill="none" stroke="${c.stroke}" stroke-width="9" stroke-linecap="round"/>` +
    `<path d="M50 112C50 146 78 166 100 192C122 166 150 146 150 112Z" fill="${c.body}" stroke="${c.stroke}" stroke-width="6" stroke-linejoin="round"/>` +
    `<g fill="${c.mark}"><ellipse cx="100" cy="149" rx="8.5" ry="7"/><circle cx="89.5" cy="139" r="3.6"/><circle cx="96.5" cy="134.5" r="3.6"/><circle cx="103.5" cy="134.5" r="3.6"/><circle cx="110.5" cy="139" r="3.6"/></g>` +
    `<ellipse cx="100" cy="112" rx="50" ry="11" fill="${c.rim}" stroke="${c.stroke}" stroke-width="6"/>` +
    `</svg>`
  );
}
