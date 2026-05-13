const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const env = require('../config/env');

const router = express.Router();

router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ message: 'username and password are required.' });
  }

  try {
    const { rows } = await pool.query(
      'SELECT username, password_hash FROM admins WHERE username = $1',
      [username]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    const admin = rows[0];
    const passwordOk = await bcrypt.compare(password, admin.password_hash);

    if (!passwordOk) {
      return res.status(401).json({ message: 'Invalid username or password.' });
    }

    const token = jwt.sign({ username: admin.username }, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });

    return res.status(200).json({
      message: 'Login successful.',
      token,
      admin: { username: admin.username },
    });
  } catch (error) {
    return res.status(500).json({ message: 'Internal server error.', detail: error.message });
  }
});

module.exports = router;
