import { TRAVEL_MODES } from "../services/routes";
import { fairnessLabel, formatDistance, formatDuration } from "./formatters";

const c = (n) => Number(n.toFixed(6)); // keep links short

// Plain links (no API, no key, no cost) that open the person's maps app.
export const venueUrl = (v) => `https://www.google.com/maps/search/?api=1&query=${c(v.lat)},${c(v.lng)}`;

export const directionsUrl = (from, venue, mode) =>
  `https://www.google.com/maps/dir/?api=1&origin=${c(from.lat)},${c(from.lng)}&destination=${c(venue.lat)},${c(venue.lng)}&travelmode=${TRAVEL_MODES[mode].gmaps}`;

export const buildShareText = ({ participants, pick, mode, destination, onward }) => {
  const { venue } = pick;
  const lines = [`Let's meet at ${venue.name}`];
  if (venue.address) lines.push(venue.address);
  lines.push(venueUrl(venue), "", `Travel times (${TRAVEL_MODES[mode].verb}):`);
  participants.forEach((p, i) => {
    lines.push(`- ${p.name}: ${formatDuration(pick.times[i])}, ${formatDistance(pick.distances[i])}`);
  });
  lines.push("", `Longest trip ${formatDuration(pick.longestSec)} · ${fairnessLabel(pick.fairness)} (${pick.fairness}%)`);
  if (destination) {
    lines.push("", `Then on to ${destination.name}` + (onward ? `: ${formatDuration(onward.durationSec)} ${TRAVEL_MODES[mode].verb}` : ""));
  }
  lines.push("", "Planned with SmartMeetPoint");
  return lines.join("\n");
};
