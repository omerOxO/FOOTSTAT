# FOOTSTAT

FOOTSTAT brings match schedules, results, player profiles, club comparisons and pre-match forecasts together in a responsive football dashboard. It opens on a current ESPN scoreboard with source-provided club badges. The backend refreshes five European league feeds every minute and retains the latest successful responses in .football-iq/scoreboard.sqlite. The Historical replay link opens 27 October 2024. Arsenal–Liverpool is the featured fixture. Match times use the browser's time zone.

![FOOTSTAT matchday overview](docs/screenshots/overview.png)

## Run locally

Install Node.js 24 LTS. In this directory run the following commands.

```sh
npm ci
npm run db:generate
npm run build
npm start
```

Open [the local dashboard](http://127.0.0.1:4000). For frontend and backend development use `npm run dev`. The archive uses bundled data and stores local accounts in `.football-iq/accounts.sqlite`. Guest favourites and theme preferences persist in the browser. Account favourites persist on the server.

## Explore

- Open **Match centre** on the featured fixture and select **Prediction** for the trained model's probabilities, goal estimates, scorelines and contributing factors.
- Open **Competitions** for seasonal standings, home and away filters, participating teams, fixtures and results. **National teams** covers the 2022 World Cup. Its final includes extra-time goals and the shootout score.
- Open **Players** for sourced player profiles and 2023/24 club statistics. **Analytics** compares two players or clubs and charts league goals.
- Use **Newsroom**, **Transfers** and team **Updates** for dated reports and verified official links. Player photographs and the Emirates panorama carry credits in the footer.
- Search by club, competition, match or player. Use the star on a profile or fixture to follow it. The personal feed links reports to followed entities.

## Data coverage

The domestic archive has 12,513 completed matches from five leagues across 2018/19–2024/25. A separate public-domain World Cup archive supplies 64 matches, venues, goal events and shootout outcomes. The replay conceals future results and serves forecasts whose underlying match histories are available at the replay date. Dates can be changed through `ARCHIVE_DATE`. Coverage is partial in some seasons. Reconstructed tables use points, goal difference and goals scored and can differ from official tables after deductions or competition-specific tie-breaks.

The bundled editorial selection contains three historical Premier League player profiles. Detailed squads, lineups, live match statistics, injuries and transfers depend on licensed upstream coverage. The adapter caches its last successful results and shows freshness. Browser polling and server-sent events deliver saved provider changes. The optional news synchroniser reads a publisher-approved RSS feed. Configure the feed and its publisher together.

## Deployment

Copy `.env.example` to `.env`. Set strong independent values for `POSTGRES_PASSWORD` and `ML_SERVICE_KEY`. Use a URL-safe database password for the supplied Compose connection string. Configure your licensed API-Football key and subscribed leagues to activate current match data. An empty provider key keeps the historical replay.

```sh
docker compose up --build -d
docker compose exec web npm run db:seed
```

Compose starts PostgreSQL, Redis, FastAPI and the Express application. Express applies migrations before listening on port 4000. Database and ML ports stay on the Compose network. The seed command idempotently imports both match archives, editorial records, verified social links, model metadata and forecast outputs into PostgreSQL. The public-domain replay reads the pinned snapshot files. Production authentication, provider quotas, source cache and live fixture ingestion use PostgreSQL.

For an internet-facing deployment, put an HTTPS reverse proxy in front of the loopback web port, retain the original Host header, set `COOKIE_SECURE=true`, and use persistent backups for the database volume. The included health endpoints are `/api/health` on Express and `/health` on the internal ML service. Use deployment logs for upstream sync failures. The unit of deployment is the Compose application.

## Machine learning

The repository includes the trained PyTorch checkpoint, forecast exports and an evaluation report. The primary model uses 60 previous covered domestic matches for each team. On the chronological test set it reached 52.33% accuracy. Draw recall is particularly weak. [Model report](docs/model.md) · [Evaluation metrics](ml-service/evaluation.json)

```sh
python -m pip install -r ml-service/requirements.txt
python ml-service/train.py
```

Training regenerates the checkpoint, evaluation and forecast exports. Rebuild historical data with `python data/prepare.py REVISION` and `python data/international.py REVISION` using revisions recorded in the matching source manifests. Reproducing the exact checkpoint can depend on the Python, NumPy and PyTorch versions. To run local inference, set the same `ML_SERVICE_KEY` for both services, set `ML_SERVICE_URL=http://127.0.0.1:8000` for Express, and run `python -m uvicorn app:app --app-dir ml-service --port 8000`.

## Verification

```sh
npm test
npm run test:postgres
npm run build
python -m unittest discover -s ml-service -p test_model.py
python -m pip install playwright
python tests/browser.py
```

The browser check requires a running archive instance and Chrome. Override `TEST_URL` or `BROWSER_CHANNEL` as needed. The database integration test starts an isolated temporary PostgreSQL cluster and verifies migrations, duplicate-safe ingestion, feed outages, sessions, preferences and saved favourites. [Screenshots](docs/screenshots) cover the dashboard, match forecast and player page.

## Reference

[Architecture and data model](docs/architecture.md) · [Provider comparison and operating limits](docs/providers.md) · [REST API specification](docs/openapi.json) · [Photography credits](frontend/public/media/credits.html)

