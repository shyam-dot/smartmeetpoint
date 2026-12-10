# SmartMeetPoint

Find a fair place for a group to meet. Add everyone's starting point, choose how they're travelling, and SmartMeetPoint finds nearby cafés, restaurants, parks, or attractions. It then compares **real travel times** from every person to each candidate.

[![Architecture diagram of shyam-dot/smartmeetpoint](https://gitdiagram.com/shyam-dot/smartmeetpoint/diagram.png)](https://gitdiagram.com/shyam-dot/smartmeetpoint?utm_source=readme&utm_medium=picture)

It recommends two things:

- **Quickest overall**: the lowest combined travel time.
- **Fairest**: the shortest longest journey, so nobody gets the raw deal.

Everything runs in the browser. There is no backend, database, or account, and meetup data is not saved: it stays in React state and disappears when you reload. The map uses [MapLibre GL JS](https://maplibre.org/) with [OpenFreeMap](https://openfreemap.org/). [Geoapify](https://www.geoapify.com/) provides address search, nearby places, and routing with OpenStreetMap data.

## How it works

1. Each person's start is chosen with address autocomplete (or "Use my current location").
2. For venue searches, the geographic median (pulled toward the final destination if set) finds candidates. With **None**, the app instead calculates and displays the arithmetic midpoint of everyone's starting coordinates.
3. Geoapify Places returns up to 12 named venues of the chosen type around it.
4. Geoapify's Route Matrix gives every person's travel time to every venue, in the chosen mode.
5. Venues are ranked on combined time and on longest trip. Routes for the selected venue are drawn on the MapLibre map.

Travel times and distances always come from Geoapify. If a call fails, or a travel mode has no route, you see an error, never an estimate.

## Features

- Add, edit and remove people (up to 10); use your current location
- Walking, cycling, bike and car
- Hangout searches for turf and sports pitches, cinemas and theatres, arcades and bowling, malls, and adventure parks
- Choose **None** to get the calculated group midpoint and travel times to it without searching for venues
- Per-person ETA and distance, combined time, fairness score
- Best pick, the fairest alternative, and other options sortable by either measure
- Optional final destination, with nearby places to visit you can choose from
- Add an after-meet destination to see a shortest-distance route from the selected meeting point
- Share meeting details (native share sheet on phones, clipboard on desktop), plus per-person directions links
- Interactive map with participant pins, candidate venues and routes

## Setup

Requires Node.js 24, as specified by the project and deployment configuration.

```bash
npm ci
cp .env.example .env     # then add your Geoapify key
npm run dev
```

### Get a Geoapify key (free, no card)

1. Sign up at <https://myprojects.geoapify.com> and create a project. A key is generated for you.
2. Put it in `.env` as `VITE_GEOAPIFY_API_KEY=...`, then restart `npm run dev` (Vite only reads `.env` at startup).
3. **Lock the key to your site.** The key ships to the browser by design, so in the key's settings allow only your addresses (`http://localhost:5173` and your deployed URL). Otherwise anyone can copy it and use your daily credits.
4. On Vercel, add the same variable under *Project Settings > Environment Variables* and redeploy.

Geoapify usage depends on the plan and endpoint; autocomplete and routing requests consume credits, while route-matrix usage depends on origin/destination pairs. OpenFreeMap renders the basemap separately. Check provider pricing for current limits. Attribution is shown on the map.

## Good to know

- **Driving** uses Geoapify's approximated traffic model, not live traffic.
- **No ratings or reviews.** OpenStreetMap places don't have them.
- Venue quality depends on how well OpenStreetMap covers the area. Unnamed places are skipped.
- People must be within 500 km of each other.
- Candidates are capped at 12 per search (`MAX_CANDIDATES` in `services/finder.js`) to keep credit use predictable.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 5173 |
| `npm test` | Unit tests (ranking, midpoint, Geoapify request and response handling, finder, share text) |
| `npm run build` | Production build in `dist/` |

## Project layout

```
src/
  Planner.jsx           state and orchestration
  components/           PlaceSearch, ParticipantList, MapDisplay (MapLibre), ResultsPanel, SetupNotice, Icons
  services/             geoapify.js (shared client), places.js, routes.js, finder.js (discovery + ranking)
  utils/                math, ranking, formatters, share
```

## License

MIT. See [LICENSE](LICENSE).
`n
