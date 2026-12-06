import jsonwebtoken from 'jsonwebtoken';

export const name = 'jwt';
const secret = process.env.JWT_SECRET;

export function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  try {
    req.user = jsonwebtoken.verify(token, secret);
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
}

export function register(app) {
  // Demo login against ADMIN_USER / ADMIN_PASSWORD from .env. Replace with your user store.
  app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (username === process.env.ADMIN_USER && password === process.env.ADMIN_PASSWORD) {
      return res.json({ token: jsonwebtoken.sign({ sub: username }, secret, { expiresIn: '8h' }) });
    }
    res.status(401).json({ error: 'invalid credentials' });
  });
  app.get('/api/me', requireAuth, (req, res) => res.json({ user: req.user }));
}
