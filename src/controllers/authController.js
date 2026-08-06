const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

function issueToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
}

function userPublic(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

async function signup(req, res, next) {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'name, email, and password are required' });
    }

    const existing = await User.findOne({ where: { email } });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const password_hash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password_hash, phone, role: 'user' });

    res.status(201).json({ token: issueToken(user), user: userPublic(user) });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ where: { email } });
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

    res.json({ token: issueToken(user), user: userPublic(user) });
  } catch (err) {
    next(err);
  }
}

/** Called after passport's Google/Facebook strategy attaches req.user */
function socialCallback(req, res) {
  const token = issueToken(req.user);
  // In a real frontend flow this would redirect with the token as a query
  // param or set an HttpOnly cookie; returning JSON here for API-test convenience.
  res.json({ token, user: userPublic(req.user) });
}

async function me(req, res) {
  res.json({ user: userPublic(req.user) });
}

module.exports = { signup, login, socialCallback, me };
