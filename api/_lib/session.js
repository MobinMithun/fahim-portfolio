const crypto = require('node:crypto');

const COOKIE_NAME = 'fahim-dashboard-session';
const SESSION_SECONDS = 60 * 60 * 24;

function getSecret() {
  const secret = process.env.DASHBOARD_SESSION_SECRET;
  return typeof secret === 'string' && secret.length >= 32 ? secret : null;
}

function sign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (typeof header !== 'string') return '';
  const cookie = header.split(';').map(part => part.trim()).find(part => part.startsWith(name + '='));
  return cookie ? cookie.slice(name.length + 1) : '';
}

function createSessionCookie(res) {
  const secret = getSecret();
  if (!secret) throw new Error('DASHBOARD_SESSION_SECRET must contain at least 32 characters.');
  const payload = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  const token = payload + '.' + sign(payload, secret);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${secure}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

function isAuthenticated(req) {
  const secret = getSecret();
  const token = readCookie(req, COOKIE_NAME);
  if (!secret || !token) return false;
  const [expires, signature, extra] = token.split('.');
  if (extra !== undefined || !/^\d{10}$/.test(expires) || Number(expires) <= Math.floor(Date.now() / 1000)) return false;
  return safeEqual(signature || '', sign(expires, secret));
}

function credentialsMatch(username, password) {
  const expectedUsername = process.env.DASHBOARD_USERNAME;
  const expectedPassword = process.env.DASHBOARD_PASSWORD;
  if (
    typeof expectedUsername !== 'string' ||
    !expectedUsername ||
    typeof expectedPassword !== 'string' ||
    !expectedPassword
  ) return false;
  return safeEqual(username, expectedUsername) && safeEqual(password, expectedPassword);
}

module.exports = {
  clearSessionCookie,
  createSessionCookie,
  credentialsMatch,
  isAuthenticated,
};
