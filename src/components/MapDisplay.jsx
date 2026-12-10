import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { GoogleMap, OverlayViewF, PolylineF } from "@react-google-maps/api";
import { Icon } from "./Icons";

const DEFAULT_CENTER = { lat: 11.0, lng: 78.5 };

// Quiet base map so the routes and pins carry the colour.
const MAP_STYLES = [
  { stylers: [{ saturation: -65 }, { lightness: 6 }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "water", stylers: [{ color: "#c9dbe6" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#f2e3b8" }] },
];

const centerOffset = (w, h) => ({ x: -w / 2, y: -h / 2 });

// The library rebuilds an overlay whenever `position` changes identity, so keep it stable.
const Pin = ({ position, z = 1, children }) => {
  const pos = useMemo(() => ({ lat: position.lat, lng: position.lng }), [position.lat, position.lng]);
  return (
    <OverlayViewF position={pos} mapPaneName="overlayMouseTarget" getPixelPositionOffset={centerOffset} zIndex={z}>
      <div className="pin-layer">{children}</div>
    </OverlayViewF>
  );
};

const casing = { strokeColor: "#ffffff", strokeOpacity: 0.95, strokeWeight: 9, zIndex: 1, clickable: false };
const dashed = {
  strokeOpacity: 0,
  zIndex: 3,
  clickable: false,
  icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 1, strokeColor: "#15171c", scale: 3 }, offset: "0", repeat: "14px" }],
};

function MapDisplay({ participants, result, selected, routes, onward, destination, tripIdeas, onSelectVenue, status }) {
  const mapRef = useRef(null);
  const options = useMemo(
    () => ({
      disableDefaultUI: true,
      zoomControl: true,
      zoomControlOptions: { position: window.google.maps.ControlPosition.RIGHT_BOTTOM },
      clickableIcons: false,
      gestureHandling: "greedy",
      styles: MAP_STYLES,
    }),
    []
  );

  const onLoad = useCallback((map) => {
    mapRef.current = map;
  }, []);

  // Frame everything that matters whenever the cast of the map changes.
  const sig = [
    participants.map((p) => `${p.id}:${p.lat},${p.lng}`).join("|"),
    selected ? selected.venue.id : "",
    destination ? `${destination.lat},${destination.lng}` : "",
    routes ? routes.length : 0,
  ].join("#");

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !participants.length) return;
    const bounds = new window.google.maps.LatLngBounds();
    participants.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    if (selected) bounds.extend({ lat: selected.venue.lat, lng: selected.venue.lng });
    if (destination) bounds.extend({ lat: destination.lat, lng: destination.lng });
    (routes || []).forEach((path) => path && path.forEach((pt) => bounds.extend(pt)));
    if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
      map.setCenter(bounds.getCenter());
      map.setZoom(14);
    } else {
      const small = window.innerWidth <= 860;
      map.fitBounds(bounds, { top: 64, right: small ? 36 : 64, bottom: small ? 40 : 64, left: small ? 36 : 64 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  return (
    <div className="map-wrap">
      <GoogleMap mapContainerClassName="map" center={DEFAULT_CENTER} zoom={7} options={options} onLoad={onLoad}>
        {(routes || []).map((path, i) =>
          path && path.length > 1 ? (
            <React.Fragment key={participants[i]?.id ?? i}>
              <PolylineF path={path} options={casing} />
              <PolylineF path={path} options={{ strokeColor: participants[i]?.color, strokeOpacity: 1, strokeWeight: 5, zIndex: 2, clickable: false }} />
            </React.Fragment>
          ) : null
        )}
        {onward && onward.path.length > 1 && <PolylineF path={onward.path} options={dashed} />}

        {tripIdeas.map((t) => (
          <Pin key={t.id} position={{ lat: t.lat, lng: t.lng }} z={1}>
            <span className="marker marker-idea" title={t.name} />
          </Pin>
        ))}

        {result &&
          result.scored
            .filter((s) => !selected || s.venue.id !== selected.venue.id)
            .map((s) => (
              <Pin key={s.venue.id} position={{ lat: s.venue.lat, lng: s.venue.lng }} z={2}>
                <button type="button" className="marker marker-candidate" onClick={() => onSelectVenue(s.venue.id)} aria-label={`Show ${s.venue.name}`} title={s.venue.name} />
              </Pin>
            ))}

        {participants.map((p) => (
          <Pin key={p.id} position={{ lat: p.lat, lng: p.lng }} z={5}>
            <span className="marker marker-person" style={{ "--c": p.color }} title={`${p.name}: ${p.label}`}>
              {p.name.charAt(0).toUpperCase()}
            </span>
          </Pin>
        ))}

        {destination && (
          <Pin position={{ lat: destination.lat, lng: destination.lng }} z={6}>
            <span className="marker marker-destination" title={`Final destination: ${destination.name}`}>
              <Icon name="flag" size={16} />
            </span>
          </Pin>
        )}

        {selected && (
          <Pin position={{ lat: selected.venue.lat, lng: selected.venue.lng }} z={8}>
            <span className="marker marker-venue" title={selected.venue.name}>
              <Icon name="pin" size={20} />
            </span>
          </Pin>
        )}
      </GoogleMap>
      {status && (
        <div className="map-status" role="status">
          <span className="spinner spinner-sm" /> {status}
        </div>
      )}
    </div>
  );
}

export default MapDisplay;
