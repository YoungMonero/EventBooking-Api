# Event Booking API

A secure, production-ready REST API for event management and seat bookings, built with **Node.js**, **Express**, and **PostgreSQL**. Features JWT authentication, concurrency-safe bookings with row-level locking, date-based filtering, and full CRUD operations.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js (v18+) |
| Framework | Express 5 |
| Database | PostgreSQL |
| Auth | JWT (`jsonwebtoken`) |
| Password hashing | Node `crypto` (PBKDF2) |
| Config | `dotenv` |

---

## Project Structure

```
event-booking-api/
├── index.js                  # Server entry point
├── src/
│   ├── app.js                # Express app setup
│   ├── config/
│   │   └── db.js             # PostgreSQL connection pool
│   ├── middleware/
│   │   ├── auth.js           # JWT authentication middleware
│   │   └── errorHandler.js   # Global error handler
│   ├── routes/
│   │   ├── auth.js           # POST /register, POST /login
│   │   ├── events.js         # CRUD for events
│   │   └── bookings.js       # Booking operations
│   ├── services/
│   │   ├── userService.js    # User DB operations
│   │   ├── eventService.js   # Event DB operations
│   │   └── bookingService.js # Booking with transactions
│   └── utils/
│       ├── crypto.js         # PBKDF2 password hashing
│       ├── jwt.js            # Token generation/verification
│       └── validation.js     # Input validators
└── scripts/
    ├── schema.sql             # Database schema
    ├── seed.js                # Sample data seeder
    └── test-concurrency.js   # Concurrent booking test
```

---

## Setup

### 1. Prerequisites

- Node.js v18+
- PostgreSQL 13+

### 2. Install dependencies

```bash
npm install
```

### 3. Create the database

```bash
psql -U postgres -c "CREATE DATABASE event_booking_db;"
psql -U postgres -d event_booking_db -f scripts/schema.sql
```

### 4. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=event_booking_db
DB_USER=postgres
DB_PASSWORD=your_password
JWT_SECRET=your_strong_secret_here
JWT_EXPIRES_IN=7d
```

### 5. Seed the database

```bash
npm run seed
```

This creates 3 sample users and 8 events with some initial bookings.

**Sample users (for testing):**

| Username | Email | Password |
|---|---|---|
| alice | alice@example.com | Alice1234! |
| bob | bob@example.com | Bob12345! |
| charlie | charlie@example.com | Charlie1! |

### 6. Start the server

```bash
npm start          # production
npm run dev        # development (auto-reload with --watch)
```

---

## API Reference

### Base URL

```
http://localhost:3000
```

### Authentication

Protected endpoints require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <your_jwt_token>
```

---

## Endpoints

### Health Check

#### `GET /health`
```bash
curl http://localhost:3000/health
```

---

### Authentication (Public)

#### `POST /register`

Create a new user account. Returns a JWT token.

**Body:**
```json
{
  "username": "johndoe",
  "email": "john@example.com",
  "password": "John1234!"
}
```

Password rules: min 8 chars, must include uppercase, lowercase, and digit.

```bash
curl -X POST http://localhost:3000/register \
  -H "Content-Type: application/json" \
  -d '{"username":"johndoe","email":"john@example.com","password":"John1234!"}'
```

**Response 201:**
```json
{
  "message": "User registered successfully",
  "user": { "id": 4, "username": "johndoe", "email": "john@example.com", "created_at": "..." },
  "token": "eyJhbGci..."
}
```

---

#### `POST /login`

Authenticate and receive a JWT token.

**Body:**
```json
{
  "email": "alice@example.com",
  "password": "Alice1234!"
}
```

```bash
curl -X POST http://localhost:3000/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"Alice1234!"}'
```

**Response 200:**
```json
{
  "message": "Login successful",
  "user": { "id": 1, "username": "alice", "email": "alice@example.com" },
  "token": "eyJhbGci..."
}
```

---

### Events

#### `GET /events` — Public

List events with optional date filtering and pagination.

**Query params:**

| Param | Description | Example |
|---|---|---|
| `start` | Filter events from this date | `2025-01-01` |
| `end` | Filter events up to this date | `2025-12-31` |
| `limit` | Max results per page (default: 10, max: 100) | `5` |
| `offset` | Pagination offset (default: 0) | `10` |

```bash
# All events
curl http://localhost:3000/events

# Date range filter
curl "http://localhost:3000/events?start=2025-06-01&end=2025-08-31"

# Paginated
curl "http://localhost:3000/events?limit=5&offset=0"
```

**Response 200:**
```json
{
  "events": [
    {
      "id": 1,
      "title": "Tech Summit 2025",
      "description": "...",
      "date": "2025-07-15T18:00:00.000Z",
      "total_seats": 200,
      "available_seats": 195,
      "created_by": 1,
      "created_by_username": "alice",
      "booking_count": "2"
    }
  ],
  "total": 8,
  "limit": 10,
  "offset": 0
}
```

---

#### `GET /events/:id` — Public

Get a single event with booking summary.

```bash
curl http://localhost:3000/events/1
```

**Response 200:**
```json
{
  "id": 1,
  "title": "Tech Summit 2025",
  "total_seats": 200,
  "available_seats": 195,
  "total_seats_booked": "5",
  "total_bookings": "2"
}
```

---

#### `POST /events` — Protected

Create a new event. The event date must be in the future.

**Body:**
```json
{
  "title": "My Event",
  "description": "Optional description",
  "date": "2025-09-01T19:00:00Z",
  "total_seats": 50
}
```

```bash
TOKEN="your_jwt_token_here"

curl -X POST http://localhost:3000/events \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"My Event","description":"A great event","date":"2025-09-01T19:00:00Z","total_seats":50}'
```

**Response 201:**
```json
{
  "message": "Event created successfully",
  "event": { "id": 9, "title": "My Event", ... }
}
```

---

#### `PUT /events/:id` — Protected (owner only)

Update an event. Only the event creator can update it. Cannot reduce `total_seats` below already-booked count.

**Body** (all fields optional):
```json
{
  "title": "Updated Title",
  "description": "New description",
  "date": "2025-10-01T20:00:00Z",
  "total_seats": 75
}
```

```bash
curl -X PUT http://localhost:3000/events/9 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Updated Title","total_seats":75}'
```

---

### Bookings

#### `POST /events/:id/book` — Protected

Book seats for an event. Uses database transactions with `SELECT FOR UPDATE` to prevent overbooking under concurrent requests.

**Body:**
```json
{ "seats": 2 }
```

```bash
curl -X POST http://localhost:3000/events/3/book \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"seats":2}'
```

**Response 201:**
```json
{
  "message": "Seats booked successfully",
  "booking": {
    "id": 4,
    "event_id": 3,
    "user_id": 1,
    "seats_booked": 2,
    "booked_at": "2025-05-20T10:00:00.000Z"
  }
}
```

**Response 409 (no seats available):**
```json
{
  "error": "Not enough seats available. Requested: 5, Available: 2"
}
```

---

#### `GET /bookings` — Protected

List all bookings belonging to the authenticated user, with event details.

```bash
curl http://localhost:3000/bookings \
  -H "Authorization: Bearer $TOKEN"

# Paginated
curl "http://localhost:3000/bookings?limit=5&offset=0" \
  -H "Authorization: Bearer $TOKEN"
```

**Response 200:**
```json
{
  "bookings": [
    {
      "id": 4,
      "seats_booked": 2,
      "booked_at": "...",
      "event_id": 3,
      "event_title": "Node.js Workshop",
      "event_date": "...",
      "available_seats": 37
    }
  ],
  "total": 1,
  "limit": 10,
  "offset": 0
}
```

---

#### `DELETE /bookings/:id` — Protected

Cancel a booking. Only the booking owner can cancel. Restores available seats to the event atomically.

```bash
curl -X DELETE http://localhost:3000/bookings/4 \
  -H "Authorization: Bearer $TOKEN"
```

**Response 200:**
```json
{
  "message": "Booking cancelled. 2 seat(s) restored."
}
```

---

## Error Responses

| HTTP Code | Meaning |
|---|---|
| 400 | Bad request / validation error |
| 401 | Missing, invalid, or expired JWT |
| 403 | Forbidden (e.g., not the event owner) |
| 404 | Resource not found |
| 409 | Conflict (duplicate email/username, insufficient seats) |
| 500 | Internal server error |

All errors follow:
```json
{ "error": "Human-readable error message" }
```

---

## Security Design

| Feature | Implementation |
|---|---|
| Password hashing | PBKDF2 via Node `crypto` (100,000 iterations, SHA-512, 64-byte key, random salt) |
| Timing-safe comparison | `crypto.timingSafeEqual` prevents timing attacks |
| JWT tokens | Signed with HS256, configurable expiry (default 7 days) |
| SQL injection prevention | Parameterized queries (`$1, $2, ...`) throughout |
| Concurrency control | `SELECT FOR UPDATE` row-level locking in booking transactions |
| Input validation | Email format, password strength, future date enforcement |

---

## Concurrency Test

Tests that simultaneous booking requests never overbook an event:

```bash
# Make sure server is running first
npm start

# In another terminal:
npm run test:concurrency
```

Expected output:
```
✅ Successful bookings: 8
❌ Rejected bookings:   2
Data integrity: ✅ PASS
```

---

## Database Schema

```sql
users     (id, username, email, password_hash, created_at)
events    (id, title, description, date, total_seats, available_seats, created_by → users.id)
bookings  (id, event_id → events.id, user_id → users.id, seats_booked, booked_at)
```

Constraints enforced:
- `available_seats <= total_seats` (CHECK constraint)
- `available_seats >= 0` (CHECK constraint)  
- `total_seats > 0` (CHECK constraint)
- Email and username uniqueness
- Cascade delete: cancelling an event removes all its bookings
