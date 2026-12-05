# Architecture and database

| Layer | Responsibility |
| --- | --- |
| React, Vite and TypeScript | Responsive dashboard, theme and account controls, route-level analytics bundle and accessible navigation |
| React Router and TanStack Query | Entity navigation, request deduplication, refresh and error states |
| Express | Same-origin REST endpoints, validation, throttling, session cookies, search and data freshness |
| Prisma and PostgreSQL | Canonical provider entities, fixture ingestion, quotas, sessions, preferences, source cache and explicit relationships |
| Redis | Optional short-lived shared fixture snapshot cache with PostgreSQL fallback |
| FastAPI and PyTorch | Service-key-authenticated inference, temporal history checks and trained checkpoint loading |

## Request and refresh flow

Express serves the frontend and API from one origin. The browser uses only application endpoints for data and opens articles under the internal /news route with plain-text attribution. Archive mode reads pinned files once per process. The provider job refreshes the configured leagues on a quota-aware schedule. SSE clients receive a sync timestamp and invalidate relevant TanStack Query requests. A polling fallback refreshes match views. When upstream collection fails, the last good snapshot retains its original timestamp.

Live source payloads pass through the adapter in `backend/src/provider.ts`. Calls to the same resource share an in-flight request. PostgreSQL maintains daily budget counters and an ingestion lease. Transactions commit each league's fixture revision. Profile details use separate read-through caches. News RSS runs on a 10-minute interval and atomically replaces a local fallback cache.

## Relational model

The full schema and initial SQL migration are under `backend/prisma`. Competition, Team and Player use internal keys and unique provider–external-ID mappings. Seasons belong to competitions. Fixtures link two teams, a season and an optional stadium. The fixture key and its external identity are unique. Date, competition and team indexes serve common access patterns.

SquadMembership, Appearance, MatchLineup, MatchEvent, Standing, PlayerSeasonStat and TeamSeasonStat represent seasonal or match-specific facts. Availability holds injury or suspension source information. Transfers link players and clubs. NewsSource and Article link through ArticleTeam and ArticlePlayer. TeamSocial and PlayerSocial store verification metadata. ModelVersion and Prediction preserve versioned inference contracts. Some detailed resources currently use the provider cache until a normalized ingestion workflow is enabled.

User, Session and Favourite store account-level data independently of the provider. Sessions contain only a hash of a random token and an expiry date. Passwords use salted scrypt. The session cookie is HttpOnly with SameSite=Lax and optional Secure transport. Favourite identity consists of user, resource kind and entity identifier. Local archive mode mirrors these account operations in SQLite. Browser-only guests use localStorage.

## Operational limits

Each process keeps a working fixture catalogue for inexpensive archive search and in-memory aggregation. The provider snapshot cache reduces repeat reads. Large multi-season public deployments should move search, standings aggregation and pagination into indexed database queries and maintain measured capacity limits. Every provider entitlement and public deployment requires operator verification. The included notification setting records preference only.
