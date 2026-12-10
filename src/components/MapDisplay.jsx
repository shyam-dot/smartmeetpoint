import React, { useEffect, useRef, useState } from "react";
import { AttributionControl, LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, Popup, setWorkerUrl } from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";

// Vite serves the worker as an asset URL instead of relying on a blob worker.
setWorkerUrl(mapWorkerUrl);

const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const EMPTY = { type: "FeatureCollection", features: [] };
const DEFAULT_CENTER = [78.5, 11];

const toFeatureCollection = (features) => ({ type: "FeatureCollection", features });
const pointFeature = (lng, lat) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lng, lat] } });

// Build a small geodesic circle so the midpoint zone stays round at any latitude.
const midpointCircle = (center, radiusM = 700) => {
  if (!center) return EMPTY;
  const lat1 = (center.lat * Math.PI) / 180;
  const lon1 = (center.lng * Math.PI) / 180;
  const angular = radiusM / 6371008.8;
  const ring = [];
  for (let i = 0; i <= 48; i += 1) {
    const bearing = (i * 2 * Math.PI) / 48;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing));
    const lon2 = lon1 + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1), Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2));
    ring.push([(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return toFeatureCollection([{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }]);
};

const markerButton = ({ className, label, color, text }) => {
  const el = document.createElement("button");
  el.type = "button";
  el.className = `map-marker marker ${className}`;
  el.setAttribute("aria-label", label);
  el.title = label;
  if (color) el.style.setProperty("--c", color);
  if (text) el.textContent = text;
  if (className === "marker-venue") {
    el.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  }
  return el;
};

const popupContent = (title, detail) => {
  const card = document.createElement("div");
  card.className = "map-popup";
  const heading = document.createElement("strong");
  heading.textContent = title;
  card.append(heading);
  if (detail) {
    const sub = document.createElement("span");
    sub.textContent = detail;
    card.append(sub);
  }
  return card;
};

function MapDisplay({ participants, result, selected, routes, onward, destination, tripIdeas, onSelectVenue, hoveredVenueId, onHoverVenue, status }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef([]);
  const venueElementsRef = useRef(new Map());
  const popupRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapProblem, setMapProblem] = useState(false);

  // A map is an external resource. Always remove it so React Strict Mode can remount safely.
  useEffect(() => {
    if (!containerRef.current) return undefined;
    let loaded = false;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: STYLE_URL,
      center: DEFAULT_CENTER,
      zoom: 4,
      maxZoom: 19,
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");

    const onLoad = () => {
      loaded = true;
      setMapProblem(false);
      map.addSource("midpoint-zone", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "midpoint-zone-fill", type: "fill", source: "midpoint-zone", paint: { "fill-color": "#1f5fd1", "fill-opacity": 0.1 } });
      map.addLayer({ id: "midpoint-zone-outline", type: "line", source: "midpoint-zone", paint: { "line-color": "#1f5fd1", "line-opacity": 0.35, "line-width": 1.5, "line-dasharray": [2, 2] } });
      map.addSource("midpoint-point", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "midpoint-point-dot", type: "circle", source: "midpoint-point", paint: { "circle-radius": 5, "circle-color": "#1f5fd1", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
      setMapReady(true);
    };
    const onError = () => {
      if (!loaded) setMapProblem(true);
    };
    map.on("load", onLoad);
    map.on("error", onError);

    return () => {
      map.off("load", onLoad);
      map.off("error", onError);
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      popupRef.current?.remove();
      popupRef.current = null;
      venueElementsRef.current.clear();
      map.remove();
      if (mapRef.current === map) mapRef.current = null;
    };
  }, []);

  // Keep the midpoint zone and colored route line layers in sync with the selected venue.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !map.isStyleLoaded()) return;
    map.getSource("midpoint-zone")?.setData(midpointCircle(result?.center));
    const pointSource = map.getSource("midpoint-point");
    pointSource?.setData(result?.center ? toFeatureCollection([pointFeature(result.center.lng, result.center.lat)]) : EMPTY);

    participants.forEach((_, i) => {
      const sourceId = `participant-route-${i}`;
      const casingId = `${sourceId}-casing`;
      const lineId = `${sourceId}-line`;
      if (map.getLayer(lineId)) map.removeLayer(lineId);
      if (map.getLayer(casingId)) map.removeLayer(casingId);
      if (map.getSource(sourceId)) map.removeSource(sourceId);
    });
    if (map.getLayer("onward-route-line")) map.removeLayer("onward-route-line");
    if (map.getLayer("onward-route-casing")) map.removeLayer("onward-route-casing");
    if (map.getSource("onward-route")) map.removeSource("onward-route");

    routes?.forEach((path, i) => {
      if (!path || path.length < 2) return;
      const sourceId = `participant-route-${i}`;
      const line = toFeatureCollection([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: path.map((p) => [p.lng, p.lat]) } }]);
      map.addSource(sourceId, { type: "geojson", data: line });
      map.addLayer({ id: `${sourceId}-casing`, type: "line", source: sourceId, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": 8, "line-opacity": 0.9 } });
      map.addLayer({ id: `${sourceId}-line`, type: "line", source: sourceId, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": participants[i]?.color || "#1f5fd1", "line-width": 4.5, "line-opacity": 0.95 } });
    });
    if (onward?.path?.length > 1) {
      const line = toFeatureCollection([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: onward.path.map((p) => [p.lng, p.lat]) } }]);
      map.addSource("onward-route", { type: "geojson", data: line });
      map.addLayer({ id: "onward-route-casing", type: "line", source: "onward-route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fff", "line-width": 6, "line-opacity": 0.85 } });
      map.addLayer({ id: "onward-route-line", type: "line", source: "onward-route", layout: { "line-cap": "round", "line-join": "round", "line-dasharray": [2, 2] }, paint: { "line-color": "#15171c", "line-width": 2.5, "line-opacity": 0.9 } });
    }
  }, [mapReady, participants, result, routes, onward]);

  // Markers use DOM buttons for keyboard access and safe text labels, with popups for places.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];
    venueElementsRef.current.clear();

    const addMarker = (el, coords, zIndex = 0) => {
      const marker = new Marker({ element: el, anchor: "center" }).setLngLat(coords).addTo(map);
      marker.getElement().style.zIndex = String(zIndex);
      markersRef.current.push(marker);
      return marker;
    };
    participants.forEach((p) => addMarker(markerButton({ className: "marker-person", color: p.color, text: p.name.charAt(0).toUpperCase(), label: `${p.name}: ${p.label}` }), [p.lng, p.lat], 5));

    tripIdeas.forEach((place) => {
      const el = markerButton({ className: "marker-idea", label: `Activity idea: ${place.name}` });
      el.addEventListener("click", () => {
        popupRef.current?.remove();
        popupRef.current = new Popup({ offset: 12, closeOnClick: true }).setDOMContent(popupContent(place.name, place.typeLabel || place.address)).setLngLat([place.lng, place.lat]).addTo(map);
      });
      addMarker(el, [place.lng, place.lat], 1);
    });

    result?.scored.forEach((scored) => {
      const place = scored.venue;
      const isSelected = place.id === selected?.venue.id;
      const el = markerButton({ className: isSelected ? "marker-venue" : "marker-candidate", label: `${place.name}${isSelected ? ", selected meetup venue" : ", select meetup venue"}` });
      venueElementsRef.current.set(place.id, el);
      el.addEventListener("mouseenter", () => onHoverVenue?.(place.id));
      el.addEventListener("mouseleave", () => onHoverVenue?.(null));
      el.addEventListener("click", () => {
        onSelectVenue(place.id);
        const details = place.address || place.typeLabel;
        popupRef.current?.remove();
        popupRef.current = new Popup({ offset: isSelected ? 26 : 14, closeOnClick: true })
          .setDOMContent(popupContent(place.name, details))
          .setLngLat([place.lng, place.lat])
          .addTo(map);
      });
      addMarker(el, [place.lng, place.lat], isSelected ? 6 : 3);
    });

    if (destination) {
      const el = markerButton({ className: "marker-destination", label: `Final destination: ${destination.name}`, text: "⚑" });
      addMarker(el, [destination.lng, destination.lat], 7);
    }
  }, [mapReady, participants, result, selected, destination, tripIdeas, onSelectVenue, onHoverVenue]);

  // Keep relevant points in view as participants, routes, and the chosen venue change.
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const points = [
      ...participants,
      ...(selected ? [selected.venue] : []),
      ...(destination ? [destination] : []),
      ...(routes || []).flatMap((path) => path || []),
      ...(onward?.path || []),
    ].filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (!points.length) return;
    if (points.length === 1) {
      map.easeTo({ center: [points[0].lng, points[0].lat], zoom: 14, duration: 450 });
      return;
    }
    const bounds = new LngLatBounds();
    points.forEach((p) => bounds.extend([p.lng, p.lat]));
    if (bounds.getNorthEast().distanceTo(bounds.getSouthWest()) < 30) {
      map.easeTo({ center: bounds.getCenter(), zoom: 14, duration: 450 });
      return;
    }
    const small = window.innerWidth <= 860;
    const pad = small ? 30 : 56;
    map.fitBounds(bounds, { padding: { top: pad, right: pad, bottom: pad, left: pad }, maxZoom: 16, duration: 450 });
  }, [mapReady, participants, selected, destination, routes, onward]);

  useEffect(() => {
    venueElementsRef.current.forEach((el, id) => el.classList.toggle("is-hovered", id === hoveredVenueId));
  }, [hoveredVenueId, result, selected]);

  return (
    <div className="map-wrap">
      <div ref={containerRef} className="map" role="region" aria-label="Meeting locations and travel routes" />
      {mapProblem && <div className="map-notice" role="alert">The map style could not load. Check your connection and reload the page.</div>}
      {status && <div className="map-status" role="status"><span className="spinner spinner-sm" /> {status}</div>}
    </div>
  );
}

export default MapDisplay;
