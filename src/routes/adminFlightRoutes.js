const express = require('express');
const pool = require('../config/db');
const adminAuth = require('../middleware/adminAuth');
const { validateFlightPayload } = require('../utils/flightValidation');

const router = express.Router();

async function getScheduleConflict({ fromCityId, toCityId, departureTime, arrivalTime }) {
  const departureConflictQuery = `
    SELECT 1
    FROM flights
    WHERE from_city_id = $1
      AND date_trunc('hour', departure_time) = date_trunc('hour', $2::timestamp)
    LIMIT 1
  `;

  const arrivalConflictQuery = `
    SELECT 1
    FROM flights
    WHERE to_city_id = $1
      AND arrival_time = $2::timestamp
    LIMIT 1
  `;

  const departureConflict = await pool.query(departureConflictQuery, [fromCityId, departureTime]);
  if (departureConflict.rowCount > 0) {
    return 'Another flight already departs from this city in that same hour.';
  }

  const arrivalConflict = await pool.query(arrivalConflictQuery, [toCityId, arrivalTime]);
  if (arrivalConflict.rowCount > 0) {
    return 'Another flight already arrives at this city at that exact time.';
  }

  return null;
}

function mapPgError(error) {
  if (error.code === '23505') {
    if (error.constraint === 'uq_flights_arrival_city_time') {
      return 'Another flight already arrives at this city at that exact time.';
    }

    if (error.constraint === 'uq_flights_departure_city_hour') {
      return 'Another flight already departs from this city in that same hour.';
    }

    return 'Duplicate data violates a unique rule.';
  }

  if (error.code === '23503') {
    return 'City or related data not found. Check city IDs and dependencies.';
  }

  if (error.code === '23514') {
    return 'Flight data violates a validation rule. Check times, price, and seat values.';
  }

  return null;
}

router.use(adminAuth);

router.get('/', async (req, res) => {
  const { from_city_id, to_city_id, date } = req.query;

  const filters = [];
  const values = [];

  if (from_city_id) {
    values.push(from_city_id);
    filters.push(`f.from_city_id = $${values.length}`);
  }

  if (to_city_id) {
    values.push(to_city_id);
    filters.push(`f.to_city_id = $${values.length}`);
  }

  if (date) {
    values.push(date);
    filters.push(`DATE(f.departure_time) = $${values.length}`);
  }

  const whereClause = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';

  const query = `
    SELECT
      f.flight_id,
      f.from_city_id,
      from_city.city_name AS from_city_name,
      f.to_city_id,
      to_city.city_name AS to_city_name,
      f.departure_time,
      f.arrival_time,
      f.price,
      f.seats_total,
      f.seats_available,
      f.created_at,
      f.updated_at
    FROM flights f
    JOIN cities from_city ON from_city.city_id = f.from_city_id
    JOIN cities to_city ON to_city.city_id = f.to_city_id
    ${whereClause}
    ORDER BY f.departure_time ASC
  `;

  try {
    const { rows } = await pool.query(query, values);
    return res.status(200).json(rows);
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;

  const query = `
    SELECT
      f.flight_id,
      f.from_city_id,
      from_city.city_name AS from_city_name,
      f.to_city_id,
      to_city.city_name AS to_city_name,
      f.departure_time,
      f.arrival_time,
      f.price,
      f.seats_total,
      f.seats_available,
      f.created_at,
      f.updated_at
    FROM flights f
    JOIN cities from_city ON from_city.city_id = f.from_city_id
    JOIN cities to_city ON to_city.city_id = f.to_city_id
    WHERE f.flight_id = $1
  `;

  try {
    const { rows } = await pool.query(query, [id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Flight not found.' });
    }

    return res.status(200).json(rows[0]);
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

router.post('/', async (req, res) => {
  const { isValid, errors } = validateFlightPayload(req.body, false);
  if (!isValid) {
    return res.status(400).json({ message: 'Validation failed.', errors });
  }

  const {
    from_city_id,
    to_city_id,
    departure_time,
    arrival_time,
    price,
    seats_total,
    seats_available,
  } = req.body;

  const finalSeatsAvailable =
    seats_available === undefined ? Number(seats_total) : Number(seats_available);

  const query = `
    INSERT INTO flights
      (from_city_id, to_city_id, departure_time, arrival_time, price, seats_total, seats_available)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *
  `;

  const values = [
    String(from_city_id),
    String(to_city_id),
    departure_time,
    arrival_time,
    Number(price),
    Number(seats_total),
    finalSeatsAvailable,
  ];

  try {
    const scheduleConflictMessage = await getScheduleConflict({
      fromCityId: values[0],
      toCityId: values[1],
      departureTime: values[2],
      arrivalTime: values[3],
    });

    if (scheduleConflictMessage) {
      return res.status(400).json({ message: scheduleConflictMessage });
    }

    const { rows } = await pool.query(query, values);
    return res.status(201).json({ message: 'Flight created.', flight: rows[0] });
  } catch (error) {
    const friendly = mapPgError(error);
    if (friendly) {
      return res.status(400).json({ message: friendly });
    }

    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

router.put('/:id', async (req, res) => {
  const { id } = req.params;

  const allowedFields = [
    'from_city_id',
    'to_city_id',
    'departure_time',
    'arrival_time',
    'price',
    'seats_total',
    'seats_available',
  ];

  const updates = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  });

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'Provide at least one field to update.' });
  }

  const { isValid, errors } = validateFlightPayload(updates, true);
  if (!isValid) {
    return res.status(400).json({ message: 'Validation failed.', errors });
  }

  const setParts = [];
  const values = [];

  Object.entries(updates).forEach(([key, value]) => {
    values.push(
      key === 'price' || key === 'seats_total' || key === 'seats_available'
        ? Number(value)
        : String(value)
    );
    setParts.push(`${key} = $${values.length}`);
  });

  values.push(id);

  const query = `
    UPDATE flights
    SET ${setParts.join(', ')}
    WHERE flight_id = $${values.length}
    RETURNING *
  `;

  try {
    const { rows } = await pool.query(query, values);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Flight not found.' });
    }

    return res.status(200).json({ message: 'Flight updated.', flight: rows[0] });
  } catch (error) {
    const friendly = mapPgError(error);
    if (friendly) {
      return res.status(400).json({ message: friendly });
    }

    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const { rowCount } = await pool.query('DELETE FROM flights WHERE flight_id = $1', [id]);
    if (rowCount === 0) {
      return res.status(404).json({ message: 'Flight not found.' });
    }

    return res.status(200).json({ message: 'Flight deleted.' });
  } catch (error) {
    if (error.code === '23503') {
      return res.status(400).json({
        message:
          'This flight has related records (like tickets) and cannot be deleted until they are removed.',
      });
    }

    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

module.exports = router;
