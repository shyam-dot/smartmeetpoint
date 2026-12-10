export const formatDuration = (sec) => {
  if (sec == null) return "N/A";
  const min = Math.round(sec / 60);
  if (min < 1) return "<1 min";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

export const formatDistance = (meters) => {
  if (meters == null) return "";
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
};

export const formatCount = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`);

export const fairnessLabel = (score) => (score >= 80 ? "Very even" : score >= 55 ? "Fairly even" : "Uneven");
