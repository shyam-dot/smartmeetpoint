import React from "react";
import { Icon } from "./Icons";
import { TRAVEL_MODES } from "../services/routes";
import { fairnessLabel, formatCount, formatDistance, formatDuration } from "../utils/formatters";
import { haversineDistance } from "../utils/math";
import { directionsUrl, venueUrl } from "../utils/share";

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function PickCard({ title, pick, active, onClick, onHover, children }) {
  return (
    <button type="button" className={`pick ${active ? "active" : ""}`} onClick={onClick} onMouseEnter={onHover} onMouseLeave={() => onHover?.(null)} onFocus={onHover} onBlur={() => onHover?.(null)} aria-pressed={active}>
      <span className="pick-title">{title}</span>
      <span className="pick-name">{pick.venue.name}</span>
      <span className="pick-stats">
        {formatDuration(pick.totalSec)} combined · longest {formatDuration(pick.longestSec)}
      </span>
      {children}
    </button>
  );
}

function ResultsPanel({
  result, mode, participants, selected, onSelect, sortBy, setSortBy, directRoutes = [],
  routeState, destination, onClearDestination, tripIdeas, onPickTrip, onShare, copied, onHoverVenue,
}) {
  const { bestTotal, bestFair } = result;
  const same = bestTotal.venue.id === bestFair.venue.id;
  const { venue } = selected;
  const slowest = Math.max(...selected.times);
  const others = (sortBy === "total" ? result.byTotal : result.byFair).filter((s) => s.venue.id !== venue.id).slice(0, 5);

  let fairNote = null;
  if (!same) {
    const shorter = bestTotal.longestSec - bestFair.longestSec;
    const more = bestFair.totalSec - bestTotal.totalSec;
    fairNote = `Longest trip ${formatDuration(shorter)} shorter, ${formatDuration(more)} more combined`;
  }

  return (
    <section className="results" aria-label="Meeting spot results">
      <div className="results-head">
        <h2>{same ? "Best spot for everyone" : "Two good options"}</h2>
        <button type="button" className={`btn btn-ink btn-sm ${copied ? "is-done" : ""}`} onClick={onShare}>
          <Icon name={copied ? "check" : "share"} size={16} /> {copied ? "Copied" : "Share"}
        </button>
      </div>

      <div className="picks">
        {same ? (
          <PickCard title="Quickest and fairest" pick={bestTotal} active={venue.id === bestTotal.venue.id} onClick={() => onSelect(bestTotal.venue.id)} onHover={() => onHoverVenue?.(bestTotal.venue.id)} />
        ) : (
          <>
            <PickCard title="Quickest overall" pick={bestTotal} active={venue.id === bestTotal.venue.id} onClick={() => onSelect(bestTotal.venue.id)} onHover={() => onHoverVenue?.(bestTotal.venue.id)} />
            <PickCard title="Fairest" pick={bestFair} active={venue.id === bestFair.venue.id} onClick={() => onSelect(bestFair.venue.id)} onHover={() => onHoverVenue?.(bestFair.venue.id)}>
              <span className="pick-note">{fairNote}</span>
            </PickCard>
          </>
        )}
      </div>

      <article className="venue" aria-live="polite" onMouseEnter={() => onHoverVenue?.(venue.id)} onMouseLeave={() => onHoverVenue?.(null)}>
        <h3>{venue.name}</h3>
        <p className="venue-meta">
          {venue.typeLabel}
          {venue.rating != null && (
            <>
              {venue.typeLabel && " · "}
              <Icon name="star" size={13} /> {venue.rating.toFixed(1)}
              {venue.ratingCount != null && ` (${formatCount(venue.ratingCount)})`}
            </>
          )}
        </p>
        {venue.address && <p className="venue-address">{venue.address}</p>}
        <a className="text-link" href={venueUrl(venue)} target="_blank" rel="noopener noreferrer">
          Open in Google Maps <Icon name="external" size={14} />
        </a>

        <ul className="etas" aria-label={`Travel times ${TRAVEL_MODES[mode].verb}`}>
          {participants.map((p, i) => (
            <li key={p.id} className="eta">
              <span className="eta-dot" style={{ "--c": p.color }} aria-hidden="true" />
              <span className="eta-name">{p.name}</span>
              <span className="eta-time">{formatDuration(selected.times[i])}</span>
              <span className="eta-bar" aria-hidden="true">
                <span style={{ width: `${(selected.times[i] / slowest) * 100}%`, background: p.color }} />
              </span>
              <span className="eta-dist">{formatDistance(selected.distances[i])}</span>
              <a className="icon-btn" href={directionsUrl(p, venue, mode)} target="_blank" rel="noopener noreferrer" aria-label={`Directions for ${p.name} to the shared meeting point`}>
                <Icon name="directions" size={16} />
              </a>
            </li>
          ))}
        </ul>

        {destination && directRoutes.some(Boolean) && (
          <div className="direct-routes" aria-label={`Optional direct routes to ${destination.name}`}>
            <strong>Prefer to go separately?</strong>
            <p>Each person can go straight to {destination.name} instead of meeting first.</p>
            {participants.map((person, index) => {
              const route = directRoutes[index];
              if (!route) return null;
              return (
                <a key={person.id} href={directionsUrl(person, destination, mode)} target="_blank" rel="noopener noreferrer">
                  <span className="eta-dot" style={{ "--c": person.color }} aria-hidden="true" />
                  <span>{person.name}: {formatDuration(route.durationSec)} · {formatDistance(route.distanceM)}</span>
                  <span>Go directly</span>
                </a>
              );
            })}
          </div>
        )}

        <dl className="stats">
          <div><dt>Combined</dt><dd>{formatDuration(selected.totalSec)}</dd></div>
          <div><dt>Longest trip</dt><dd>{formatDuration(selected.longestSec)}</dd></div>
          <div><dt>Fairness</dt><dd>{selected.fairness}%<small>{fairnessLabel(selected.fairness)}</small></dd></div>
        </dl>

        {routeState.loading && <p className="hint"><span className="spinner spinner-sm" /> Drawing routes…</p>}
        {routeState.error && <p className="inline-error" role="alert"><Icon name="alert" size={15} /> {routeState.error}</p>}

        {destination && (
          <div className="onward">
            <Icon name="flag" size={16} />
            <div>
              <strong>Meet at {venue.name}, then go together to {destination.name}</strong>
              <span>
                {routeState.onward
                  ? `Shortest by distance · ${formatDuration(routeState.onward.durationSec)} · ${formatDistance(routeState.onward.distanceM)} ${TRAVEL_MODES[mode].verb}`
                  : routeState.loading ? "Finding the shortest route…" : routeState.onwardError || "Route unavailable; the dotted line is a straight-line guide."}
              </span>
            </div>
            <a className="onward-action" href={directionsUrl(venue, destination, mode)} target="_blank" rel="noopener noreferrer">
              <Icon name="directions" size={16} />
              <span>Navigate together</span>
            </a>
            <button type="button" className="icon-btn" onClick={onClearDestination} aria-label="Remove final destination">
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
      </article>

      {others.length > 0 && (
        <div className="block">
          <div className="block-head">
            <h3>Other options</h3>
            <div className="segmented segmented-sm" role="group" aria-label="Sort other options">
              <button type="button" aria-pressed={sortBy === "total"} onClick={() => setSortBy("total")}>Combined</button>
              <button type="button" aria-pressed={sortBy === "fair"} onClick={() => setSortBy("fair")}>Longest trip</button>
            </div>
          </div>
          <ul className="alts">
            {others.map((s) => (
              <li key={s.venue.id}>
                <button type="button" onClick={() => onSelect(s.venue.id)} onMouseEnter={() => onHoverVenue?.(s.venue.id)} onMouseLeave={() => onHoverVenue?.(null)} onFocus={() => onHoverVenue?.(s.venue.id)} onBlur={() => onHoverVenue?.(null)}>
                  <span className="alt-name">{s.venue.name}</span>
                  <span className="alt-stats">
                    {formatDuration(s.totalSec)} combined · longest {formatDuration(s.longestSec)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {result.skipped > 0 && (
            <p className="hint">{plural(result.skipped, "place")} left out: no route was found for everyone.</p>
          )}
        </div>
      )}

      <div className="block">
        <div className="block-head"><h3>Going somewhere together?</h3></div>
        {tripIdeas.status === "loading" && <p className="hint"><span className="spinner spinner-sm" /> Finding places to visit…</p>}
        {tripIdeas.status === "error" && <p className="inline-error"><Icon name="alert" size={15} /> {tripIdeas.error}</p>}
        {tripIdeas.status === "ready" && tripIdeas.items.length === 0 && <p className="hint">No tourist spots found near this meeting area.</p>}
        {tripIdeas.items.length > 0 && (
          <>
            <p className="hint">Pick one and we'll look for a meeting spot on the way.</p>
            <ul className="ideas">
              {tripIdeas.items.map((t) => {
                const chosen = destination && destination.id === t.id;
                return (
                  <li key={t.id}>
                    <div>
                      <span className="idea-name">{t.name}</span>
                      <span className="idea-sub">
                        {t.typeLabel || "Place"} · {formatDistance(haversineDistance(result.center.lat, result.center.lng, t.lat, t.lng) * 1000)} away
                      </span>
                    </div>
                    <button type="button" className={`btn btn-sm ${chosen ? "btn-ink" : "btn-line"}`} onClick={() => onPickTrip(t)} disabled={chosen}>
                      {chosen ? "Chosen" : "Go together"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

export default ResultsPanel;
