import React, { useEffect, useMemo, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { AttributionControl, MapContainer, Marker, Polyline, TileLayer, ZoomControl, useMap } from "react-leaflet";
import { Icon } from "./Icons";
import { TILE_URL } from "../services/geoapify";

const DEFAULT_CENTER = [11.0, 78.5];
const ATTRIBUTION =
  'Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> | ' +
  '<a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a> ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a> contributors';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Markers are small styled DOM nodes (see .marker in App.css), anchored at their centre.
const makeIcon = (className, size, html = "") =>
  L.divIcon({ className: "pin-reset", html: `<span class="marker ${className}">${html}</span>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

const pinSvg = renderToStaticMarkup(<Icon name="pin" size={20} />);
const flagSvg = renderToStaticMarkup(<Icon name="flag" size={16} />);
const candidateIcon = makeIcon("marker-candidate", 16);
const ideaIcon = makeIcon("marker-idea", 12);
const venueIcon = makeIcon("marker-venue", 44, pinSvg);
const destinationIcon = makeIcon("marker-destination", 34, flagSvg);

// Frames everything that matters whenever the cast of the map changes.
function Framer({ points, sig }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    const small = window.innerWidth <= 860;
    const pad = small ? 36 : 64;
    if (points.length === 1) map.setView(points[0], 14);
    else map.fitBounds(L.latLngBounds(points), { paddingTopLeft: [pad, pad + 8], paddingBottomRight: [pad, pad], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return null;
}

function MapDisplay({ participants, result, selected, routes, onward, destination, tripIdeas, onSelectVenue, status }) {
  const [tileProblem, setTileProblem] = useState(false);

  // Each person's colour reaches the marker through a CSS variable. Rebuilt only when the list changes.
  const personIcons = useMemo(
    () =>
      Object.fromEntries(
        participants.map((p) => [
          p.id,
          L.divIcon({
            className: "pin-reset",
            html: `<span class="marker marker-person" style="--c:${esc(p.color)}">${esc(p.name.charAt(0).toUpperCase())}</span>`,
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
        ])
      ),
    [participants]
  );

  const frame = [
    ...participants.map((p) => [p.lat, p.lng]),
    ...(selected ? [[selected.venue.lat, selected.venue.lng]] : []),
    ...(destination ? [[destination.lat, destination.lng]] : []),
    ...(routes || []).flatMap((path) => (path ? [path[0], path[path.length - 1]].filter(Boolean).map((q) => [q.lat, q.lng]) : [])),
  ];
  const sig = [
    participants.map((p) => `${p.id}:${p.lat},${p.lng}`).join("|"),
    selected ? selected.venue.id : "",
    destination ? `${destination.lat},${destination.lng}` : "",
    routes ? routes.length : 0,
  ].join("#");

  return (
    <div className="map-wrap">
      <MapContainer center={DEFAULT_CENTER} zoom={7} zoomControl={false} attributionControl={false} className="map" scrollWheelZoom>
        <TileLayer
          url={TILE_URL}
          attribution={ATTRIBUTION}
          maxZoom={20}
          detectRetina
          eventHandlers={{ tileerror: () => setTileProblem(true), tileload: () => setTileProblem(false) }}
        />
        <ZoomControl position="bottomright" />
        <AttributionControl position="bottomright" prefix={false} />
        <Framer points={frame} sig={sig} />

        {(routes || []).map((path, i) =>
          path && path.length > 1 ? (
            <React.Fragment key={participants[i]?.id ?? i}>
              <Polyline positions={path.map((q) => [q.lat, q.lng])} pathOptions={{ color: "#ffffff", weight: 9, opacity: 0.95, interactive: false }} />
              <Polyline positions={path.map((q) => [q.lat, q.lng])} pathOptions={{ color: participants[i]?.color, weight: 5, opacity: 1, lineCap: "round", interactive: false }} />
            </React.Fragment>
          ) : null
        )}
        {onward && onward.path.length > 1 && (
          <Polyline positions={onward.path.map((q) => [q.lat, q.lng])} pathOptions={{ color: "#15171c", weight: 3, dashArray: "2 8", lineCap: "round", interactive: false }} />
        )}

        {tripIdeas.map((t) => (
          <Marker key={t.id} position={[t.lat, t.lng]} icon={ideaIcon} title={t.name} keyboard={false} zIndexOffset={0} />
        ))}

        {result &&
          result.scored
            .filter((s) => !selected || s.venue.id !== selected.venue.id)
            .map((s) => (
              <Marker
                key={s.venue.id}
                position={[s.venue.lat, s.venue.lng]}
                icon={candidateIcon}
                title={s.venue.name}
                zIndexOffset={200}
                eventHandlers={{ click: () => onSelectVenue(s.venue.id) }}
              />
            ))}

        {participants.map((p) => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={personIcons[p.id]} title={`${p.name}: ${p.label}`} zIndexOffset={500} />
        ))}

        {destination && <Marker position={[destination.lat, destination.lng]} icon={destinationIcon} title={`Final destination: ${destination.name}`} zIndexOffset={600} />}
        {selected && <Marker position={[selected.venue.lat, selected.venue.lng]} icon={venueIcon} title={selected.venue.name} zIndexOffset={800} />}
      </MapContainer>

      {tileProblem && (
        <div className="map-notice" role="alert">
          Map tiles aren't loading. Check your connection and the Geoapify key's allowed addresses.
        </div>
      )}
      {status && (
        <div className="map-status" role="status">
          <span className="spinner spinner-sm" /> {status}
        </div>
      )}
    </div>
  );
}

export default MapDisplay;
