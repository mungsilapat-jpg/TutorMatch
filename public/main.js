/* =====================================================================
   TutorMatch – frontend (single page, talks to the Express API)
   index.html : every page is a <template id="tpl-NAME">
   main.js    : 1 API + session · 2 helpers · 3 layout · 4 payment modal · 5 pages · 6 router
   style.css  : all styles
   Pages open by hash: #login, #find-tutors, #tutor-profile?id=3, #my-bookings ...
   ===================================================================== */

/* ---------------------------------------------------------------------
   1. API + session (JWT saved in localStorage)
   --------------------------------------------------------------------- */
// Served by the backend (http://localhost:3000) -> same origin. Opened another way (Live Server, file://) -> call port 3000.
const API_BASE = location.port === '3000' ? '/api' : 'http://localhost:3000/api';

const api = {
  token: () => localStorage.getItem('token'),
  user: () => JSON.parse(localStorage.getItem('user') || 'null'),

  async request(method, path, body) {
    let res;
    try {
      res = await fetch(API_BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(api.token() && { Authorization: `Bearer ${api.token()}` }) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Cannot reach the server. Is the backend running on port 3000?');
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && api.token()) {          // token expired -> back to login
      api.clearSession();
      toast('Your session expired, please log in again');
      go('login');
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
  get: (p) => api.request('GET', p),
  post: (p, b) => api.request('POST', p, b),
  patch: (p, b) => api.request('PATCH', p, b),
  put: (p, b) => api.request('PUT', p, b),
  del: (p) => api.request('DELETE', p),

  saveSession({ token, user }) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    return user;
  },
  clearSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },
  async logout() {
    try { await api.post('/auth/logout'); } catch { /* token may already be invalid */ }
    api.clearSession();
    go('login');
  },
};

// Where each role lands after login
function homeFor(user) {
  if (!user) return 'login';
  if (user.role === 'Admin') return 'admin-overview';
  if (user.role === 'Tutor') return user.status && user.status !== 'Approved' ? 'tutor-pending' : 'tutor-dashboard';
  return 'student-home';
}

/* ---------------------------------------------------------------------
   2. Helpers
   --------------------------------------------------------------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const go = (hash) => { location.hash = hash; };
const params = () => new URLSearchParams(location.hash.split('?')[1] || '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const baht = (n) => '฿' + Number(n || 0).toLocaleString('en-US');

// Escape text from the database before putting it in innerHTML
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Dates / times from the API: "2026-11-10", "15:00:00", "2026-10-31 21:46:25"
const toDate = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtDate = (s, year = true) => toDate(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) });
const hm = (t) => (t || '').slice(0, 5);
const fmtDateTime = (s) => s ? `${toDate(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${s.slice(11, 16)}` : '–';
const hasEnded = (b) => new Date(`${b.sessionDate.slice(0, 10)}T${b.endTime}`) < new Date();
const firstName = (name = '') => name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, '').split(' ')[0];
const hoursBetween = (start, end) => { const m = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5); return (m(end) - m(start)) / 60; };

// Avatar initials + a stable colour per name
const COLORS = ['#4f46e5', '#7c3aed', '#db2777', '#0891b2', '#ea580c', '#16a34a', '#ca8a04', '#0d9488', '#9333ea', '#e11d48'];
function initials(name = '') {
  const w = name.replace(/^(Dr|Mr|Ms|Mrs|Prof)\.?\s+/i, '').trim().split(/\s+/);
  return ((w[0]?.[0] || '') + (w[1]?.[0] || '')).toUpperCase() || '?';
}
const colorFor = (name = '') => COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const avatar = (name, cls = '') => `<span class="avatar ${cls}" style="background:${colorFor(name)}">${esc(initials(name))}</span>`;

function stars(n) {
  n = Math.round(Number(n) || 0);
  return `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`;
}
const STATUS_PILL = { Pending: 'yellow', Confirmed: 'blue', Completed: 'green', Cancelled: 'red', Approved: 'green', Rejected: 'red' };
const PAY_PILL = { Paid: 'green', Refunded: 'violet', Pending: 'yellow' };
const pill = (text, color) => `<span class="pill ${color}">${esc(text)}</span>`;
const statusPill = (s) => pill(s, STATUS_PILL[s] || 'gray');
const payPill = (s, bookingStatus) => s ? pill(s, PAY_PILL[s] || 'gray') : pill(bookingStatus === 'Pending' ? 'Unpaid' : 'None', bookingStatus === 'Pending' ? 'yellow' : 'gray');

// Modals: <button data-open="id">, <div class="overlay hidden" id="id">, <button data-close>
function openModal(id) { $('#' + id).classList.remove('hidden'); }
function closeModal(el) { (typeof el === 'string' ? $('#' + el) : el.closest('.overlay')).classList.add('hidden'); }
document.addEventListener('click', (e) => {
  const opener = e.target.closest('[data-open]');
  if (opener) openModal(opener.dataset.open);
  const closer = e.target.closest('[data-close]');
  if (closer) closeModal(closer);
  if (e.target.classList.contains('overlay')) e.target.classList.add('hidden');
  const chip = e.target.closest('.chip[data-toggle]');
  if (chip) chip.classList.toggle('active');
  const out = e.target.closest('[data-logout]');
  if (out) { e.preventDefault(); api.logout(); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $$('.overlay').forEach((o) => o.classList.add('hidden'));
});

function toast(msg) {
  $$('.toast').forEach((old) => old.remove());   // one toast at a time
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// Disable a button while a request runs: await busy(btn, () => api.post(...))
async function busy(btn, fn) {
  btn.classList.add('busy');
  try { return await fn(); } finally { btn.classList.remove('busy'); }
}

function showError(el, msg) {
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
}

// Password rule = backend PASSWORD_RE: 8+ chars, upper, lower, digit, special
function checkPassword(pw) {
  return { upper: /[A-Z]/.test(pw), lower: /[a-z]/.test(pw), digit: /\d/.test(pw), length: pw.length >= 8, special: /[^A-Za-z0-9]/.test(pw) };
}
function bindPasswordRules(input, box) {
  const update = () => {
    const r = checkPassword(input.value);
    $$('[data-rule]', box).forEach((s) => s.classList.toggle('ok', r[s.dataset.rule]));
    return Object.values(r).every(Boolean);
  };
  input.addEventListener('input', update);
  update();
  return update;
}

/* ---------------------------------------------------------------------
   3. Layout: student top nav and tutor/admin sidebar
   --------------------------------------------------------------------- */
function renderNav() {
  const nav = $('.nav[data-nav]');
  if (!nav) return;
  const user = api.user();
  const a = (key, href, label) => `<a href="${href}" class="${nav.dataset.nav === key ? 'active' : ''}">${label}</a>`;
  const right = user
    ? `<a href="#${profileFor(user)}" class="user ${nav.dataset.nav === 'profile' ? 'active' : ''}" title="My profile">${avatar(user.fullName)}${esc(firstName(user.fullName))}</a>
       <button type="button" class="btn sm nav-logout" data-logout title="Log out">${LOGOUT_ICON} Log out</button>`
    : `<a class="btn sm primary login-link" href="#login">Log in</a>`;
  nav.innerHTML = `<a href="#${user ? homeFor(user) : 'find-tutors'}" class="logo">Tutor<span>Match</span></a>
    ${user?.role === 'Student' ? a('home', '#student-home', 'Home') : ''}
    ${a('find', '#find-tutors', 'Find tutors')}
    ${user?.role === 'Student' ? a('bookings', '#my-bookings', 'My bookings') : ''}
    <input class="input search" id="navSearch" placeholder="Search tutors or subjects">
    ${right}`;
  $('#navSearch').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') go('find-tutors?q=' + encodeURIComponent(e.target.value.trim()));
  });
}

// Log-out icon (door with arrow)
const LOGOUT_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';

// Profile page of each role (Admin has none, so its name is shown without a link)
function profileFor(user) {
  return user?.role === 'Tutor' ? 'tutor-subjects' : user?.role === 'Student' ? 'student-profile' : null;
}
function meBlock(user, activeItem) {
  const inner = `${avatar(user.fullName)}<div class="who">${esc(user.fullName)}<small>${esc(user.email)}</small></div>`;
  const page = profileFor(user);
  return page
    ? `<a class="me-profile ${activeItem === 'subjects' ? 'active' : ''}" href="#${page}" title="My profile">${inner}</a>`
    : `<div class="me-profile static">${inner}</div>`;
}

const MENUS = {
  tutor: {
    tag: 'Tutor workspace',
    items: [['dashboard', '▥', 'Dashboard', '#tutor-dashboard'], ['bookings', '▢', 'Bookings', '#tutor-bookings'],
      ['subjects', '▤', 'My subjects & rate', '#tutor-subjects'], ['reviews', '★', 'Reviews', '#tutor-reviews']],
  },
  admin: {
    tag: 'Admin console',
    items: [['overview', '▥', 'Overview', '#admin-overview'], ['approvals', '✓', 'Tutor approvals', '#admin-approvals'],
      ['subjects', '◇', 'Subjects', '#admin-subjects'], ['bookings', '▢', 'Bookings & payments', '#admin-bookings']],
  },
};
function renderSidebar() {
  const side = $('.sidebar[data-role]');
  if (!side) return;
  const m = MENUS[side.dataset.role];
  const user = api.user() || { fullName: '', email: '' };
  // a tutor who is not approved yet can only open "My subjects & rate"
  let disabled = (side.dataset.disabled || '').split(',');
  if (user.role === 'Tutor' && user.status && user.status !== 'Approved') disabled = ['dashboard', 'bookings', 'reviews'];
  side.innerHTML = `<a class="logo" href="#${homeFor(user)}">Tutor<span>Match</span></a><div class="tag">${m.tag}</div>` +
    m.items.map(([k, icon, label, href]) =>
      `<a class="item ${k === side.dataset.active ? 'active' : ''} ${disabled.includes(k) ? 'disabled' : ''}" href="${href}">${icon}&nbsp; ${label}</a>`).join('') +
    `<div class="me">${meBlock(user, side.dataset.active)}
       <button type="button" class="logout-btn" data-logout title="Log out">${LOGOUT_ICON} Log out</button></div>`;
}

function tutorCard(t) {
  return `
  <div class="card tutor-card">
    <div class="top">${avatar(t.fullName)}
      <div><h3>${esc(t.fullName)}</h3><div class="small"><span class="stars">★</span> <b>${Number(t.avgRating).toFixed(1)}</b> <span class="muted">(${t.totalReviews})</span></div></div>
    </div>
    <div class="mt-8">${(t.subjects || []).map((s) => pill(s, 'violet')).join(' ')}</div>
    <p class="bio">${esc(t.bio || '')}</p>
    <div class="bottom">
      <span class="price">${baht(t.hourlyRate)} <small>/hr</small></span>
      <a class="btn sm" href="#tutor-profile?id=${t.tutorID}">View profile</a>
    </div>
  </div>`;
}

/* ---------------------------------------------------------------------
   4. Payment modal (shared)
      PayFlow.start(draft)  -> step 2: summary, "Confirm booking" calls POST /bookings (CreateBooking)
      PayFlow.pay(booking)  -> step 3: choose method, POST /bookings/:id/pay (PayBooking)
   --------------------------------------------------------------------- */
const PayFlow = {
  draft: null, booking: null, method: 'QR', onChange: null,

  step(n) {
    $$('#payModal [data-step]').forEach((s) => s.classList.toggle('hidden', Number(s.dataset.step) !== n));
    $$('#payProgress [data-s]').forEach((p) => { const s = Number(p.dataset.s); p.className = s <= n ? 'done' + (s === n ? ' current' : '') : ''; });
  },

  // draft = { tutorID, tutorName, hourlyRate, subjectID, subjectName, sessionDate, startTime, endTime }
  start(draft, onChange) {
    this.draft = draft; this.onChange = onChange;
    const hours = hoursBetween(draft.startTime, draft.endTime);
    $('#sumAvatar').outerHTML = `<span id="sumAvatar">${avatar(draft.tutorName)}</span>`;
    $('#sumTitle').textContent = `${draft.subjectName} with ${draft.tutorName}`;
    $('#sumWhen').textContent = `${fmtDate(draft.sessionDate)}, ${draft.startTime} – ${draft.endTime}`;
    $('#sumTotal').textContent = baht(hours * draft.hourlyRate);
    $('#sumRate').textContent = baht(draft.hourlyRate) + ' /hr';
    $('#sumHours').textContent = `${hours} hour${hours === 1 ? '' : 's'}`;
    showError($('#sumError'), '');
    this.step(2);
    openModal('payModal');
  },

  async confirm() {
    const d = this.draft;
    try {
      const booking = await busy($('#sumConfirm'), () => api.post('/bookings', {
        tutorID: d.tutorID, subjectID: d.subjectID, sessionDate: d.sessionDate, startTime: d.startTime, endTime: d.endTime,
      }));
      this.onChange?.();
      this.pay(booking, this.onChange);
    } catch (err) {
      showError($('#sumError'), err.message);   // e.g. "Tutor already has a booking at this time"
      this.onChange?.(err);
    }
  },

  pay(booking, onChange) {
    this.booking = booking; this.onChange = onChange; this.method = 'QR';
    $('#payTitle').textContent = `${booking.subjectName} with ${booking.tutorName}`;
    $('#payWhen').textContent = `${fmtDate(booking.sessionDate)}, ${hm(booking.startTime)} – ${hm(booking.endTime)} · Booking #${booking.bookingID}`;
    $('#payTotal').textContent = baht(booking.totalPrice);
    $$('#payMethods button').forEach((b) => b.classList.toggle('active', b.dataset.m === 'QR'));
    showError($('#payError'), '');
    this.renderMethod();
    this.step(3);
    openModal('payModal');
  },

  renderMethod() {
    const amt = baht(this.booking.totalPrice);
    const body = {
      QR: `<div style="display:flex;gap:16px;align-items:center"><div class="qr"></div><div class="small"><b>Scan with any Thai banking app</b><p class="muted mt-8">PromptPay to TutorMatch Co., Ltd.<br>Amount: ${amt}<br>Your booking is confirmed once payment is recorded.</p></div></div>`,
      Transfer: `<div class="small"><b>Transfer to</b><div class="note mt-8"><div class="kv"><span>Bank</span><b>Kasikorn Bank</b></div><div class="kv"><span>Account</span><b>123-4-56789-0</b></div><div class="kv"><span>Name</span><b>TutorMatch Co., Ltd.</b></div><div class="kv"><span>Amount</span><b>${amt}</b></div></div></div>`,
      Card: `<p class="small muted">Demo only: no card details are sent or stored. The payment is recorded in the Payment table.</p><label>Card number</label><input class="input" placeholder="4242 4242 4242 4242" maxlength="19">`,
      Cash: `<div class="small"><b>Pay cash at the TutorMatch counter</b><p class="muted mt-8">Bring your booking number. Staff record the payment of ${amt} and your booking becomes Confirmed.</p></div>`,
    };
    $('#payMethodBody').innerHTML = body[this.method];
    $('#payBtn').textContent = this.method === 'Card' ? `Pay ${amt}` : this.method === 'Cash' ? 'Record cash payment' : `I've paid ${amt}`;
  },

  async submit() {
    const b = this.booking;
    try {
      const paid = await busy($('#payBtn'), () => api.post(`/bookings/${b.bookingID}/pay`, { method: this.method, amount: b.totalPrice }));
      const names = { QR: 'QR PromptPay', Transfer: 'Bank transfer', Card: 'Card', Cash: 'Cash' };
      $('#doneId').textContent = '#' + paid.bookingID;
      $('#doneWhen').textContent = `${paid.subjectName} · ${fmtDate(paid.sessionDate)}, ${hm(paid.startTime)} – ${hm(paid.endTime)}`;
      $('#donePaid').textContent = `${baht(paid.totalPrice)} · ${names[paid.paymentMethod] || paid.paymentMethod}`;
      $('#doneDate').textContent = fmtDateTime(paid.paymentDate);
      this.step(4);
      this.onChange?.();
    } catch (err) {
      showError($('#payError'), err.message);
    }
  },
};
$('#sumConfirm').addEventListener('click', () => PayFlow.confirm());
$('#payBtn').addEventListener('click', () => PayFlow.submit());
$('#payMethods').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  PayFlow.method = b.dataset.m;
  $$('#payMethods button').forEach((x) => x.classList.toggle('active', x === b));
  PayFlow.renderMethod();
});
$('#payModal').addEventListener('click', (e) => { if (e.target.closest('a[href="#my-bookings"]')) closeModal('payModal'); });

/* ---------------------------------------------------------------------
   5. Pages – each runs after its template is on screen
   --------------------------------------------------------------------- */
const PAGES = {};

// ===== login =====
PAGES.login = function () {
  const user = api.user();
  if (user) return go(homeFor(user));

  $('#demoAccounts').addEventListener('click', (e) => {
    const tr = e.target.closest('tr'); if (!tr) return;
    $('#email').value = tr.dataset.email; $('#password').value = 'Test@1234';
  });

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#email').value.trim(), password = $('#password').value;
    if (!isEmail(email) || !password) return showError($('#loginError'), 'Please enter your email and password.');
    try {
      const res = await busy($('#loginBtn'), () => api.post('/auth/login', { email, password }));
      const user = api.saveSession(res);
      go(homeFor(user));
    } catch (err) {
      showError($('#loginError'), err.message);
    }
  });
};

// ===== signup =====
PAGES.signup = function () {
  let role = 'Student';
  const pwValid = bindPasswordRules($('#password'), $('#rules'));
  const subjectsReady = api.get('/subjects');

  $$('.segmented button').forEach((b) => b.addEventListener('click', () => {
    role = b.dataset.role;
    $$('.segmented button').forEach((x) => x.classList.toggle('active', x === b));
    $$('.student-only').forEach((el) => el.classList.toggle('hidden', role !== 'Student'));
    $$('.tutor-only').forEach((el) => el.classList.toggle('hidden', role !== 'Tutor'));
    $('#side').className = 'signup-side ' + role.toLowerCase();
    $('#sideStudent').classList.toggle('hidden', role !== 'Student');
    $('#sideTutor').classList.toggle('hidden', role !== 'Tutor');
    $('#step1Btn').textContent = role === 'Tutor' ? 'Next: choose subjects' : 'Create account';
  }));
  $('#bio').addEventListener('input', () => $('#bioCount').textContent = $('#bio').value.length);

  const form = () => ({
    role,
    fullName: $('#fullName').value.trim(),
    email: $('#email').value.trim().toLowerCase(),
    password: $('#password').value,
    ...(role === 'Student'
      ? { phone: $('#phone').value.trim() || undefined }
      : { bio: $('#bio').value.trim() || undefined, hourlyRate: Number($('#rate').value) }),
  });

  async function register(data, btn, errEl) {
    try {
      const res = await busy(btn, () => api.post('/auth/register', data));
      const user = api.saveSession(res);   // a new tutor comes back with status "Pending"
      toast('Account created!');
      go(homeFor(user));
    } catch (err) {
      showError(errEl, err.message);   // e.g. "Email is already registered"
    }
  }

  $('#step1').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = form();
    const emailMsg = isEmail(d.email) ? '' : 'Please enter a valid email address.';
    showError($('#emailError'), emailMsg);
    $('#email').classList.toggle('error', !!emailMsg);
    let msg = '';
    if (!d.fullName) msg = 'Please enter your full name.';
    else if (emailMsg) msg = emailMsg;
    else if (!pwValid()) msg = 'Your password does not meet all the rules.';
    else if (role === 'Tutor' && !(d.hourlyRate > 0)) msg = 'Hourly rate must be greater than 0.';
    showError($('#formError'), msg);
    if (msg) return;

    if (role === 'Student') return register(d, $('#step1Btn'), $('#formError'));

    // Tutor -> step 2 (subjects)
    $('#step1').classList.add('hidden'); $('#step2').classList.remove('hidden');
    $('#st1').className = 'step done'; $('#st1').innerHTML = '✓ &nbsp;Create your account'; $('#st2').className = 'step current';
    try {
      const subjects = await subjectsReady;
      if (!$('#subjectChips .chip')) {
        $('#subjectChips').innerHTML = subjects.map((s) => `<span class="chip" data-toggle data-id="${s.subjectID}">${esc(s.subjectName)}</span>`).join('');
      }
    } catch (err) { showError($('#step2Error'), err.message); }
  });

  const selectedIds = () => $$('#subjectChips .chip.active').map((c) => Number(c.dataset.id));
  $('#subjectChips').addEventListener('click', () => setTimeout(() => {
    const names = $$('#subjectChips .chip.active').map((c) => c.textContent);
    $('#selected').textContent = names.length ? names.join(', ') : 'none';
    $('#submitApproval').disabled = !names.length;
  }));
  $('#subjectSearch').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    $$('#subjectChips .chip').forEach((c) => c.classList.toggle('hidden', !c.textContent.toLowerCase().includes(q)));
  });
  $('#back').addEventListener('click', () => {
    $('#step2').classList.add('hidden'); $('#step1').classList.remove('hidden');
    $('#st1').className = 'step current'; $('#st1').innerHTML = '① &nbsp;Create your account'; $('#st2').className = 'step';
  });
  $('#step2').addEventListener('submit', (e) => {
    e.preventDefault();
    register({ ...form(), subjectIDs: selectedIds() }, $('#submitApproval'), $('#step2Error'));
  });
};

// ===== student-home =====
PAGES['student-home'] = async function () {
  const h = new Date().getHours();
  $('#homeSearch').addEventListener('submit', (e) => {
    e.preventDefault();
    go('find-tutors?q=' + encodeURIComponent(e.target.q.value.trim()));
  });

  api.get('/subjects').then((subjects) => {
    $('#subjectChips').innerHTML = subjects.map((s) => `<a class="chip soft" href="#find-tutors?subjectID=${s.subjectID}">${esc(s.subjectName)}</a>`).join('');
  }).catch(() => {});

  const load = async () => {
    try {
      const { student, nextSessions, topTutors } = await api.get('/students/me/home');
      $('#greeting').textContent = `${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, ${firstName(student.fullName)}`;

      const [next, then] = nextSessions;
      if (!next) {
        $('#nextSession').innerHTML = `<h3>Your next session</h3><p class="empty">No upcoming sessions yet.</p><a class="btn primary block" href="#find-tutors">Find a tutor</a>`;
      } else {
        const action = next.status === 'Pending'
          ? `<button class="btn primary block mt-16" id="payNext">Pay ${baht(next.totalPrice)} to confirm</button>`
          : next.meetingLink
            ? `<a class="btn primary block mt-16" href="${esc(next.meetingLink)}" target="_blank" rel="noopener">Join meeting</a>`
            : `<button class="btn block mt-16" disabled>Meeting link coming soon</button>`;
        $('#nextSession').innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center"><h3>Your next session</h3>${statusPill(next.status)}</div>
          <div style="display:flex;gap:12px;align-items:center;margin-top:14px">${avatar(next.tutorName)}
            <div><b>${esc(next.subjectName)} with ${esc(next.tutorName)}</b><div class="small muted">Booking #${next.bookingID}</div></div></div>
          <div class="grid-2 mt-16">
            <div class="note" style="background:var(--primary-light)"><span class="small">Date</span><br><b>${fmtDate(next.sessionDate, false)}</b></div>
            <div class="note" style="background:var(--primary-light)"><span class="small">Time</span><br><b>${hm(next.startTime)} – ${hm(next.endTime)}</b></div>
          </div>
          ${action}
          ${then ? `<div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line);margin-top:16px;padding-top:12px" class="small muted">
            Then: ${esc(then.subjectName)} with ${esc(firstName(then.tutorName))}, ${fmtDate(then.sessionDate, false)} ${statusPill(then.status)}</div>` : ''}`;
        $('#payNext')?.addEventListener('click', () => PayFlow.pay(next, load));
      }
      $('#topTutors').innerHTML = topTutors.length ? topTutors.map(tutorCard).join('') : '<p class="empty">No tutors yet.</p>';
    } catch (err) {
      $('#nextSession').innerHTML = `<div class="note danger">${esc(err.message)}</div>`;
      $('#topTutors').innerHTML = '';
    }
  };
  load();
};

// ===== find-tutors =====
PAGES['find-tutors'] = async function () {
  const qs = params();
  const state = {
    subjectIDs: (qs.get('subjectID') || '').split(',').filter(Boolean).map(Number),
    q: qs.get('q') || '', minRate: '', maxRate: '', minRating: '', sort: 'rating', page: 1,
  };
  const LIMIT = 6;
  let subjects = [];
  $('#q').value = state.q;

  try {
    subjects = await api.get('/subjects');
    $('#subjectFilters').innerHTML = subjects.map((s) =>
      `<label class="check"><input type="checkbox" value="${s.subjectID}" ${state.subjectIDs.includes(s.subjectID) ? 'checked' : ''}> ${esc(s.subjectName)} <span class="muted small">(${s.tutorCount})</span></label>`).join('');
  } catch (err) { $('#subjectFilters').innerHTML = `<p class="field-error">${esc(err.message)}</p>`; }

  let reqNo = 0;
  async function search() {
    const p = new URLSearchParams({ sort: state.sort, page: state.page, limit: LIMIT });
    if (state.subjectIDs.length) p.set('subjectID', state.subjectIDs.join(','));
    if (state.q) p.set('q', state.q);
    if (state.minRate !== '') p.set('minRate', state.minRate);
    if (state.maxRate !== '') p.set('maxRate', state.maxRate);
    if (state.minRating) p.set('minRating', state.minRating);
    const my = ++reqNo;
    $('#results').innerHTML = '<div class="loading" style="grid-column:1/-1">Searching…</div>';
    try {
      const r = await api.get('/tutors?' + p);
      if (my !== reqNo) return;   // a newer search already started
      const names = subjects.filter((s) => state.subjectIDs.includes(s.subjectID)).map((s) => s.subjectName);
      $('#title').textContent = names.length === 1 ? `${names[0]} tutors` : state.q ? `Results for “${state.q}”` : 'All tutors';
      $('#count').textContent = `${r.total} approved tutor${r.total === 1 ? '' : 's'} match your filters`;
      $('#results').innerHTML = r.tutors.length ? r.tutors.map(tutorCard).join('')
        : '<div class="note" style="grid-column:1/-1">No tutors match these filters. Try a wider price range or a lower rating.</div>';
      $('#pager').innerHTML = r.totalPages > 1 ? Array.from({ length: r.totalPages }, (_, i) =>
        `<button class="${i + 1 === r.page ? 'active' : ''}" data-p="${i + 1}">${i + 1}</button>`).join('') : '';
    } catch (err) {
      if (my === reqNo) $('#results').innerHTML = `<div class="note danger" style="grid-column:1/-1">${esc(err.message)}</div>`;
    }
  }
  let timer;
  const searchSoon = () => { clearTimeout(timer); timer = setTimeout(() => { state.page = 1; search(); }, 300); };

  $('#subjectFilters').addEventListener('change', () => {
    state.subjectIDs = $$('#subjectFilters input:checked').map((i) => Number(i.value)); state.page = 1; search();
  });
  $('#q').addEventListener('input', (e) => { state.q = e.target.value.trim(); searchSoon(); });
  $('#minRate').addEventListener('input', (e) => { state.minRate = e.target.value; searchSoon(); });
  $('#maxRate').addEventListener('input', (e) => { state.maxRate = e.target.value; searchSoon(); });
  $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; search(); });
  $('#ratingFilter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#ratingFilter button').forEach((x) => x.classList.toggle('active', x === b));
    state.minRating = b.dataset.v; state.page = 1; search();
  });
  $('#pager').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.page = Number(b.dataset.p); search(); window.scrollTo(0, 0);
  });
  $('#clear').addEventListener('click', () => {
    Object.assign(state, { subjectIDs: [], q: '', minRate: '', maxRate: '', minRating: '', page: 1 });
    $$('#subjectFilters input').forEach((i) => i.checked = false);
    $('#q').value = $('#minRate').value = $('#maxRate').value = '';
    $$('#ratingFilter button').forEach((x, i) => x.classList.toggle('active', i === 0));
    search();
  });
  search();
};

// ===== tutor-profile =====
PAGES['tutor-profile'] = async function () {
  const id = Number(params().get('id'));
  let tutor;
  try {
    tutor = await api.get(`/tutors/${id}`);
  } catch (err) {
    $('#profileGrid').classList.add('hidden');
    showError($('#profileError'), err.message === 'Request failed (404)' ? 'Tutor not found.' : err.message);
    return;
  }
  // profile
  $('#avatar').outerHTML = avatar(tutor.fullName, 'lg');
  $('#name').textContent = $('#crumbName').textContent = tutor.fullName;
  $('#subjectPills').innerHTML = tutor.subjects.map((s) => pill(s.subjectName, 'violet')).join(' ');
  $('#rating').textContent = Number(tutor.avgRating).toFixed(1);
  $('#reviewCount').textContent = tutor.totalReviews;
  $('#hours').textContent = tutor.totalHours;
  $('#activeStudents').textContent = tutor.activeStudents;
  $('#bio').textContent = tutor.bio || 'This tutor has not written a bio yet.';
  $('#rate').innerHTML = `${baht(tutor.hourlyRate)} <small>/hr</small>`;
  $('#reviews').innerHTML = tutor.reviews.length ? tutor.reviews.map((r) => `
    <div class="review-item">${avatar(r.studentName)}
      <div><div class="small"><b>${esc(r.studentName)}</b> ${stars(r.rating)} <span class="muted">${fmtDateTime(r.dateCreated).split(',')[0]} · ${esc(r.subjectName)}</span></div>
      <div class="small muted" style="margin-top:3px">${esc(r.comment || 'No comment.')}</div></div></div>`).join('')
    : '<p class="empty">No reviews yet.</p>';

  // booking panel
  let subject = tutor.subjects[0], dateIdx = 0, selected = [], booked = [];
  const HOURS = Array.from({ length: 14 }, (_, i) => 8 + i);   // start times 08:00 … 21:00
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const hh = (h) => String(h).padStart(2, '0') + ':00';
  const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

  $('#bookSubjects').innerHTML = tutor.subjects.map((s, i) => `<span class="chip ${i === 0 ? 'active' : ''}" data-i="${i}">${esc(s.subjectName)}</span>`).join('');
  $('#bookSubjects').addEventListener('click', (e) => {
    const c = e.target.closest('.chip'); if (!c) return;
    subject = tutor.subjects[Number(c.dataset.i)];
    $$('#bookSubjects .chip').forEach((x) => x.classList.toggle('active', x === c));
  });

  function renderDates() {
    $('#dates').innerHTML = days.map((d, i) => `<button class="${i === dateIdx ? 'active' : ''}" data-i="${i}">
      <small>${i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' })}</small><b>${d.getDate()}</b></button>`).join('');
  }
  function slotState(h) {
    const start = h * 60, end = start + 60;
    if (booked.some((b) => start < toMin(b.endTime) && toMin(b.startTime) < end)) return 'taken';
    const now = new Date();
    if (dateIdx === 0 && h * 60 <= now.getHours() * 60 + now.getMinutes()) return 'past';
    return selected.includes(h) ? 'selected' : '';
  }
  function renderSlots() {
    $('#slots').innerHTML = HOURS.map((h) => {
      const s = slotState(h);
      return `<button class="${s === 'past' ? '' : s}" data-h="${h}" ${s === 'taken' || s === 'past' ? 'disabled' : ''}>${hh(h)}</button>`;
    }).join('');
    const n = selected.length;
    $('#calc').textContent = n ? `${baht(tutor.hourlyRate)} × ${n} hour${n > 1 ? 's' : ''} (${hh(selected[0])}–${hh(selected[n - 1] + 1)})` : 'Pick a time';
    $('#subtotal').textContent = $('#total').textContent = baht(n * tutor.hourlyRate);
  }
  async function loadSlots() {
    $('#slots').innerHTML = '<div class="loading" style="grid-column:1/-1">Checking free times…</div>';
    try {
      booked = (await api.get(`/tutors/${id}/booked-slots?date=${ymd(days[dateIdx])}`)).booked;
    } catch { booked = []; }
    selected = selected.filter((h) => slotState(h) === 'selected');
    renderSlots();
  }
  $('#dates').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    dateIdx = Number(b.dataset.i); selected = []; showError($('#bookError'), ''); renderDates(); loadSlots();
  });
  $('#slots').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const h = Number(b.dataset.h);
    showError($('#bookError'), '');
    if (selected.includes(h)) selected = selected.filter((x) => x < h);                     // shrink
    else if (selected.length && h === selected[selected.length - 1] + 1) selected.push(h);   // extend
    else selected = [h];                                                                    // new start
    renderSlots();
  });

  $('#continue').addEventListener('click', () => {
    const user = api.user();
    if (!user) { toast('Please log in as a student to book'); return go('login'); }
    if (user.role !== 'Student') return showError($('#bookError'), 'Only student accounts can book sessions.');
    if (!subject || !selected.length) return showError($('#bookError'), 'Please choose a subject and at least one time slot.');
    PayFlow.start({
      tutorID: tutor.tutorID, tutorName: tutor.fullName, hourlyRate: tutor.hourlyRate,
      subjectID: subject.subjectID, subjectName: subject.subjectName,
      sessionDate: ymd(days[dateIdx]), startTime: hh(selected[0]), endTime: hh(selected[selected.length - 1] + 1),
    }, (err) => {
      // after CreateBooking (ok or failed) refresh the free times
      if (err) { closeModal('payModal'); showError($('#bookError'), err.message); }
      selected = []; loadSlots();
    });
  });

  renderDates();
  loadSlots();
};

// ===== my-bookings =====
PAGES['my-bookings'] = async function () {
  let data = { upcoming: [], completed: [], cancelled: [] }, tab = 'upcoming', current = null, rating = 0;
  const NOTES = {
    upcoming: 'The meeting link appears once your tutor adds it. You can cancel a booking before it starts. Paid bookings are refunded automatically.',
    completed: 'You can rate each completed session once. Your review helps other students choose.',
    cancelled: 'A paid booking that is cancelled is marked as Refunded automatically.',
  };
  const find = (id) => data.all.find((b) => b.bookingID === id);

  function actions(b) {
    const out = [];
    if (b.canCancel) out.push(`<button class="btn sm outline-danger" data-cancel="${b.bookingID}">Cancel</button>`);
    if (b.canPay) out.push(`<button class="btn sm primary" data-pay="${b.bookingID}">Pay now</button>`);
    if (b.status === 'Confirmed' && b.meetingLink && !hasEnded(b)) out.push(`<a class="btn sm primary" href="${esc(b.meetingLink)}" target="_blank" rel="noopener">Join meeting</a>`);
    if (b.status === 'Confirmed' && !b.meetingLink && b.isUpcoming) out.push('<span class="small muted">Link coming soon</span>');
    if (b.status === 'Confirmed' && hasEnded(b)) out.push('<span class="small muted">Waiting for tutor to mark completed</span>');
    if (b.canReview) out.push(`<button class="btn sm primary" data-review="${b.bookingID}">Write review</button>`);
    if (b.reviewRating) out.push(`<span class="small muted">Your rating ${stars(b.reviewRating)}</span>`);
    if (b.status === 'Cancelled') out.push(`<a class="btn sm" href="#tutor-profile?id=${b.tutorID}">Book again</a>`);
    return out.join('');
  }
  function render() {
    $$('#tabs button').forEach((t) => {
      const k = t.dataset.t;
      t.textContent = `${k[0].toUpperCase() + k.slice(1)} (${data[k].length})`;
      t.classList.toggle('active', k === tab);
    });
    const rows = data[tab];
    $('#list').innerHTML = rows.length ? rows.map((b) => `
      <div class="card booking-row">${avatar(b.tutorName)}
        <div class="title"><h3>${esc(b.subjectName)} with ${esc(b.tutorName)}</h3><div class="small muted">Booking #${b.bookingID}</div></div>
        <div class="when"><b style="font-weight:500">${fmtDate(b.sessionDate)}</b><div class="small muted">${hm(b.startTime)} – ${hm(b.endTime)}</div></div>
        <div class="amount">${baht(b.totalPrice)}</div>
        <div class="status">${statusPill(b.status)}${payPill(b.paymentStatus, b.status)}</div>
        <div class="acts">${actions(b)}</div>
      </div>`).join('')
      : `<div class="card empty" style="margin-bottom:12px">No ${tab} bookings. ${tab === 'upcoming' ? '<a href="#find-tutors" style="color:var(--primary)">Find a tutor →</a>' : ''}</div>`;
    $('#tabNote').textContent = NOTES[tab];
  }
  async function load() {
    try {
      data = await api.get('/bookings/me');
      render();
    } catch (err) {
      $('#list').innerHTML = `<div class="note danger">${esc(err.message)}</div>`;
    }
  }

  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); } });

  $('#list').addEventListener('click', (e) => {
    const c = e.target.closest('[data-cancel]'), p = e.target.closest('[data-pay]'), r = e.target.closest('[data-review]');
    if (p) PayFlow.pay(find(Number(p.dataset.pay)), load);
    if (c) {
      current = find(Number(c.dataset.cancel));
      $('#cancelWhat').textContent = `${current.subjectName} with ${current.tutorName} · ${fmtDate(current.sessionDate)}, ${hm(current.startTime)} – ${hm(current.endTime)}`;
      $('#refundNote').innerHTML = current.paymentStatus === 'Paid'
        ? `<b>Refund:</b> you paid ${baht(current.totalPrice)} by ${esc(current.paymentMethod)}. The payment will be marked as <b>Refunded</b> once you cancel.`
        : '<b>No payment yet.</b> Nothing will be charged.';
      openModal('cancelModal');
    }
    if (r) {
      current = find(Number(r.dataset.review));
      $('#reviewWhat').textContent = `${current.subjectName} with ${current.tutorName}, ${fmtDate(current.sessionDate)}`;
      rating = 0; $('#comment').value = ''; $('#cCount').textContent = 0; showError($('#reviewError'), ''); renderStars();
      openModal('reviewModal');
    }
  });

  $('#confirmCancel').addEventListener('click', async () => {
    try {
      const b = await busy($('#confirmCancel'), () => api.patch(`/bookings/${current.bookingID}/cancel`));
      closeModal('cancelModal');
      toast(b.paymentStatus === 'Refunded' ? 'Booking cancelled · payment refunded' : 'Booking cancelled');
      tab = 'cancelled'; load();
    } catch (err) { closeModal('cancelModal'); toast(err.message); }
  });

  const LABELS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent'];
  function renderStars() {
    $('#starInput').innerHTML = [1, 2, 3, 4, 5].map((n) => `<button class="${n <= rating ? 'on' : ''}" data-n="${n}">★</button>`).join('');
    $('#starLabel').textContent = rating ? `${rating} out of 5, ${LABELS[rating]}` : 'Tap a star to rate';
    $('#postReview').disabled = !rating;
  }
  $('#starInput').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { rating = Number(b.dataset.n); renderStars(); } });
  $('#comment').addEventListener('input', () => $('#cCount').textContent = $('#comment').value.length);
  $('#postReview').addEventListener('click', async () => {
    try {
      await busy($('#postReview'), () => api.post(`/bookings/${current.bookingID}/review`, { rating, comment: $('#comment').value.trim() || undefined }));
      closeModal('reviewModal'); toast('Thanks! Your review was posted.'); load();
    } catch (err) { showError($('#reviewError'), err.message); }
  });

  load();
};

// ===== student-profile =====
PAGES['student-profile'] = async function () {
  try {
    const me = await api.get('/auth/me');
    $('#pAvatar').outerHTML = avatar(me.fullName, 'lg');
    $('#pName').textContent = me.fullName;
    $('#pEmail').textContent = me.email;
    $('#fullName').value = me.fullName;
    $('#email').value = me.email;
    $('#phone').value = me.phone || '';
  } catch (err) { return showError($('#profileError'), err.message); }

  $('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = $('#fullName').value.trim(), phone = $('#phone').value.trim();
    if (!fullName) return showError($('#profileError'), 'Full name is required.');
    if (phone && !/^[0-9+\-\s]{6,15}$/.test(phone)) return showError($('#profileError'), 'Phone can only contain numbers, +, - and spaces.');
    showError($('#profileError'), '');
    try {
      const s = await busy($('#saveProfile'), () => api.patch('/students/me', { fullName, phone }));   // UPDATE Student
      api.saveSession({ token: api.token(), user: { ...api.user(), fullName: s.fullName } });
      $('#pName').textContent = s.fullName;
      renderNav(); toast('Profile saved');
    } catch (err) { showError($('#profileError'), err.message); }
  });
};

// ===== tutor-pending =====
PAGES['tutor-pending'] = async function () {
  async function load() {
    try {
      const d = await api.get('/tutors/me/dashboard');
      api.saveSession({ token: api.token(), user: { ...api.user(), status: d.tutor.status } });
      if (d.approved) { toast('Your account is approved!'); return go('tutor-dashboard'); }
      renderSidebar();
      const rejected = d.tutor.status === 'Rejected';
      $('#statusPill').className = `pill ${rejected ? 'red' : 'yellow'} mt-16`;
      $('#statusPill').textContent = rejected ? 'Rejected' : 'Pending approval';
      $('#pendingIcon').textContent = rejected ? '✕' : '⏳';
      $('#pendingIcon').style.background = rejected ? '#fee2e2' : '#fef3c7';
      $('#heading').textContent = rejected ? 'Your profile was not approved' : 'Your profile is under review';
      $('#message').textContent = rejected
        ? 'Our team could not approve your profile this time. Please update your bio, subjects or rate and contact the admin.'
        : `Thanks for signing up, ${firstName(d.tutor.fullName)}! ${d.message} You'll show up in search and can accept bookings once you're approved.`;
      $('#pName').textContent = d.tutor.fullName;
      $('#pSubjects').textContent = d.subjects.map((s) => s.subjectName).join(', ') || 'None yet';
      $('#pRate').textContent = baht(d.tutor.hourlyRate) + ' /hr';
    } catch (err) { $('#message').textContent = err.message; }
  }
  $('#refresh').addEventListener('click', () => busy($('#refresh'), load));
  load();
};

// ===== tutor-dashboard =====
PAGES['tutor-dashboard'] = async function () {
  let d;
  try {
    d = await api.get('/tutors/me/dashboard');
  } catch (err) { $('#stats').innerHTML = `<div class="note danger">${esc(err.message)}</div>`; return; }
  if (!d.approved) {
    api.saveSession({ token: api.token(), user: { ...api.user(), status: d.tutor.status } });
    return go('tutor-pending');
  }
  const s = d.stats;
  $('#hi').textContent = `Hi, ${firstName(d.tutor.fullName)}`;
  $('#todayCount').textContent = d.today.length ? `You have ${d.today.length} session${d.today.length > 1 ? 's' : ''} today.` : 'No sessions today.';
  $('#stats').innerHTML = `
    <div class="card stat"><div class="label">Teaching hours</div><div class="value">${s.totalHours} h</div><div class="delta">${s.completedSessions} completed sessions</div></div>
    <div class="card stat"><div class="label">Active students</div><div class="value">${s.activeStudents}</div><div class="delta">${s.upcomingSessions} upcoming sessions</div></div>
    <div class="card stat"><div class="label">Average rating</div><div class="value">${Number(s.avgRating).toFixed(1)} <span class="stars" style="font-size:20px">★</span></div><div class="delta" style="color:var(--amber)">from ${s.totalReviews} reviews</div></div>
    <div class="card stat"><div class="label">Earnings this month</div><div class="value">${baht(s.monthlyEarnings)}</div><div class="delta" style="color:${s.pendingBookings ? 'var(--amber)' : 'var(--green)'}">${s.pendingBookings} booking${s.pendingBookings === 1 ? '' : 's'} awaiting payment</div></div>`;

  const max = Math.max(1, ...d.sessionsPerWeek.map((w) => w.sessions));
  $('#bars').innerHTML = d.sessionsPerWeek.map((w, i) =>
    `<div class="${i === d.sessionsPerWeek.length - 1 ? 'now' : ''}" style="height:${Math.max(2, (w.sessions / max) * 100)}%" title="Week of ${w.weekStart}"><span>${w.sessions}</span></div>`).join('');
  $('#barLabels').innerHTML = d.sessionsPerWeek.map((w) => `<span>${w.week}</span>`).join('');

  $('#today').innerHTML = d.today.length ? d.today.map((b) => {
    const btn = b.meetingLink && b.status === 'Confirmed'
      ? `<a class="btn sm primary" href="${esc(b.meetingLink)}" target="_blank" rel="noopener">Join</a>`
      : b.canEditLink ? `<a class="btn sm" href="#tutor-bookings?link=${b.bookingID}">Add link</a>`
      : b.canComplete ? `<a class="btn sm success" href="#tutor-bookings">Complete</a>` : statusPill(b.status);
    return `<div class="today-item"><span class="time">${hm(b.startTime)}</span>
      <div style="flex:1"><b class="small">${esc(b.studentName)}</b><div class="small muted">${esc(b.subjectName)}, ${b.hours} h</div></div>${btn}</div>`;
  }).join('') : '<p class="empty" style="padding:16px 0">Nothing scheduled today.</p>';

  $('#recent').innerHTML = d.bookings.length ? d.bookings.slice(0, 6).map((b) => `
    <tr><td><b>${esc(b.studentName)}</b></td><td>${esc(b.subjectName)}</td><td>${fmtDate(b.sessionDate, false)}</td><td>${hm(b.startTime)}–${hm(b.endTime)}</td>
    <td>${baht(b.totalPrice)}</td><td>${statusPill(b.status)}</td><td>${payPill(b.paymentStatus, b.status)}</td></tr>`).join('')
    : '<tr><td colspan="7" class="empty">No pending or upcoming bookings.</td></tr>';
};

// ===== tutor-bookings =====
PAGES['tutor-bookings'] = async function () {
  let status = 'All', rows = [], current = null;
  const find = (id) => rows.find((b) => b.bookingID === id);

  function actions(b) {
    const out = [];
    if (b.canComplete) out.push(`<button class="btn sm success" data-act="complete" data-id="${b.bookingID}">Mark completed</button>`);
    if (b.canCancel) out.push(`<button class="btn sm outline-danger" data-act="cancel" data-id="${b.bookingID}">Cancel</button>`);
    if (b.canEditLink) out.push(`<button class="btn sm" data-act="link" data-id="${b.bookingID}">${b.meetingLink ? 'Edit link' : 'Add link'}</button>`);
    return out.join(' ') || '<span class="small muted">—</span>';
  }
  async function load() {
    try {
      rows = (await api.get(`/tutors/me/dashboard?status=${status}`)).bookings || [];
      $('#rows').innerHTML = rows.length ? rows.map((b) => `
        <tr><td class="muted">${b.bookingID}</td><td><b>${esc(b.studentName)}</b>${b.studentPhone ? `<div class="small muted">${esc(b.studentPhone)}</div>` : ''}</td>
        <td>${esc(b.subjectName)}</td><td>${fmtDate(b.sessionDate, false)}</td><td>${hm(b.startTime)}–${hm(b.endTime)}</td><td>${baht(b.totalPrice)}</td>
        <td>${statusPill(b.status)}</td><td>${payPill(b.paymentStatus, b.status)}</td><td class="right">${actions(b)}</td></tr>`).join('')
        : '<tr><td colspan="9" class="empty">No bookings.</td></tr>';
    } catch (err) {
      $('#rows').innerHTML = `<tr><td colspan="9"><div class="note danger">${esc(err.message)}</div></td></tr>`;
    }
  }
  function openLink(b) {
    current = b;
    $('#linkTitle').textContent = b.meetingLink ? 'Edit meeting link' : 'Add meeting link';
    $('#linkWhat').textContent = `${b.subjectName} with ${b.studentName} · ${fmtDate(b.sessionDate)}, ${hm(b.startTime)} – ${hm(b.endTime)}`;
    $('#linkInput').value = b.meetingLink || ''; $('#linkInput').classList.remove('error');
    $('#linkHint').className = 'hint'; $('#linkHint').textContent = 'Zoom, Google Meet or Microsoft Teams link. Must start with https://';
    openModal('linkModal'); $('#linkInput').focus();
  }

  $('#filter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    status = b.dataset.v; $$('#filter button').forEach((x) => x.classList.toggle('active', x === b)); load();
  });
  $('#rows').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const b = find(Number(btn.dataset.id));
    if (btn.dataset.act === 'link') openLink(b);
    if (btn.dataset.act === 'complete') {
      try {
        await busy(btn, () => api.patch(`/bookings/${b.bookingID}/complete`));
        toast('Session marked as completed · teaching hours updated'); load();
      } catch (err) { toast(err.message); }
    }
    if (btn.dataset.act === 'cancel') {
      current = b;
      $('#cancelWhat').textContent = `${b.subjectName} with ${b.studentName} · ${fmtDate(b.sessionDate)}, ${hm(b.startTime)} – ${hm(b.endTime)}`;
      $('#cancelNote').innerHTML = b.paymentStatus === 'Paid' ? `<b>The student paid ${baht(b.totalPrice)}.</b> The payment will be marked as Refunded.` : '<b>No payment yet.</b>';
      openModal('cancelModal');
    }
  });
  $('#saveLink').addEventListener('click', async () => {
    const v = $('#linkInput').value.trim();
    if (!/^https:\/\/\S+\.\S+/.test(v)) {
      $('#linkInput').classList.add('error'); $('#linkHint').className = 'field-error'; $('#linkHint').textContent = 'Please enter a valid link that starts with https://';
      return;
    }
    try {
      await busy($('#saveLink'), () => api.patch(`/bookings/${current.bookingID}/meeting-link`, { meetingLink: v }));
      closeModal('linkModal'); toast('Meeting link saved'); load();
    } catch (err) { $('#linkHint').className = 'field-error'; $('#linkHint').textContent = err.message; }
  });
  $('#confirmCancel').addEventListener('click', async () => {
    try {
      await busy($('#confirmCancel'), () => api.patch(`/bookings/${current.bookingID}/cancel`));
      closeModal('cancelModal'); toast('Booking cancelled'); load();
    } catch (err) { closeModal('cancelModal'); toast(err.message); }
  });

  await load();
  const autoLink = Number(params().get('link'));
  if (autoLink && find(autoLink)) openLink(find(autoLink));
};

// ===== tutor-subjects =====
PAGES['tutor-subjects'] = async function () {
  let all = [], mine = [];
  function render() {
    $('#mySubjects').innerHTML = mine.length ? mine.map((s) => `
      <div class="card subject-row"><b>${esc(s.subjectName)}</b>
      <button class="btn sm outline-danger" data-id="${s.subjectID}">Remove</button></div>`).join('')
      : '<div class="note">Add at least one subject so students can book you.</div>';
    const options = all.filter((s) => !mine.some((m) => m.subjectID === s.subjectID));
    $('#addSelect').innerHTML = options.map((s) => `<option value="${s.subjectID}">${esc(s.subjectName)}</option>`).join('');
    $('#addBtn').disabled = !options.length;
  }
  try {
    const [subjects, my, me] = await Promise.all([api.get('/subjects'), api.get('/tutors/me/subjects'), api.get('/auth/me')]);
    all = subjects; mine = my;
    $('#fullName').value = me.fullName; $('#rate').value = me.hourlyRate; $('#bio').value = me.bio || '';
    $('#bioCount').textContent = $('#bio').value.length;
    $('#statusPill').textContent = me.status; $('#statusPill').className = `pill ${STATUS_PILL[me.status]}`;
    render();
  } catch (err) { $('#mySubjects').innerHTML = `<div class="note danger">${esc(err.message)}</div>`; return; }

  $('#mySubjects').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    try {
      mine = await busy(b, () => api.del(`/tutors/me/subjects/${b.dataset.id}`));   // DELETE from Tutor_Subject
      render(); toast('Subject removed');
    } catch (err) { toast(err.message); }   // 409 when there are Pending/Confirmed bookings
  });
  $('#addBtn').addEventListener('click', async () => {
    try {
      mine = await busy($('#addBtn'), () => api.post('/tutors/me/subjects', { subjectID: Number($('#addSelect').value) }));
      render(); toast('Subject added');
    } catch (err) { toast(err.message); }
  });
  $('#bio').addEventListener('input', () => $('#bioCount').textContent = $('#bio').value.length);
  $('#profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rate = Number($('#rate').value), fullName = $('#fullName').value.trim();
    const msg = !fullName ? 'Full name is required.' : !(rate > 0) ? 'Hourly rate must be greater than 0.' : '';
    $('#rateHint').className = msg ? 'field-error' : 'hint';
    $('#rateHint').textContent = msg || 'New rate applies to new bookings only.';
    if (msg) return;
    try {
      const t = await busy($('#saveProfile'), () => api.patch('/tutors/me', { fullName, hourlyRate: rate, bio: $('#bio').value.trim() }));
      api.saveSession({ token: api.token(), user: { ...api.user(), fullName: t.fullName ?? fullName } });
      renderSidebar(); toast('Profile saved');
    } catch (err) { $('#rateHint').className = 'field-error'; $('#rateHint').textContent = err.message; }
  });
};

// ===== tutor-reviews =====
PAGES['tutor-reviews'] = async function () {
  let reviews = [], subject = 'all';
  try {
    const t = await api.get(`/tutors/${api.user().id}`);   // public profile includes every review
    reviews = t.reviews;
    $('#avg').textContent = Number(t.avgRating).toFixed(1);
    $('#avgStars').innerHTML = stars(t.avgRating);
    $('#total').textContent = `from ${t.totalReviews} review${t.totalReviews === 1 ? '' : 's'}`;
  } catch (err) { $('#list').innerHTML = `<div class="note danger">${esc(err.message)}</div>`; return; }

  const count = (n) => reviews.filter((r) => r.rating === n).length;
  $('#dist').innerHTML = [5, 4, 3, 2, 1].map((n) => `<div class="r"><span style="width:24px">${n}★</span>
    <div class="track"><div class="fill" style="width:${reviews.length ? count(n) / reviews.length * 100 : 0}%"></div></div>
    <span class="muted" style="width:28px;text-align:right">${count(n)}</span></div>`).join('');
  const subjects = [...new Set(reviews.map((r) => r.subjectName))];
  $('#filter').innerHTML = `<button class="active" data-v="all">All</button>` + subjects.map((s) => `<button data-v="${esc(s)}">${esc(s)}</button>`).join('');

  function render() {
    const sort = $('#sort').value;
    const list = reviews.filter((r) => subject === 'all' || r.subjectName === subject)
      .sort((a, b) => sort === 'high' ? b.rating - a.rating : sort === 'low' ? a.rating - b.rating : b.dateCreated.localeCompare(a.dateCreated));
    $('#list').innerHTML = list.length ? list.map((r) => `
      <div class="card" style="padding:14px 18px;margin-bottom:10px;display:flex;gap:14px">${avatar(r.studentName)}
        <div style="flex:1"><div style="display:flex;gap:10px;align-items:center"><b>${esc(r.studentName)}</b>${stars(r.rating)}${pill(r.subjectName, 'violet')}
        <span class="small muted" style="margin-left:auto">${fmtDateTime(r.dateCreated).split(',')[0]}</span></div>
        <p class="small muted" style="margin-top:4px">${esc(r.comment || 'No comment.')}</p></div></div>`).join('')
      : '<div class="card empty">No reviews yet.</div>';
  }
  $('#filter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    subject = b.dataset.v; $$('#filter button').forEach((x) => x.classList.toggle('active', x === b)); render();
  });
  $('#sort').addEventListener('change', render);
  render();
};

// ===== admin: shared tutor card =====
function applicantCard(t) {
  const btns = t.status === 'Pending'
    ? `<button class="btn sm success" data-status="Approved" data-id="${t.tutorID}">Approve</button><button class="btn sm outline-danger" data-status="Rejected" data-id="${t.tutorID}">Reject</button>`
    : t.status === 'Approved'
      ? `<button class="btn sm outline-danger" data-status="Rejected" data-id="${t.tutorID}">Reject</button>`
      : `<button class="btn sm success" data-status="Approved" data-id="${t.tutorID}">Approve</button>`;
  return `<div class="card approval">${avatar(t.fullName, '')}
    <div class="info">
      <div style="display:flex;gap:8px;align-items:center"><b>${esc(t.fullName)}</b>${statusPill(t.status)}
        ${t.status === 'Approved' ? `<span class="small muted">★ ${Number(t.avgRating).toFixed(1)} · ${t.totalHours} h taught</span>` : ''}</div>
      <div class="small muted">${esc(t.email)} · ${baht(t.hourlyRate)}/hr</div>
      <p class="small" style="margin:6px 0">${esc(t.bio || 'No bio.')}</p>
      <div>${t.subjects.map((s) => pill(s, 'violet')).join(' ') || '<span class="small muted">No subjects selected</span>'}</div>
    </div>
    <div class="btns">${btns}</div></div>`;
}
async function setTutorStatus(e, after) {
  const b = e.target.closest('button[data-status]'); if (!b) return;
  try {
    const t = await busy(b, () => api.patch(`/admin/tutors/${b.dataset.id}/status`, { status: b.dataset.status }));
    toast(`${t.fullName} ${t.status === 'Approved' ? 'approved – now visible in search' : 'rejected'}`);
    after();
  } catch (err) { toast(err.message); }
}

// ===== admin-overview =====
PAGES['admin-overview'] = async function () {
  $('#today').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  async function load() {
    try {
      const [s, pending] = await Promise.all([api.get('/admin/stats'), api.get('/admin/tutors?status=Pending')]);
      $('#stats').innerHTML = `
        <div class="card stat"><div class="label">Students</div><div class="value">${s.students.toLocaleString()}</div></div>
        <div class="card stat"><div class="label">Approved tutors</div><div class="value">${s.approvedTutors}</div></div>
        <div class="card stat"><div class="label">Pending approvals</div><div class="value">${s.pendingTutors}</div><div class="delta" style="color:var(--amber)">${s.pendingTutors ? 'needs review' : 'all done'}</div></div>
        <div class="card stat"><div class="label">Bookings</div><div class="value">${s.bookings.toLocaleString()}</div></div>
        <div class="card stat"><div class="label">Revenue</div><div class="value">${baht(s.totalPaid)}</div><div class="delta">from paid payments</div></div>`;
      const colors = { Completed: 'var(--green)', Confirmed: '#2563eb', Pending: 'var(--amber)', Cancelled: 'var(--red)' };
      $('#byStatus').innerHTML = s.bookingsByStatus.map((x) => `
        <div class="status-bar"><div class="kv" style="line-height:1.4"><span>${x.status}</span><b>${x.count}</b></div>
        <div class="track"><div class="fill" style="width:${s.bookings ? x.count / s.bookings * 100 : 0}%;background:${colors[x.status]}"></div></div></div>`).join('');
      $('#topSubjects').innerHTML = s.topSubjects.map((x, i) => `<tr><td class="muted">${i + 1}</td><td>${esc(x.subjectName)}</td><td class="right"><b>${x.bookings}</b></td></tr>`).join('')
        || '<tr><td class="empty">No bookings yet.</td></tr>';
      $('#pending').innerHTML = pending.length ? pending.map(applicantCard).join('') : '<div class="note">No tutors waiting for approval.</div>';
    } catch (err) { $('#stats').innerHTML = `<div class="note danger">${esc(err.message)}</div>`; }
  }
  $('#pending').addEventListener('click', (e) => setTutorStatus(e, load));
  load();
};

// ===== admin-approvals =====
PAGES['admin-approvals'] = async function () {
  let tutors = [], status = 'Pending';
  function render() {
    $$('#tabs button').forEach((b) => {
      b.textContent = `${b.dataset.s} (${tutors.filter((t) => t.status === b.dataset.s).length})`;
      b.classList.toggle('active', b.dataset.s === status);
    });
    const list = tutors.filter((t) => t.status === status);
    $('#list').innerHTML = list.length ? list.map(applicantCard).join('') : `<div class="note">No ${status.toLowerCase()} tutors.</div>`;
  }
  async function load() {
    try { tutors = await api.get('/admin/tutors'); render(); }
    catch (err) { $('#list').innerHTML = `<div class="note danger">${esc(err.message)}</div>`; }
  }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { status = b.dataset.s; render(); } });
  $('#list').addEventListener('click', (e) => setTutorStatus(e, load));
  load();
};

// ===== admin-subjects =====
PAGES['admin-subjects'] = async function () {
  let subjects = [], editing = null;
  function render() {
    const q = $('#search').value.trim().toLowerCase();
    $('#count').textContent = `${subjects.length} subjects offered on the platform`;
    const list = subjects.filter((s) => s.subjectName.toLowerCase().includes(q));
    $('#rows').innerHTML = list.length ? list.map((s) => `
      <tr><td class="muted">${s.subjectID}</td><td><b>${esc(s.subjectName)}</b></td><td>${s.tutorCount}</td>
      <td class="right"><button class="btn sm" data-edit="${s.subjectID}">Rename</button>
      <button class="btn sm outline-danger" data-del="${s.subjectID}">Delete</button></td></tr>`).join('')
      : '<tr><td colspan="4" class="empty">No subjects.</td></tr>';
  }
  async function load() {
    try { subjects = await api.get('/subjects'); render(); }
    catch (err) { $('#rows').innerHTML = `<tr><td colspan="4"><div class="note danger">${esc(err.message)}</div></td></tr>`; }
  }
  function resetForm() {
    editing = null; $('#name').value = ''; $('#formTitle').textContent = 'Add a new subject';
    $('#saveBtn').textContent = '+ Add subject'; $('#cancelEdit').classList.add('hidden');
    $('#name').classList.remove('error'); $('#nameHint').className = 'hint'; $('#nameHint').textContent = 'Must be unique. Max 50 characters.';
  }
  const formError = (msg) => {
    $('#name').classList.toggle('error', !!msg); $('#nameHint').className = msg ? 'field-error' : 'hint';
    $('#nameHint').textContent = msg || 'Must be unique. Max 50 characters.';
  };

  $('#search').addEventListener('input', render);
  $('#rows').addEventListener('click', async (e) => {
    const ed = e.target.closest('[data-edit]'), del = e.target.closest('[data-del]');
    if (ed) {
      editing = subjects.find((s) => s.subjectID === Number(ed.dataset.edit));
      $('#name').value = editing.subjectName; $('#formTitle').textContent = `Rename subject #${editing.subjectID}`;
      $('#saveBtn').textContent = 'Save name'; $('#cancelEdit').classList.remove('hidden'); $('#name').focus();
    }
    if (del) {
      const s = subjects.find((x) => x.subjectID === Number(del.dataset.del));
      if (!confirmDelete(del)) return;
      try {
        await busy(del, () => api.del(`/admin/subjects/${s.subjectID}`));
        toast(`Deleted “${s.subjectName}”`); if (editing === s) resetForm(); load();
      } catch (err) { toast(err.message); }   // 409 when bookings still use it
    }
  });
  // two-click delete instead of a browser confirm() dialog
  function confirmDelete(btn) {
    if (btn.dataset.armed) return true;
    btn.dataset.armed = '1'; btn.textContent = 'Click again'; btn.classList.replace('outline-danger', 'danger');
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Delete'; btn.classList.replace('danger', 'outline-danger'); } }, 2500);
    return false;
  }
  $('#cancelEdit').addEventListener('click', resetForm);
  $('#subjectForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const subjectName = $('#name').value.trim();
    if (!subjectName) return formError('Please enter a subject name.');
    if (subjects.some((s) => s.subjectName.toLowerCase() === subjectName.toLowerCase() && s !== editing)) return formError('This subject already exists.');
    try {
      if (editing) {
        await busy($('#saveBtn'), () => api.put(`/admin/subjects/${editing.subjectID}`, { subjectName }));
        toast('Subject renamed');
      } else {
        await busy($('#saveBtn'), () => api.post('/admin/subjects', { subjectName }));
        toast(`Added “${subjectName}”`);
      }
      resetForm(); load();
    } catch (err) { formError(err.message); }
  });
  load();
};

// ===== admin-bookings =====
PAGES['admin-bookings'] = async function () {
  let rows = [], filter = 'all', page = 1;
  const PER_PAGE = 15;
  try {
    const [s, bookings] = await Promise.all([api.get('/admin/stats'), api.get('/admin/bookings')]);
    rows = bookings;
    const by = Object.fromEntries(s.bookingsByStatus.map((x) => [x.status, x.count]));
    $('#stats').innerHTML = `
      <div class="card stat"><div class="label">Paid revenue</div><div class="value">${baht(s.totalPaid)}</div></div>
      <div class="card stat"><div class="label">Refunded</div><div class="value" style="color:#b91c1c">${baht(s.totalRefunded)}</div></div>
      <div class="card stat"><div class="label">Awaiting payment</div><div class="value">${by.Pending || 0}</div></div>
      <div class="card stat"><div class="label">Cancelled bookings</div><div class="value">${by.Cancelled || 0}</div></div>`;
  } catch (err) { $('#stats').innerHTML = `<div class="note danger">${esc(err.message)}</div>`; $('#rows').innerHTML = ''; return; }

  function render() {
    const q = $('#search').value.trim().toLowerCase();
    const list = rows.filter((b) =>
      (filter === 'all' || b.status === filter || b.paymentStatus === filter) &&
      (!q || `#${b.bookingID} ${b.bookingID} ${b.studentName} ${b.tutorName} ${b.subjectName}`.toLowerCase().includes(q)));
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    page = Math.min(page, pages);
    const shown = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    $('#rows').innerHTML = shown.length ? shown.map((b) => `
      <tr><td>#${b.bookingID}</td><td>${esc(b.studentName)}</td><td>${esc(b.tutorName)}</td><td>${esc(b.subjectName)}</td>
      <td>${fmtDate(b.sessionDate, false)}, ${hm(b.startTime)}</td><td>${baht(b.totalPrice)}</td><td>${esc(b.paymentMethod || '—')}</td>
      <td>${statusPill(b.status)}</td><td>${payPill(b.paymentStatus, b.status)}</td></tr>`).join('')
      : '<tr><td colspan="9" class="empty">No bookings match.</td></tr>';
    $('#showing').textContent = list.length ? `Showing ${(page - 1) * PER_PAGE + 1}–${(page - 1) * PER_PAGE + shown.length} of ${list.length}` : '';
    $('#pager').innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button class="${i + 1 === page ? 'active' : ''}" data-p="${i + 1}">${i + 1}</button>`).join('') : '';
  }
  $('#filter').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    filter = b.dataset.v; page = 1; $$('#filter button').forEach((x) => x.classList.toggle('active', x === b)); render();
  });
  $('#search').addEventListener('input', () => { page = 1; render(); });
  $('#pager').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { page = Number(b.dataset.p); render(); } });
  render();
};

/* ---------------------------------------------------------------------
   6. Router: #page-name?key=value   (+ who may open each page)
   --------------------------------------------------------------------- */
const ROUTES = {
  'login': { title: 'Log in' },
  'signup': { title: 'Create account' },
  'find-tutors': { title: 'Find tutors' },                 // public
  'tutor-profile': { title: 'Tutor profile' },             // public (booking needs a student login)
  'student-home': { title: 'Home', role: 'Student' },
  'my-bookings': { title: 'My bookings', role: 'Student' },
  'student-profile': { title: 'My profile', role: 'Student' },
  'tutor-pending': { title: 'Waiting for approval', role: 'Tutor' },
  'tutor-dashboard': { title: 'Dashboard', role: 'Tutor' },
  'tutor-bookings': { title: 'Bookings', role: 'Tutor' },
  'tutor-subjects': { title: 'My subjects & rate', role: 'Tutor' },
  'tutor-reviews': { title: 'Reviews', role: 'Tutor' },
  'admin-overview': { title: 'Admin overview', role: 'Admin' },
  'admin-approvals': { title: 'Tutor approvals', role: 'Admin' },
  'admin-subjects': { title: 'Subjects', role: 'Admin' },
  'admin-bookings': { title: 'Bookings & payments', role: 'Admin' },
};

function route() {
  const name = location.hash.slice(1).split('?')[0];
  const user = api.user();
  let page = ROUTES[name] ? name : (user ? homeFor(user) : 'login');
  const need = ROUTES[page].role;
  if (need && !user) page = 'login';
  else if (need && user.role !== need) page = homeFor(user);
  if (page !== name) return go(page);   // hashchange will call route() again

  $$('.overlay').forEach((o) => o.classList.add('hidden'));
  $('#app').replaceChildren($('#tpl-' + page).content.cloneNode(true));
  document.title = `${ROUTES[page].title} · TutorMatch`;
  window.scrollTo(0, 0);
  renderNav();
  renderSidebar();
  PAGES[page]();
}
window.addEventListener('hashchange', route);
route();
