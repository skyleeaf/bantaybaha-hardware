# BantayBaha portal

React + TypeScript + Tailwind CSS + Leaflet front end for the BantayBaha flood
nowcasting prototype.

## Commands

```bash
npm install
VITE_API_BASE_URL=http://localhost:8000 npm run dev   # http://localhost:5173
npm run test:run                                      # Vitest
npm run build                                         # tsc -b && vite build
npm run preview
```

`VITE_API_BASE_URL` is client-visible by design. Never place a server secret in
a `VITE_*` variable.

## What it shows

- **Live corridor:** both nodes with measured depth, MMDA status, rainfall,
  online state, last-seen time, and the +30-minute median forecast.
- **Leaflet map:** custom depth pins, MMDA legend, node switcher, recent
  readings. The initial view frames both choke points; selecting a node flies
  to it.
- **Forecast:** observed history plus the 15–60 minute q10/q50/q90 band, 15 cm
  and 40 cm threshold lines, and per-horizon values. Everything is read from
  the API.
- **From the road:** only administrator-verified sightings.
- **Admin desk:** pending queue with verify/reject, node health, and the
  held-out storm benchmark artifact (MAE, RMSE, coverage, threshold detection,
  lead time, per-horizon table, provenance).

## Data and empty states

No demo readings, placeholder metrics, or sample reports are compiled into the
UI. When the API is unreachable or a node has no reading, the portal says so and
shows the last timestamp instead of inventing a value.

## Tests

`src/lib/format.test.ts` covers status mapping, depth/time formatting, forecast
series, chart domain and SVG path construction. `src/lib/api.test.ts` covers the
typed client, bearer headers, report payloads and error surfacing.
