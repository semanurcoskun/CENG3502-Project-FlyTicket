-- FlyTicket PostgreSQL schema
-- Run this file first.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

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

CREATE INDEX idx_flights_from_to_departure ON flights (from_city_id, to_city_id, departure_time);
CREATE INDEX idx_flights_departure_time ON flights (departure_time);
CREATE INDEX idx_tickets_email ON tickets (passenger_email);
CREATE INDEX idx_tickets_flight_id ON tickets (flight_id);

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

-- Optional: prevent changing ticket's flight after booking.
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

COMMIT;
