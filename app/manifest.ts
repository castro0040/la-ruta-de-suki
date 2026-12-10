import type { MetadataRoute } from "next";

// Lo usa Android/Chrome al "Agregar a pantalla de inicio": nombre e ícono del acceso directo.
// (iPhone usa /apple-touch-icon.png, declarado en layout.tsx).
// Los PNG se generaron desde public/icons/suki-app-icon.svg y suki-app-icon-round.svg.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "La Ruta de Suki",
    short_name: "Ruta de Suki",
    description: "El mapa cafetero de Tijuana, hecho por la comunidad: cafeterías, horarios, fotos y reseñas.",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FAF6F0",
    theme_color: "#F4EBDD",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
