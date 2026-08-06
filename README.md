# Bus Booking System API (RedBus-style)

Node.js machine test submission — Bitcot Technologies.

## Tech Stack

- **Runtime**: Node.js + Express
- **Database**: MySQL (Sequelize ORM)
- **Cache / soft-lock store**: Redis
- **Search**: Elasticsearch (with automatic MySQL fallback if ES is unavailable)
- **Auth**: JWT (local email/password) + Google & Facebook OAuth (Passport.js)
- **Audit trail**: Sequelize model hooks + request-level middleware, written to an append-only `audit_logs` table

## Setup

```bash
npm install
cp .env.example .env   # then fill in your MySQL/Redis/ES/OAuth credentials

# Create the MySQL database first, e.g.:
#   mysql -u root -p -e "CREATE DATABASE bus_booking"

npm run db:sync     # creates all tables
npm run db:seed     # creates an admin, a rider, a sample route/bus/schedule/trips
npm run dev          # starts the API on http://localhost:5000
```

Seeded logins:
- Admin: `admin@bitcot.com` / `Admin@123`
- Rider: `rider@example.com` / `User@123`

Import `postman/BusBooking.postman_collection.json` and `postman/BusBooking.postman_environment.json` into Postman. Run **Auth → Login (admin)** and **Auth → Login (rider)** first — the collection auto-captures tokens into environment variables via test scripts, and most other requests chain off each other the same way (route id → bus id → schedule id → trip id → seat ids → booking id).

## Data Model

```
Route ──< Stop (sparse sequence_order → dynamic intermediate-stop insertion)
Bus ──< Seat (generated from a JSON seat_layout blueprint)
Bus, Route ──< Schedule (recurring template: days_of_week, times, base_fare)
Schedule ──< Trip (a bookable instance on one date)
Trip, Seat ──< TripSeat (per-trip seat state: available / locked / booked)  ← source of truth
User, Trip ──< Booking ──< BookingSeat (passenger + seat) , Payment
All mutations ──> AuditLog (append-only)
```

## How double-booking is prevented (the core design decision)

Two layers, used together:

1. **Redis soft lock** (`lock:trip:{tripId}:seat:{seatId}`, `SET NX EX`) — gives instant, cheap feedback ("this seat is currently held by someone else") the moment a user selects a seat, without touching MySQL. TTL defaults to 5 minutes (`SEAT_LOCK_TTL_SECONDS`).
2. **MySQL transaction with `SELECT ... FOR UPDATE`** on the `trip_seats` row — the actual atomic commit point. Both the lock step and the confirm step re-acquire this row lock, check current status, and only then flip it. This is what makes double-booking impossible even if two requests race past Redis at the exact same millisecond, or if Redis is momentarily unavailable/inconsistent.

A `version` column on `trip_seats` adds a second line of defense (optimistic concurrency), and a cron job (`src/jobs/expireLocks.js`, every 30s) sweeps any DB rows still marked `locked` past their `lock_expires_at` — covering the case where a process dies between locking and confirming.

**Booking flow:**
```
POST /bookings/lock-seats   → soft-lock seats for this user (5 min)
POST /bookings/confirm      → re-validate lock ownership + expiry inside a DB
                               transaction, create Booking + BookingSeats +
                               Payment atomically, mark seats 'booked'
POST /bookings/:id/cancel   → free the seats, compute refund by policy,
                               mark Booking/Payment refunded or cancelled
```

Try the **"Double-Booking Test"** request in the Postman collection — fire it twice for the same seat (e.g. via Postman Runner or two terminal `curl` calls back to back) and the second call returns `409 Seat Unavailable` instead of corrupting state.

## Refund policy

Configurable via `.env`:
- Cancelled ≥ 24h before departure → 100% refund
- Cancelled ≥ 6h before departure → 50% refund
- Cancelled < 6h before departure → 0% refund

## Dynamic intermediate stops

`POST /admin/routes/:routeId/stops` inserts a new stop after any existing stop on a route without disturbing other stops' order. Stops are seeded with sparse `sequence_order` values (10, 20, 30 …) so most inserts just take the midpoint; if two neighbors are adjacent, the route's stops are renumbered in one transaction first.

## Elasticsearch sync

`src/services/esService.js` indexes each trip's live seat availability whenever a booking or cancellation changes it. `GET /search/trips` queries ES first; on any ES error it transparently falls back to an equivalent MySQL query (`searchTripsMysql`) so search never goes down because ES did.

## Third-party login

`GET /api/auth/google` and `GET /api/auth/facebook` kick off the OAuth flow (Passport strategies in `src/config/passport.js`); the callback routes find-or-create a `User` by provider ID (linking to an existing email-matched account if one exists) and return a JWT, same shape as local login.

## Audit trail

Two complementary layers, both writing to `audit_logs`:
- **Model hooks** (`src/models/index.js`) — automatic `afterCreate/afterUpdate/afterDestroy` on Bus, Route, Stop, Schedule, Trip, Booking, Payment, TripSeat, capturing before/after JSON diffs.
- **Request middleware** (`src/middleware/auditTrail.js`) — logs every mutating HTTP call (method, path, status code, actor, IP) after the response is sent, so it adds no latency and never blocks the response even if logging fails.

## What's simulated vs. production-ready

- **Payment gateway**: simulated as instantly successful inside the booking transaction (`src/services/bookingService.js`). Swap for a real gateway call + async webhook confirmation in production — the transaction boundary is already structured to make that swap contained.
- **Schema management**: uses `sequelize.sync({ alter: true })` for this test's convenience. Production should use versioned migrations (`sequelize-cli`) instead.
- **DB permissions on `audit_logs`**: should additionally be enforced via `REVOKE UPDATE, DELETE` grants at the MySQL user level so the table is append-only even against a compromised app credential.

## Suggested screen-recording flow

1. Walk through this README / architecture diagram.
2. `npm run db:seed`, then start the server.
3. Postman: login as admin → create route/stop → add an intermediate stop → create bus (show generated seats) → create schedule → generate trips.
4. Login as rider → search trips → view seat map → lock seats → confirm booking → show PNR.
5. Run the double-booking test to show the 409 response.
6. Cancel the booking, show refund calculation change based on departure time.
7. Show `audit_logs` rows in MySQL (or a `GET` if you add one) reflecting all of the above.
