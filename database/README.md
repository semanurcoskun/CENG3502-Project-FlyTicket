# FlyTicket Database (PostgreSQL)

## Files

- `schema.sql`: Tables, constraints, indexes, and triggers.
- `seed_cities.sql`: Inserts all 81 cities of Turkiye.

## Quick Setup

```sql
-- In psql:
CREATE DATABASE flyticket;
\c flyticket;
\i database/schema.sql
\i database/seed_cities.sql
```

## Optional Admin Seed

Use this to create a first admin user with hashed password in PostgreSQL:

```sql
INSERT INTO admins (username, password_hash)
VALUES ('admin', crypt('Admin123!', gen_salt('bf')))
ON CONFLICT (username) DO NOTHING;
```

## Notes

- Rule enforced: same departure city cannot have 2 flights in the same hour.
- Rule enforced: same arrival city cannot have 2 flights at the exact same arrival time.
- Rule enforced: seat count is automatically decreased on ticket insert and increased on ticket delete.
- Rule enforced: `from_city_id` and `to_city_id` must be different.
- Rule enforced: `arrival_time` must be after `departure_time`.
