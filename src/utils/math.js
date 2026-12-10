export const haversineDistance = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// Largest straight-line gap between any two points, in km.
export const maxPairwiseKm = (points) => {
  let max = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      max = Math.max(max, haversineDistance(points[i].lat, points[i].lng, points[j].lat, points[j].lng));
    }
  }
  return max;
};

// Arithmetic midpoint of participant coordinates, used when the user selects no venue type.
export const calculateGeographicMidpoint = (points) => ({
  lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
  lng: points.reduce((sum, p) => sum + p.lng, 0) / points.length,
});

// Geographic midpoint used only to *discover* candidate venues.
// Two points: plain midpoint. Three or more: geometric median (Weiszfeld),
// which minimises total straight-line distance. Real travel times decide the winner later.
export const calculateOptimalMeetingPoint = (friends, dest) => {
  const points = friends.map((f) => ({ lat: f.lat, lng: f.lng }));
  if (dest) points.push({ lat: dest.lat, lng: dest.lng });

  let lat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  let lng = points.reduce((s, p) => s + p.lng, 0) / points.length;
  if (points.length <= 2) return { lat, lng };

  for (let iter = 0; iter < 50; iter++) {
    let numLat = 0, numLng = 0, den = 0;
    for (const p of points) {
      const w = 1 / Math.max(haversineDistance(lat, lng, p.lat, p.lng), 0.001);
      numLat += p.lat * w;
      numLng += p.lng * w;
      den += w;
    }
    lat = numLat / den;
    lng = numLng / den;
  }
  return { lat, lng };
};
