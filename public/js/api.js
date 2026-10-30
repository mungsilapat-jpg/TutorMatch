// =============================================================
// api.js — helper for the frontend team
// Include on every page:  <script src="js/api.js"></script>
// Then:  const tutors = await api.get('/tutors?subjectID=1');
// =============================================================
const API_BASE = 'http://localhost:3000/api';

const api = {
  token: () => localStorage.getItem('token'),
  user: () => JSON.parse(localStorage.getItem('user') || 'null'),

  async request(method, path, body) {
    const res = await fetch(API_BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(api.token() && { Authorization: `Bearer ${api.token()}` }),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && api.token()) {      // token expired -> back to login
      api.clearSession();
      window.location.href = 'login.html';
    }
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },

  get: path => api.request('GET', path),
  post: (path, body) => api.request('POST', path, body),
  patch: (path, body) => api.request('PATCH', path, body),
  put: (path, body) => api.request('PUT', path, body),
  del: path => api.request('DELETE', path),

  async login(email, password) {
    const { token, user } = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    return user;   // user.role is 'Student' | 'Tutor' | 'Admin' -> redirect to the right page
  },

  async register(data) {
    const { token, user } = await api.post('/auth/register', data);
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    return user;
  },

  clearSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },

  logout() {
    api.clearSession();
    window.location.href = 'login.html';
  },
};

/* Example (Find Tutors page):

try {
  const result = await api.get(`/tutors?subjectID=${subjectID}&maxRate=${maxRate}`);
  result.tutors.forEach(t => {
    // t.fullName, t.hourlyRate, t.avgRating, t.subjects (array)
  });
} catch (err) {
  alert(err.message);   // e.g. "Tutor already has a booking at this time"
}
*/
