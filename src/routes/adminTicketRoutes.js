const express = require('express');
const pool = require('../config/db');
const adminAuth = require('../middleware/adminAuth');

const router = express.Router();

router.use(adminAuth);

router.get('/', async (req, res) => {
  const query = `
    SELECT
      t.ticket_id,
      t.passenger_name,
      t.passenger_surname,
      t.passenger_email,
      t.seat_number,
      t.booked_at,
      f.flight_id,
      f.departure_time,
      f.arrival_time,
      f.price,
      from_city.city_name AS from_city_name,
      to_city.city_name AS to_city_name
    FROM tickets t
    JOIN flights f ON f.flight_id = t.flight_id
    JOIN cities from_city ON from_city.city_id = f.from_city_id
    JOIN cities to_city ON to_city.city_id = f.to_city_id
    ORDER BY t.booked_at DESC
  `;

  try {
    const { rows } = await pool.query(query);
    return res.status(200).json(rows);
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

// Specific routes must come before parameterized routes
router.delete('/flight/:flight_id/all', async (req, res) => {
  const { flight_id } = req.params;

  try {
    const { rowCount } = await pool.query('DELETE FROM tickets WHERE flight_id = $1', [flight_id]);
    return res.status(200).json({ message: `Deleted ${rowCount} ticket(s) for this flight.` });
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

router.get('/flight/:flight_id', async (req, res) => {
  const { flight_id } = req.params;
  
  const query = `
    SELECT
      t.ticket_id,
      t.passenger_name,
      t.passenger_surname,
      t.passenger_email,
      t.seat_number,
      t.booked_at,
      f.flight_id,
      f.departure_time,
      f.arrival_time,
      f.price,
      from_city.city_name AS from_city_name,
      to_city.city_name AS to_city_name
    FROM tickets t
    JOIN flights f ON f.flight_id = t.flight_id
    JOIN cities from_city ON from_city.city_id = f.from_city_id
    JOIN cities to_city ON to_city.city_id = f.to_city_id
    WHERE f.flight_id = $1
    ORDER BY
      CASE WHEN t.seat_number ~ '^\\d+$' THEN 0 ELSE 1 END,
      CASE WHEN t.seat_number ~ '^\\d+$' THEN CAST(t.seat_number AS INTEGER) END DESC,
      t.booked_at DESC
  `;

  try {
    const { rows } = await pool.query(query, [flight_id]);
    return res.status(200).json(rows);
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

// Parameterized routes come after specific ones
router.delete('/:ticket_id', async (req, res) => {
  const { ticket_id } = req.params;

  try {
    const { rowCount } = await pool.query('DELETE FROM tickets WHERE ticket_id = $1', [ticket_id]);
    if (rowCount === 0) {
      return res.status(404).json({ message: 'Ticket not found.' });
    }
    return res.status(200).json({ message: 'Ticket deleted successfully.' });
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

module.exports = router;