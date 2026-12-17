# Village Desk Parks & Recreation Lite

**Open-Source Program Catalog & Facility Calendar (Apache 2.0)**

Village Desk Parks & Recreation Lite is a lightweight, self-hostable civic portal for municipal parks departments built with Node.js, Express, and embedded SQLite (`node:sqlite`). It provides a public program catalog, a conflict-checked facility availability calendar, a registration request queue, and CSV exports with zero payment-gateway lock-in.

## Features

- **Public Program Catalog Viewer:** Filterable recreation catalog (`GET /api/programs`) displaying schedules, age groups, locations, and enrollment counts.
- **Facility Availability Calendar:** Community room, athletic field, and pavilion booking workflow (`GET /api/facilities`, `GET /api/bookings`, `POST /api/bookings`) with automatic `409 Conflict` double-booking prevention.
- **Registration Request Queue:** Simple intake and staff review queue (`GET /api/registrations`, `POST /api/registrations`, `PATCH /api/registrations/:id`) for approving, waitlisting, or cancelling participant requests.
- **CSV Reporting Export:** Downloadable CSV exports for programs (`GET /api/programs.csv`) and registrations (`GET /api/registrations.csv`).
- **Health & Container Ready:** `GET /health` probe, rootless `Dockerfile`, and `docker-compose.yml` with persistent SQLite volume.

## Quick Start

### Local (Node.js 22.13+ / 24 LTS)

```bash
npm install
npm start
```

Open `http://localhost:3002`.

### Run Automated Smoke Tests

```bash
npm test
```

### Docker Compose (Rootless)

```bash
docker compose up --build
```

## Lite vs. Enterprise

| Capability | Parks & Recreation Lite (Apache 2.0) | Parks & Recreation Enterprise (Agints.com) |
| :--- | :---: | :---: |
| Public Program Catalog & Filters | Included | Included |
| Facility Availability Calendar & Conflict Prevention | Included | Included |
| Basic Registration Request Queue | Included | Included |
| SQLite Local Persistence & CSV Exports | Included | Included |
| Rootless Docker & Health Check Endpoint | Included | Included |
| Municipal Payment Gateway & Zero-Markup Settlement | — | Enterprise |
| Automated Refund, Credit & Waitlist Financial Ledgers | — | Enterprise |
| Enterprise SSO / SAML / Granular Staff RBAC | — | Enterprise |
| Multi-Site League Scheduling & Membership Passes | — | Enterprise |
| Dual-Region Failover & 24/7/365 Managed SLA | — | Enterprise |

Learn more about Village Desk Enterprise at [agints.com](https://agints.com).

## Security

Please report security vulnerabilities responsibly at [https://agints.com/security/](https://agints.com/security/). See [SECURITY.md](./SECURITY.md) for details.

## License

Licensed under the [Apache License, Version 2.0](./LICENSE). Copyright 2026 GESHA LLC (d/b/a Agints.com).
