require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const { ensureSchema } = require('./database');
const apiRoutes = require('./routes');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3001;

// Security headers middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// CORS configuration - restrict in production
const corsOptions = {
  origin: process.env.NODE_ENV === 'production' ? process.env.ALLOWED_ORIGINS?.split(',') : true,
  credentials: true,
  optionsSuccessStatus: 200
};
app.use(cors(corsOptions));

app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { 
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production', // HTTPS only in production
    sameSite: 'lax',
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Auth-aware routes for entry points
const ADMIN_EMAIL = 'affanmukri6007@gmail.com';

// Protect admin panel visibility
app.get('/admin.html', (req, res, next) => {
  const uid = req.session && req.session.userId;
  if (!uid) return res.redirect('/login.html');
  // Allow only admin role
  const { getUserById } = require('./database');
  getUserById(uid).then(user => {
    if (user && user.role === 'admin') {
      res.sendFile(path.join(__dirname, '../../public/admin.html'));
    } else {
      res.status(403).send('Forbidden');
    }
  }).catch(() => res.status(500).send('Auth error'));
});

// Redirect logged-in users away from auth pages
app.get(['/login.html','/signup.html'], (req, res, next) => {
  if (req.session && req.session.userId) return res.redirect('/');
  next();
});

// Serve static frontend files
app.use(express.static(path.join(__dirname, '../../public')));

// API routes
const chatbotRoutes = require('./routes/chatbot.routes');
app.use('/api/chatbot', chatbotRoutes);
app.use('/api', apiRoutes);

// Root -> no login required for manual builder
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/index.html'));
});

// Suggestions page -> require login first
app.get('/suggestions.html', (req, res, next) => {
  if (!req.session || !req.session.userId) {
    return res.redirect('/login.html');
  }
  next();
});

// Initialize database and start server
async function startServer() {
  try {
    // Ensure DB schema and seed exist on startup
    await ensureSchema();
    console.log('Database schema initialized successfully');
    
    // Simple health endpoint
    app.get('/health', (req, res) => {
      res.json({ ok: true, uptime: process.uptime() });
    });

    // Attempt to bind, retry on EADDRINUSE by incrementing port up to +10
    function listenWithRetry(startPort, maxAttempts = 10) {
      let attempt = 0;
      function tryListen(port) {
        const server = app.listen(port, () => {
          console.log(`🚀 AUTORIG server running at http://localhost:${port}`);
          console.log(`🎮 Open the app: http://localhost:${port}`);
        });
        server.on('error', (err) => {
          if (err && err.code === 'EADDRINUSE' && attempt < maxAttempts) {
            attempt += 1;
            const nextPort = startPort + attempt;
            console.warn(`Port ${port} in use. Retrying on ${nextPort} (attempt ${attempt}/${maxAttempts})...`);
            setTimeout(() => tryListen(nextPort), 300);
          } else {
            console.error('Failed to start server:', err);
            process.exit(1);
          }
        });
      }
      tryListen(startPort);
    }

    listenWithRetry(Number(PORT));
    // Global process error handlers (log and exit)
    process.on('uncaughtException', (e) => {
      console.error('Uncaught exception:', e);
    });
    process.on('unhandledRejection', (e) => {
      console.error('Unhandled rejection:', e);
    });
  } catch (err) {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  }
}

startServer();
