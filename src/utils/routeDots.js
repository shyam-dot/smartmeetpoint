const EARTH_RADIUS_M = 6371008.8;

const segmentLength = ([lng1, lat1], [lng2, lat2]) => {
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

/** Turn a routed [longitude, latitude] path into evenly spaced map dots. */
export const routeDotFeatures = (path, spacingM = 70) => {
  if (!Array.isArray(path) || path.length < 2 || !path.every((point) => Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1])) || !Number.isFinite(spacingM) || spacingM <= 0) return [];
  const dots = [];
  const addDot = ([lng, lat]) => dots.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lng, lat] } });
  addDot(path[0]);
  let untilNext = spacingM;

  for (let i = 1; i < path.length; i += 1) {
    const start = path[i - 1];
    const end = path[i];
    if (![...start, ...end].every(Number.isFinite)) continue;
    const length = segmentLength(start, end);
    if (!length) continue;
    while (untilNext < length) {
      const fraction = untilNext / length;
      addDot([start[0] + (end[0] - start[0]) * fraction, start[1] + (end[1] - start[1]) * fraction]);
      untilNext += spacingM;
    }
    untilNext -= length;
    if (untilNext <= 0) untilNext = spacingM;
  }

  const last = path[path.length - 1];
  if (last.every(Number.isFinite) && dots.length > 0) {
    const lastDot = dots[dots.length - 1].geometry.coordinates;
    if (segmentLength(lastDot, last) > spacingM / 2) addDot(last);
  }
  return dots;
};
