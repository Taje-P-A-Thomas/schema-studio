# Schema Studio

![CI](https://github.com/Taje-P-A-Thomas/schema-studio/actions/workflows/ci.yml/badge.svg)

Design a relational database on a live diagram, then run real PostgreSQL queries against it in the browser.

**Live demo:** https://taje-schema-explorer.vercel.app  
**Portfolio pillar:** Data & Governance  
**More of my work:** [all projects](https://github.com/Taje-P-A-Thomas?tab=repositories)

![Screenshot](docs/screenshot.jpg)

## The problem

Learning or reviewing a database design is hard when the diagram, the DDL and the sample data all live in different places.

## What it does

Draw tables and keys on a drag-and-drop entity relationship diagram, edit columns, generate DDL, load sample rows and run real PostgreSQL in a private in-browser sandbox.

- Drag-and-drop entity relationship diagram with PK/FK links
- Column editor with types, keys, checks and generated DDL
- Real PostgreSQL in the browser (PGlite) for running queries
- Saved queries and run history for every schema
- Worked examples: a university registrar and an RHD/LHD auto parts store

## Who it's for

Students, analysts and teams designing or reviewing relational databases.

## How it works

Tables and keys are drawn on a drag-and-drop entity relationship diagram, and the column editor sets types, keys and checks, then generates the DDL. Sample rows load into PGlite, which is PostgreSQL compiled to WebAssembly, so queries run privately in the visitor's own browser rather than on a server. Schemas, saved queries and run history are stored in Neon Postgres.

## Built with

| | |
|---|---|
| **Languages** | JavaScript (JSX), SQL, CSS |
| **Tools** | Next.js 15 (App Router), React 19, Server Actions, Route Handlers, Neon Postgres (pg), shared @pillar/core package (sign-in, database, SVG charts), Vercel, PGlite (PostgreSQL compiled to WebAssembly, loaded from jsDelivr), DDL generator |
| **Architecture** | Browser → Next.js 15 App Router on Vercel (React Server Components and Server Actions) → ER diagram editor and DDL generator, with PGlite running SQL in the browser → shared core: cookie sessions with scrypt-hashed passwords → Neon Postgres (own table prefix) |

## Accessibility and quality

- Every field has a name a screen reader reads out, including the fields inside tables.
- A "Skip to content" link, a clear keyboard focus ring, and dialogs that keep focus inside until you close them.
- Text colours meet contrast guidelines, and buttons are at least 40 px tall on phones.
- Loading, error and "page not found" screens, so nothing ever shows a blank page.
- A share image and preview text for links posted in chats and social apps.
- Security headers (HSTS, no-sniff, frame and referrer rules) on every response.

## Outcome

Live with two worked examples: a university registrar and an auto parts store.

## Checks

`npm run lint`, `npm run format:check`, `npm run typecheck` (JSDoc type check) and `npm test` (unit tests of the calculations and of sign-in) run anywhere.
`npm run build && npm run test:smoke` starts the app against a Postgres `DATABASE_URL` and opens every page.
GitHub Actions runs all of these on every push.

## Run it on your own computer

You need Node.js 20 or newer and a Postgres database (a free Neon one works).

```bash
npm install
cp .env.example .env.local    # then put your connection string in it
npx next dev -p 3102
```

Open http://localhost:3102 and press **Explore the demo account**. The app creates its own tables on first use and builds the demo account the first time someone opens it.

## Deploy on Vercel + Neon

1. In Neon, create a project, press **Connect**, turn on **Connection pooling** and copy the connection string (the host has `-pooler` in it).
2. In Vercel, import this repository as a new project. Leave **Root Directory** empty; Next.js is detected automatically.
3. Add one environment variable, `DATABASE_URL`, with the Neon string, and deploy.

Sign-in uses the database, so no other key is needed. The app's tables have their own prefix, so it can share a database with my other apps.

## Code layout

```
app/              pages, server actions and API routes (Next.js App Router)
components/       this app's React components
lib/              this app's logic and database helpers
packages/core/    shared core: sign-in, database helper, charts, formatting and styles
```

`packages/core` is the same small library all ten of my data and venture apps use, copied in so this repo stands alone.

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
