# FlyTicket - Airline Ticket Booking System

A full-stack web application for an airline company where users can search, view, and book flight tickets, while admins manage flight schedules.

## Technologies Used

- **Frontend:** Plain HTML, CSS, JavaScript (no frameworks)
- **Backend:** Node.js + Express.js
- **Database:** PostgreSQL
- **Authentication:** JWT (JSON Web Tokens)
- **Password Hashing:** bcryptjs

## Features

### User Features

- View all available flights with seat availability
- Search flights by origin city, destination city, and date
- Book tickets with passenger information
- Download e-ticket confirmation (PDF text file)
- View booking confirmation with ticket details

### Admin Features

- Secure login with JWT authentication
- View all flights in a managed dashboard table
- Add new flights with automatic scheduling conflict detection
- Edit existing flights (routes, times, pricing, seat counts)
- Delete flights (with confirmation)
- Clear error messages when scheduling rules are violated

### Database Features

- **81 Turkish cities** pre-loaded in database
- **Flight scheduling rules enforced at database and API level:**
  - No two flights can depart from the same city in the same hour
  - No two flights can arrive at the same destination city at the same arrival time
- **Automatic seat management:** Available seats decrease when tickets are booked, increase when canceled
- **Email validation** for all passenger bookings
- **Transaction safety** with PostgreSQL triggers

## System Requirements

- Node.js (v14 or later)
- PostgreSQL (v11 or later)
- npm (comes with Node.js)

## Installation

### 1. Database Setup

**Option A: Using the complete dump file (recommended)**

```bash
psql -U postgres
CREATE DATABASE flyticket;
\c flyticket
\i database/database_dump.sql
```

**Option B: Manual setup (step by step)**

```bash
psql -U postgres
CREATE DATABASE flyticket;
\c flyticket
\i database/schema.sql
\i database/seed_cities.sql
```

Then insert an admin user:

```sql
INSERT INTO admins (username, password_hash)
VALUES ('admin', crypt('Admin123!', gen_salt('bf')));
```

### 2. Backend Setup

### 2. Backend Setup

```bash
# Install dependencies
npm install

# Create .env file from template
cp .env.example .env

# Edit .env with your database credentials
# Example:
# PORT=5000
# DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/flyticket
# JWT_SECRET=your_secure_secret_key_here
# JWT_EXPIRES_IN=8h
```

### 3. Start the Application

```bash
# Development mode (with auto-reload)
npm run dev

# Production mode
npm start
```

The application will start on `http://localhost:5000`

## Usage

### For Users

1. **Home Page:** `http://localhost:5000/`
   - Select From City and To City from dropdowns (81 Turkish cities)
   - Pick a date
   - Click "Search Flights"
   - Results show available flights with price and available seats

2. **Flight Detail & Booking:** Click "Book" on any flight
   - Enter passenger name, surname, and email
   - Optionally select a seat
   - Click "Book Now"
   - Confirm booking on the confirmation page
   - Download e-ticket as text file

3. **Confirmation Page:** `http://localhost:5000/confirmation.html`
   - Shows success badge
   - Displays ticket ID, passenger info, and flight details
   - Option to download e-ticket

### For Admins

1. **Admin Login:** `http://localhost:5000/admin-login.html`
   - **Default credentials:**
     - Username: `admin`
     - Password: `Admin123!`
   - JWT token is stored in browser's localStorage

2. **Admin Dashboard:** `http://localhost:5000/admin-dashboard.html`
   - Table shows all flights with: From, To, Departure, Arrival, Price, Seats
   - **Add Flight:** Click "+ New Flight" button
     - Fill form with cities (dropdowns), departure/arrival times, price, total seats
     - Click "Save Flight"
     - If scheduling conflict exists, error message appears in modal
   - **Edit Flight:** Click "Edit" button on any flight row
     - Update any field and save
   - **Delete Flight:** Click "Delete" button
     - Confirm in modal before deletion
   - **Logout:** Click "Logout" button to clear token and return to login

## Project Structure

```
project/
├── database/
│   ├── schema.sql              # Table definitions, constraints, triggers
│   ├── seed_cities.sql         # 81 Turkish cities
│   ├── database_dump.sql       # Complete database initialization
│   └── README.md               # Database documentation
├── src/
│   ├── config/
│   │   ├── env.js              # Environment variables
│   │   └── db.js               # PostgreSQL connection pool
│   ├── middleware/
│   │   └── adminAuth.js        # JWT authentication middleware
│   ├── routes/
│   │   ├── adminAuthRoutes.js  # POST /admin/login
│   │   ├── adminFlightRoutes.js # Admin flight CRUD (protected)
│   │   └── userRoutes.js       # Public flight search and booking
│   ├── utils/
│   │   └── flightValidation.js # Input validation logic
│   ├── frontend/               # Static HTML/CSS/JS files
│   │   ├── index.html          # User home page
│   │   ├── flight.html         # Flight detail & booking page
│   │   ├── confirmation.html   # Booking confirmation page
│   │   ├── admin-login.html    # Admin login page
│   │   ├── admin-dashboard.html# Admin dashboard page
│   │   ├── styles.css          # Shared styles
│   │   ├── frontend.js         # User-side JavaScript
│   │   └── admin.js            # Admin-side JavaScript
│   ├── app.js                  # Express app setup
│   └── server.js               # Server startup
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

## API Endpoints

### Public Endpoints

- `GET /api/health` — Check if API is running
- `GET /api/cities` — List all 81 Turkish cities
- `GET /api/flights` — Search flights (query params: `from_city_id`, `to_city_id`, `date`)
- `GET /api/flights/:id` — Get flight details
- `POST /api/tickets` — Book a ticket

### Admin Endpoints (Protected - Requires JWT Bearer Token)

- `POST /api/admin/login` — Admin login (returns JWT token)
- `GET /api/admin/flights` — List all flights (admin view)
- `GET /api/admin/flights/:id` — Get flight details
- `POST /api/admin/flights` — Create new flight
- `PUT /api/admin/flights/:id` — Update flight
- `DELETE /api/admin/flights/:id` — Delete flight

## Error Handling

The application provides friendly error messages for:

- **Scheduling Conflicts:**
  - "Another flight already departs from this city in that same hour."
  - "Another flight already arrives at this city at that exact time."
- **Validation Errors:**
  - Required field missing
  - Invalid email format
  - Invalid datetime format
  - Negative prices or invalid seat counts
  - Arrival time before departure time
- **Booking Errors:**
  - Flight not found
  - No seats available
  - Seat already booked
- **Auth Errors:**
  - Invalid username or password
  - Expired or missing token

## Admin Login Credentials

**Default Admin Account:**

- **Username:** `admin`
- **Password:** `Admin123!`

⚠️ **Important:** Change this password in production!

To create additional admin users:

```sql
-- Run in psql after connecting to flyticket database
INSERT INTO admins (username, password_hash)
VALUES ('newadmin', crypt('SecurePassword123!', gen_salt('bf')));
```

## Troubleshooting

### "DATABASE_URL is required"

- Ensure `.env` file exists with correct `DATABASE_URL`
- Example: `DATABASE_URL=postgresql://postgres:password@localhost:5432/flyticket`

### "Connection refused" on database

- Ensure PostgreSQL is running
- Check database name is `flyticket`
- Verify username and password in `.env`

### Port 5000 already in use

- Change `PORT` in `.env` to an available port (e.g., 5001)

### "No seats available" message

- This is expected behavior! When tickets are booked, available seats decrease
- Admins can edit a flight to increase `seats_total` if needed

## Running in Production

For production deployment:

1. Set environment variables securely (not in `.env` file):

   ```bash
   export DATABASE_URL="postgresql://user:pass@host:5432/flyticket"
   export JWT_SECRET="very-long-random-secret-key"
   export PORT="5000"
   ```

2. Start with production server:

   ```bash
   npm start
   ```

3. Use a process manager like PM2:
   ```bash
   npm install -g pm2
   pm2 start src/server.js --name "flyticket"
   ```

## License

MIT

## Support

For issues or questions, check the detailed documentation in:

- `database/README.md` — Database-specific info
- Individual route files in `src/routes/` for API details

---

**FlyTicket - Booking made simple!** ✈️
