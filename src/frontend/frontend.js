async function fetchJson(url, opts) {
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw { status: res.status, data };
  return data;
}

async function populateCitySelects(fromId, toId) {
  const from = document.getElementById(fromId);
  const to = document.getElementById(toId);
  from.innerHTML = '<option value="">Any</option>';
  to.innerHTML = '<option value="">Any</option>';

  try {
    const cities = await fetchJson('/api/cities');
    cities.forEach((c) => {
      const o1 = document.createElement('option'); o1.value = c.city_id; o1.textContent = c.city_name; from.appendChild(o1);
      const o2 = document.createElement('option'); o2.value = c.city_id; o2.textContent = c.city_name; to.appendChild(o2);
    });
  } catch (err) {
    console.error('Failed loading cities', err);
  }
}

function formatDateTime(s) {
  const d = new Date(s);
  return d.toLocaleString();
}

function qs(selector) { return document.querySelector(selector); }

function setupSeatInputGuard() {
  const seatInput = qs('input[name="seat_number"]');
  if (!seatInput) return;

  const sanitize = () => {
    seatInput.value = seatInput.value.replace(/\D+/g, '');
  };

  // Block non-digit keys before they appear in the input.
  seatInput.addEventListener('keydown', (evt) => {
    const allowedKeys = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home', 'End'];
    if (allowedKeys.includes(evt.key)) return;
    if (!/^\d$/.test(evt.key)) evt.preventDefault();
  });

  // Guard paste/drop/input edge cases.
  seatInput.addEventListener('input', sanitize);
  seatInput.addEventListener('paste', () => setTimeout(sanitize, 0));
}

// Search page helpers
async function searchFlightsHandler(evt) {
  evt && evt.preventDefault();
  const from = qs('#from').value;
  const to = qs('#to').value;
  const date = qs('#date').value;

  const params = new URLSearchParams();
  if (from) params.append('from_city_id', from);
  if (to) params.append('to_city_id', to);
  if (date) params.append('date', date);

  const list = qs('#results');
  list.innerHTML = '<div class="card">Searching...</div>';

  try {
    const flights = await fetchJson('/api/flights?' + params.toString());
    if (!flights.length) {
      list.innerHTML = '<div class="card">No flights found.</div>';
      return;
    }

    list.innerHTML = '';
    flights.forEach(f => {
      const div = document.createElement('div'); div.className='card flight-item';
      div.innerHTML = `
        <div>
          <strong>${f.from_city_name} → ${f.to_city_name}</strong>
          <div class="flight-meta">${formatDateTime(f.departure_time)} — ${formatDateTime(f.arrival_time)} • ${f.seats_available} seats • ${f.price} TRY</div>
        </div>
        <div>
          <a class="btn" href="/flight.html?flight_id=${f.flight_id}">Book</a>
        </div>
      `;
      list.appendChild(div);
    });
  } catch (err) {
    list.innerHTML = `<div class="card error">Failed to search flights.</div>`;
  }
}

// Flight detail and booking
async function loadFlightDetail() {
  const params = new URLSearchParams(window.location.search);
  const flightId = params.get('flight_id');
  if (!flightId) { qs('#detail').innerHTML = '<div class="card error">Missing flight id.</div>'; return; }

  try {
    const f = await fetchJson('/api/flights/' + flightId);
    qs('#flightTitle').textContent = `${f.from_city_name} → ${f.to_city_name}`;
    qs('#flightTimes').textContent = `${formatDateTime(f.departure_time)} — ${formatDateTime(f.arrival_time)}`;
    qs('#flightPrice').textContent = `${f.price} TRY`;
    qs('#flightSeats').textContent = `${f.seats_available} / ${f.seats_total} seats`;
    qs('#flight_id_input').value = f.flight_id;
    
    // Store seats_total for validation
    qs('#flight_id_input').dataset.seatsTotal = f.seats_total;
  } catch (err) {
    qs('#detail').innerHTML = '<div class="card error">Failed to load flight details.</div>';
  }
}

async function bookTicketHandler(evt) {
  evt && evt.preventDefault();
  const form = evt.target;
  
  // Client-side seat validation
  const seatsTotal = parseInt(qs('#flight_id_input').dataset.seatsTotal || '0', 10);
  const seatNumber = form.seat_number.value.trim();
  if (seatNumber) {
    if (!/^\d+$/.test(seatNumber)) {
      qs('#bookingResult').innerHTML = '<div class="card error">Seat number must be a positive integer.</div>';
      return;
    }
    const seatNum = Number(seatNumber);
    if (seatNum > seatsTotal) {
      qs('#bookingResult').innerHTML = `<div class="card error">Seat number must be between 1 and ${seatsTotal}.</div>`;
      return;
    }
  }
  
  const out = qs('#bookingResult');
  out.innerHTML = '<div class="card">Redirecting to payment...</div>';

  try {
    // Fetch flight details for payment summary
    const flightId = form.flight_id.value;
    const flight = await fetchJson('/api/flights/' + flightId);
    
    // Store booking details in session storage for payment page
    const booking = {
      passenger_name: form.passenger_name.value,
      passenger_surname: form.passenger_surname.value,
      passenger_email: form.passenger_email.value,
      flight_id: flightId,
      seat_number: seatNumber ? String(Number(seatNumber)) : null,
      from_city_name: flight.from_city_name,
      to_city_name: flight.to_city_name,
      departure_time: flight.departure_time,
      arrival_time: flight.arrival_time,
      price: flight.price,
    };
    
    sessionStorage.setItem('pendingBooking', JSON.stringify(booking));
    
    // Redirect to payment page
    window.location.href = '/payment.html';
  } catch (err) {
    const msg = err && err.data && err.data.message ? err.data.message : 'Failed to load flight details.';
    const errorsHtml = (err && err.data && err.data.errors) 
      ? err.data.errors.map(e => `<li>${e}</li>`).join('')
      : '';
    out.innerHTML = `<div class="card error">${msg}${errorsHtml ? '<ul style="margin:8px 0 0 20px">' + errorsHtml + '</ul>' : ''}</div>`;
  }
}

// Wire up when pages load
window.addEventListener('DOMContentLoaded', () => {
  if (qs('#from') && qs('#to')) {
    populateCitySelects('from','to');
    qs('#searchForm').addEventListener('submit', searchFlightsHandler);
    qs('#searchBtn').addEventListener('click', searchFlightsHandler);
  }

  if (qs('#flight_id_input')) {
    setupSeatInputGuard();
    loadFlightDetail();
    qs('#bookingForm').addEventListener('submit', bookTicketHandler);
  }
});
