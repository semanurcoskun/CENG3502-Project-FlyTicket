-- FlyTicket PostgreSQL Database Dump
-- Complete database initialization with schema, cities seed, and sample admin user

-- Drop existing database if needed (optional, for fresh setup):
-- DROP DATABASE IF EXISTS flyticket;
-- CREATE DATABASE flyticket;

-- Connect to database and run this full script:
-- psql -U postgres -d flyticket -f database_dump.sql

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ========== TABLES ==========

CREATE TABLE cities (
    city_id VARCHAR(10) PRIMARY KEY,
    city_name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE admins (
    username VARCHAR(50) PRIMARY KEY,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE flights (
    flight_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    from_city_id VARCHAR(10) NOT NULL REFERENCES cities(city_id) ON UPDATE CASCADE ON DELETE RESTRICT,
    to_city_id VARCHAR(10) NOT NULL REFERENCES cities(city_id) ON UPDATE CASCADE ON DELETE RESTRICT,
    departure_time TIMESTAMP NOT NULL,
    arrival_time TIMESTAMP NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    seats_total INTEGER NOT NULL CHECK (seats_total > 0),
    seats_available INTEGER NOT NULL CHECK (seats_available >= 0 AND seats_available <= seats_total),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_flight_cities_different CHECK (from_city_id <> to_city_id),
    CONSTRAINT chk_flight_arrival_after_departure CHECK (arrival_time > departure_time),
    CONSTRAINT uq_flights_arrival_city_time UNIQUE (to_city_id, arrival_time)
);

-- Rule: no two flights from the same city can depart at the same hour.
CREATE UNIQUE INDEX uq_flights_departure_city_hour
ON flights (from_city_id, date_trunc('hour', departure_time));

CREATE TABLE tickets (
    ticket_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    passenger_name VARCHAR(100) NOT NULL,
    passenger_surname VARCHAR(100) NOT NULL,
    passenger_email VARCHAR(255) NOT NULL,
    flight_id UUID NOT NULL REFERENCES flights(flight_id) ON UPDATE CASCADE ON DELETE RESTRICT,
    seat_number VARCHAR(10),
    booked_at TIMESTAMP NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_passenger_email_format CHECK (
        passenger_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'
    )
);

-- Same seat cannot be sold twice for one flight (if seat selection is used).
CREATE UNIQUE INDEX uq_tickets_flight_seat
ON tickets (flight_id, seat_number)
WHERE seat_number IS NOT NULL;

-- ========== PERFORMANCE INDEXES ==========

CREATE INDEX idx_flights_from_to_departure ON flights (from_city_id, to_city_id, departure_time);
CREATE INDEX idx_flights_departure_time ON flights (departure_time);
CREATE INDEX idx_tickets_email ON tickets (passenger_email);
CREATE INDEX idx_tickets_flight_id ON tickets (flight_id);

-- ========== TRIGGERS AND FUNCTIONS ==========

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_flights_set_updated_at
BEFORE UPDATE ON flights
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION ticket_before_insert_decrease_seat()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    -- Atomic UPDATE: check and decrement in one operation to prevent race conditions
    UPDATE flights
    SET seats_available = seats_available - 1
    WHERE flight_id = NEW.flight_id
      AND seats_available > 0;

    -- Check if the flight exists and has seats available
    IF NOT FOUND THEN
        -- Verify flight exists
        IF NOT EXISTS (SELECT 1 FROM flights WHERE flight_id = NEW.flight_id) THEN
            RAISE EXCEPTION 'Flight not found.';
        ELSE
            RAISE EXCEPTION 'No seats available for this flight.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ticket_before_insert_decrease_seat
BEFORE INSERT ON tickets
FOR EACH ROW
EXECUTE FUNCTION ticket_before_insert_decrease_seat();

CREATE OR REPLACE FUNCTION ticket_after_delete_increase_seat()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE flights
    SET seats_available = LEAST(seats_total, seats_available + 1)
    WHERE flight_id = OLD.flight_id;

    RETURN OLD;
END;
$$;

CREATE TRIGGER trg_ticket_after_delete_increase_seat
AFTER DELETE ON tickets
FOR EACH ROW
EXECUTE FUNCTION ticket_after_delete_increase_seat();

CREATE OR REPLACE FUNCTION ticket_prevent_flight_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.flight_id <> OLD.flight_id THEN
        RAISE EXCEPTION 'Changing flight_id on an existing ticket is not allowed.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ticket_prevent_flight_change
BEFORE UPDATE ON tickets
FOR EACH ROW
EXECUTE FUNCTION ticket_prevent_flight_change();

-- ========== SEED DATA: 81 CITIES OF TURKEY ==========

INSERT INTO cities (city_id, city_name) VALUES
('01', 'Adana'),
('02', 'Adiyaman'),
('03', 'Afyonkarahisar'),
('04', 'Agri'),
('05', 'Amasya'),
('06', 'Ankara'),
('07', 'Antalya'),
('08', 'Artvin'),
('09', 'Aydin'),
('10', 'Balikesir'),
('11', 'Bilecik'),
('12', 'Bingol'),
('13', 'Bitlis'),
('14', 'Bolu'),
('15', 'Burdur'),
('16', 'Bursa'),
('17', 'Canakkale'),
('18', 'Cankiri'),
('19', 'Corum'),
('20', 'Denizli'),
('21', 'Diyarbakir'),
('22', 'Edirne'),
('23', 'Elazig'),
('24', 'Erzincan'),
('25', 'Erzurum'),
('26', 'Eskisehir'),
('27', 'Gaziantep'),
('28', 'Giresun'),
('29', 'Gumushane'),
('30', 'Hakkari'),
('31', 'Hatay'),
('32', 'Isparta'),
('33', 'Mersin'),
('34', 'Istanbul'),
('35', 'Izmir'),
('36', 'Kars'),
('37', 'Kastamonu'),
('38', 'Kayseri'),
('39', 'Kirklareli'),
('40', 'Kirsehir'),
('41', 'Kocaeli'),
('42', 'Konya'),
('43', 'Kutahya'),
('44', 'Malatya'),
('45', 'Manisa'),
('46', 'Kahramanmaras'),
('47', 'Mardin'),
('48', 'Mugla'),
('49', 'Mus'),
('50', 'Nevsehir'),
('51', 'Nigde'),
('52', 'Ordu'),
('53', 'Rize'),
('54', 'Sakarya'),
('55', 'Samsun'),
('56', 'Siirt'),
('57', 'Sinop'),
('58', 'Sivas'),
('59', 'Tekirdag'),
('60', 'Tokat'),
('61', 'Trabzon'),
('62', 'Tunceli'),
('63', 'Sanliurfa'),
('64', 'Usak'),
('65', 'Van'),
('66', 'Yozgat'),
('67', 'Zonguldak'),
('68', 'Aksaray'),
('69', 'Bayburt'),
('70', 'Karaman'),
('71', 'Kirikkale'),
('72', 'Batman'),
('73', 'Sirnak'),
('74', 'Bartin'),
('75', 'Ardahan'),
('76', 'Igdir'),
('77', 'Yalova'),
('78', 'Karabuk'),
('79', 'Kilis'),
('80', 'Osmaniye'),
('81', 'Duzce')
ON CONFLICT (city_id) DO UPDATE
SET city_name = EXCLUDED.city_name;

-- ========== SAMPLE ADMIN USER ==========
-- Username: admin
-- Password: Admin123!
-- To use bcryptjs in Node.js: bcryptjs.hashSync('Admin123!', 10)
-- Or in PostgreSQL: crypt('Admin123!', gen_salt('bf'))

INSERT INTO admins (username, password_hash)
VALUES ('admin', crypt('Admin123!', gen_salt('bf')))
ON CONFLICT (username) DO NOTHING;

COMMIT;
