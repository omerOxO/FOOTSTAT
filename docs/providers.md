# Football data sources

## Current fixtures and player data

API-Football v3 is the live adapter. Its competition catalogue includes per-season coverage flags. The synchroniser queries that catalogue, intersects it with the operator's selected leagues, and only requests available seasons. A league being listed does not guarantee access to its current season, a player's statistics or a specific fixture's lineup.

| Provider | Coverage, history and match detail | Limits and cost observed on 4 December 2026 | Reuse |
| --- | --- | --- | --- |
| API-Football | Coverage lists over 1,200 leagues/cups. Dates, results, live scores, squads, match events, transfers and injuries are available subject to season/fixture coverage. The free tier restricts seasons. | Free tier 100 requests/day. Pro lists 7,500/day for US$16/month. Pro allows 300 requests/minute, with a 5 requests/second pacing limit. | Application display is subject to the agreement. Direct resale requires permission. Badges, photographs and other third-party media may require separate rights. [Coverage](https://www.api-football.com/coverage), [pricing](https://www.api-football.com/pricing), [terms](https://www.api-football.com/terms) |
| Sportmonks | Over 2,200 leagues, live results, historical fixtures, lineups and statistics. News, transfer rumours and xG are separately offered products. Check contracted leagues, seasons, features and historical access. | Starter lists five leagues and 2,000 calls per entity/hour at €29/month billed monthly. | Check the licence for end-user display, retention, leagues and add-ons. [Product](https://www.sportmonks.com/football-api/), [plans](https://www.sportmonks.com/football-api/plans-pricing/) |
| football-data.org | Free tier includes fixtures and tables across 12 competitions with delayed schedules and scores. The deeper-data package adds lineups, scorers, cards and squads. The historical ML package advertises ten seasons. Injury and transfer feeds are outside its listed core features. | 10 requests/minute free. The €12/month package lists live scores and 20 requests/minute. | Review attribution and subscription terms for the application. [Plans and included features](https://www.football-data.org/pricing), [terms](https://www.football-data.org/terms) |

## Historical candidates

- OpenFootball publishes public-domain results and fixture lists. This permits distributing a reproducible offline snapshot. Its score records support pre-match form and goals features. They do not contain a complete all-competitions history, player availability, xG or event streams. [Dataset and licence](https://github.com/openfootball/football.json)
- StatsBomb Open Data provides events, lineups and selected 360 data across a curated set of competitions. Coverage is discontinuous for many clubs. Follow the repository's attribution and licence requirements. [Dataset](https://github.com/statsbomb/open-data)
- Football-Data.co.uk publishes historical results, match statistics and bookmaker odds with fields that vary by country, season and source. Public download availability alone does not establish commercial redistribution rights. [Data and field notes](https://www.football-data.co.uk/data.php)
- Kaggle is a catalogue of separately licensed datasets. Check each upload's original data source, version, coverage and redistribution licence before use. [Dataset documentation](https://www.kaggle.com/docs/datasets)

## Operating the live adapter

Set DATABASE_URL, run the Prisma migration, set API_FOOTBALL_KEY on the server and restart Express. The key is sent only to the fixed API-Sports origin. Historical archive browsing is available without a key.

| Setting | Default | Purpose |
| --- | --- | --- |
| API_FOOTBALL_LEAGUES | 39 | Comma-separated provider league IDs. The provider catalogue determines whether each requested league exists. |
| API_FOOTBALL_SEASON | Current season reported for each league | Set an allowed starting year to use a past season on a restricted plan. |
| API_FOOTBALL_SYNC_MINUTES | 30 | Interval between full fixture refreshes. A paid quota can support shorter intervals. |
| API_FOOTBALL_DAILY_LIMIT | 100 | Shared, transactional UTC-day budget for all requests, including detail pages, retries and pagination. |
| API_FOOTBALL_PER_MINUTE | 10 | Outbound request pacing for a single server process. For multiple readers, budget minute capacity between replicas. |

One watched league polled every 30 minutes typically needs up to 48 fixture calls/day plus catalogue maintenance and on-demand profile requests. Size the quota and interval together. Real-time score latency depends on this interval and the provider's coverage. A quota or upstream error preserves the last successful fixture snapshot and its timestamp. A cold start with an invalid key cannot manufacture a live catalogue.

The scheduler leases a PostgreSQL row before synchronising, upserts teams and stadiums, and commits a league fixture revision in a transaction. Provider aliases link remote IDs to canonical club, player and competition records. Merging a second provider requires an explicit identity crosswalk. Matching by name alone can incorrectly combine different teams. Independent cached resources carry independent update times. Fixture details are read through on demand and coalesced per process. Sensitive news, social handles and injury estimates are never inferred from fixtures.

## Backend adapter contracts

| Function in backend/src/provider.ts | Result |
| --- | --- |
| startProviderSync(db) | Starts scheduled ingestion and returns a stop callback. |
| syncProvider(db, provider?) | Runs a leased sync. A replacement adapter implements catalogue and fixtures. |
| readProviderSnapshot(db) | Canonical fixture rows, watched competition seasons, most recent successful full sync, stale flag and last error. |
| readProviderMatch(db, canonicalFixtureId) | Events, source lineups, match statistics and retrieval timestamp when authorised and available. |
| readProviderTeam(db, canonicalTeamId) | Club metadata, venue and current provider squad with canonical player IDs. |
| readProviderPlayer(db, canonicalPlayerId, year) | Available provider season data including the club and competition for each statistics period. |
| readProviderStandings(db, canonicalCompetitionId, year) | Grouped source tables when the season declares standings coverage. |

A null result means the requested canonical entity has no matching provider coverage. A fresh empty source list remains empty. Read-through requests can fail on first use if upstream access is unavailable. Server routes should represent this as a temporarily unavailable resource.

Set API_FOOTBALL_HISTORY_SEASONS to the number of prior subscribed seasons to ingest for live forecasting. The default is zero. Previously imported historical seasons are skipped on later refreshes.

Set API_FOOTBALL_ENRICH_TEAMS=true to rotate through team metadata, squads, transfers and supported injury feeds in the background. Size the daily quota for those additional calls. The oldest cached squad refreshes first. On-demand team pages can populate the same cache.

## News and display permissions

The RSS adapter requires a publisher-approved HTTPS feed and permission for the displayed excerpts and plain-text attribution. The desk can also produce factual result briefs from structured match scores. Guardian Open Platform Commercial is a potential licensed source. Its price, quota and throttle are individually negotiated. Obtain written terms covering internal-only article pages, attribution, imagery and any automated classification before enabling an integration. The current adapter accepts RSS. Guardian Content API would require a separate adapter. [Commercial access](https://open-platform.theguardian.com/access/)

The ESPN endpoints power the local scoreboard and current training history. Access to these endpoints does not establish public redistribution rights. Confirm rights to display and retain match data, club marks and photographs before a public deployment.
