const TOKEN_KEY = 'ticketing_token';
const USER_KEY = 'ticketing_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function authHeaders(extra = {}) {
  const token = getToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

export function renderAuthNav(container) {
  if (!container) return;
  const user = getUser();

  if (!user) {
    container.innerHTML = `
      <a href="/index.html">Events</a>
      <a href="/login.html">Log in / Sign up</a>
    `;
    return;
  }

  const orgLink =
    user.role === 'organizer' ? `<a href="/organizer.html">Organizer Dashboard</a>` : '';

  container.innerHTML = `
    <a href="/index.html">Events</a>
    <a href="/tickets.html">My Tickets</a>
    ${orgLink}
    <span style="margin-left:0.5rem;opacity:0.8;">${user.name} (${user.role})</span>
    <button type="button" id="logout-btn" style="margin-left:0.5rem;">Log out</button>
  `;

  container.querySelector('#logout-btn')?.addEventListener('click', () => {
    clearSession();
    window.location.href = '/index.html';
  });
}