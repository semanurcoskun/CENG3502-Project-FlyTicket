const transporter = require('../config/email');

function formatDateTime(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

async function sendETicketEmail(ticket, flight) {
  try {
    // If SMTP credentials not configured, skip email sending
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      console.log('Email sending skipped: SMTP credentials not configured');
      return { success: true, skipped: true };
    }

    const from = process.env.SMTP_FROM || 'noreply@flyticket.com';
    const to = ticket.passenger_email;

    const subject = `FlyTicket E-Ticket Confirmation - ${ticket.ticket_id}`;

    const htmlBody = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; background-color: #f5f5f5; }
          .container { max-width: 600px; margin: 20px auto; background-color: #fff; padding: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
          .header { border-bottom: 3px solid #0078d4; padding-bottom: 10px; margin-bottom: 20px; }
          .header h1 { margin: 0; color: #0078d4; }
          .section { margin-bottom: 20px; }
          .section-title { font-size: 14px; font-weight: bold; color: #333; text-transform: uppercase; border-bottom: 1px solid #ddd; padding-bottom: 8px; margin-bottom: 12px; }
          .field { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f0f0f0; }
          .label { font-weight: bold; color: #666; }
          .value { color: #333; }
          .ticket-id { background-color: #f0f5ff; padding: 12px; border-radius: 4px; font-size: 18px; font-weight: bold; color: #0078d4; text-align: center; margin-bottom: 12px; }
          .footer { background-color: #f9f9f9; padding: 12px; border-radius: 4px; font-size: 12px; color: #999; text-align: center; border-top: 1px solid #ddd; margin-top: 20px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>✈️ FlyTicket E-Ticket</h1>
          </div>

          <p>Hello ${ticket.passenger_name} ${ticket.passenger_surname},</p>
          <p>Thank you for booking with FlyTicket! Your ticket has been confirmed. Please find your e-ticket details below.</p>

          <div class="ticket-id">Ticket ID: ${ticket.ticket_id}</div>

          <div class="section">
            <div class="section-title">Passenger Information</div>
            <div class="field">
              <span class="label">Name:</span>
              <span class="value">${ticket.passenger_name} ${ticket.passenger_surname}</span>
            </div>
            <div class="field">
              <span class="label">Email:</span>
              <span class="value">${ticket.passenger_email}</span>
            </div>
            <div class="field">
              <span class="label">Seat Number:</span>
              <span class="value">${ticket.seat_number || 'Not assigned'}</span>
            </div>
            <div class="field">
              <span class="label">Booking Date:</span>
              <span class="value">${formatDateTime(ticket.booked_at)}</span>
            </div>
          </div>

          <div class="section">
            <div class="section-title">Flight Details</div>
            <div class="field">
              <span class="label">Route:</span>
              <span class="value">${flight.from_city_name} → ${flight.to_city_name}</span>
            </div>
            <div class="field">
              <span class="label">Departure:</span>
              <span class="value">${formatDateTime(flight.departure_time)}</span>
            </div>
            <div class="field">
              <span class="label">Arrival:</span>
              <span class="value">${formatDateTime(flight.arrival_time)}</span>
            </div>
            <div class="field">
              <span class="label">Price:</span>
              <span class="value">${flight.price} TRY</span>
            </div>
          </div>

          <div class="footer">
            <p>This is an automated email. Please do not reply to this message.</p>
            <p>For more information, visit https://flyticket.com</p>
            <p>&copy; 2026 FlyTicket. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;

    const textBody = `
FlyTicket E-Ticket Confirmation

Ticket ID: ${ticket.ticket_id}

PASSENGER INFORMATION
Name: ${ticket.passenger_name} ${ticket.passenger_surname}
Email: ${ticket.passenger_email}
Seat Number: ${ticket.seat_number || 'Not assigned'}
Booking Date: ${formatDateTime(ticket.booked_at)}

FLIGHT DETAILS
Route: ${flight.from_city_name} → ${flight.to_city_name}
Departure: ${formatDateTime(flight.departure_time)}
Arrival: ${formatDateTime(flight.arrival_time)}
Price: ${flight.price} TRY

Thank you for booking with FlyTicket!
    `;

    const mailOptions = {
      from: from,
      to: to,
      subject: subject,
      text: textBody,
      html: htmlBody,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent successfully:', info.messageId);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Error sending email:', error.message);
    return { success: false, error: error.message };
  }
}

module.exports = {
  sendETicketEmail,
};
