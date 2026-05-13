const jwt = require('jsonwebtoken');
const env = require('../config/env');

function adminAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const [scheme, token] = authHeader.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Unauthorized. Missing or invalid token.' });
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (!payload || !payload.username) {
      return res.status(401).json({ message: 'Unauthorized token payload.' });
    }

    req.admin = { username: payload.username };
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Unauthorized. Token expired or invalid.' });
  }
}

module.exports = adminAuth;
