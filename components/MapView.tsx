"use client";

// Mapa con MapLibre GL JS y el estilo vectorial gratuito de OpenFreeMap.
// Recibe y emite exactamente las mismas props que la versión anterior con Leaflet.

import { useEffect, useRef } from "react";
import { getVersion, LngLatBounds, Map as MLMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// MapLibre 6 busca su worker junto a su propio archivo (import.meta.url), y eso no funciona dentro del
// bundle de Next: el mapa se queda vacío. scripts/copy-maplibre-worker.mjs lo copia a public/ antes de
// `dev` y `build`; la versión en la URL evita que el navegador use uno viejo tras actualizar maplibre-gl.
setWorkerUrl(`/maplibre-gl-worker.mjs?v=${getVersion()}`);
import type { Cafe } from "@/lib/types";
import { CENTER, openState } from "@/lib/utils";
import { CUP_RATIO, CUP_TIP, cupSvg, type CupColors } from "@/lib/cup";
import { MAP_COLORS as C, applySukiStyle } from "@/lib/mapStyle";
import { PEEK, type SheetLevel } from "./Sheet";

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

// Estilo vectorial gratuito, sin llave. La atribución (OpenFreeMap © OpenMapTiles, datos de OpenStreetMap)
// llega con los mosaicos y MapLibre la muestra sola.
const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

// Las placas de carretera del estilo comparan "ref_length" aunque venga vacío y MapLibre lo avisa en la
// consola. Se corrige el filtro antes de cargar el estilo (un vacío cuenta como placa demasiado larga).
function fixStyle(_prev: StyleSpecification | undefined, next: StyleSpecification): StyleSpecification {
  const patch = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.length === 2 && x[0] === "get" && x[1] === "ref_length"
        ? ["coalesce", x, 99]
        : x.map(patch)
      : x;
  return {
    ...next,
    layers: next.layers.map((l) =>
      "filter" in l && l.filter && JSON.stringify(l.filter).includes('"ref_length"') ? ({ ...l, filter: patch(l.filter) } as typeof l) : l
    ),
  };
}
const LOCALE = {
  "Map.Title": "Mapa",
  "NavigationControl.ZoomIn": "Acercar",
  "NavigationControl.ZoomOut": "Alejar",
  "NavigationControl.ResetBearing": "Restablecer orientación",
  "AttributionControl.ToggleAttribution": "Mostrar créditos",
  "AttributionControl.MapFeedback": "Sugerir una mejora al mapa",
};

/* ---------- pines de cafeterías (taza del logo) ---------- */

type PinKind = "open" | "closed" | "sel";
const PIN: Record<PinKind, CupColors> = {
  open: { body: "#C0692B", rim: "#8A5530", stroke: "#2B1D17", mark: "#F4EBDD" },
  closed: { body: "#A89A8E", rim: "#8E8076", stroke: "#6F6259", mark: "#F4EBDD" },
  sel: { body: "#2B1D17", rim: "#C0692B", stroke: "#2B1D17", mark: "#F2C14E" },
};
const PIN_W = 34;
const PIN_W_BIG = 44;
/** Caja táctil del pin (≥ 44 px). La punta de la taza queda justo en el centro de abajo. */
const BOX = 48;

const kindOf = (c: Cafe, selId: string | null): PinKind => (c.id === selId ? "sel" : openState(c).open ? "open" : "closed");

function stateLabel(c: Cafe) {
  const st = openState(c);
  return st.unknown ? "sin horario" : st.open ? "abierta ahora" : "cerrada ahora";
}

function paintPin(el: HTMLElement, kind: PinKind) {
  const w = kind === "sel" ? PIN_W_BIG : PIN_W;
  const h = Math.round(w * CUP_RATIO);
  const cup = el.querySelector<HTMLElement>(".cup")!;
  cup.style.left = `${Math.round(BOX / 2 - CUP_TIP.x * w)}px`;
  cup.style.top = `${Math.round(BOX - CUP_TIP.y * h)}px`;
  cup.style.transformOrigin = `${Math.round(CUP_TIP.x * w)}px ${Math.round(CUP_TIP.y * h)}px`;
  cup.innerHTML = cupSvg(PIN[kind], w, { shadow: true });
  const label = el.querySelector<HTMLElement>(".pin-label")!;
  label.style.left = `${Math.round(BOX / 2 + w * 0.55)}px`;
  label.style.top = `${Math.round(BOX - h * 0.75)}px`;
  el.classList.toggle("is-sel", kind === "sel");
}

function makePin(c: Cafe, kind: PinKind, onClick: () => void) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "cafe-pin";
  el.style.width = el.style.height = `${BOX}px`;
  el.setAttribute("aria-label", `${c.name}, ${stateLabel(c)}`);
  el.innerHTML = '<span class="pin-anim"><span class="cup"></span></span><span class="pin-label"></span>';
  // El nombre viene de la comunidad: se pone como texto, nunca como HTML.
  el.querySelector(".pin-label")!.textContent = c.name;
  paintPin(el, kind);
  el.addEventListener("click", (e) => {
    e.stopPropagation(); // que no cuente como clic en el mapa (por ejemplo, al colocar el pin)
    onClick();
  });
  return el;
}

/* ---------- grupos de pines (clusters) ---------- */

function makeCluster(count: number, onClick: () => void) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "cluster-pin";
  const size = count < 10 ? 44 : count < 50 ? 50 : 58;
  el.style.width = el.style.height = `${size}px`;
  el.setAttribute("aria-label", `${count} cafeterías aquí. Acercar el mapa`);
  el.innerHTML = `<span class="pin-anim"><span class="cluster-dot">${count}</span></span>`;
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return el;
}

/* ---------- animaciones ---------- */

// Con "reducir movimiento" activado no hay rebotes, pulsos ni vuelos: la cámara salta (jumpTo).
// El pulso del punto azul lo apaga la media query de globals.css.
const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Celular lento (pocos núcleos, poca memoria o ahorro de datos): sin edificios 3D.
function isSlowDevice() {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) < 4 || !!n.connection?.saveData;
}
const animOf = (el: HTMLElement) => el.querySelector<HTMLElement>(".pin-anim");

// Caída desde arriba con un pequeño rebote.
const DROP: Keyframe[] = [
  { transform: "translateY(-90px)", opacity: 0, easing: "cubic-bezier(.55,0,1,.45)" },
  { transform: "translateY(0)", opacity: 1, offset: 0.55, easing: "cubic-bezier(0,.55,.45,1)" },
  { transform: "translateY(-12px)", offset: 0.72, easing: "cubic-bezier(.55,0,1,.45)" },
  { transform: "translateY(0)", offset: 0.86, easing: "cubic-bezier(0,.55,.45,1)" },
  { transform: "translateY(-3px)", offset: 0.93, easing: "cubic-bezier(.55,0,1,.45)" },
  { transform: "translateY(0)" },
];
const DROP_STEP = 40; // ms entre un pin y el siguiente
const SELECT_ZOOM = 16;
const SELECT_PITCH = 45;
const MAX_PITCH = 60; // valor por omisión de MapLibre
const MOBILE_MAX_PITCH = 30; // en celular, inclinación máxima
const SELECT_MS = 1200;
const ROUTE_MS = 1000; // la ruta se dibuja del origen a la cafetería en ~1 s

// Degradado de la ruta: pintada hasta "p" (0–1) y transparente después.
type LinePaint = NonNullable<Extract<Parameters<MLMap["addLayer"]>[0], { type: "line" }>["paint"]>;
type Gradient = NonNullable<LinePaint["line-gradient"]>;
function routeGradient(p: number, color: string, clear: string): Gradient {
  const q = Math.min(Math.max(p, 0.0005), 1);
  return ["interpolate", ["linear"], ["line-progress"], 0, color, q, color, q + 0.0005, clear];
}
const DROP_MAX = 40; // a partir de aquí ya no se retrasa más (40 × 40 ms = 1.6 s)

/* ---------- pin amarillo para colocar la ubicación (la gota de siempre) ---------- */

function makePlacePin() {
  const el = document.createElement("div");
  el.className = "place-pin";
  el.innerHTML =
    `<svg width="36" height="49" viewBox="-14 -37 28 38" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
    `<path d="M0 0C-8-10-13-16-13-23a13 13 0 1 1 26 0c0 7-5 13-13 23z" fill="#FDD663" stroke="#2B1D17" stroke-width="1.5"/>` +
    `<path d="M-6-27h9v5a4.5 4.5 0 0 1-4.5 4.5h0A4.5 4.5 0 0 1-6-22zM3-26h2a2.5 2.5 0 0 1 0 5H3" fill="none" stroke="#2B1D17" stroke-width="1.8" stroke-linecap="round"/>` +
    `</svg>`;
  return el;
}

function makeUserDot() {
  const el = document.createElement("div");
  el.className = "user-dot";
  el.style.setProperty("--user", C.user);
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<span class="ring"></span><span class="core"></span>';
  return el;
}

const toLngLat = ([lat, lng]: [number, number]): [number, number] => [lng, lat];
const cafesFC = (list: Cafe[]) => ({
  type: "FeatureCollection" as const,
  features: list.map((c) => ({
    type: "Feature" as const,
    properties: { id: c.id },
    geometry: { type: "Point" as const, coordinates: [c.lng, c.lat] },
  })),
});
const EMPTY = { type: "FeatureCollection" as const, features: [] };

export default function MapView(props: Props) {
  const { cafes, selId, hoverId, placing, pin, fly, userLoc, route, follow } = props;
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const ready = useRef(false); // el estilo ya cargó (fuentes y capas propias)
  const latest = useRef(props);
  latest.current = props;
  const pins = useRef(new Map<string, { marker: Marker; el: HTMLButtonElement; kind: PinKind }>());
  const hoverPrev = useRef<string | null>(null);
  const cafeById = useRef(new Map<string, Cafe>());
  const clusters = useRef(new Map<number, { marker: Marker; lngLat: [number, number] }>());
  const dropped = useRef(false); // los pines de la primera carga ya cayeron
  const queued = useRef(false);
  const prevView = useRef<{ center: [number, number]; zoom: number; pitch: number; bearing: number } | null>(null);
  const prevSel = useRef<string | null>(null);
  const routeAnim = useRef<number | null>(null);
  const placeMarker = useRef<Marker | null>(null);
  const userMarker = useRef<Marker | null>(null);

  // Pixeles de abajo del mapa que tapa el panel en celular.
  function bottomInset(m: MLMap) {
    const s = latest.current.sheet;
    return s === "peek" ? PEEK : s === "half" ? m.getContainer().clientHeight / 2 : 0;
  }

  /* ---------- creación del mapa ---------- */
  useEffect(() => {
    if (!el.current || mapRef.current) return;
    const m = new MLMap({
      container: el.current,
      style: STYLE_URL,
      center: toLngLat(CENTER),
      zoom: 11,
      transformStyle: fixStyle,
      attributionControl: { compact: false },
      locale: LOCALE,
    });
    m.addControl(new NavigationControl({ showCompass: true, visualizePitch: true }), "top-right");
    // "style.load" llega antes del primer dibujo: el mapa nunca se ve con los colores grises de positron.
    m.on("style.load", () => {
      applySukiStyle(m);
      const firstSymbol = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
      // Luz suave y cálida para que las caras en sombra de los edificios sigan viéndose crema.
      m.setLight({ anchor: "viewport", color: "#FFF6EA", intensity: 0.3 });
      // Edificios 3D en tonos crema: aparecen poco a poco desde zoom 15 (Zona Río con relieve).
      m.addLayer(
        {
          id: "suki-3d",
          type: "fill-extrusion",
          source: "openmaptiles",
          "source-layer": "building",
          minzoom: 15,
          paint: {
            "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 0], 0, C.building3dLow, 40, C.building3dMid, 120, C.building3dHigh],
            "fill-extrusion-height": ["coalesce", ["get", "render_height"], 0],
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], 15, 0, 15.6, 0.9],
          },
        },
        firstSymbol
      );
      m.addSource("route", { type: "geojson", data: EMPTY, lineMetrics: true });
      m.addLayer(
        { id: "route-casing", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-width": 9, "line-gradient": routeGradient(1, C.routeCasing, "rgba(43,29,23,0)") } },
        firstSymbol
      );
      m.addLayer(
        { id: "route-line", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-width": 5, "line-gradient": routeGradient(1, C.route, "rgba(192,105,43,0)") } },
        firstSymbol
      );
      // Cafeterías: fuente agrupada (los pines se dibujan como marcadores HTML encima). La capa invisible
      // solo sirve para que MapLibre cargue la fuente y se puedan leer sus grupos.
      m.addSource("cafes", { type: "geojson", data: cafesFC(latest.current.cafes), cluster: true, clusterRadius: 48, clusterMaxZoom: 14 });
      m.addLayer({ id: "cafes-src", type: "circle", source: "cafes", paint: { "circle-radius": 0, "circle-opacity": 0 } });
      ready.current = true;
      applyDeviceLimits();
      drawRoute(false);
      queueMarkers();
    });
    m.on("sourcedata", (e) => {
      if (e.sourceId === "cafes") queueMarkers();
    });
    m.on("moveend", queueMarkers);
    m.on("click", (e) => {
      if (latest.current.placing) latest.current.onPick(e.lngLat.lat, e.lngLat.lng);
    });
    mapRef.current = m;
    const ro = new ResizeObserver(() => m.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      mapRef.current = null;
      ready.current = false;
      pins.current.clear();
      clusters.current.clear();
      dropped.current = false;
      placeMarker.current = null;
      userMarker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- pines de cafeterías (agrupados en zoom lejano) ---------- */
  useEffect(() => {
    cafeById.current = new Map(cafes.map((c) => [c.id, c]));
    pins.current.forEach((_, id) => refreshPin(id));
    mapRef.current?.getSource<GeoJSONSource>("cafes")?.setData(cafesFC(cafes));
    queueMarkers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cafes]);

  useEffect(() => {
    pins.current.forEach((_, id) => refreshPin(id));
    // Al cerrar la ficha (ya no hay cafetería seleccionada), la cámara regresa a donde estaba.
    const was = prevSel.current;
    prevSel.current = selId;
    const m = mapRef.current;
    if (was && !selId && prevView.current && m) {
      const v = prevView.current;
      prevView.current = null;
      move(m, { ...v, duration: SELECT_MS }, false); // la vista guardada ya es el centro real
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId]);

  // Resaltar el pin de la tarjeta que tiene el mouse encima en la lista.
  useEffect(() => {
    const prev = hoverPrev.current;
    hoverPrev.current = hoverId;
    if (prev) stackPin(prev);
    if (hoverId) stackPin(hoverId);
  }, [hoverId]);

  function stackPin(id: string) {
    const p = pins.current.get(id);
    if (!p) return;
    const hov = hoverPrev.current === id;
    p.el.classList.toggle("is-hover", hov);
    p.el.style.zIndex = hov ? "4" : p.kind === "sel" ? "3" : "2";
  }

  function refreshPin(id: string) {
    const p = pins.current.get(id);
    const c = cafeById.current.get(id);
    if (!p || !c) return;
    const kind = kindOf(c, latest.current.selId);
    if (kind !== p.kind) {
      paintPin(p.el, kind);
      p.kind = kind;
    }
    p.marker.setLngLat([c.lng, c.lat]);
    p.el.setAttribute("aria-label", `${c.name}, ${stateLabel(c)}`);
    p.el.querySelector(".pin-label")!.textContent = c.name;
    stackPin(id);
  }

  function queueMarkers() {
    if (queued.current) return;
    queued.current = true;
    requestAnimationFrame(() => {
      queued.current = false;
      syncMarkers();
    });
  }

  // Lee qué cafeterías y grupos tiene la fuente en este zoom y crea o quita los marcadores HTML.
  function syncMarkers() {
    const m = mapRef.current;
    if (!m || !ready.current || !m.getSource("cafes") || !m.isSourceLoaded("cafes")) return;
    const wantPins = new Set<string>();
    const wantClusters = new Map<number, { lngLat: [number, number]; count: number }>();
    for (const f of m.querySourceFeatures("cafes")) {
      const p = f.properties as { id?: string; cluster?: boolean; cluster_id?: number; point_count?: number };
      if (p.cluster && p.cluster_id !== undefined && f.geometry.type === "Point")
        wantClusters.set(p.cluster_id, { lngLat: f.geometry.coordinates as [number, number], count: p.point_count ?? 0 });
      else if (p.id && cafeById.current.has(p.id)) wantPins.add(p.id);
    }
    // Los grupos que desaparecen (al acercar) son el punto de partida de sus pines al separarse.
    const gone: { x: number; y: number }[] = [];
    clusters.current.forEach((c, cid) => {
      if (wantClusters.has(cid)) return;
      gone.push(m.project(c.lngLat));
      c.marker.remove();
      clusters.current.delete(cid);
    });
    pins.current.forEach((p, id) => {
      if (wantPins.has(id)) return;
      p.marker.remove();
      pins.current.delete(id);
    });
    const added: { el: HTMLElement; lngLat: [number, number] }[] = [];
    for (const id of wantPins) {
      if (pins.current.has(id)) continue;
      const c = cafeById.current.get(id)!;
      const kind = kindOf(c, latest.current.selId);
      const el = makePin(c, kind, () => {
        latest.current.onSelect(c.id);
        // Se espera un cuadro para que la app actualice la altura del panel antes de calcular el desplazamiento.
        if (!latest.current.placing) requestAnimationFrame(() => flyToCafe([c.lng, c.lat], Math.max(SELECT_ZOOM, m.getZoom())));
      });
      const marker = new Marker({ element: el, anchor: "bottom" }).setLngLat([c.lng, c.lat]).addTo(m);
      pins.current.set(id, { marker, el, kind });
      stackPin(id);
      added.push({ el, lngLat: [c.lng, c.lat] });
    }
    wantClusters.forEach((info, cid) => {
      if (clusters.current.has(cid)) return;
      const el = makeCluster(info.count, () => zoomIntoCluster(cid, info.lngLat));
      el.style.zIndex = "1";
      const marker = new Marker({ element: el }).setLngLat(info.lngLat).addTo(m);
      clusters.current.set(cid, { marker, lngLat: info.lngLat });
      added.push({ el, lngLat: info.lngLat });
    });
    animateIn(m, added, gone);
  }

  async function zoomIntoCluster(cid: number, lngLat: [number, number]) {
    const m = mapRef.current;
    const src = m?.getSource<GeoJSONSource>("cafes");
    if (!m || !src) return;
    const z = await src.getClusterExpansionZoom(cid).catch(() => m.getZoom() + 2);
    const cam = { center: lngLat, zoom: Math.min(z + 0.3, 18) };
    if (prefersReduced()) {
      m.jumpTo(cam);
      m.panBy([0, bottomInset(m) / 2], { animate: false });
    } else m.easeTo({ ...cam, offset: [0, -bottomInset(m) / 2], duration: 650 });
  }

  function animateIn(m: MLMap, added: { el: HTMLElement; lngLat: [number, number] }[], gone: { x: number; y: number }[]) {
    if (!added.length) return;
    const first = !dropped.current;
    dropped.current = true;
    if (prefersReduced()) return;
    if (first) {
      // Primera carga: caen uno tras otro, de izquierda a derecha (solo los que se ven).
      const W = m.getContainer().clientWidth;
      const H = m.getContainer().clientHeight;
      added
        .map((a) => ({ a, p: m.project(a.lngLat) }))
        .filter(({ p }) => p.x > -60 && p.x < W + 60 && p.y > -60 && p.y < H + 60)
        .sort((u, v) => u.p.x - v.p.x)
        .forEach(({ a }, i) => animOf(a.el)?.animate(DROP, { duration: 650, delay: Math.min(i, DROP_MAX) * DROP_STEP, fill: "backwards" }));
      return;
    }
    for (const a of added) {
      const p = m.project(a.lngLat);
      let from: { x: number; y: number } | null = null;
      let best = 140 * 140;
      for (const g of gone) {
        const d = (g.x - p.x) ** 2 + (g.y - p.y) ** 2;
        if (d < best) {
          best = d;
          from = g;
        }
      }
      const t = animOf(a.el);
      if (from)
        t?.animate(
          [{ transform: `translate(${from.x - p.x}px, ${from.y - p.y}px) scale(.55)`, opacity: 0.5 }, { transform: "none", opacity: 1 }],
          { duration: 420, easing: "cubic-bezier(.2,.9,.3,1.15)" }
        );
      else t?.animate([{ transform: "scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "ease-out" });
    }
  }

  /* ---------- pin amarillo al agregar o editar ---------- */
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    m.getCanvas().style.cursor = placing ? "crosshair" : "";
    if (placing && pin) {
      if (!placeMarker.current) placeMarker.current = new Marker({ element: makePlacePin(), anchor: "bottom" });
      placeMarker.current.setLngLat([pin.lng, pin.lat]).addTo(m);
    } else placeMarker.current?.remove();
  }, [placing, pin]);

  /* ---------- mi ubicación ---------- */
  useEffect(() => {
    const m = mapRef.current;
    if (!m) return;
    if (!userLoc) {
      userMarker.current?.remove();
      userMarker.current = null;
      return;
    }
    if (!userMarker.current) userMarker.current = new Marker({ element: makeUserDot() }).setLngLat(toLngLat(userLoc)).addTo(m);
    else userMarker.current.setLngLat(toLngLat(userLoc));
  }, [userLoc]);

  // "Seguir mi ubicación": la cámara se desliza (easeTo) hasta cada nueva posición en lugar de saltar.
  useEffect(() => {
    const m = mapRef.current;
    if (!follow || !userLoc || !m) return;
    const off = bottomInset(m) / 2;
    if (prefersReduced()) {
      m.jumpTo({ center: toLngLat(userLoc) });
      if (off) m.panBy([0, off], { animate: false });
    } else m.easeTo({ center: toLngLat(userLoc), offset: [0, -off], duration: 900, easing: (t) => t * (2 - t) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoc, follow]);

  /* ---------- ruta de "Cómo llegar" ---------- */
  function setRouteProgress(m: MLMap, p: number) {
    m.setPaintProperty("route-casing", "line-gradient", routeGradient(p, C.routeCasing, "rgba(43,29,23,0)"));
    m.setPaintProperty("route-line", "line-gradient", routeGradient(p, C.route, "rgba(192,105,43,0)"));
  }

  // La cámara encuadra toda la ruta mientras la línea se dibuja desde el origen hasta la cafetería (~1 s).
  // (Si primero se dibuja y luego se encuadra, el trazo suele pasar fuera de la pantalla y no se ve.)
  function drawRoute(animate: boolean) {
    const m = mapRef.current;
    if (!m || !ready.current) return;
    if (routeAnim.current !== null) cancelAnimationFrame(routeAnim.current);
    routeAnim.current = null;
    const r = latest.current.route;
    const src = m.getSource<GeoJSONSource>("route");
    if (!r || r.length < 2) {
      src?.setData(EMPTY);
      return;
    }
    const coords = r.map(toLngLat);
    src?.setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } });
    const bounds = coords.reduce((b, p) => b.extend(p), new LngLatBounds(coords[0], coords[0]));
    const frame = (duration: number) => {
      m.resize(); // en el celular el mapa puede haber cambiado de tamaño un instante
      // Vista plana para ver toda la ruta (con inclinación el encuadre queda corto de un lado).
      m.fitBounds(bounds, { padding: { top: 80, left: 60, right: 140, bottom: 60 + bottomInset(m) }, pitch: 0, duration });
    };
    if (!animate || prefersReduced()) {
      setRouteProgress(m, 1);
      frame(0);
      return;
    }
    setRouteProgress(m, 0);
    frame(900);
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ROUTE_MS);
      setRouteProgress(m, k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2); // suave al inicio y al final
      routeAnim.current = k < 1 ? requestAnimationFrame(tick) : null;
    };
    routeAnim.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    drawRoute(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  /* ---------- límites según el dispositivo ---------- */
  function applyDeviceLimits() {
    const m = mapRef.current;
    if (!m) return;
    const mobile = latest.current.sheet !== null; // la app solo pasa la altura del panel en celular
    m.setMaxPitch(mobile ? MOBILE_MAX_PITCH : MAX_PITCH);
    if (m.getLayer("suki-3d")) m.setLayoutProperty("suki-3d", "visibility", mobile && isSlowDevice() ? "none" : "visible");
  }

  const isMobileView = props.sheet !== null;
  useEffect(() => {
    applyDeviceLimits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobileView]);

  /* ---------- cámara ---------- */
  type Camera = { center: [number, number]; zoom?: number; pitch?: number; bearing?: number; duration: number };

  // Vuelo suave. Con el panel de celular abierto, el destino queda centrado en la parte del mapa que sí se ve.
  function move(m: MLMap, cam: Camera, withOffset = true) {
    const offset: [number, number] = [0, withOffset ? -bottomInset(m) / 2 : 0];
    if (prefersReduced()) {
      const { duration: _d, ...pos } = cam;
      m.jumpTo(pos);
      if (offset[1]) m.panBy([0, -offset[1]], { animate: false });
    } else m.flyTo({ ...cam, offset, curve: 1.3 });
  }

  // Selección de una cafetería: zoom 16, inclinación 45° y ~1.2 s. Se guarda la vista para regresar al cerrar la ficha.
  function flyToCafe(center: [number, number], zoom: number) {
    const m = mapRef.current;
    if (!m) return;
    if (!prevView.current)
      prevView.current = { center: m.getCenter().toArray() as [number, number], zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() };
    move(m, { center, zoom, pitch: Math.min(SELECT_PITCH, m.getMaxPitch()), duration: SELECT_MS });
  }

  /* ---------- vuelos pedidos por la app ---------- */
  useEffect(() => {
    const m = mapRef.current;
    if (!fly || !m) return;
    // Si el destino es la cafetería seleccionada, es una selección: vuelo con inclinación.
    const sel = latest.current.selId ? cafeById.current.get(latest.current.selId) : undefined;
    if (sel && Math.abs(sel.lat - fly.lat) < 1e-9 && Math.abs(sel.lng - fly.lng) < 1e-9) flyToCafe([fly.lng, fly.lat], fly.zoom);
    else move(m, { center: [fly.lng, fly.lat], zoom: fly.zoom, duration: 700 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fly]);

  return <div ref={el} id="map" role="application" aria-label="Mapa de cafeterías de Tijuana" />;
}
