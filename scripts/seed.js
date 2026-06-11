import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

import pool from '../src/config/db.js';
import { hashPassword } from '../src/utils/crypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// // load env file
// dotenv.config({ path: path.join(__dirname, '../.env') });

async function seed() {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    console.log('🌱 Seeding database...\n');

    const users = [
      { username: 'alice', email: 'alice@example.com', password: 'Alice1234!' },
      { username: 'bob', email: 'bob@example.com', password: 'Bob12345!' },
      { username: 'charlie', email: 'charlie@example.com', password: 'Charlie1!' },
    ];

    const insertedUsers = [];

    for (const u of users) {
      const hash = hashPassword(u.password);

      const res = await client.query(
        `INSERT INTO users (username, email, password_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET username = EXCLUDED.username
         RETURNING id, username, email`,
        [u.username, u.email, hash]
      );

      insertedUsers.push(res.rows[0]);
      console.log(`  ✅ User: ${u.username} (${u.email}) | password: ${u.password}`);
    }

    const now = new Date();
    const future = (days) =>
      new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

    const events = [
      {
        title: 'Tech Summit 2025',
        description: 'Annual technology conference covering AI, cloud computing, and web development trends.',
        date: future(30),
        total_seats: 200,
        created_by: insertedUsers[0].id,
      },
      {
        title: 'Jazz Night at the Park',
        description: 'An evening of live jazz music under the stars. Bring your own blanket.',
        date: future(14),
        total_seats: 150,
        created_by: insertedUsers[1].id,
      },
      {
        title: 'Node.js Workshop',
        description: 'Hands-on workshop: building REST APIs with Node.js, Express, and PostgreSQL.',
        date: future(7),
        total_seats: 40,
        created_by: insertedUsers[0].id,
      },
      {
        title: 'Art Exhibition: Modern Visions',
        description: 'Featuring works from 20 contemporary artists exploring digital and traditional media.',
        date: future(21),
        total_seats: 100,
        created_by: insertedUsers[2].id,
      },
      {
        title: 'Marathon City Run',
        description: 'Annual 42km city marathon. All fitness levels welcome for the 5km fun run.',
        date: future(60),
        total_seats: 500,
        created_by: insertedUsers[1].id,
      },
      {
        title: 'Startup Pitch Night',
        description: 'Watch 10 early-stage startups pitch to a panel of investors. Networking dinner included.',
        date: future(10),
        total_seats: 80,
        created_by: insertedUsers[0].id,
      },
      {
        title: 'Photography Masterclass',
        description: 'Learn advanced composition and lighting techniques from award-winning photographers.',
        date: future(45),
        total_seats: 25,
        created_by: insertedUsers[2].id,
      },
      {
        title: 'Cooking Festival',
        description: 'A celebration of world cuisines. Live cooking demos, tastings, and workshops.',
        date: future(35),
        total_seats: 300,
        created_by: insertedUsers[1].id,
      },
    ];

    const insertedEvents = [];

    for (const e of events) {
      const res = await client.query(
        `INSERT INTO events (title, description, date, total_seats, available_seats, created_by)
         VALUES ($1, $2, $3, $4, $4, $5)
         ON CONFLICT DO NOTHING
         RETURNING id, title`,
        [e.title, e.description, e.date, e.total_seats, e.created_by]
      );

      if (res.rows.length > 0) {
        insertedEvents.push(res.rows[0]);
        console.log(`  ✅ Event: ${e.title} (${e.total_seats} seats)`);
      }
    }

    if (insertedEvents.length >= 3) {
      const sampleBookings = [
        { event_id: insertedEvents[0].id, user_id: insertedUsers[1].id, seats: 2 },
        { event_id: insertedEvents[0].id, user_id: insertedUsers[2].id, seats: 3 },
        { event_id: insertedEvents[2].id, user_id: insertedUsers[1].id, seats: 1 },
      ];

      for (const b of sampleBookings) {
        await client.query(
          `INSERT INTO bookings (event_id, user_id, seats_booked)
           VALUES ($1, $2, $3)`,
          [b.event_id, b.user_id, b.seats]
        );

        await client.query(
          `UPDATE events
           SET available_seats = available_seats - $1
           WHERE id = $2`,
          [b.seats, b.event_id]
        );

        console.log(
          `  ✅ Booking: ${b.seats} seat(s) for event #${b.event_id} by user #${b.user_id}`
        );
      }
    }

    await client.query('COMMIT');
    console.log('\n✅ Seeding complete!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Seeding failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}
console.log('DB PASSWORD:', process.env.DB_PASSWORD);
seed();