import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

const BASE_URL = `http://localhost:${process.env.PORT || 3000}`;

const EVENT_ID = 3;
const SEATS_PER_REQUEST = 5;
const CONCURRENT_REQUESTS = 10;

async function registerAndGetToken(suffix) {
  const res = await fetch(`${BASE_URL}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: `testuser_${suffix}_${Date.now()}`,
      email: `testuser_${suffix}_${Date.now()}@test.com`,
      password: 'TestPass1!',
    }),
  });

  const data = await res.json();
  return data.token;
}

async function bookSeats(token, eventId, seats, idx) {
  const res = await fetch(`${BASE_URL}/events/${eventId}/book`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ seats }),
  });

  const data = await res.json();
  return { idx, status: res.status, data };
}

async function checkEvent(eventId) {
  const res = await fetch(`${BASE_URL}/events/${eventId}`);
  return res.json();
}

async function main() {
  console.log('='.repeat(60));
  console.log('🔁 Concurrency Test: Overbooking Prevention');
  console.log('='.repeat(60));

  const before = await checkEvent(EVENT_ID);

  console.log(`\nEvent: "${before.title}"`);
  console.log(`Available seats (before): ${before.available_seats}`);
  console.log(
    `Total requests: ${CONCURRENT_REQUESTS} × ${SEATS_PER_REQUEST} seats = ${
      CONCURRENT_REQUESTS * SEATS_PER_REQUEST
    } requested\n`
  );

  console.log('Creating test users...');

  const tokens = await Promise.all(
    Array.from({ length: CONCURRENT_REQUESTS }, (_, i) =>
      registerAndGetToken(i)
    )
  );

  console.log(`Created ${tokens.length} test users.\n`);

  console.log('Firing all booking requests simultaneously...');

  const start = Date.now();

  const results = await Promise.all(
    tokens.map((token, i) =>
      bookSeats(token, EVENT_ID, SEATS_PER_REQUEST, i)
    )
  );

  const elapsed = Date.now() - start;

  const successes = results.filter((r) => r.status === 201);
  const failures = results.filter((r) => r.status !== 201);

  console.log(`\n📊 Results (${elapsed}ms):`);
  console.log(`  ✅ Successful bookings: ${successes.length}`);
  console.log(`  ❌ Rejected bookings:   ${failures.length}`);

  if (failures.length > 0) {
    console.log('\nRejection reasons:');
    failures.forEach((r) =>
      console.log(`  [${r.idx}] HTTP ${r.status}: ${r.data.error}`)
    );
  }

  const after = await checkEvent(EVENT_ID);

  console.log(`\nAvailable seats (after): ${after.available_seats}`);

  const seatsConsumed = before.available_seats - after.available_seats;
  const expectedConsumed = successes.length * SEATS_PER_REQUEST;

  console.log('\n🧪 Integrity Check:');
  console.log(`  Seats consumed: ${seatsConsumed}`);
  console.log(`  Expected (success × seats): ${expectedConsumed}`);
  console.log(
    `  Data integrity: ${
      seatsConsumed === expectedConsumed
        ? '✅ PASS'
        : '❌ FAIL (overbooking detected!)'
    }`
  );

  console.log('='.repeat(60));
}

main().catch((err) => {
  console.error('Test failed:', err.message);
  process.exit(1);
});