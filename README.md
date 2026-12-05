# FOOTSTAT

FOOTSTAT brings match schedules, results, player profiles, club comparisons and pre-match forecasts together in a responsive football dashboard. It opens on a current ESPN scoreboard with source-provided club badges. The backend refreshes five European league feeds every minute and retains the latest successful responses in .football-iq/scoreboard.sqlite. Developers can opt into the October 2024 historical snapshot with `APP_MODE=replay`. Match times use the browser's time zone.

![FOOTSTAT matchday overview](docs/screenshots/overview.png)

## Run locally

Install Node.js 24 LTS. In this directory run the following commands.

```sh
npm ci
npm run db:generate
npm run build
npm start
```

Open [the local dashboard](http://127.0.0.1:4000). For frontend and backend development use `npm run dev`. Developer replay requires APP_MODE=replay. The archive uses bundled data and stores local accounts in `.football-iq/accounts.sqlite`. Guest favourites and theme preferences persist in the browser. Account favourites persist on the server.

## Explore the developer replay

- Open **Match centre** on the featured fixture and select **Prediction** for the trained model's probabilities, goal estimates, scorelines and contributing factors.
- Open **Competitions** for seasonal standings, home and away filters, participating teams, fixtures and results. **National teams** covers the 2022 World Cup. Its final includes extra-time goals and the shootout score.
- Open **Players** for sourced player profiles and 2023/24 club statistics. **Analytics** compares two players or clubs and charts league goals.
- Use **Newsroom**, **Transfers** and team **Updates** for dated reports and verified official links. Player photographs and the Emirates panorama carry credits in the footer.
- Search by club, competition, match or player. Use the star on a profile or fixture to follow it. The personal feed links reports to followed entities.

## Data coverage

The domestic archive has 12,513 completed matches from five leagues across 2018/19–2024/25. A separate public-domain World Cup archive supplies 64 matches, venues, goal events and shootout outcomes. The replay conceals future results and serves forecasts whose underlying match histories are available at the replay date. Dates can be changed through `ARCHIVE_DATE`. Coverage is partial in some seasons. Reconstructed tables use points, goal difference and goals scored and can differ from official tables after deductions or competition-specific tie-breaks.

The bundled editorial selection contains three historical Premier League player profiles. Detailed squads, lineups, live match statistics, injuries and transfers depend on licensed upstream coverage. The adapter caches its last successful results and shows freshness. Browser polling and server-sent events deliver saved provider changes. The optional news synchroniser reads a publisher-approved RSS feed. Configure the feed and its publisher together.

## Deployment

Copy `.env.example` to `.env`. Set strong independent values for `POSTGRES_PASSWORD` and `ML_SERVICE_KEY`. Use a URL-safe database password for the supplied Compose connection string. Configure your licensed API-Football key and subscribed leagues to activate current match data. Without the key the live desk uses its ESPN adapter.

```sh
docker compose up --build -d

```

Compose starts PostgreSQL, Redis, FastAPI and the Express application. Express applies migrations before listening on port 4000. Database and ML ports stay on the Compose network. For a developer replay database, `npm run db:seed` imports both match archives, editorial records, verified social links, model metadata and forecast outputs into PostgreSQL. The public-domain replay reads the pinned snapshot files. Production authentication, provider quotas, source cache and live fixture ingestion use PostgreSQL.

For an internet-facing deployment, put an HTTPS reverse proxy in front of the loopback web port, retain the original Host header, set `COOKIE_SECURE=true`, and use persistent backups for the database volume. The included health endpoints are `/api/health` on Express and `/health` on the internal ML service. Use deployment logs for upstream sync failures. The unit of deployment is the Compose application.

## Running the live model locally on Windows

Use Node 24, Python with the dependencies in ml-service/requirements.txt, and npm ci. The production frontend is built with npm run build. To start the complete local setup, run these commands from the repository root in separate terminals after the data download completes.

1. Run `python data/refresh_current.py` to fetch completed competitive results.
2. Run `node --import tsx scripts/local-postgres.ts` to start persistent PostgreSQL on loopback port 5447, migrate and refresh history.
3. Run `./scripts/run-ml.ps1` to start authenticated inference on port 8047.
4. Run `./scripts/run-local.ps1` to serve the dashboard on port 4177.

APP_MODE defaults to live. A missing football key uses the ESPN scoreboard and roster adapters. API_FOOTBALL_KEY plus DATABASE_URL selects the licensed adapter. NEWS_RSS_URL and NEWS_PUBLISHER enable an approved publisher feed. GEMINI_API_KEY optionally classifies article categories. REDIS_URL enables BullMQ forecast refreshes. SEQ_LEN selects 20, 25 or 30 when using the bundled trained checkpoints. The supplied 30-match default has conservative eligibility. Inference withholds output below that window. See docs/model.md for measured results.

## Verification

```sh
npm test
npm run test:postgres
npm run build
python -m unittest discover -s ml-service
python -m pip install playwright
python tests/browser.py
```

The browser check requires a running instance and Chrome and selects the live or replay checks from its mode. Override `TEST_URL` or `BROWSER_CHANNEL` as needed. The database integration test starts an isolated temporary PostgreSQL cluster and verifies migrations, duplicate-safe ingestion, feed outages, sessions, preferences and saved favourites. [Screenshots](docs/screenshots) cover the dashboard, match forecast and player page.

## Reference

[Architecture and data model](docs/architecture.md) · [Provider comparison and operating limits](docs/providers.md) · [REST API specification](docs/openapi.json) · [Photography credits](frontend/public/media/credits.html)

