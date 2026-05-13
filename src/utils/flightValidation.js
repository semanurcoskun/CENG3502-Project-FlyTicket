function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function isNonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0;
}

function toDateOrNull(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function validateFlightPayload(payload, isUpdate = false) {
  const errors = [];

  const requiredFields = [
    'from_city_id',
    'to_city_id',
    'departure_time',
    'arrival_time',
    'price',
    'seats_total',
  ];

  if (!isUpdate) {
    requiredFields.forEach((field) => {
      if (payload[field] === undefined || payload[field] === null || payload[field] === '') {
        errors.push(`${field} is required.`);
      }
    });
  }

  if (payload.from_city_id !== undefined && String(payload.from_city_id).trim() === '') {
    errors.push('from_city_id cannot be empty.');
  }

  if (payload.to_city_id !== undefined && String(payload.to_city_id).trim() === '') {
    errors.push('to_city_id cannot be empty.');
  }

  if (
    payload.from_city_id !== undefined &&
    payload.to_city_id !== undefined &&
    String(payload.from_city_id) === String(payload.to_city_id)
  ) {
    errors.push('from_city_id and to_city_id must be different.');
  }

  const departureDate =
    payload.departure_time !== undefined ? toDateOrNull(payload.departure_time) : null;
  const arrivalDate = payload.arrival_time !== undefined ? toDateOrNull(payload.arrival_time) : null;

  if (payload.departure_time !== undefined && !departureDate) {
    errors.push('departure_time must be a valid datetime.');
  }

  if (payload.arrival_time !== undefined && !arrivalDate) {
    errors.push('arrival_time must be a valid datetime.');
  }

  if (!isUpdate && departureDate && departureDate < new Date()) {
    errors.push('departure_time cannot be in the past.');
  }

  if (departureDate && arrivalDate && arrivalDate <= departureDate) {
    errors.push('arrival_time must be after departure_time.');
  }

  if (payload.price !== undefined) {
    const price = Number(payload.price);
    if (!Number.isFinite(price) || price < 0) {
      errors.push('price must be a number greater than or equal to 0.');
    }
  }

  if (payload.seats_total !== undefined) {
    const seatsTotal = Number(payload.seats_total);
    if (!isPositiveInteger(seatsTotal)) {
      errors.push('seats_total must be a positive integer.');
    }
  }

  if (payload.seats_available !== undefined) {
    const seatsAvailable = Number(payload.seats_available);
    if (!isNonNegativeInteger(seatsAvailable)) {
      errors.push('seats_available must be a non-negative integer.');
    }
  }

  if (
    payload.seats_total !== undefined &&
    payload.seats_available !== undefined &&
    Number(payload.seats_available) > Number(payload.seats_total)
  ) {
    errors.push('seats_available cannot be greater than seats_total.');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

module.exports = {
  validateFlightPayload,
};
