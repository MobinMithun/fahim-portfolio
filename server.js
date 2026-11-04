const express = require('express');
const path = require('path');
require('dotenv').config();
const deepseekChat = require('./api/deepseek-chat');
const googleChatSend = require('./api/google-chat-send');
const authLogin = require('./api/auth/login');
const authSession = require('./api/auth/session');
const authLogout = require('./api/auth/logout');
const { isAuthenticated } = require('./api/_lib/session');

const app = express();
const DEFAULT_PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const MEDIUM_RSS_URL = 'https://medium.com/feed/@shahriar.k.fahim';

app.get('/api/medium-feed', async (_req, res) => {
  try {
    const response = await fetch(`${MEDIUM_RSS_URL}?fresh=${Date.now()}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 fahim-portfolio medium-feed'
      }
    });

    if (!response.ok) {
      res.status(response.status).json({ error: 'Medium feed request failed' });
      return;
    }

    res.set('Cache-Control', 'no-store, max-age=0');
    res.type('application/xml').send(await response.text());
  } catch (error) {
    res.status(502).json({ error: 'Unable to load Medium feed' });
  }
});

const requireDashboardSession = (req, res, next) => {
  if (!isAuthenticated(req)) {
    res.status(401).json({ error: 'Sign in to use the task assistant.' });
    return;
  }
  next();
};

app.get('/api/deepseek-chat', requireDashboardSession, deepseekChat);
app.post('/api/deepseek-chat', requireDashboardSession, express.json({ limit: '128kb' }), deepseekChat);
app.get('/api/google-chat-send', requireDashboardSession, googleChatSend);
app.post('/api/google-chat-send', requireDashboardSession, express.json({ limit: '40kb' }), googleChatSend);
app.post('/api/auth/login', express.json({ limit: '8kb' }), authLogin);
app.get('/api/auth/session', authSession);
app.post('/api/auth/logout', authLogout);

app.get('/dashboard', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dashboard.html'));
});

app.get('/dashboard/:path*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dashboard.html'));
});

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname)));

function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use. Trying port ${port + 1}...`);
      startServer(port + 1);
    } else {
      throw error;
    }
  });
}

startServer(DEFAULT_PORT);
