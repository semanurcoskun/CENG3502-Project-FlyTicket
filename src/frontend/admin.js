const API = '/api';
let allCities = [];
let currentFlightId = null;
let currentTicketId = null;
let currentDeleteAllFlightId = null;
let expandedFlights = new Set();

async function apiCall(url, opts = {}) {
  const token = localStorage.getItem('adminToken');
  const headers = { 'Content-Type': 'application/json', ...opts.headers };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { ...opts, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    localStorage.removeItem('adminToken');
    window.location.href = '/admin-login.html';
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    const msg = data.message || data.error || 'Request failed';
    throw { status: res.status, message: msg };
  }

  return data;
}

function showMessage(message, type = 'success') {
  const div = document.createElement('div');
  div.className = type === 'error' ? 'card error' : 'card success';
  div.textContent = message;
  const container = document.getElementById('messages');
  container.innerHTML = '';
  container.appendChild(div);
  setTimeout(() => div.remove(), 5000);
}

function toDatetimeLocalValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function setFlightDatetimeMins() {
  const now = new Date();
  const minValue = toDatetimeLocalValue(now);
  const departureInput = document.getElementById('departure_time');
  const arrivalInput = document.getElementById('arrival_time');

  if (departureInput) departureInput.min = minValue;
  if (arrivalInput) arrivalInput.min = minValue;
}

async function loadCities() {
  try {
    allCities = await apiCall(`${API}/cities`);
    const fromSel = document.getElementById('from_city_id');
    const toSel = document.getElementById('to_city_id');
    fromSel.innerHTML = '<option value="">Select From City</option>';
    toSel.innerHTML = '<option value="">Select To City</option>';
    allCities.forEach(c => {
      const o1 = document.createElement('option');
      o1.value = c.city_id;
      o1.textContent = c.city_name;
      fromSel.appendChild(o1);

      const o2 = document.createElement('option');
      o2.value = c.city_id;
      o2.textContent = c.city_name;
      toSel.appendChild(o2);
    });
  } catch (err) {
    console.error('Failed to load cities:', err);
  }
}

async function loadFlights() {
  const tbody = document.getElementById('flights');
  const loadMsg = document.getElementById('loadingMsg');
  tbody.innerHTML = '';
  loadMsg.style.display = 'block';

  try {
    const flights = await apiCall(`${API}/admin/flights`);
    loadMsg.style.display = 'none';

    if (!flights.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">No flights.</td></tr>';
      return;
    }

    flights.forEach(f => {
      const isExpanded = expandedFlights.has(f.flight_id);
      const tr = document.createElement('tr');
      tr.className = 'flight-row' + (isExpanded ? ' expanded' : '');
      tr.dataset.flightId = f.flight_id;
      tr.innerHTML = `
        <td style="text-align:center;"><span class="flight-expand-icon${isExpanded ? ' open' : ''}"></span></td>
        <td>${f.from_city_name}</td>
        <td>${f.to_city_name}</td>
        <td>${new Date(f.departure_time).toLocaleString()}</td>
        <td>${new Date(f.arrival_time).toLocaleString()}</td>
        <td>${f.price}</td>
        <td>${f.seats_available}/${f.seats_total}</td>
        <td>
          <div class="actions">
            <button class="btn sm" onclick="openEditModal('${f.flight_id}')">Edit</button>
            <button class="btn sm danger" onclick="openDeleteFlightModal('${f.flight_id}')">Delete</button>
          </div>
        </td>
      `;
      tr.addEventListener('click', (evt) => {
        if (!evt.target.closest('button')) {
          toggleFlightExpand(f.flight_id, tr);
        }
      });
      tbody.appendChild(tr);

      if (isExpanded) {
        loadFlightTickets(f.flight_id, tr);
      }
    });
  } catch (err) {
    loadMsg.style.display = 'none';
    showMessage(`Failed to load flights: ${err.message}`, 'error');
  }
}

async function toggleFlightExpand(flightId, flightRow) {
  const isExpanded = expandedFlights.has(flightId);
  const icon = flightRow.querySelector('.flight-expand-icon');

  if (isExpanded) {
    expandedFlights.delete(flightId);
    flightRow.classList.remove('expanded');
    icon.classList.remove('open');
    // Remove ticket rows for this flight
    const tbody = document.getElementById('flights');
    let nextRow = flightRow.nextElementSibling;
    while (nextRow && nextRow.classList.contains('ticket-row') && nextRow.dataset.flightId === flightId) {
      const rowToRemove = nextRow;
      nextRow = nextRow.nextElementSibling;
      tbody.removeChild(rowToRemove);
    }
  } else {
    expandedFlights.add(flightId);
    flightRow.classList.add('expanded');
    icon.classList.add('open');
    await loadFlightTickets(flightId, flightRow);
  }
}

async function loadFlightTickets(flightId, flightRow) {
  try {
    const tickets = await apiCall(`${API}/admin/tickets/flight/${flightId}`);
    const tbody = document.getElementById('flights');
    let insertAfter = flightRow;

    if (tickets.length === 0) {
      const tr = document.createElement('tr');
      tr.className = 'ticket-row';
      tr.dataset.flightId = flightId;
      tr.innerHTML = '<td colspan="8" style="text-align:center; padding:12px; color:#999;">No tickets purchased.</td>';
      insertAfter.parentNode.insertBefore(tr, insertAfter.nextSibling);
      return;
    }

    // Add delete all tickets button row
    const deleteAllRow = document.createElement('tr');
    deleteAllRow.className = 'ticket-row';
    deleteAllRow.dataset.flightId = flightId;
    deleteAllRow.innerHTML = `
      <td colspan="8" style="padding:12px; border-top:2px solid rgba(120, 164, 214, 0.22);">
        <button class="btn sm warn" onclick="openDeleteAllTicketsModal('${flightId}')">🗑 Delete All Tickets for this Flight</button>
      </td>
    `;
    insertAfter.parentNode.insertBefore(deleteAllRow, insertAfter.nextSibling);
    insertAfter = deleteAllRow;

    // Add ticket rows in reverse order (seat desc)
    tickets.forEach((t) => {
      const tr = document.createElement('tr');
      tr.className = 'ticket-row';
      tr.dataset.flightId = flightId;
      tr.innerHTML = `
        <td></td>
        <td colspan="6" style="padding:6px 8px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div>
              <strong>${t.passenger_name} ${t.passenger_surname}</strong> | ${t.seat_number ? 'Seat ' + t.seat_number : 'No seat'} | ${t.passenger_email}
            </div>
            <button class="btn sm danger" onclick="openDeleteTicketModal('${t.ticket_id}', '${t.passenger_name} ${t.passenger_surname}')">Delete</button>
          </div>
        </td>
      `;
      insertAfter.parentNode.insertBefore(tr, insertAfter.nextSibling);
      insertAfter = tr;
    });
  } catch (err) {
    showMessage(`Failed to load tickets: ${err.message}`, 'error');
  }
}

function openFlightModal() {
  document.getElementById('flight_id').value = '';
  document.getElementById('modalTitle').textContent = 'New Flight';
  document.getElementById('flightForm').reset();
  document.getElementById('formError').innerHTML = '';
  setFlightDatetimeMins();
  document.getElementById('flightModal').classList.add('open');
  currentFlightId = null;
}

async function openEditModal(flightId) {
  try {
    const flight = await apiCall(`${API}/admin/flights/${flightId}`);
    document.getElementById('flight_id').value = flight.flight_id;
    document.getElementById('from_city_id').value = flight.from_city_id;
    document.getElementById('to_city_id').value = flight.to_city_id;
    document.getElementById('departure_time').value = flight.departure_time.replace('Z', '').slice(0, 16);
    document.getElementById('arrival_time').value = flight.arrival_time.replace('Z', '').slice(0, 16);
    document.getElementById('price').value = flight.price;
    document.getElementById('seats_total').value = flight.seats_total;
    document.getElementById('modalTitle').textContent = 'Edit Flight';
    document.getElementById('formError').innerHTML = '';
    document.getElementById('flightModal').classList.add('open');
    currentFlightId = flightId;
  } catch (err) {
    showMessage(`Failed to load flight: ${err.message}`, 'error');
  }
}

function closeFlightModal() {
  document.getElementById('flightModal').classList.remove('open');
  currentFlightId = null;
}

function openDeleteFlightModal(flightId) {
  currentFlightId = flightId;
  document.getElementById('deleteFlightError').innerHTML = '';
  document.getElementById('deleteFlightModal').classList.add('open');
}

function closeDeleteFlightModal() {
  document.getElementById('deleteFlightModal').classList.remove('open');
  currentFlightId = null;
}

function openDeleteTicketModal(ticketId, passengerName) {
  currentTicketId = ticketId;
  document.getElementById('deleteTicketMessage').textContent = `Delete ticket for ${passengerName}? This action cannot be undone.`;
  document.getElementById('deleteTicketError').innerHTML = '';
  document.getElementById('deleteTicketModal').classList.add('open');
}

function closeDeleteTicketModal() {
  document.getElementById('deleteTicketModal').classList.remove('open');
  currentTicketId = null;
}

function openDeleteAllTicketsModal(flightId) {
  currentDeleteAllFlightId = flightId;
  document.getElementById('deleteAllTicketsError').innerHTML = '';
  document.getElementById('deleteAllTicketsModal').classList.add('open');
}

function closeDeleteAllTicketsModal() {
  document.getElementById('deleteAllTicketsModal').classList.remove('open');
  currentDeleteAllFlightId = null;
}

document.getElementById('flightForm').addEventListener('submit', async (evt) => {
  evt.preventDefault();

  const payload = {
    from_city_id: document.getElementById('from_city_id').value,
    to_city_id: document.getElementById('to_city_id').value,
    departure_time: document.getElementById('departure_time').value,
    arrival_time: document.getElementById('arrival_time').value,
    price: parseFloat(document.getElementById('price').value),
    seats_total: parseInt(document.getElementById('seats_total').value),
  };

  const errorDiv = document.getElementById('formError');
  errorDiv.innerHTML = '';

  try {
    if (currentFlightId) {
      await apiCall(`${API}/admin/flights/${currentFlightId}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      showMessage('Flight updated successfully.');
    } else {
      await apiCall(`${API}/admin/flights`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      showMessage('Flight created successfully.');
    }
    closeFlightModal();
    loadFlights();
  } catch (err) {
    const messages = err.message ? [err.message] : (err.data && err.data.errors) ? err.data.errors : ['Unknown error'];
    errorDiv.innerHTML = `<div class="error">${messages.join('<br>')}</div>`;
  }
});

document.getElementById('confirmDeleteFlight').addEventListener('click', async () => {
  const errorDiv = document.getElementById('deleteFlightError');
  errorDiv.innerHTML = '';

  try {
    await apiCall(`${API}/admin/flights/${currentFlightId}`, { method: 'DELETE' });
    showMessage('Flight deleted successfully.');
    closeDeleteFlightModal();
    expandedFlights.delete(currentFlightId);
    loadFlights();
  } catch (err) {
    errorDiv.innerHTML = `<div class="error">${err.message}</div>`;
  }
});

document.getElementById('confirmDeleteTicket').addEventListener('click', async () => {
  const errorDiv = document.getElementById('deleteTicketError');
  errorDiv.innerHTML = '';

  try {
    await apiCall(`${API}/admin/tickets/${currentTicketId}`, { method: 'DELETE' });
    showMessage('Ticket deleted successfully.');
    closeDeleteTicketModal();
    loadFlights();
  } catch (err) {
    errorDiv.innerHTML = `<div class="error">${err.message}</div>`;
  }
});

document.getElementById('confirmDeleteAllTickets').addEventListener('click', async () => {
  const errorDiv = document.getElementById('deleteAllTicketsError');
  errorDiv.innerHTML = '';

  try {
    await apiCall(`${API}/admin/tickets/flight/${currentDeleteAllFlightId}/all`, { method: 'DELETE' });
    showMessage('All tickets deleted successfully.');
    closeDeleteAllTicketsModal();
    loadFlights();
  } catch (err) {
    errorDiv.innerHTML = `<div class="error">${err.message}</div>`;
  }
});

document.getElementById('addBtn').addEventListener('click', openFlightModal);
document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('adminToken');
  window.location.href = '/admin-login.html';
});

window.addEventListener('DOMContentLoaded', async () => {
  if (!localStorage.getItem('adminToken')) {
    window.location.href = '/admin-login.html';
    return;
  }
  await loadCities();
  await loadFlights();
});
