import pool from '../config/db.js';

async function listEvents({ start, end, limit, offset }) {
  let query = `
    SELECT
      e.id,
      e.title,
      e.description,
      e.date,
      e.total_seats,
      e.available_seats,
      e.created_by,
      u.username AS created_by_username,
      COUNT(b.id) AS booking_count
    FROM events e
    LEFT JOIN users u ON u.id = e.created_by
    LEFT JOIN bookings b ON b.event_id = e.id
  `;

  const params = [];
  const conditions = [];

  if (start) {
    params.push(start);
    conditions.push(`e.date >= $${params.length}`);
  }

  if (end) {
    params.push(end);
    conditions.push(`e.date <= $${params.length}`);
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ');
  }

  query += ` GROUP BY e.id, u.username ORDER BY e.date ASC`;

  const countQuery = `SELECT COUNT(*) FROM (${query}) AS sub`;

  const countResult = await pool.query(countQuery, params);

  const total = parseInt(countResult.rows[0].count);

  params.push(limit);
  query += ` LIMIT $${params.length}`;

  params.push(offset);
  query += ` OFFSET $${params.length}`;

  const result = await pool.query(query, params);

  return {
    events: result.rows,
    total,
    limit,
    offset,
  };
}

async function getEventById(id) {
  const result = await pool.query(
    `SELECT
       e.id,
       e.title,
       e.description,
       e.date,
       e.total_seats,
       e.available_seats,
       e.created_by,
       u.username AS created_by_username,
       COALESCE(SUM(b.seats_booked), 0) AS total_seats_booked,
       COUNT(b.id) AS total_bookings
     FROM events e
     LEFT JOIN users u ON u.id = e.created_by
     LEFT JOIN bookings b ON b.event_id = e.id
     WHERE e.id = $1
     GROUP BY e.id, u.username`,
    [id]
  );

  return result.rows[0] || null;
}

async function createEvent({
  title,
  description,
  date,
  total_seats,
  created_by,
}) {
  const result = await pool.query(
    `INSERT INTO events (
       title,
       description,
       date,
       total_seats,
       available_seats,
       created_by
     )
     VALUES ($1, $2, $3, $4, $4, $5)
     RETURNING *`,
    [title, description, date, total_seats, created_by]
  );

  return result.rows[0];
}

async function updateEvent(
  id,
  ownerId,
  {
    title,
    description,
    date,
    total_seats,
  }
) {
  const eventResult = await pool.query(
    `SELECT
       e.*,
       COALESCE(SUM(b.seats_booked), 0) AS booked
     FROM events e
     LEFT JOIN bookings b ON b.event_id = e.id
     WHERE e.id = $1
     GROUP BY e.id`,
    [id]
  );

  const event = eventResult.rows[0];

  if (!event) {
    return {
      error: 'Event not found',
      status: 404,
    };
  }

  if (event.created_by !== ownerId) {
    return {
      error: 'Forbidden: only the event owner can update this event',
      status: 403,
    };
  }

  const booked = parseInt(event.booked);

  const newTotalSeats =
    total_seats !== undefined
      ? total_seats
      : event.total_seats;

  if (newTotalSeats < booked) {
    return {
      error: `Cannot reduce total seats below already booked count (${booked} seats booked)`,
      status: 400,
    };
  }

  const seatsDiff = newTotalSeats - event.total_seats;

  const newAvailable = Math.max(
    0,
    event.available_seats + seatsDiff
  );

  const result = await pool.query(
    `UPDATE events
     SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       date = COALESCE($3, date),
       total_seats = COALESCE($4, total_seats),
       available_seats = $5
     WHERE id = $6
     RETURNING *`,
    [
      title,
      description,
      date,
      newTotalSeats,
      newAvailable,
      id,
    ]
  );

  return {
    event: result.rows[0],
  };
}

export {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
};