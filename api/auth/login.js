const { createSessionCookie, credentialsMatch } = require('../_lib/session');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (
    typeof process.env.DASHBOARD_USERNAME !== 'string' ||
    !process.env.DASHBOARD_USERNAME ||
    typeof process.env.DASHBOARD_PASSWORD !== 'string' ||
    !process.env.DASHBOARD_PASSWORD ||
    typeof process.env.DASHBOARD_SESSION_SECRET !== 'string' ||
    process.env.DASHBOARD_SESSION_SECRET.length < 32
  ) {
    res.status(503).json({ error: 'Dashboard sign-in is not configured on the server.' });
    return;
  }

  const { username, password } = req.body || {};
  if (
    typeof username !== 'string' ||
    typeof password !== 'string' ||
    username.length > 200 ||
    password.length > 200
  ) {
    res.status(400).json({ error: 'Enter your username and password.' });
    return;
  }

  if (!credentialsMatch(username, password)) {
    res.status(401).json({ error: 'That username or password is not correct.' });
    return;
  }

  createSessionCookie(res);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ authenticated: true });
};
