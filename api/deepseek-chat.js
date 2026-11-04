const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 24000;
const MAX_TOTAL_LENGTH = 60000;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = req.headers['x-deepseek-api-key'];
  const { messages } = req.body || {};
  if (typeof apiKey !== 'string' || !apiKey.trim() || apiKey.length > 512) {
    res.status(400).json({ error: 'Enter a valid DeepSeek API key.' });
    return;
  }

  if (!Array.isArray(messages) || messages.length < 2 || messages.length > MAX_MESSAGES) {
    res.status(400).json({ error: 'The chat conversation is invalid.' });
    return;
  }

  let totalLength = 0;
  for (const message of messages) {
    if (
      !message ||
      !['system', 'user', 'assistant'].includes(message.role) ||
      typeof message.content !== 'string' ||
      !message.content.trim() ||
      message.content.length > MAX_MESSAGE_LENGTH
    ) {
      res.status(400).json({ error: 'A chat message is invalid or too long.' });
      return;
    }
    totalLength += message.content.length;
  }

  if (totalLength > MAX_TOTAL_LENGTH) {
    res.status(400).json({ error: 'The chat context is too long. Start a new conversation.' });
    return;
  }

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages,
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const status = response.status === 401 || response.status === 403
        ? response.status
        : response.status === 429
          ? 429
          : 502;
      const error = status === 401 || status === 403
        ? 'DeepSeek rejected the API key. Check that the key is valid.'
        : status === 429
          ? 'DeepSeek rate limit reached. Please wait and try again.'
          : `DeepSeek request failed (HTTP ${response.status}).`;
      res.status(status).json({ error });
      return;
    }

    const result = await response.json();
    const answer = result.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) {
      res.status(502).json({ error: 'DeepSeek returned an empty response.' });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ answer });
  } catch (error) {
    console.error('DeepSeek API request failed:', error.message);
    res.status(502).json({
      error: error.name === 'TimeoutError'
        ? 'DeepSeek took too long to respond. Please try again.'
        : 'Unable to reach DeepSeek. Check your connection and try again.',
    });
  }
};
