const state = {
  meta: { categories: [], registration_statuses: [], time_slots: [] },
  programs: [],
  facilities: []
};

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function init() {
  const [metaRes, facRes] = await Promise.all([fetch('/api/meta'), fetch('/api/facilities')]);
  state.meta = await metaRes.json();
  const facData = await facRes.json();
  state.facilities = facData.facilities || [];

  document.getElementById('prog-cat').innerHTML =
    '<option value="">All Categories</option>' +
    state.meta.categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');

  document.getElementById('booking-facility').innerHTML = state.facilities
    .map((f) => `<option value="${f.id}">${esc(f.name)} (Cap ${f.capacity})</option>`)
    .join('');

  document.getElementById('booking-slot').innerHTML = state.meta.time_slots
    .map((s) => `<option value="${esc(s)}">${esc(s)}</option>`)
    .join('');

  document.getElementById('booking-date').value = new Date().toISOString().slice(0, 10);

  await Promise.all([loadPrograms(), loadBookings(), loadRegistrations()]);
}

async function loadPrograms() {
  const params = new URLSearchParams();
  const q = document.getElementById('prog-q').value.trim();
  const cat = document.getElementById('prog-cat').value;
  if (q) params.set('q', q);
  if (cat) params.set('category', cat);

  const res = await fetch(`/api/programs?${params.toString()}`);
  const data = await res.json();
  state.programs = data.programs || [];

  document.getElementById('reg-program').innerHTML = state.programs
    .map((p) => `<option value="${p.id}">${esc(p.code)} — ${esc(p.title)}</option>`)
    .join('');

  const tbody = document.getElementById('catalog-body');
  if (!state.programs.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">No programs match the current filter.</td></tr>';
    return;
  }

  tbody.innerHTML = state.programs
    .map(
      (p) => `
      <tr>
        <td class="code">${esc(p.code)}</td>
        <td><strong>${esc(p.title)}</strong><span class="subtext">${esc(p.category)}</span></td>
        <td>${esc(p.age_group)}</td>
        <td>${esc(p.schedule)}<span class="subtext">${esc(p.location)}</span></td>
        <td>${p.enrolled} / ${p.capacity}</td>
        <td><span class="badge badge-${esc(p.status)}">${esc(p.status)}</span></td>
      </tr>
    `
    )
    .join('');
}

async function loadBookings() {
  const res = await fetch('/api/bookings');
  const { bookings } = await res.json();
  const tbody = document.getElementById('bookings-body');
  if (!bookings.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="muted">No facility bookings yet.</td></tr>';
    return;
  }
  tbody.innerHTML = bookings
    .map(
      (b) => `
      <tr>
        <td class="code">${esc(b.booking_date)}<span class="subtext">${esc(b.time_slot)}</span></td>
        <td>${esc(b.facility_name)}</td>
        <td>${esc(b.group_name)}<span class="subtext">${esc(b.contact_name)}</span></td>
        <td>${esc(b.purpose)}</td>
      </tr>
    `
    )
    .join('');
}

async function loadRegistrations() {
  const res = await fetch('/api/registrations');
  const { registrations } = await res.json();
  const tbody = document.getElementById('reg-body');
  if (!registrations.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="muted">No registration requests queued.</td></tr>';
    return;
  }

  tbody.innerHTML = registrations
    .map((r) => {
      const opts = state.meta.registration_statuses
        .map((s) => `<option value="${esc(s)}" ${s === r.status ? 'selected' : ''}>${esc(s)}</option>`)
        .join('');
      return `
        <tr data-id="${r.id}">
          <td class="code">${esc(r.request_code)}</td>
          <td>${esc(r.program_code)}<span class="subtext">${esc(r.program_title)}</span></td>
          <td>${esc(r.participant_name)}<span class="subtext">${esc(r.contact_email)}</span></td>
          <td><select class="reg-status">${opts}</select></td>
          <td><button type="button" class="btn btn-sm reg-save">Update</button></td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('.reg-save').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const tr = btn.closest('tr');
      const status = tr.querySelector('.reg-status').value;
      await fetch(`/api/registrations/${tr.dataset.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      await Promise.all([loadPrograms(), loadRegistrations()]);
    });
  });
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    document.getElementById(`view-${tab.dataset.view}`).classList.add('active');
  });
});

document.getElementById('prog-q').addEventListener('input', loadPrograms);
document.getElementById('prog-cat').addEventListener('change', loadPrograms);

document.getElementById('booking-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('booking-feedback');
  const payload = Object.fromEntries(new FormData(e.currentTarget).entries());
  payload.facility_id = Number(payload.facility_id);

  const res = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    feedback.textContent = 'Facility slot confirmed.';
    e.currentTarget.reset();
    document.getElementById('booking-date').value = new Date().toISOString().slice(0, 10);
    await loadBookings();
  } else {
    const err = await res.json();
    feedback.textContent = err.error || 'Could not reserve slot';
  }
});

document.getElementById('reg-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const feedback = document.getElementById('reg-feedback');
  const payload = Object.fromEntries(new FormData(e.currentTarget).entries());
  payload.program_id = Number(payload.program_id);

  const res = await fetch('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    const created = await res.json();
    feedback.textContent = `Queued as ${created.request_code} (${created.status}).`;
    e.currentTarget.reset();
    await loadRegistrations();
  } else {
    const err = await res.json();
    feedback.textContent = err.error || 'Could not submit registration';
  }
});

init();
