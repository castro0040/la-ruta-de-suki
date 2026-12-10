"use client";

import { useState } from "react";
import { useApp } from "@/lib/ctx";
import { TAGS } from "@/lib/utils";
import { CafeCard, EmptyState } from "../ui";

export default function ListView() {
  const { visible, loaded, cafes, filters, setFilters, user, favs, userLoc, go } = useApp();
  const favCount = cafes.filter((c) => favs[c.id]).length;
  const [showFilters, setShowFilters] = useState(false);

  // Filtros aplicados, para mostrarlos (y poder quitarlos) con el panel cerrado.
  const active: { label: string; clear: () => void }[] = [];
  if (filters.onlyOpen) active.push({ label: "Abierto ahora", clear: () => setFilters({ onlyOpen: false }) });
  if (filters.near && userLoc) active.push({ label: "Más cercanas", clear: () => setFilters({ near: false }) });
  if (filters.onlyFav && user) active.push({ label: "Mis guardadas", clear: () => setFilters({ onlyFav: false }) });
  if (filters.tag) active.push({ label: filters.tag, clear: () => setFilters({ tag: null }) });
  const clearAll = () => setFilters({ onlyOpen: false, near: false, onlyFav: false, tag: null });

  return (
    <>
      <div className="searchrow">
        <input
          type="search"
          placeholder="Buscar cafetería, colonia o etiqueta"
          aria-label="Buscar"
          value={filters.q}
          onChange={(e) => setFilters({ q: e.target.value })}
        />
        <button
          className="btn filterbtn"
          type="button"
          aria-expanded={showFilters}
          aria-controls="filtros"
          onClick={() => setShowFilters((v) => !v)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
          </svg>
          Filtros{active.length > 0 && ` (${active.length})`}
        </button>
      </div>

      {showFilters ? (
        <div className="filterpanel" id="filtros">
          <h4>Mostrar</h4>
          <div className="chips">
            <button className="chip" type="button" aria-pressed={filters.onlyOpen} onClick={() => setFilters({ onlyOpen: !filters.onlyOpen })}>
              Abierto ahora
            </button>
            {userLoc && (
              <button className="chip" type="button" aria-pressed={filters.near} onClick={() => setFilters({ near: !filters.near })}>
                Más cercanas
              </button>
            )}
            {user && (
              <button className="chip" type="button" aria-pressed={filters.onlyFav} onClick={() => setFilters({ onlyFav: !filters.onlyFav })}>
                Mis guardadas{favCount ? ` (${favCount})` : ""}
              </button>
            )}
          </div>
          <h4>Etiquetas</h4>
          <div className="chips">
            {TAGS.map((t) => (
              <button key={t} className="chip" type="button" aria-pressed={filters.tag === t} onClick={() => setFilters({ tag: filters.tag === t ? null : t })}>
                {t}
              </button>
            ))}
          </div>
          <div className="filterfoot">
            <button className="btn ghost sm" type="button" disabled={!active.length} onClick={clearAll}>Limpiar</button>
            <button className="btn primary sm" type="button" onClick={() => setShowFilters(false)}>
              Ver {visible.length} {visible.length === 1 ? "cafetería" : "cafeterías"}
            </button>
          </div>
        </div>
      ) : (
        active.length > 0 && (
          <div className="chips" aria-label="Filtros activos">
            {active.map((a) => (
              <button key={a.label} className="chip removable" type="button" aria-label={`Quitar filtro: ${a.label}`} onClick={a.clear}>
                {a.label}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            ))}
          </div>
        )
      )}

      {!loaded ? (
        <div className="empty">Cargando cafeterías…</div>
      ) : !cafes.length ? (
        <EmptyState text="Suki todavía no encuentra cafeterías por aquí" action="+ Agregar la primera" primary onAction={() => go("add")} />
      ) : !visible.length ? (
        <EmptyState
          text="Suki buscó por todos lados y no encontró nada"
          action="Quitar filtros"
          onAction={() => {
            clearAll();
            setFilters({ q: "" });
          }}
        />
      ) : (
        <>
          <p className="count">{visible.length} {visible.length === 1 ? "cafetería" : "cafeterías"}</p>
          {visible.map((c) => <CafeCard key={c.id} cafe={c} />)}
        </>
      )}

      {cafes.some((c) => c.source === "osm") && (
        <p className="hint" style={{ marginTop: 16 }}>
          Algunas cafeterías vienen de{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>
          , © colaboradores de OpenStreetMap. Puede faltar información.
        </p>
      )}
    </>
  );
}
