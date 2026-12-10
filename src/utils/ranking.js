// Pure scoring of candidate venues from real route-matrix results (seconds / metres).

// 100 = everyone travels the same time. Drops as the biggest gap from the average grows.
export const fairnessScore = (seconds) => {
  if (seconds.length < 2) return 100;
  const avg = seconds.reduce((a, b) => a + b, 0) / seconds.length;
  if (avg === 0) return 100;
  const maxDev = Math.max(...seconds.map((s) => Math.abs(s - avg)));
  return Math.max(0, Math.min(100, Math.round(100 - (maxDev / avg) * 100)));
};

/**
 * @param venues       candidate venues, index = destinationIndex
 * @param cells        route matrix cells: { originIndex, destinationIndex, durationSec, distanceM }
 * @param originCount  number of participants
 * Venues missing a route for any participant are dropped (counted in `skipped`).
 */
export const rankVenues = (venues, cells, originCount) => {
  const grid = venues.map(() => Array(originCount).fill(null));
  for (const c of cells) {
    if (c.durationSec != null && grid[c.destinationIndex]) grid[c.destinationIndex][c.originIndex] = c;
  }

  const scored = [];
  let skipped = 0;
  venues.forEach((venue, i) => {
    const row = grid[i];
    if (row.some((c) => !c)) {
      skipped++;
      return;
    }
    const times = row.map((c) => c.durationSec);
    scored.push({
      venue,
      times,
      distances: row.map((c) => c.distanceM),
      totalSec: times.reduce((a, b) => a + b, 0),
      longestSec: Math.max(...times),
      fairness: fairnessScore(times),
    });
  });

  const byRating = (a, b) => (b.venue.rating ?? 0) - (a.venue.rating ?? 0);
  const byTotal = [...scored].sort((a, b) => a.totalSec - b.totalSec || a.longestSec - b.longestSec || byRating(a, b));
  const byFair = [...scored].sort((a, b) => a.longestSec - b.longestSec || a.totalSec - b.totalSec || byRating(a, b));

  return { scored, byTotal, byFair, bestTotal: byTotal[0] || null, bestFair: byFair[0] || null, skipped };
};
