import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { listEvents, getEventById, createEvent, updateEvent } from '../services/eventService.js';
import { isFutureDate, parsePagination } from '../utils/validation.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { start, end } = req.query;
    const { limit, offset } = parsePagination(req.query);

    if (start && isNaN(new Date(start).getTime())) {
      return res.status(400).json({ error: 'Invalid start date format' });
    }
    if (end && isNaN(new Date(end).getTime())) {
      return res.status(400).json({ error: 'Invalid end date format' });
    }
    if (start && end && new Date(start) > new Date(end)) {
      return res.status(400).json({ error: 'start date must be before end date' });
    }

    const data = await listEvents({ start, end, limit, offset });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.id);
    if (isNaN(eventId)) return res.status(400).json({ error: 'Invalid event ID' });

    const event = await getEventById(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found' });

    res.json(event);
  } catch (err) {
    next(err);
  }
});

router.post('/', authenticate, async (req, res, next) => {
  try {
    const { title, description, date, total_seats } = req.body;

    if (!title || !date || !total_seats) {
      return res.status(400).json({ error: 'title, date, and total_seats are required' });
    }
    if (typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({ error: 'title must be a non-empty string' });
    }
    if (!isFutureDate(date)) {
      return res.status(400).json({ error: 'Event date must be in the future' });
    }

    const seats = parseInt(total_seats);
    if (isNaN(seats) || seats < 1) {
      return res.status(400).json({ error: 'total_seats must be a positive integer' });
    }

    const event = await createEvent({
      title: title.trim(),
      description: description || null,
      date,
      total_seats: seats,
      created_by: req.user.id,
    });

    res.status(201).json({ message: 'Event created successfully', event });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const eventId = parseInt(req.params.id);
    if (isNaN(eventId)) return res.status(400).json({ error: 'Invalid event ID' });

    const { title, description, date, total_seats } = req.body;

    if (date !== undefined && !isFutureDate(date)) {
      return res.status(400).json({ error: 'Event date must be in the future' });
    }

    if (total_seats !== undefined) {
      const seats = parseInt(total_seats);
      if (isNaN(seats) || seats < 1) {
        return res.status(400).json({ error: 'total_seats must be a positive integer' });
      }
    }

    const result = await updateEvent(eventId, req.user.id, {
      title: title ? title.trim() : undefined,
      description,
      date,
      total_seats: total_seats ? parseInt(total_seats) : undefined,
    });

    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }

    res.json({ message: 'Event updated successfully', event: result.event });
  } catch (err) {
    next(err);
  }
});

export default router;