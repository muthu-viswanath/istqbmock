import { Router } from 'express';
import crypto from 'node:crypto';
import {
  clearSessionCookie,
  createOAuthStateCookie,
  isGoogleConfigured,
  setSessionCookie,
  upsertGoogleUser,
  verifyOAuthStateCookie,
} from '../auth.ts';

export const authRouter = Router();

authRouter.get('/config', (_req, res) => {
  res.json({
    googleEnabled: isGoogleConfigured(),
  });
});

authRouter.get('/me', (req, res) => {
  res.json({ user: req.user || null });
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/google', (req, res) => {
  if (!isGoogleConfigured()) {
    return res.status(400).json({
      error: 'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.',
    });
  }

  const state = createOAuthStateCookie(res);
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    `${req.protocol}://${req.get('host')}/api/auth/google/callback`;

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

authRouter.get('/google/callback', async (req, res) => {
  const appUrl = process.env.APP_URL || 'http://localhost:5173';
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');

  if (!code || !verifyOAuthStateCookie(req, res, state)) {
    return res.redirect(`${appUrl}/login?error=invalid_oauth_state`);
  }

  try {
    const redirectUri =
      process.env.GOOGLE_REDIRECT_URI ||
      `${req.protocol}://${req.get('host')}/api/auth/google/callback`;

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect(`${appUrl}/login?error=oauth_token_failed`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return res.redirect(`${appUrl}/login?error=missing_access_token`);
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userInfoRes.ok) {
      return res.redirect(`${appUrl}/login?error=userinfo_failed`);
    }

    const profile = (await userInfoRes.json()) as {
      sub: string;
      email: string;
      name: string;
      picture?: string;
    };

    const user = await upsertGoogleUser({
      googleId: profile.sub,
      email: profile.email,
      name: profile.name || profile.email.split('@')[0],
      avatarUrl: profile.picture || '',
    });

    setSessionCookie(res, user.id);
    res.redirect(`${appUrl}/?oauth=1`);
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    res.redirect(`${appUrl}/login?error=oauth_exception`);
  }
});

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

authRouter.post('/admin-login', async (req, res, next) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    const expectedUsername = process.env.ADMIN_USERNAME || 'admin';
    const expectedPassword = process.env.ADMIN_PASSWORD || 'admin123';

    if (!safeEqual(username, expectedUsername) || !safeEqual(password, expectedPassword)) {
      return res.status(401).json({ error: 'Invalid admin username or password.' });
    }

    const user = await upsertGoogleUser({
      googleId: 'local-admin',
      email: 'admin@istqb-mock.local',
      name: 'ISTQB Admin',
      avatarUrl: '',
    });

    setSessionCookie(res, user.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});
