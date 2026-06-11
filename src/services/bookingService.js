import pool from '../config/db.js';

async function bookSeats({ eventId, userId, seats }) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const eventResult = await client.query(
      `SELECT id, title, available_seats, date
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );

    if (eventResult.rows.length === 0) {
      await client.query('ROLLBACK');

      return {
        error: 'Event not found',
        status: 404,
      };
    }

    const event = eventResult.rows[0];

    if (new Date(event.date) <= new Date()) {
      await client.query('ROLLBACK');

      return {
        error: 'Cannot book seats for a past event',
        status: 400,
      };
    }

    if (event.available_seats < seats) {
      await client.query('ROLLBACK');

      return {
        error: `Not enough seats available. Requested: ${seats}, Available: ${event.available_seats}`,
        status: 409,
      };
    }

    const bookingResult = await client.query(
      `INSERT INTO bookings (event_id, user_id, seats_booked)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [eventId, userId, seats]
    );

    await client.query(
      `UPDATE events
       SET available_seats = available_seats - $1
       WHERE id = $2`,
      [seats, eventId]
    );

    await client.query('COMMIT');

    return {
      booking: bookingResult.rows[0],
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getUserBookings(userId, { limit, offset }) {
  const countResult = await pool.query(
    `SELECT COUNT(*)
     FROM bookings
     WHERE user_id = $1`,
    [userId]
  );

  const total = parseInt(countResult.rows[0].count);

  const result = await pool.query(
    `SELECT
       b.id,
       b.seats_booked,
       b.booked_at,
       e.id AS event_id,
       e.title AS event_title,
       e.date AS event_date,
       e.available_seats
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY b.booked_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );

  return {
    bookings: result.rows,
    total,
    limit,
    offset,
  };
}

async function cancelBooking({ bookingId, userId }) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT
         b.*,
         e.date AS event_date
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.id = $1
       FOR UPDATE`,
      [bookingId]
    );

    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');

      return {
        error: 'Booking not found',
        status: 404,
      };
    }

    const booking = bookingResult.rows[0];

    if (booking.user_id !== userId) {
      await client.query('ROLLBACK');

      return {
        error: 'Forbidden: you can only cancel your own bookings',
        status: 403,
      };
    }

    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1
       WHERE id = $2`,
      [booking.seats_booked, booking.event_id]
    );

    await client.query(
      `DELETE FROM bookings
       WHERE id = $1`,
      [bookingId]
    );

    await client.query('COMMIT');

    return {
      message: `Booking cancelled. ${booking.seats_booked} seat(s) restored.`,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export {
  bookSeats,
  getUserBookings,
  cancelBooking,
};