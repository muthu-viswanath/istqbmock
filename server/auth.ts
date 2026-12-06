import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  avatar_url: string;
  phone: string;
  role: 'admin' | 'student';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const COOKIE_NAME = 'istqb_session';
const STATE_COOKIE = 'istqb_oauth_state';

function getSecret(): string {
  return process.env.SESSION_SECRET || 'istqb-mock-dev-secret-change-me';
}

export function isGoogleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function isDemoEnabled(): boolean {
  return process.env.ALLOW_DEMO_LOGIN !== 'false';
}

function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || 'admin@istqb-mock.local';
  return new Set(
    raw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

function signPayload(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken<T>(token: string): T | null {
  try {
    const [data, sig] = token.split('.');
    if (!data || !sig) return null;
    const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed as T;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, userId: number) {
  const token = signPayload({
    uid: userId,
    exp: Date.now() + 8 * 60 * 60 * 1000, // 8 hours
  });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

export function attachUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return next();

  const decoded = verifyToken<{ uid: number }>(token);
  if (!decoded?.uid) return next();

  const user = db
    .prepare('SELECT id, email, name, avatar_url, phone, role FROM users WHERE id = ?')
    .get(decoded.uid) as AuthUser | undefined;

  if (user) {
    req.user = user;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

export function upsertGoogleUser(profile: {
  googleId: string;
  email: string;
  name: string;
  avatarUrl: string;
}): AuthUser {
  const normalizedEmail = profile.email.trim().toLowerCase();
  const isAdmin = getAdminEmails().has(normalizedEmail);
  const role: 'admin' | 'student' = isAdmin ? 'admin' : 'student';

  const existing = db
    .prepare('SELECT id, role FROM users WHERE google_id = ? OR email = ?')
    .get(profile.googleId, normalizedEmail) as { id: number; role: 'admin' | 'student' } | undefined;

  if (existing) {
    const finalRole = isAdmin ? 'admin' : existing.role;
    db.prepare(
      'UPDATE users SET google_id = ?, email = ?, name = ?, avatar_url = ?, role = ? WHERE id = ?'
    ).run(profile.googleId, normalizedEmail, profile.name, profile.avatarUrl, finalRole, existing.id);

    return db
      .prepare('SELECT id, email, name, avatar_url, phone, role FROM users WHERE id = ?')
      .get(existing.id) as unknown as AuthUser;
  }

  const res = db
    .prepare('INSERT INTO users (google_id, email, name, avatar_url, role) VALUES (?, ?, ?, ?, ?)')
    .run(profile.googleId, normalizedEmail, profile.name, profile.avatarUrl, role);

  return db
    .prepare('SELECT id, email, name, avatar_url, phone, role FROM users WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as unknown as AuthUser;
}

export function createOAuthStateCookie(res: Response): string {
  const state = crypto.randomBytes(24).toString('hex');
  res.cookie(STATE_COOKIE, signPayload({ state, exp: Date.now() + 10 * 60 * 1000 }), {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000,
    path: '/',
  });
  return state;
}

export function verifyOAuthStateCookie(req: Request, res: Response, stateParam: string): boolean {
  const token = req.cookies?.[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE, { path: '/' });
  if (!token || !stateParam) return false;
  const decoded = verifyToken<{ state: string }>(token);
  return Boolean(decoded && decoded.state === stateParam);
}
