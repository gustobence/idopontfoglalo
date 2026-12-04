# Nail salon booking app (portfolio project)

An online appointment booking app for a small nail salon, built with **Next.js (App Router), TypeScript, Tailwind CSS and PostgreSQL (Neon)**.

**Live demo:** https://demo-nail-studio-six.vercel.app/ (Vercel + Neon EU database, fictional data only)

> **Status: feature-complete MVP, being prepared for a real salon.** The code is ready; going live still needs
> the salon's real data, a hosting plan that allows commercial use and a short legal review
> (see [Going live](#going-live)). The public repository and the demo use neutral demo data ("Demo Nail Studio"). Real salon data is supplied
> through environment variables and is not part of the repository.

The UI and the code identifiers/comments are in Hungarian, because the app is built for a Hungarian salon.

## What it does

**Guest side**
- Price list grouped into categories (gel polish, nail extensions, refills) with S / M / L variants and optional nail art
- Monthly calendar that marks each day with its number of free slots (full or closed days are disabled), followed by the **actually free start times** for the chosen service
- Booking form (name, phone, email, note, consent) with instant validation in the browser
- Going back to the time slots from the details step (Change button, step tab or the browser's Back button)
- Confirmation screen and **email confirmation** with a secret **one-click cancellation link** (until 24 hours before)
- Reminder email the day before, privacy notice (`/adatkezeles`), Hungarian 404 / error pages
- On the public demo, a banner warns visitors not to enter real personal data

**Admin side** (`/admin`, password protected)
- Upcoming bookings grouped by day, plus the past 60 days
- Cancelling a booking (the guest is notified by email); the slot becomes bookable again immediately
- Adding bookings received by phone / Messenger (optionally outside opening hours or after the fact)
- Blocking time ranges (holidays, sick days)
- Issuing receipts / invoices through the **Számlázz.hu** API (or recording a paper receipt), one document per booking
- Warnings for missing configuration (email, site URL, scheduled job, placeholder contact data)

**Automatic jobs** (`/api/karbantartas`, called once a day by a scheduler with a secret token)
- Anonymises bookings older than the retention period (1 year), deletes logged IP addresses after 1 day,
  sends reminder emails

**Demo mode:** without a `DATABASE_URL` the app runs with generated sample bookings and does not save anything,
so it can be tried out without a database.

## How it works

```
Browser (React client component)
  │  1. picks service → day → free time (free slots computed from booked time ranges only, no personal data)
  │  2. validates the form instantly (same function as the server)
  ▼
Server Action  app/foglalas/actions.ts   ← treats all input as untrusted
  │  3. checks the shape of the request
  │  4. looks up service + price + duration on the server (the browser never sends the price)
  │  5. validates guest data again
  │  6. recomputes free slots from current bookings (past / too far ahead / closed / taken → rejected)
  ▼
PostgreSQL  db/schema.sql
     7. INSERT with parameters (no SQL injection)
     8. EXCLUDE USING gist (idoszak WITH &&) – two active bookings can never overlap,
        even if two guests submit at the same moment → error 23P01 → "this slot was just taken"
```

Key design decisions:

- **Double-booking protection lives in the database**, not only in application code. A booking is stored as a
  time range (`tstzrange`, `[)` = start included, end excluded), and an exclusion constraint forbids overlapping
  active ranges. A plain `UNIQUE` on the start time would not catch a 10:30 booking overlapping a 10:00–11:00 one.
  `npm run db:utkozes-proba` runs two concurrent transactions against the database to demonstrate this.
- **Free-slot calculation is a pure function** (`lib/idopontok.ts`): it takes opening hours, existing bookings,
  "now" and the service length, and returns start times in 30-minute steps. It is unit-tested and used in both the
  browser and the server.
- **Time zone:** "now" is always Europe/Budapest, regardless of the server or the visitor's time zone;
  the database stores `timestamptz`.
- **Least privilege:** the app connects with a restricted database role. On bookings it has `SELECT, INSERT, UPDATE`
  but no `DELETE` – cancelling sets a status instead of deleting the row. On the login-attempt table it has
  `SELECT, INSERT, DELETE` but no `UPDATE` (old attempts are deleted after one day, because an IP address is personal data).
- **Admin login:** only a salted **scrypt hash** of the password is stored in an environment variable. A successful
  login sets an **HMAC-signed, httpOnly, sameSite=lax** cookie (also `secure` in production) that expires after 12 hours. Every admin page and
  Server Action checks the session again on the server. Comparisons use `timingSafeEqual`.
- **Login rate limiting:** at most **5 login attempts per IP address in 15 minutes**; from the 6th attempt the password
  is not even checked. Attempts are stored in the database (`belepesi_probak`), not in memory, because on Vercel the
  server can run as several instances and restart at any time. Each attempt is **written first and counted after**, so
  simultaneous requests see each other: in a test, none of 30 concurrent attempts reached the password check. If the
  counter fails, login is refused (fail closed).
- **No secrets in the client:** database code is marked `server-only`, so the build fails if a client component
  imports it. Only booked *time ranges* are sent to the browser, never guest details.

## Project structure

| Path | Purpose |
| --- | --- |
| `app/page.tsx` | Landing page (services, opening hours, contact) |
| `app/foglalas/` | Booking page and the booking Server Action |
| `app/admin/` | Admin login, booking list, cancel/logout actions |
| `components/` | Calendar, booking flow, service picker, admin UI |
| `lib/idopontok.ts` | Free-slot calculation, date helpers, Budapest time |
| `lib/validacio.ts` | Guest data validation (shared by browser and server) |
| `lib/salon.ts` | Salon data, price list, nail art options (demo values) |
| `lib/adatbazis.ts` | PostgreSQL queries (server only) |
| `lib/auth.ts`, `lib/jelszo.ts` | Password hashing, signed session cookie |
| `db/schema.sql` | Full schema for a fresh database (bookings, blocks, documents, rate-limit tables) |
| `db/migracio-*.sql` | Upgrades for an existing database (run them in order: 02 → 07) |
| `app/api/karbantartas/` | Daily maintenance endpoint (retention, IP cleanup, reminders) |
| `lib/email*.ts`, `lib/szamlazas*.ts` | Brevo emails and Számlázz.hu receipts / invoices |
| `scripts/` | DB setup, connection check, concurrency test, admin password setup |

## Running locally

Requirements: Node.js 24 (the scripts run `.ts` files directly with Node), npm.

```bash
npm install
npm run dev          # http://localhost:3000  (demo mode without a database)
```

Optional, with a PostgreSQL (Neon) database – copy `.env.example` to `.env.local` and follow its comments:

```bash
npm run db:setup         # creates the table and the restricted app role
npm run db:check         # checks the connection
npm run db:utkozes-proba # concurrent double-booking test
npm run admin:jelszo     # sets the admin password (stores only the hash)
```

Checks:

```bash
npm test        # 74 unit tests (node:test)
npm run lint
npm run build
```

## Tests

`npm test` runs 74 unit tests with Node's built-in test runner:

- **free slots** – closed days, past days, last bookable start time, overlap with existing bookings,
  minimum notice for today, Budapest winter/summer time, calendar month layout
- **validation** – names (no URLs / emoji), several phone formats and normalisation, invalid email, note length
  counted in characters like PostgreSQL, control characters, real calendar dates, missing consent
- **emails** – HTML escaping, subjects on one line, cancellation / reminder / privacy links
- **receipts / invoices** – Számlázz.hu XML building and response parsing
- **password & session** – correct/wrong password, salted hashes, expired/forged/foreign-key sessions, garbage input
- **price list** – prices, nail art price ranges, unique IDs

The Server Actions, database queries and UI are not covered by automated tests yet. The database overlap
constraint has its own manual check script (`npm run db:utkozes-proba`), which needs a configured database.

## Going live

1. **Database:** on a fresh Neon database run `npm run db:setup`. On an existing one run the migrations
   `db/migracio-02` … `db/migracio-07` in order (Neon SQL Editor). Turn on Neon's point-in-time restore.
2. **Environment variables** (see `.env.example`): database, admin password hash, Brevo, `OLDAL_URL`,
   `CRON_SECRET`, the salon's public data (`NEXT_PUBLIC_SZALON_*`) and the data controller (`ADATKEZELO_*`).
   `NEXT_PUBLIC_*` and `ADATKEZELO_*` are baked in at build time – redeploy after changing them.
3. **Scheduler:** call `GET /api/karbantartas` once a day with `Authorization: Bearer <CRON_SECRET>`.
4. **Hosting:** Vercel Hobby is non-commercial only. Netlify's free plan allows commercial use; behind a proxy set
   `IP_FEJLEC` to the header that carries the real client IP (Netlify: `x-nf-client-connection-ip`).
5. **Email:** own-domain sender with SPF / DKIM / DMARC set up in Brevo.
6. **Számlázz.hu:** in the live account turn on "Rendelésszám ismétlődés tiltása" before `SZAMLAZZ_UZEM=eles`.

## Limitations and next steps

- Opening hours and services are edited in code (`lib/salon.ts`), not in the admin UI
- No rescheduling (cancel + re-add), no "no-show" status, single shared admin password, single staff member
- Rate limits count per IP address: an attacker with many IP addresses can get around them; people sharing one IP
  share the limit. Each guest can hold at most 3 open bookings, which also limits abuse.
- Blocked periods are checked by the application, not by a database constraint (a booking submitted in the same
  second as a new block could still get through; the admin sees such overlaps when saving the block)

## Built with AI assistance

This project was developed with an AI coding assistant (Claude Code). `CLAUDE.md` contains the project rules the
assistant followed (security rules, server-side validation, no secrets in Git).

---

## Magyar összefoglaló

Online időpontfoglaló egy kis körmösszalonnak (Next.js, TypeScript, Tailwind CSS, PostgreSQL/Neon).
A vendég kiválasztja a szolgáltatást, a naptárban a napot, majd csak a ténylegesen szabad időpontok közül választhat,
és megadja az adatait. A szerver minden adatot újra ellenőriz, az árat és az időtartamot maga számolja,
a dupla foglalást pedig az adatbázis akadályozza meg (átfedő időszakok tiltása, `EXCLUDE USING gist`), egyszerre
érkező foglalásoknál is. Jelszóval védett adminfelület: foglalások listája és lemondás; a belépést adatbázis-alapú
korlát védi (IP-címenként 15 percen belül legfeljebb 5 próbálkozás).

**Élő demó:** https://demo-nail-studio-six.vercel.app/ (kitalált adatokkal)

**Állapot: kész MVP.** E-mail-értesítés, vendég általi lemondás, időszakok letiltása, telefonos foglalások felvitele,
Számlázz.hu-nyugta, adatkezelési tájékoztató és automatikus adattörlés. Élesítéshez a szalon valódi adatai, egy
kereskedelmi használatot engedő tárhely és a jogi részek átnézése kell (lásd: Going live). A nyilvános repóban és a demóban semleges demóadatok vannak;
a valódi szalon adatai környezeti változókból érkeznek, és nem részei a repónak.
