# Tempo

Running app built with Node 24, Next.js and strict TypeScript.

## Start locally

```sh
npm ci
npm run check
npm run dev
```

Open [Tempo](http://localhost:3000) to start a timer, set a goal or import a GPX file. The browser app works without accounts, credentials or Docker. [Activity](http://localhost:3000/activities) shows your running history. [Training](http://localhost:3000/training) includes three timed runs with on-screen instructions and optional speech from the browser. The [health endpoint](http://localhost:3000/api/health) checks server availability.

The app starts with labeled example runs. Hide them under Profile or save your first run. Summaries are local to this browser and origin. Clearing site data deletes them. The app parses GPX locally and discards coordinates after calculating the summary. The authenticated Supabase API below is separate and has no automatic sync with the browser log.

The timer starts without requesting location. Distance goals request GPS at the start. Other runs can enable it from the timer. GPS estimates require permission, HTTPS or localhost, and a visible tab. Keep the app open and save before leaving. Use GPX import for runs recorded in the background by a watch or mobile app.

## Route planner

Open [Run](http://localhost:3000/run) for the map or use Quick Start to start a timer immediately. For search and suggested routes, set `ORS_API_KEY` in `.env.local` at the project root and restart the dev server. Keep this key server-side. MapLibre loads map tiles from OpenFreeMap, which receives requests for the displayed area.

- The initial 5 km loop preview starts at Gelora Bung Karno, Jakarta. Tap the map, search for another place, or choose the GPS button to change the start. Search text and planning coordinates go through `POST /api/routes` to HeiGIT. Only the public GBK preview is reused in server memory for up to one hour.
- Loop and Out & Back each request four walking routes. Out & Back follows a path halfway to the target distance and retraces it. A to B requests alternatives between two pins. Tempo ranks candidates by distance, overlap, [way type](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/extra-info/waytype) and the selected preference. Distance and elevation are estimates. Check local access before running.
- Start Run shows your GPS position and warns when you are over 50 m away from the planned path. This is a visual guide without turn-by-turn directions. The activity log stores the summary. Bookmarks store planned coordinates in this browser. Download GPX exports a planned track without timestamps.
- The API has a per-process request budget. Configure a shared rate limit for public deployments with multiple instances.

## Motion and interaction

GSAP animates the home poster, navigation, route selections and dialogs. Anime.js animates the distance display, chart and route playback. The interface respects the system reduced motion preference. Playback remains available on demand.

- On [Run](http://localhost:3000/run), choose **Preview route** to follow the path. Drag the distance slider or use the arrow keys to pause and inspect a point. Preview speed is illustrative. It does not predict a running pace or start the tracker.
- On [Training](http://localhost:3000/training), move across a card or focus it and press the left and right arrow keys to preview scheduled cues. Tap or press Enter to see the full plan.

Tempo uses the supplied logo and Pexels photos `pexels-kampus-8381745.jpg` and `pexels-airamdphoto-36541459.jpg`. Crops, overlays and monochrome treatments are applied in CSS.

## Project commands

- `npm run check` runs Biome, Next route type generation, TypeScript and Vitest.
- `npm run format` applies formatting and safe lint fixes.
- `npm run build` builds the production server. Run it with `npm start`.
- GitHub Actions runs checks and builds on pushes and pull requests.

## Connect Supabase

1. For local development with Docker running, use `npm run db:start`. Apply subsequent migrations with `npm run db:migrate`. Stop with `npm run db:stop`. Alternatively, apply the SQL in `supabase/migrations` to a fresh Supabase project. The migration assumes PostGIS in the extensions schema.
2. Copy `.env.example` to `.env.local`. Set the Supabase API URL and publishable key from the CLI output or project settings. Keep service credentials out of the app. Restart the dev server.
3. Sign in with Supabase Auth using a test account. Use its access token as the bearer token. Tempo currently verifies existing sessions. Account creation and sign-in screens are outside this phase.

With a test session token in the PowerShell environment variable TEMPO_TOKEN and a local GPX file, run

```powershell
$headers = @{ Authorization = "Bearer $env:TEMPO_TOKEN" }
$url = 'http://localhost:3000/api/activities'
Invoke-RestMethod -Method Post -Uri $url -Headers $headers -ContentType 'application/gpx+xml' -InFile ./run.gpx
Invoke-RestMethod -Uri $url -Headers $headers
```

## Activity contract

POST accepts raw UTF-8 GPX, up to 4 MiB and 50,000 trackpoints. Each track segment needs at least two points. Times must include offsets and increase across the file at millisecond precision. The importer treats the file as one run and preserves optional elevation and heart rate. It discards the original XML.

GET returns the latest 50 summaries. Both endpoints omit route and sensor samples. A successful import returns 201. Missing or invalid sessions return 401. Same owner and start time returns 409, even for a different file. Size, media type and invalid track errors return 413, 415 and 422 respectively. Missing configuration or database failure returns 503.

## Engineering decisions

- `src/domain/gpx.ts` normalizes samples. [RUNALYZE's import formats](https://runalyze.com/help/article/features?_locale=en) informed the separate adapter boundary. A future FIT adapter can return the same sample structure.
- `src/domain/activity.ts` sums great-circle distances inside each segment. Elapsed pace includes pauses and gaps. GPS noise is unfiltered. No moving time or inferred sensor values are reported.
- [Strava's upload contract](https://developers.strava.com/docs/uploads/) informed timestamp validation and duplicate handling. Tempo processes small files synchronously.
- [Strava's map visibility settings](https://support.strava.com/en-us/articles/15402012-how-do-i-edit-my-map-visibility-on-strava) illustrate why future sharing needs a separate privacy review. All rows are owner-only. PostgreSQL stores segmented samples and a PostGIS MultiLineString in longitude, latitude order. Deleting an auth user cascades to their activities.
- The Supabase client uses the runner's bearer token. Row-level security limits access by owner. Users can write their own rows directly through the Supabase Data API, so these metrics are self-reported. Require trusted ingestion before using them for competitive rankings.

## Test boundary

Vitest runs synthetic GPX tests, simulated HTTP calls through the Supabase SDK and a real SQL migration in embedded PGlite with PostGIS. The database test substitutes the Supabase auth schema and roles. Verify the full Auth and PostgREST path against a running Supabase instance before release.
