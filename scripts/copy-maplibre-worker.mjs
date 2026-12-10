// Copia el worker de MapLibre (node_modules) a public/ para servirlo como archivo estático.
// MapLibre 6 no encuentra su worker dentro del bundle de Next, y si se empaqueta con webpack el
// minificador de producción no acepta su `export`. Se ejecuta solo antes de `npm run dev` y `npm run build`.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const src = require.resolve("maplibre-gl/dist/maplibre-gl-worker.mjs");
// Se quita la referencia al source map para que el navegador no intente pedirlo (y no avise en la consola).
const code = readFileSync(src, "utf8").replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n");
writeFileSync(new URL("../public/maplibre-gl-worker.mjs", import.meta.url), code);
console.log("maplibre-gl-worker.mjs copiado a public/");
