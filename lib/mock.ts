// Datos de prueba para desarrollo: se usan solo con NODE_ENV === "development" cuando Supabase
// no está configurado o falla la carga. Las cafeterías son ficticias; las coordenadas son reales
// (una por colonia) y no hay fotos.
import type { Cafe, DayKey, Hours, Profile, Review } from "./types";

const DAYS: DayKey[] = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"];
const JS_DAY: DayKey[] = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];

const hh = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, "0")}:00`;
const everyDay = (o: string, c: string): Hours => Object.fromEntries(DAYS.map((d) => [d, { o, c }]));

function cafe(id: string, p: Pick<Cafe, "name" | "barrio" | "address" | "lat" | "lng" | "hours" | "tags" | "price" | "description">): Cafe {
  return {
    id: `mock-${id}`,
    owner_id: null,
    phone: null,
    instagram: null,
    website: null,
    drinks: null,
    photos: [],
    menu: [],
    is_example: false,
    source: null,
    osm_id: null,
    status: "active",
    created_at: "2026-11-01T12:00:00Z",
    ...p,
  };
}

/** Seis cafeterías de prueba. Los horarios se arman con la hora actual para que siempre haya abiertas y cerradas. */
export function mockCafes(now = new Date()): Cafe[] {
  const h = now.getHours();
  const today = JS_DAY[now.getDay()];
  return [
    cafe("zona-rio", {
      name: "Café Raíz",
      barrio: "Zona Río",
      address: "Paseo de los Héroes, Zona Río",
      lat: 32.5262,
      lng: -117.0218,
      hours: everyDay("07:00", "22:00"),
      tags: ["Café de especialidad", "Wifi", "Para trabajar"],
      price: 3,
      description: "Barra de especialidad con métodos de filtrado y mesas largas para trabajar.",
    }),
    cafe("centro", {
      name: "Tostador de la Revu",
      barrio: "Centro",
      address: "Av. Revolución, Centro",
      lat: 32.5335,
      lng: -117.0367,
      // Abierta ahora: abrió hace 3 horas y cierra en 4.
      hours: everyDay(hh(h - 3), hh(h + 4)),
      tags: ["Café de especialidad", "Postres"],
      price: 2,
      description: "Tuestan su propio grano en el local; prueba el pan de elote.",
    }),
    cafe("chapultepec", {
      name: "La Taza de Chapu",
      barrio: "Chapultepec",
      address: "Blvd. Agua Caliente, Chapultepec",
      lat: 32.5068,
      lng: -117.0047,
      // Cerrada ahora: abre dentro de una hora.
      hours: everyDay(hh(h + 1), hh(h + 6)),
      tags: ["Terraza", "Pet friendly", "Postres"],
      price: 3,
      description: "Terraza con plantas y agua para perritos.",
    }),
    cafe("playas", {
      name: "Brisa Café",
      barrio: "Playas",
      address: "Paseo Ensenada, Playas de Tijuana",
      lat: 32.5265,
      lng: -117.1183,
      // Cerrada hoy (descansa este día de la semana).
      hours: { ...everyDay("09:00", "19:00"), [today]: null },
      tags: ["Terraza", "Vegano"],
      price: 2,
      description: "A dos cuadras del malecón, con leches vegetales sin costo extra.",
    }),
    cafe("otay", {
      name: "Grano de Otay",
      barrio: "Otay",
      address: "Blvd. Industrial, Otay",
      lat: 32.5368,
      lng: -116.9702,
      // Horario nocturno que cruza la medianoche.
      hours: everyDay("18:00", "02:00"),
      tags: ["Wifi", "Para trabajar"],
      price: 1,
      description: "Abierto de noche, ideal para estudiar después de clases.",
    }),
    cafe("cacho", {
      name: "Espresso Cacho",
      barrio: "Cacho",
      address: "Calle Ocampo, Cacho",
      lat: 32.5205,
      lng: -117.03,
      hours: {}, // Sin horario registrado
      tags: ["Café de especialidad", "Pet friendly"],
      price: 2,
      description: "Barra pequeña de espresso; todavía nadie ha registrado su horario.",
    }),
  ];
}

export const MOCK_PROFILES: Profile[] = [
  { id: "mock-u1", display_name: "Ana (prueba)", role: "user" },
  { id: "mock-u2", display_name: "Luis (prueba)", role: "user" },
  { id: "mock-u3", display_name: "Mar (prueba)", role: "user" },
];

// Calificaciones por cafetería; "Espresso Cacho" se queda sin reseñas para probar ese caso.
const RATINGS: Record<string, [number, string][]> = {
  "zona-rio": [[5, "El mejor V60 de la ciudad."], [4, "Buen wifi, a veces lleno."], [5, "Excelente atención."]],
  centro: [[4, "Rico y barato."], [4, "El pan de elote vale la pena."]],
  chapultepec: [[5, "La terraza está preciosa."], [3, "El café bien, el servicio lento."], [4, "Llevé a mi perrita y la consintieron."]],
  playas: [[4, "Buena vista y opciones veganas."]],
  otay: [[3, "Cumple para estudiar de noche."], [4, "Enchufes en todas las mesas."]],
};

export const MOCK_REVIEWS: Review[] = Object.entries(RATINGS).flatMap(([cafeId, list]) =>
  list.map(([rating, body], i) => ({
    id: `mock-r-${cafeId}-${i}`,
    cafe_id: `mock-${cafeId}`,
    user_id: MOCK_PROFILES[i % MOCK_PROFILES.length].id,
    rating,
    body,
    photo: null,
    created_at: new Date(Date.UTC(2026, 10, 10 + i * 3)).toISOString(),
  }))
);
