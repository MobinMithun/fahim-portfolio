const { clearSessionCookie } = require('../_lib/session');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  clearSessionCookie(res);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ authenticated: false });
};
