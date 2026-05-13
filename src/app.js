const express = require('express');
const path = require('path');
const cors = require('cors');
const adminAuthRoutes = require('./routes/adminAuthRoutes');
const adminFlightRoutes = require('./routes/adminFlightRoutes');
const adminTicketRoutes = require('./routes/adminTicketRoutes');
const userRoutes = require('./routes/userRoutes');

const app = express();
app.use(express.static(path.join(__dirname, 'frontend')));

app.use(cors());
app.use(express.json());

// Serve frontend static files (simple HTML/CSS/JS UI)
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.get('/api/health', (req, res) => {
  res.status(200).json({ message: 'FlyTicket API is running.' });
});

app.use('/api/admin', adminAuthRoutes);
app.use('/api/admin/flights', adminFlightRoutes);
app.use('/api/admin/tickets', adminTicketRoutes);
app.use('/api', userRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Endpoint not found.' });
});

module.exports = app;
