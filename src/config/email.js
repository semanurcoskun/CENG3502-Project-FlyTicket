const nodemailer = require('nodemailer');

// Email configuration from environment variables
const emailConfig = {
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_PORT === '465', // true for 465, false for other ports
};

// Only add auth if credentials are provided
if (process.env.SMTP_USER && process.env.SMTP_PASS) {
  emailConfig.auth = {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  };
}

// Create transporter
const transporter = nodemailer.createTransport(emailConfig);

// Test connection on startup (optional, for debugging) - only if credentials are set
if (process.env.SMTP_USER && process.env.SMTP_PASS) {
  transporter.verify((error, success) => {
    if (error) {
      console.warn('Email transporter verification failed:', error.message);
    } else if (success) {
      console.log('Email transporter ready');
    }
  });
} else {
  console.log('Email transporter: SMTP credentials not configured (email sending disabled)');
}


module.exports = transporter;
