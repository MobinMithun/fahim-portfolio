async function isDashboardAuthenticated() {
  const response = await fetch('/api/auth/session', { credentials: 'same-origin' });
  if (!response.ok) throw new Error('Unable to verify dashboard sign-in.');
  const result = await response.json();
  return result.authenticated === true;
}

function requireDashboardAuth() {
  isDashboardAuthenticated().then(authenticated => {
    if (!authenticated) window.location.replace('/login.html');
  }).catch(() => {
    window.location.replace('/login.html');
  });
}

async function signOut() {
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    if (!response.ok) throw new Error('Unable to sign out.');
  } catch (error) {
    console.error(error.message);
  } finally {
    window.location.replace('/login.html');
  }
}

function setupLoginForm() {
  const form = document.getElementById('loginForm');
  const error = document.getElementById('loginError');

  if (!form) return;
  isDashboardAuthenticated().then(authenticated => {
    if (authenticated) window.location.replace('/dashboard');
  }).catch(() => {
    error.hidden = false;
    error.textContent = 'Unable to verify sign-in. Please refresh and try again.';
  });

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    error.hidden = true;

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to sign in.');
      window.location.replace('/dashboard');
    } catch (requestError) {
      error.hidden = false;
      error.textContent = requestError.message || 'Unable to sign in. Please try again.';
      button.disabled = false;
    }
  });
}
