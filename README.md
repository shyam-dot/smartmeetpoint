# SmartMeetPoint

Find a fair place for a group to meet. Add everyone's starting point, pick how they're travelling, and SmartMeetPoint looks for cafés, restaurants, parks or attractions near the middle, then checks **real Google travel times** from every person to every candidate.

It recommends two things:

- **Quickest overall**: the lowest combined travel time.
- **Fairest**: the shortest longest journey, so nobody gets the raw deal.

The interface and temporary meeting plan run in the browser. Two small Vercel serverless endpoints call Places and Routes with private API keys; the app does not store user data.

## How it works

1. Each person's start is chosen with Places Autocomplete (or "Use my current location").
2. The geographic midpoint (geometric median, pulled toward the final destination if you set one) is used only to *find candidates*.
3. Places API (New) returns up to 12 popular venues of the chosen type around it.
4. Routes API computes a travel-time matrix: every person to every venue, in the chosen mode.
5. Venues are ranked on combined time and on longest trip. Routes for the selected venue are drawn on the map.

Travel times and distances are always Google's. If a call fails or a mode isn't supported for a region (transit and cycling coverage varies), you see an error, never an estimate.

## Features

- Add, edit and remove people (up to 10); use your current location
- Drive, transit, cycle and walk
- Per-person ETA and distance, combined time, fairness score
- Best pick, the fairest alternative, and other options sortable by either measure
- Optional final destination, with "places to visit nearby" you can choose from
- Share meeting details (native share sheet on phones, clipboard on desktop)
- Interactive map with participant pins, candidate venues and routes

## Setup

Requires Node 20+ (Vercel config targets Node 24).

```bash
npm install
cp .env.example .env     # then add your three keys
npx vercel dev
```

### Google Cloud

1. Create or pick a project at <https://console.cloud.google.com> and **enable billing** (Maps Platform needs it; there is a monthly free usage allowance).
2. Enable these APIs under *APIs & Services > Library*:
   - Maps JavaScript API
   - Places API (New)
   - Routes API
3. Create **three API keys** under *Google Maps Platform > Keys & Credentials*, and restrict each key to its matching API:
   - **Maps JavaScript key:** Maps JavaScript API only. Set application restriction to Websites (HTTP referrers); add `http://localhost:3000/*` and your deployed URL, e.g. `https://your-app.vercel.app/*`. This key is public in the browser bundle.
   - **Places key:** Places API (New) only. This key is used by `/api/places` on the server and is never sent to the browser.
   - **Routes key:** Routes API only. This key is used by `/api/routes` on the server and is never sent to the browser.
4. Copy `.env.example` to `.env`, then set `VITE_GOOGLE_MAPS_API_KEY`, `PLACES_API_KEY`, and `ROUTES_API_KEY` to their respective keys. Do not commit `.env`.
5. On Vercel, set all three variables in *Project Settings > Environment Variables* and redeploy. Set `VITE_GOOGLE_MAPS_API_KEY` for the build; the other two are server runtime variables. For server keys, use an IP restriction only if your hosting has stable outbound IPs; keep the API restriction enabled either way.
6. Set daily quota limits for Places API and Routes API in Google Cloud to bound usage.

Places Autocomplete, Place Details, text search and nearby search use the Places key through `/api/places`. Route matrices and displayed route lines use the Routes key through `/api/routes`. The map display alone uses the Maps JavaScript key. The serverless endpoints reject cross-origin browser requests and validate request sizes and fields. Because this is a public app without accounts, also set Google Cloud quotas to limit proxy abuse.

### Cost notes

One search makes roughly: 1 to 3 Autocomplete/Place Details calls per person added, 1 Nearby Search, 1 Route Matrix (people x up to 12 venues elements), 1 Nearby Search for trip ideas, and one Compute Routes call per person when you view a venue. Changing travel mode re-runs only the matrix. Traffic-aware driving and rating fields sit in higher pricing tiers; check the current Google Maps Platform price list.

## Scripts

| Command | What it does |
| --- | --- |
| `npx vercel dev` | Local app plus `/api/places` and `/api/routes` functions |
| `npm test` | Unit tests (ranking, midpoint, Routes parsing, finder, share text) |
| `npm run build` | Production build in `dist/` |

## Project layout

```
src/
  Planner.js            state and orchestration
  components/           PlaceSearch, ParticipantList, MapDisplay, ResultsPanel, SetupNotice, Icons
  services/             places.js, routes.js, finder.js (discovery + ranking pipeline)
  utils/                math, ranking, formatters, share
api/
  places.js             Places API proxy (server key)
  routes.js             Routes API proxy (server key)
```

## Limits

- People must be within 500 km of each other.
- Transit and cycling routes depend on Google's coverage in the area.
- Venue candidates are capped at 12 per search to keep Routes usage predictable (`MAX_CANDIDATES` in `services/finder.js`).

## License

MIT. See [LICENSE](LICENSE).
