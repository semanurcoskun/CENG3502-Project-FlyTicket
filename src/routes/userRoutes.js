const express = require('express');
const pool = require('../config/db');

const router = express.Router();

function isValidDateOnly(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value));
}

function validateTicketPayload(payload) {
  const errors = [];

  const requiredFields = [
    'passenger_name',
    'passenger_surname',
    'passenger_email',
    'flight_id',
  ];

  requiredFields.forEach((field) => {
    if (payload[field] === undefined || payload[field] === null || String(payload[field]).trim() === '') {
      errors.push(`${field} is required.`);
    }
  });

  if (
    payload.passenger_email &&
    !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(String(payload.passenger_email))
  ) {
    errors.push('passenger_email must be a valid email address.');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

router.get('/flights', async (req, res) => {
  const fromCityId = req.query.from_city_id || req.query.origin;
  const toCityId = req.query.to_city_id || req.query.destination;
  const date = req.query.date;

  if (date && !isValidDateOnly(date)) {
    return res.status(400).json({ message: 'date must be in YYYY-MM-DD format.' });
  }

  const filters = [];
  const values = [];

  if (fromCityId) {
    values.push(String(fromCityId));
    filters.push(`f.from_city_id = $${values.length}`);
  }

  if (toCityId) {
    values.push(String(toCityId));
    filters.push(`f.to_city_id = $${values.length}`);
  }

  if (date) {
    values.push(date);
    filters.push(`DATE(f.departure_time) = $${values.length}`);
  }

  values.push(new Date().toISOString());
  filters.push(`f.departure_time >= $${values.length}`);
  filters.push('f.seats_available > 0');

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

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
      f.seats_available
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

router.get('/flights/:id', async (req, res) => {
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
      f.seats_available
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

router.get('/cities', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT city_id, city_name FROM cities ORDER BY city_id::int ASC');
    return res.status(200).json(rows);
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

router.post('/tickets', async (req, res) => {
  const { isValid, errors } = validateTicketPayload(req.body);
  if (!isValid) {
    return res.status(400).json({ message: 'Validation failed.', errors });
  }

  const {
    passenger_name,
    passenger_surname,
    passenger_email,
    flight_id,
    seat_number,
  } = req.body;

  // Fetch flight details to validate seat_number
  const flightQuery = 'SELECT seats_total FROM flights WHERE flight_id = $1';
  let flightResult;
  try {
    flightResult = await pool.query(flightQuery, [String(flight_id)]);
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }

  if (flightResult.rows.length === 0) {
    return res.status(404).json({ message: 'Flight not found.' });
  }

  const { seats_total } = flightResult.rows[0];

  // Validate seat_number if provided
  const validationErrors = [];
  if (seat_number) {
    const seatRaw = String(seat_number).trim();
    if (!/^\d+$/.test(seatRaw)) {
      validationErrors.push('Seat number must be a positive integer.');
    } else {
      const seatNum = Number(seatRaw);
      if (!Number.isInteger(seatNum) || seatNum <= 0 || seatNum > seats_total) {
        validationErrors.push(`Seat number must be between 1 and ${seats_total}.`);
      }
    }
  }

  if (validationErrors.length > 0) {
    return res.status(400).json({ message: 'Validation failed.', errors: validationErrors });
  }

  const insertQuery = `
    INSERT INTO tickets
      (passenger_name, passenger_surname, passenger_email, flight_id, seat_number)
    VALUES
      ($1, $2, $3, $4, $5)
    RETURNING ticket_id, passenger_name, passenger_surname, passenger_email, flight_id, seat_number, booked_at
  `;

  const values = [
    String(passenger_name).trim(),
    String(passenger_surname).trim(),
    String(passenger_email).trim().toLowerCase(),
    String(flight_id),
    seat_number ? String(Number(String(seat_number).trim())) : null,
  ];

  try {
    const insertResult = await pool.query(insertQuery, values);
    const ticket = insertResult.rows[0];

    const detailsQuery = `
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
        f.seats_available
      FROM flights f
      JOIN cities from_city ON from_city.city_id = f.from_city_id
      JOIN cities to_city ON to_city.city_id = f.to_city_id
      WHERE f.flight_id = $1
    `;

    const detailsResult = await pool.query(detailsQuery, [ticket.flight_id]);

    return res.status(201).json({
      message: 'Ticket booked successfully.',
      ticket,
      flight: detailsResult.rows[0] || null,
    });
  } catch (error) {
    if (error.code === '23503') {
      return res.status(404).json({ message: 'Flight not found.' });
    }

    if (error.code === '23505' && error.constraint === 'uq_tickets_flight_seat') {
      return res.status(400).json({ message: 'This seat is already booked for the selected flight.' });
    }

    if (error.code === '23514') {
      return res.status(400).json({ message: 'Ticket data violates validation rules.' });
    }

    if (error.code === 'P0001') {
      return res.status(400).json({ message: error.message || 'Booking failed due to flight availability rules.' });
    }

    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

module.exports = router;
