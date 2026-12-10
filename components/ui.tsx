"use client";

import { useState } from "react";
import type { Cafe, Review } from "@/lib/types";
import { useApp } from "@/lib/ctx";
import { REASONS, fmt, kmText, openState, starStr, PRICEHINT } from "@/lib/utils";
import { photoUrl } from "@/lib/supabase";
import { cupSvg } from "@/lib/cup";

export function Price({ p }: { p: number }) {
  if (!p) return null;
  return (
    <span className="price" title={PRICEHINT}>
      {"$".repeat(p)}
      <i>{"$".repeat(4 - p)}</i>
    </span>
  );
}

export function Stars({ v, n }: { v: number; n?: number }) {
  const count = n !== undefined ? `${n} ${n === 1 ? "reseña" : "reseñas"}` : "";
  return (
    <span className="stars" role="img" aria-label={`${v.toFixed(1)} de 5${count ? `, ${count}` : ""}`}>
      <span className="glyphs">{starStr(v)}</span> <b>{v.toFixed(1)}</b>
      {count && <span className="n"> ({count})</span>}
    </span>
  );
}

/** La tacita del logo, para las tarjetas sin foto. */
const THUMB_CUP = cupSvg({ body: "#FFFBF5", rim: "#8A5530", stroke: "#2B1D17", mark: "#C0692B" }, 44);
export function CupMark() {
  return <span className="cupmark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: THUMB_CUP }} />;
}

export function Lightbox({ src, onClose }: { src: string | null; onClose: () => void }) {
  if (!src) return null;
  return (
    <div className="lightbox" onClick={onClose} role="dialog" aria-label="Foto ampliada">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Foto ampliada" />
    </div>
  );
}

/** Suki con un mensaje y una acción, para cuando no hay nada que mostrar. */
export function EmptyState({ text, action, onAction, primary = false }: { text: string; action: string; onAction: () => void; primary?: boolean }) {
  return (
    <div className="emptystate">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/suki-logo.svg" alt="" width={120} height={120} />
      <p>{text}</p>
      <button className={"btn" + (primary ? " primary" : "")} type="button" onClick={onAction}>
        {action}
      </button>
    </div>
  );
}

/** Etiqueta corta del estado: Abierto (verde suave), Cerrado (gris) o Sin horario. */
export function StatusPill({ cafe }: { cafe: Pick<Cafe, "hours"> }) {
  const st = openState(cafe);
  if (st.unknown) return <span className="status unknown">Sin horario</span>;
  return <span className={"status " + (st.open ? "open" : "closed")}>{st.open ? "Abierto" : "Cerrado"}</span>;
}

export function CafeCard({ cafe }: { cafe: Cafe }) {
  const { stats, favs, select, distanceTo, setHover } = useApp();
  const s = stats(cafe.id);
  const st = openState(cafe);
  const f = favs[cafe.id];
  const d = distanceTo(cafe);
  const photo = cafe.photos[0];
  const when = st.open && st.until ? `cierra ${fmt(st.until)}` : !st.open && st.opens ? `abre ${fmt(st.opens)}` : "";
  return (
    <button
      className="card"
      type="button"
      onClick={() => select(cafe.id)}
      onMouseEnter={() => setHover(cafe.id)}
      onMouseLeave={() => setHover(null)}
      onFocus={() => setHover(cafe.id)}
      onBlur={() => setHover(null)}
    >
      <span className="thumb">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo ? <img src={photoUrl(photo)} alt="" loading="lazy" /> : <CupMark />}
      </span>
      <span className="cbody">
        <span className="nm">{cafe.name}</span>
        <span className="sub">
          {cafe.barrio || "Tijuana"}
          {d !== null && ` · a ${kmText(d)}`}
        </span>
        <span className="meta">
          <StatusPill cafe={cafe} />
          {when && <span>{when}</span>}
          {f && <span className={"pill " + (f === "been" ? "been" : "want")}>{f === "been" ? "Ya fui" : "Quiero ir"}</span>}
        </span>
        <span className="meta">{s.n ? <Stars v={s.avg} n={s.n} /> : <span>Sin reseñas aún</span>}</span>
      </span>
    </button>
  );
}

/** Una reseña. `showWho` muestra el autor (en la ficha); si no, muestra el nombre de la cafetería (en el perfil). */
export function ReviewItem({ r, showWho }: { r: Review; showWho: boolean }) {
  const { user, isAdmin, nameOf, cafes, go, select, myReports, deleteReview, reportReview } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [busy, setBusy] = useState(false);
  const mine = user?.id === r.user_id;
  const cafe = cafes.find((c) => c.id === r.cafe_id);
  const reported = myReports.has(r.id);

  return (
    <div className="review">
      <div className="meta" style={{ margin: 0 }}>
        {showWho ? (
          <button className="who" type="button" onClick={() => go("profile", { profId: r.user_id })}>{nameOf(r.user_id)}</button>
        ) : (
          <button className="who" type="button" onClick={() => select(r.cafe_id)}>{cafe?.name || "Cafetería"}</button>
        )}
        <span className="stars">{starStr(r.rating)}</span>
        <span className="when">{new Date(r.created_at).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}</span>
        <span className="acts">
          {(mine || isAdmin) && (
            <button
              className="btn ghost sm"
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!confirm) return setConfirm(true);
                setBusy(true);
                await deleteReview(r.id);
              }}
            >
              {confirm ? "¿Seguro?" : "Borrar"}
            </button>
          )}
          {!mine && user && (reported ? (
            <span className="hint" style={{ padding: "6px 8px" }}>Reportada</span>
          ) : (
            <button className="btn ghost sm" type="button" onClick={() => setReporting(!reporting)}>Reportar</button>
          ))}
        </span>
      </div>
      {r.body && <p>{r.body}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {r.photo && <img src={photoUrl(r.photo)} alt="Foto de la reseña" loading="lazy" onClick={() => window.dispatchEvent(new CustomEvent("lightbox", { detail: photoUrl(r.photo!) }))} />}
      {reporting && (
        <div className="reportbox">
          <select className="field" aria-label="Motivo del reporte" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((x) => <option key={x}>{x}</option>)}
          </select>
          <button
            className="btn sm primary"
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await reportReview(r.id, reason);
              setBusy(false);
              setReporting(false);
            }}
          >
            Enviar reporte
          </button>
          <button className="btn sm" type="button" onClick={() => setReporting(false)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}

export const openLightbox = (src: string) => window.dispatchEvent(new CustomEvent("lightbox", { detail: src }));
