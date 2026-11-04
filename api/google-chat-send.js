const { isAuthenticated } = require('./_lib/session');

const MAX_MESSAGE_BYTES = 32000;
const DEFAULT_THREAD_KEY = 'daily-work-updates';

function getWebhookUrl() {
  const value = process.env.GOOGLE_CHAT_WEBHOOK_URL;
  if (typeof value !== 'string' || !value.trim()) return null;

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'chat.googleapis.com' ||
    !/^\/v1\/spaces\/[^/]+\/messages$/.test(url.pathname) ||
    !url.searchParams.has('key') ||
    !url.searchParams.has('token')
  ) return null;

  return url;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (!isAuthenticated(req)) {
    res.status(401).json({ error: 'Sign in to send a Google Chat update.' });
    return;
  }

  if (req.method === 'GET') {
    res.status(200).json({ configured: getWebhookUrl() !== null });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const url = getWebhookUrl();
  if (!url) {
    res.status(503).json({ error: 'Google Chat webhook is not configured on the server.' });
    return;
  }

  const { message } = req.body || {};
  if (
    typeof message !== 'string' ||
    !message.trim() ||
    Buffer.byteLength(message, 'utf8') > MAX_MESSAGE_BYTES
  ) {
    res.status(400).json({ error: 'Enter a Google Chat message under 32,000 bytes.' });
    return;
  }

  const configuredThreadKey = process.env.GOOGLE_CHAT_THREAD_KEY;
  const threadKey = typeof configuredThreadKey === 'string' && configuredThreadKey.trim()
    ? configuredThreadKey.trim()
    : DEFAULT_THREAD_KEY;
  if (threadKey.length > 4000) {
    res.status(503).json({ error: 'Google Chat thread configuration is invalid.' });
    return;
  }

  url.searchParams.set('messageReplyOption', 'REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD');

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: JSON.stringify({ text: message.trim(), thread: { threadKey } }),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      res.status(502).json({ error: 'Google Chat could not accept the message. Check the webhook configuration and try again.' });
      return;
    }

    res.status(200).json({ sent: true });
  } catch (error) {
    res.status(502).json({
      error: error.name === 'TimeoutError'
        ? 'Google Chat took too long to respond. Try again.'
        : 'Unable to reach Google Chat. Check your connection and try again.',
    });
  }
};
