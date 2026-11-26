(function () {
  'use strict';

  const STORAGE_KEY = 'miletracker.trips.v1';
  const $ = (id) => document.getElementById(id);

  // ---------- storage ----------
  function loadTrips() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(data) ? data : [];
    } catch (e) {
      return [];
    }
  }
  function saveTrips() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
    } catch (e) {
      toast('Could not save — storage is unavailable');
    }
  }

  let trips = loadTrips();

  // ---------- helpers ----------
  function todayISO() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function fmtMiles(n) {
    return (Math.round(n * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
  }
  function fmtDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
    });
  }
  function monthLabel(ym) {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
  function sum(list) {
    return list.reduce((t, x) => t + (Number(x.miles) || 0), 0);
  }
  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function sorted() {
    return trips.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0));
  }
  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // ---------- rendering ----------
  function renderTotals() {
    const today = todayISO();
    const ym = today.slice(0, 7);
    const y = today.slice(0, 4);
    $('t-month').textContent = fmtMiles(sum(trips.filter((t) => t.date.startsWith(ym))));
    $('t-year').textContent = fmtMiles(sum(trips.filter((t) => t.date.startsWith(y))));
    $('t-all').textContent = fmtMiles(sum(trips));
  }

  function renderFilter() {
    const sel = $('filter');
    const current = sel.value || 'all';
    const years = [...new Set(trips.map((t) => t.date.slice(0, 4)))].sort().reverse();
    const months = [...new Set(trips.map((t) => t.date.slice(0, 7)))].sort().reverse();
    sel.innerHTML = '';
    const add = (value, text) => {
      const o = document.createElement('option');
      o.value = value; o.textContent = text;
      sel.appendChild(o);
    };
    add('all', 'All trips');
    months.forEach((m) => add('m:' + m, monthLabel(m)));
    years.forEach((y) => add('y:' + y, 'All of ' + y));
    sel.value = [...sel.options].some((o) => o.value === current) ? current : 'all';
  }

  function filtered() {
    const v = $('filter').value;
    if (v.startsWith('m:') || v.startsWith('y:')) {
      const prefix = v.slice(2);
      return sorted().filter((t) => t.date.startsWith(prefix));
    }
    return sorted();
  }

  function renderList() {
    const list = $('trip-list');
    const shown = filtered();
    list.innerHTML = '';
    shown.forEach((t) => {
      const li = document.createElement('li');

      const main = document.createElement('div');
      main.className = 'trip-main';
      const date = document.createElement('div');
      date.className = 'trip-date';
      date.textContent = fmtDate(t.date) + (t.roundtrip ? ' · round trip' : '');
      const route = document.createElement('div');
      route.className = 'trip-route';
      route.textContent = (t.from || t.to) ? `${t.from || '?'} → ${t.to || '?'}` : 'Trip';
      main.append(date, route);
      if (t.purpose) {
        const p = document.createElement('div');
        p.className = 'trip-purpose';
        p.textContent = t.purpose;
        main.appendChild(p);
      }

      const miles = document.createElement('div');
      miles.className = 'trip-miles';
      miles.textContent = fmtMiles(t.miles) + ' mi';

      const actions = document.createElement('div');
      actions.className = 'trip-actions';
      const edit = document.createElement('button');
      edit.type = 'button'; edit.textContent = 'Edit';
      edit.addEventListener('click', () => startEdit(t.id));
      const del = document.createElement('button');
      del.type = 'button'; del.textContent = 'Delete'; del.className = 'del';
      del.addEventListener('click', () => removeTrip(t.id));
      actions.append(edit, del);

      li.append(main, miles, actions);
      list.appendChild(li);
    });

    $('empty').hidden = trips.length > 0;
    $('filter-total').textContent = trips.length
      ? `${shown.length} trip${shown.length === 1 ? '' : 's'} · ${fmtMiles(sum(shown))} miles`
      : '';
  }

  function renderSuggestions() {
    const fill = (id, values) => {
      const dl = $(id);
      dl.innerHTML = '';
      [...new Set(values.filter(Boolean))].slice(0, 30).forEach((v) => {
        const o = document.createElement('option');
        o.value = v;
        dl.appendChild(o);
      });
    };
    const recent = sorted();
    fill('places', recent.flatMap((t) => [t.from, t.to]));
    fill('purposes', recent.map((t) => t.purpose));
  }

  function render() {
    renderTotals();
    renderFilter();
    renderList();
    renderSuggestions();
  }

  // ---------- form ----------
  function resetForm() {
    $('trip-form').reset();
    $('trip-id').value = '';
    $('date').value = todayISO();
    $('form-title').textContent = 'Add a trip';
    $('save-btn').textContent = 'Save trip';
    $('cancel-edit').hidden = true;
  }

  function startEdit(id) {
    const t = trips.find((x) => x.id === id);
    if (!t) return;
    $('trip-id').value = t.id;
    $('date').value = t.date;
    $('roundtrip').checked = !!t.roundtrip;
    $('miles').value = t.roundtrip ? t.miles / 2 : t.miles;
    $('from').value = t.from || '';
    $('to').value = t.to || '';
    $('purpose').value = t.purpose || '';
    $('form-title').textContent = 'Edit trip';
    $('save-btn').textContent = 'Update trip';
    $('cancel-edit').hidden = false;
    $('trip-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function removeTrip(id) {
    const t = trips.find((x) => x.id === id);
    if (!t) return;
    if (!confirm(`Delete the ${fmtMiles(t.miles)} mile trip on ${fmtDate(t.date)}?`)) return;
    trips = trips.filter((x) => x.id !== id);
    saveTrips();
    if ($('trip-id').value === id) resetForm();
    render();
    toast('Trip deleted');
  }

  $('trip-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const base = parseFloat($('miles').value);
    if (!(base > 0)) {
      toast('Please enter the miles');
      return;
    }
    const roundtrip = $('roundtrip').checked;
    const data = {
      date: $('date').value || todayISO(),
      miles: Math.round((roundtrip ? base * 2 : base) * 10) / 10,
      roundtrip,
      from: $('from').value.trim(),
      to: $('to').value.trim(),
      purpose: $('purpose').value.trim()
    };
    const id = $('trip-id').value;
    if (id) {
      const t = trips.find((x) => x.id === id);
      if (t) Object.assign(t, data);
      toast('Trip updated');
    } else {
      trips.push(Object.assign({ id: newId(), created: Date.now() }, data));
      toast(`Saved ${fmtMiles(data.miles)} miles ✓`);
    }
    saveTrips();
    resetForm();
    render();
  });

  $('cancel-edit').addEventListener('click', resetForm);
  $('filter').addEventListener('change', renderList);

  // ---------- export / import ----------
  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  $('export-csv').addEventListener('click', () => {
    const shown = filtered();
    if (!shown.length) { toast('No trips to export'); return; }
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Date', 'From', 'To', 'Purpose', 'Round trip', 'Miles']]
      .concat(shown.slice().reverse().map((t) => [t.date, t.from, t.to, t.purpose, t.roundtrip ? 'Yes' : 'No', t.miles]));
    rows.push(['', '', '', '', 'Total', Math.round(sum(shown) * 10) / 10]);
    download(`miles-${todayISO()}.csv`, rows.map((r) => r.map(esc).join(',')).join('\r\n'), 'text/csv');
  });

  $('export-json').addEventListener('click', () => {
    download(`miletracker-backup-${todayISO()}.json`, JSON.stringify({ version: 1, trips }, null, 2), 'application/json');
  });

  $('import-json').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const incoming = Array.isArray(data) ? data : data.trips;
        if (!Array.isArray(incoming)) throw new Error('bad file');
        const valid = incoming.filter((t) => t && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Number(t.miles) > 0);
        const known = new Set(trips.map((t) => t.id));
        let added = 0;
        valid.forEach((t) => {
          if (!t.id || !known.has(t.id)) {
            trips.push({
              id: t.id || newId(), created: t.created || Date.now(), date: t.date,
              miles: Number(t.miles), roundtrip: !!t.roundtrip,
              from: String(t.from || ''), to: String(t.to || ''), purpose: String(t.purpose || '')
            });
            added++;
          }
        });
        saveTrips();
        render();
        toast(`Restored ${added} trip${added === 1 ? '' : 's'}`);
      } catch (err) {
        toast('That file is not a Mile Tracker backup');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  // ---------- start ----------
  resetForm();
  render();
})();
