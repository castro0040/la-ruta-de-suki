"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Cafe } from "@/lib/types";
import { CENTER, openState } from "@/lib/utils";
import { CUP_RATIO, CUP_TIP, cupSvg, type CupColors } from "@/lib/cup";
import { PEEK, type SheetLevel } from "./Sheet";

// Pines con forma de taza: caramelo si está abierta, gris si está cerrada (o sin horario) y espresso si está seleccionada.
type PinKind = "open" | "closed" | "sel";
const PIN: Record<PinKind, CupColors> = {
  open: { body: "#C0692B", rim: "#8A5530", stroke: "#2B1D17", mark: "#F4EBDD" },
  closed: { body: "#A89A8E", rim: "#8E8076", stroke: "#6F6259", mark: "#F4EBDD" },
  sel: { body: "#2B1D17", rim: "#C0692B", stroke: "#2B1D17", mark: "#F2C14E" },
};
const PIN_W = 34;
const PIN_W_BIG = 44;

function cupIcon(kind: PinKind, w: number, hover = false) {
  const h = Math.round(w * CUP_RATIO);
  // La caja es de al menos 44×44 px para que sea fácil tocar el pin; la punta queda en el centro de abajo.
  const box = Math.max(44, w + 4);
  const left = Math.round(box / 2 - CUP_TIP.x * w);
  return L.divIcon({
    className: "pinicon",
    html: `<div class="cuppin${hover ? " is-hover" : ""}" style="width:${box}px;height:${box}px"><span style="left:${left}px;top:${box - h}px">${cupSvg(PIN[kind], w, { shadow: true })}</span></div>`,
    iconSize: [box, box],
    iconAnchor: [box / 2, box - Math.round((1 - CUP_TIP.y) * h)],
    tooltipAnchor: [Math.round(w * 0.55), -Math.round(h * 0.55)],
  });
}

// Pin amarillo para colocar la ubicación al agregar o editar (la forma de gota de siempre).
const placeIcon = (() => {
  const w = 36;
  const h = Math.round(w * 1.36);
  const svg =
    `<svg width="${w}" height="${h}" viewBox="-14 -37 28 38" xmlns="http://www.w3.org/2000/svg">` +
    `<path d="M0 0C-8-10-13-16-13-23a13 13 0 1 1 26 0c0 7-5 13-13 23z" fill="#FDD663" stroke="#2B1D17" stroke-width="1.5"/>` +
    `<path d="M-6-27h9v5a4.5 4.5 0 0 1-4.5 4.5h0A4.5 4.5 0 0 1-6-22zM3-26h2a2.5 2.5 0 0 1 0 5H3" fill="none" stroke="#2B1D17" stroke-width="1.8" stroke-linecap="round"/>` +
    `</svg>`;
  return () => L.divIcon({ className: "pinicon", html: svg, iconSize: [w, h], iconAnchor: [w / 2, h] });
})();

export type FlyTarget = { lat: number; lng: number; zoom: number; key: number } | null;

type Props = {
  cafes: Cafe[];
  selId: string | null;
  hoverId: string | null;
  onSelect: (id: string) => void;
  placing: boolean;
  pin: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
  fly: FlyTarget;
  userLoc: [number, number] | null;
  route: [number, number][] | null;
  follow: boolean;
  /** Altura del panel en celular (tapa la parte de abajo del mapa); null en escritorio. */
  sheet: SheetLevel | null;
};

export default function MapView({ cafes, selId, hoverId, onSelect, placing, pin, onPick, fly, userLoc, route, follow, sheet }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const userDot = useRef<L.CircleMarker | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);
  const extra = useRef<L.LayerGroup | null>(null);
  const routeLayer = useRef<L.LayerGroup | null>(null);
  const sheetRef = useRef(sheet);
  sheetRef.current = sheet;
  const byId = useRef(new Map<string, { mk: L.Marker; kind: PinKind }>());
  const hoverRef = useRef<string | null>(null);
  const placingRef = useRef(placing);
  const pickRef = useRef(onPick);
  const selectRef = useRef(onSelect);
  placingRef.current = placing;
  pickRef.current = onPick;
  selectRef.current = onSelect;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: false }).setView(CENTER, 12);
    L.control.zoom({ position: "topright" }).addTo(m);
    // CARTO Voyager (colores suaves que combinan con la marca) necesita una llave gratuita:
    // https://carto.com/basemaps/apikey → NEXT_PUBLIC_CARTO_KEY en .env.local. Sin llave, CARTO solo
    // devuelve una marca de agua, así que se usa OpenStreetMap con un tono cálido.
    const cartoKey = process.env.NEXT_PUBLIC_CARTO_KEY;
    if (cartoKey) {
      L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoKey)}`, {
        maxZoom: 20,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attribution/">CARTO</a>',
      }).addTo(m);
    } else {
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        className: "tiles-osm",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(m);
    }
    routeLayer.current = L.layerGroup().addTo(m);
    markers.current = L.layerGroup().addTo(m);
    extra.current = L.layerGroup().addTo(m);
    m.on("click", (e: L.LeafletMouseEvent) => {
      if (placingRef.current) pickRef.current(e.latlng.lat, e.latlng.lng);
    });
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      userDot.current = null;
    };
  }, []);

  // Pines de cafeterías
  useEffect(() => {
    const g = markers.current;
    if (!g) return;
    g.clearLayers();
    byId.current.clear();
    for (const c of cafes) {
      const sel = c.id === selId;
      const open = openState(c).open;
      const mk = L.marker([c.lat, c.lng], {
        icon: cupIcon(sel ? "sel" : open ? "open" : "closed", sel ? PIN_W_BIG : PIN_W),
        zIndexOffset: sel ? 1000 : 0,
        title: c.name,
      });
      mk.bindTooltip(c.name, { direction: "right", className: "cafe-tip", permanent: sel });
      mk.on("click", () => selectRef.current(c.id));
      mk.addTo(g);
      byId.current.set(c.id, { mk, kind: sel ? "sel" : open ? "open" : "closed" });
    }
    paintHover(hoverRef.current, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cafes, selId]);

  // Pixeles de abajo del mapa que tapa el panel en celular.
  function bottomInset(m: L.Map) {
    const s = sheetRef.current;
    return s === "peek" ? PEEK : s === "half" ? m.getSize().y / 2 : 0;
  }

  // Resaltar el pin de la tarjeta con el mouse encima: solo cambia ese pin (no se redibujan todos).
  function paintHover(id: string | null, on: boolean) {
    const e = id ? byId.current.get(id) : undefined;
    if (!e || e.kind === "sel") return;
    e.mk.setIcon(cupIcon(e.kind, on ? PIN_W_BIG : PIN_W, on));
    e.mk.setZIndexOffset(on ? 1500 : 0);
    if (on) e.mk.openTooltip();
    else e.mk.closeTooltip();
  }

  useEffect(() => {
    if (hoverRef.current === hoverId) return;
    paintHover(hoverRef.current, false);
    hoverRef.current = hoverId;
    paintHover(hoverId, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoverId]);

  // Pin temporal al agregar o editar
  useEffect(() => {
    const g = extra.current;
    if (!g) return;
    g.clearLayers();
    if (placing && pin) L.marker([pin.lat, pin.lng], { icon: placeIcon(), zIndexOffset: 2000 }).addTo(g);
  }, [placing, pin]);

  // Punto azul con la ubicación del usuario (se mueve sin redibujar todo)
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!userLoc) {
      userDot.current?.remove();
      userDot.current = null;
      return;
    }
    if (userDot.current) userDot.current.setLatLng(userLoc);
    else
      userDot.current = L.circleMarker(userLoc, {
        radius: 8, color: "#fff", weight: 2, fillColor: "#2B1D17", fillOpacity: 1, interactive: false,
      }).addTo(m);
  }, [userLoc]);

  // Con "Seguir mi ubicación" activo, el mapa se mueve solo cuando el punto se acerca al borde.
  useEffect(() => {
    const m = map.current;
    if (!follow || !userLoc || !m) return;
    if (!m.getBounds().pad(-0.25).contains(userLoc)) m.panTo(userLoc);
  }, [userLoc, follow]);

  // Ruta dibujada hasta la cafetería
  useEffect(() => {
    const g = routeLayer.current;
    const m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    if (route && route.length > 1) {
      const line = L.polyline(route, { color: "#C0692B", weight: 5, opacity: 0.9 }).addTo(g);
      // En el celular el mapa puede estar oculto un instante: se espera a que tenga tamaño.
      requestAnimationFrame(() => {
        m.invalidateSize();
        m.fitBounds(line.getBounds(), { paddingTopLeft: [50, 50], paddingBottomRight: [70, 50 + bottomInset(m)] });
      });
    }
  }, [route]);

  useEffect(() => {
    const m = map.current;
    if (!fly || !m) return;
    // Con el panel de celular abierto, el punto queda centrado en la parte del mapa que sí se ve.
    const p = m.project([fly.lat, fly.lng], fly.zoom).add([0, bottomInset(m) / 2]);
    m.flyTo(m.unproject(p, fly.zoom), fly.zoom, { duration: 0.7 });
  }, [fly]);

  return <div ref={el} id="map" role="application" aria-label="Mapa de cafeterías de Tijuana" style={{ cursor: placing ? "crosshair" : undefined }} />;
}
