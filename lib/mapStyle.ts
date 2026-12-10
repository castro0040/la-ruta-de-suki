// Colores del mapa de La Ruta de Suki. Para ajustar el look del mapa, cambia los valores de aquí.
// Se aplican sobre el estilo "positron" de OpenFreeMap con setPaintProperty cuando el estilo carga.
import type { Map as MLMap } from "maplibre-gl";

export const MAP_COLORS = {
  // Base
  land: "#F7F0E6", // fondo y tierra: crema claro
  water: "#BFD3D6", // agua: azul grisáceo apagado
  park: "#D7E3C8", // parques y bosques: verde suave
  building: "#EFE4D4", // edificios
  buildingOutline: "#E4D5C1",
  building3dLow: "#F1E7D8", // edificios 3D (desde zoom 15): bajos → altos, en tonos crema
  building3dMid: "#E9DBC6",
  building3dHigh: "#E0CCB2",
  // Calles
  street: "#FFFFFF", // calles
  streetCasing: "#E6D9C6", // borde de calles
  major: "#EBCFB0", // avenidas principales y vías rápidas
  majorCasing: "#DDBF9C", // borde de avenidas
  path: "#E6D9C6", // andadores y senderos
  rail: "#D8CAB8",
  boundary: "#C9B6A2",
  // Etiquetas
  label: "#2B1D17", // espresso
  labelHalo: "#F4EBDD", // crema de marca
  // Mi ubicación y ruta
  user: "#2F80ED", // punto azul con pulso
  route: "#C0692B", // ruta de "Cómo llegar": caramelo…
  routeCasing: "#2B1D17", // …con borde espresso
  // Marca (pines, grupos)
  espresso: "#2B1D17",
  caramelo: "#C0692B",
  cafe: "#8A5530",
  crema: "#F4EBDD",
} as const;

type PaintName = Parameters<MLMap["setPaintProperty"]>[1];
type Paint = Partial<Record<PaintName, Parameters<MLMap["setPaintProperty"]>[2]>>;

/** Recolorea las capas del estilo base y oculta sus íconos de lugares. Llamar en "style.load". */
export function applySukiStyle(map: MLMap, C = MAP_COLORS) {
  const set = (id: string, paint: Paint) => {
    for (const [k, v] of Object.entries(paint)) map.setPaintProperty(id, k as PaintName, v);
  };

  for (const l of map.getStyle().layers) {
    const id = l.id;
    const src = "source-layer" in l ? l["source-layer"] : undefined;

    if (l.type === "background") set(id, { "background-color": C.land });
    else if (l.type === "symbol") {
      // Solo se ven nuestras cafeterías: fuera los íconos de restaurantes, tiendas, aeropuertos, etc.
      if (src === "poi" || src === "aerodrome_label") map.setLayoutProperty(id, "visibility", "none");
      else set(id, { "text-color": C.label, "text-halo-color": C.labelHalo, "text-halo-width": 1.6, "text-halo-blur": 0.4 });
    } else if (src === "water") set(id, { "fill-color": C.water });
    else if (src === "waterway") set(id, { "line-color": C.water });
    else if (src === "park" || id === "landcover_wood") set(id, { "fill-color": C.park, "fill-opacity": 1 });
    else if (src === "landuse") set(id, { "fill-color": C.land, "fill-opacity": 1 });
    else if (src === "building" && l.type === "fill") set(id, { "fill-color": C.building, "fill-outline-color": C.buildingOutline });
    else if (src === "aeroway") set(id, l.type === "fill" ? { "fill-color": C.building } : { "line-color": id.includes("casing") ? C.streetCasing : C.street });
    else if (src === "boundary") set(id, { "line-color": C.boundary });
    else if (src === "transportation") {
      if (l.type === "fill") set(id, { "fill-color": C.street });
      else if (id.startsWith("railway")) set(id, { "line-color": C.rail });
      else if (id.includes("path")) set(id, { "line-color": C.path });
      // Positron junta primarias, secundarias y terciarias en "highway_major_*": solo las principales
      // (primarias y troncales) van en caramelo claro; las demás quedan como calles blancas con borde.
      else if (id.includes("motorway")) set(id, { "line-color": id.includes("casing") ? C.majorCasing : C.major });
      else if (id.includes("major"))
        set(id, {
          "line-color": id.includes("casing")
            ? ["match", ["get", "class"], ["primary", "trunk"], C.majorCasing, C.streetCasing]
            : ["match", ["get", "class"], ["primary", "trunk"], C.major, C.street],
        });
      else if (id.includes("casing")) set(id, { "line-color": C.streetCasing });
      else set(id, { "line-color": C.street, ...(id === "highway_minor" ? { "line-opacity": 1 } : {}) });
    }
  }

  // Las calles menores de positron no tienen borde: se agrega uno debajo, un poco más ancho que la calle.
  const minor = map.getLayer("highway_minor");
  if (minor && !map.getLayer("suki-minor-casing")) {
    map.addLayer(
      {
        id: "suki-minor-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 12,
        filter: [
          "all",
          ["match", ["geometry-type"], ["LineString", "MultiLineString"], true, false],
          ["match", ["get", "class"], ["minor", "service"], true, false],
        ],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.streetCasing, "line-width": ["interpolate", ["exponential", 1.55], ["zoom"], 13, 3, 20, 23] },
      },
      "highway_minor"
    );
  }
}
