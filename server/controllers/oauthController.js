import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import UserModel from '../models/User.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';
import { signAuthToken } from './authController.js';

const EXCHANGE_CODE_TTL_MS = 2 * 60 * 1000;
const pendingExchangeCodes = new Map();

// Periodically prune expired one-time exchange codes
setInterval(() => {
    const now = Date.now();
    for (const [code, entry] of pendingExchangeCodes.entries()) {
        if (entry.expiresAt <= now) {
            pendingExchangeCodes.delete(code);
        }
    }
}, 60 * 1000).unref();

function getAllowedFrontendOrigins() {
    const raw = process.env.ALLOWED_ORIGIN || 'http://localhost:5173';
    const origins = new Set([
        'http://localhost:5173',
        'http://127.0.0.1:5173'
    ]);

    raw.split(',').forEach((entry) => {
        const cleaned = entry.trim().replace(/\/+$/, '');
        if (!cleaned) return;
        origins.add(cleaned);
        if (cleaned.endsWith('.web.app')) {
            origins.add(cleaned.replace(/\.web\.app$/, '.firebaseapp.com'));
        } else if (cleaned.endsWith('.firebaseapp.com')) {
            origins.add(cleaned.replace(/\.firebaseapp\.com$/, '.web.app'));
        }
    });

    return Array.from(origins);
}

function getDefaultFrontendOrigin() {
    const raw = process.env.ALLOWED_ORIGIN || '';
    const first = raw.split(',').map((s) => s.trim().replace(/\/+$/, '')).find(Boolean);
    return first || 'http://localhost:5173';
}

function resolveSafeFrontendOrigin(requestedOrigin) {
    const allowed = getAllowedFrontendOrigins();
    const cleaned = typeof requestedOrigin === 'string' ? requestedOrigin.trim().replace(/\/+$/, '') : '';
    if (cleaned && allowed.includes(cleaned)) {
        return cleaned;
    }
    return getDefaultFrontendOrigin();
}

function getBackendBaseUrl(req) {
    const envUrl = process.env.BACKEND_URL?.trim().replace(/\/+$/, '');
    if (envUrl) return envUrl;
    const proto = req.headers['x-forwarded-proto']?.split(',')[0]?.trim() || req.protocol || 'http';
    const host = req.get('host');
    return `${proto}://${host}`;
}

function redirectWithError(res, origin, message, popup = false) {
    const safeOrigin = resolveSafeFrontendOrigin(origin);
    const target = popup
        ? `${safeOrigin}/oauth/callback?error=${encodeURIComponent(message)}&popup=1`
        : `${safeOrigin}/login?oauth_error=${encodeURIComponent(message)}`;
    return res.redirect(302, target);
}

function createOAuthState(provider, origin, popup = false) {
    return jwt.sign(
        {
            nonce: crypto.randomBytes(16).toString('hex'),
            provider,
            origin,
            popup: Boolean(popup)
        },
        getJwtSecret(),
        { expiresIn: '10m' }
    );
}

function verifyOAuthState(stateToken, expectedProvider) {
    if (!stateToken || typeof stateToken !== 'string') return null;
    try {
        const decoded = jwt.verify(stateToken, getJwtSecret());
        if (decoded?.provider !== expectedProvider) return null;
        return {
            origin: resolveSafeFrontendOrigin(decoded.origin),
            popup: Boolean(decoded.popup)
        };
    } catch {
        return null;
    }
}

function sanitizeDisplayName(name, email) {
    const cleaned = String(name || '').trim();
    if (cleaned.length >= 2) return cleaned.slice(0, 60);
    const local = String(email || '').split('@')[0].trim();
    return (local || 'Developer').slice(0, 60);
}

async function findOrCreateOAuthUser({ provider, providerId, email, displayName }) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) {
        throw new Error(`Could not retrieve a verified email address from ${provider}.`);
    }

    // 1. Existing user linked with this provider ID
    let user = provider === 'google'
        ? await UserModel.findByGoogleId(providerId)
        : await UserModel.findByGithubId(providerId);

    if (user) {
        return user;
    }

    // 2. Existing user with the same email -> link provider cleanly
    const existingByEmail = await UserModel.findByEmail(normalizedEmail);
    if (existingByEmail) {
        const linkPayload = provider === 'google'
            ? { googleId: String(providerId) }
            : { githubId: String(providerId) };
        return UserModel.linkOAuthProvider(existingByEmail.id, linkPayload);
    }

    // 3. Brand-new user created via OAuth
    const username = sanitizeDisplayName(displayName, normalizedEmail);
    return UserModel.create({
        email: normalizedEmail,
        username,
        password: null,
        googleId: provider === 'google' ? String(providerId) : null,
        githubId: provider === 'github' ? String(providerId) : null
    });
}

function issueExchangeCode(userId) {
    const code = crypto.randomBytes(32).toString('hex');
    pendingExchangeCodes.set(code, {
        userId: String(userId),
        expiresAt: Date.now() + EXCHANGE_CODE_TTL_MS
    });
    return code;
}

// ============================================================
// Google OAuth 2.0
// ============================================================

export function startGoogleAuth(req, res) {
    const origin = resolveSafeFrontendOrigin(req.query.origin);
    const popup = req.query.popup === '1';
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

    if (!clientId || !clientSecret) {
        return redirectWithError(res, origin, 'Google sign-in is not configured on the server yet.', popup);
    }

    const redirectUri = `${getBackendBaseUrl(req)}/api/auth/google/callback`;
    const state = createOAuthState('google', origin, popup);

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'select_account',
        state
    });

    return res.redirect(302, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

export async function handleGoogleCallback(req, res) {
    const { code, state, error } = req.query;
    const stateData = verifyOAuthState(state, 'google');
    const origin = stateData?.origin || getDefaultFrontendOrigin();
    const popup = Boolean(stateData?.popup);

    if (error) {
        return redirectWithError(res, origin, 'Google sign-in was cancelled.', popup);
    }
    if (!stateData || !code) {
        return redirectWithError(res, origin, 'Invalid or expired Google sign-in session. Please try again.', popup);
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
        return redirectWithError(res, origin, 'Google sign-in is not configured on the server yet.', popup);
    }

    try {
        const redirectUri = `${getBackendBaseUrl(req)}/api/auth/google/callback`;

        // 1. Exchange authorization code for access token
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code: String(code),
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code'
            }),
            signal: AbortSignal.timeout(15000)
        });

        const tokenData = await tokenRes.json().catch(() => null);
        if (!tokenRes.ok || !tokenData?.access_token) {
            console.error('Google token exchange failed:', tokenData?.error || tokenRes.status);
            return redirectWithError(res, origin, 'Google authentication failed. Please try again.', popup);
        }

        // 2. Fetch Google user profile
        const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
            signal: AbortSignal.timeout(15000)
        });
        const profile = await profileRes.json().catch(() => null);

        if (!profileRes.ok || !profile?.id || !profile?.email) {
            return redirectWithError(res, origin, 'Could not fetch your Google profile. Please try again.', popup);
        }
        if (profile.verified_email === false) {
            return redirectWithError(res, origin, 'Please verify your Google email address before signing in.', popup);
        }

        // 3. Find, link, or create user in PostgreSQL
        const user = await findOrCreateOAuthUser({
            provider: 'google',
            providerId: profile.id,
            email: profile.email,
            displayName: profile.name
        });

        // 4. Issue short-lived one-time code and redirect back to frontend callback route
        const exchangeCode = issueExchangeCode(user.id);
        const popupParam = popup ? '&popup=1' : '';
        return res.redirect(302, `${origin}/oauth/callback?code=${encodeURIComponent(exchangeCode)}${popupParam}`);
    } catch (err) {
        console.error('Google OAuth callback error:', err.message);
        return redirectWithError(res, origin, 'Google sign-in failed. Please try again.', popup);
    }
}

// ============================================================
// GitHub OAuth 2.0
// ============================================================

export function startGithubAuth(req, res) {
    const origin = resolveSafeFrontendOrigin(req.query.origin);
    const popup = req.query.popup === '1';
    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();

    if (!clientId || !clientSecret) {
        return redirectWithError(res, origin, 'GitHub sign-in is not configured on the server yet.', popup);
    }

    const redirectUri = `${getBackendBaseUrl(req)}/api/auth/github/callback`;
    const state = createOAuthState('github', origin, popup);

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: 'read:user user:email',
        state
    });

    return res.redirect(302, `https://github.com/login/oauth/authorize?${params.toString()}`);
}

export async function handleGithubCallback(req, res) {
    const { code, state, error } = req.query;
    const stateData = verifyOAuthState(state, 'github');
    const origin = stateData?.origin || getDefaultFrontendOrigin();
    const popup = Boolean(stateData?.popup);

    if (error) {
        return redirectWithError(res, origin, 'GitHub sign-in was cancelled.', popup);
    }
    if (!stateData || !code) {
        return redirectWithError(res, origin, 'Invalid or expired GitHub sign-in session. Please try again.', popup);
    }

    const clientId = process.env.GITHUB_CLIENT_ID?.trim();
    const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
        return redirectWithError(res, origin, 'GitHub sign-in is not configured on the server yet.', popup);
    }

    try {
        const redirectUri = `${getBackendBaseUrl(req)}/api/auth/github/callback`;

        // 1. Exchange authorization code for access token
        const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                client_id: clientId,
                client_secret: clientSecret,
                code: String(code),
                redirect_uri: redirectUri
            }),
            signal: AbortSignal.timeout(15000)
        });

        const tokenData = await tokenRes.json().catch(() => null);
        if (!tokenRes.ok || !tokenData?.access_token) {
            console.error('GitHub token exchange failed:', tokenData?.error || tokenRes.status);
            return redirectWithError(res, origin, 'GitHub authentication failed. Please try again.', popup);
        }

        const ghHeaders = {
            'Authorization': `Bearer ${tokenData.access_token}`,
            'Accept': 'application/vnd.github+json',
            'User-Agent': 'WebDev-Playground'
        };

        // 2. Fetch GitHub profile and verified emails in parallel
        const [profileRes, emailsRes] = await Promise.all([
            fetch('https://api.github.com/user', { headers: ghHeaders, signal: AbortSignal.timeout(15000) }),
            fetch('https://api.github.com/user/emails', { headers: ghHeaders, signal: AbortSignal.timeout(15000) })
        ]);

        const profile = await profileRes.json().catch(() => null);
        const emails = emailsRes.ok ? await emailsRes.json().catch(() => []) : [];

        if (!profileRes.ok || !profile?.id) {
            return redirectWithError(res, origin, 'Could not fetch your GitHub profile. Please try again.', popup);
        }

        let verifiedEmail = null;
        if (Array.isArray(emails)) {
            const primaryVerified = emails.find((e) => e?.primary && e?.verified && e?.email);
            const anyVerified = emails.find((e) => e?.verified && e?.email);
            verifiedEmail = primaryVerified?.email || anyVerified?.email || null;
        }
        if (!verifiedEmail && profile.email) {
            verifiedEmail = profile.email;
        }

        if (!verifiedEmail) {
            return redirectWithError(
                res,
                origin,
                'Your GitHub account does not have a verified email address. Please verify an email on GitHub and try again.',
                popup
            );
        }

        // 3. Find, link, or create user in PostgreSQL
        const user = await findOrCreateOAuthUser({
            provider: 'github',
            providerId: profile.id,
            email: verifiedEmail,
            displayName: profile.name || profile.login
        });

        // 4. Issue short-lived one-time code and redirect back to frontend callback route
        const exchangeCode = issueExchangeCode(user.id);
        const popupParam = popup ? '&popup=1' : '';
        return res.redirect(302, `${origin}/oauth/callback?code=${encodeURIComponent(exchangeCode)}${popupParam}`);
    } catch (err) {
        console.error('GitHub OAuth callback error:', err.message);
        return redirectWithError(res, origin, 'GitHub sign-in failed. Please try again.', popup);
    }
}

// ============================================================
// One-Time Code -> JWT Session Exchange
// ============================================================

export async function exchangeOAuthCode(req, res) {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    try {
        if (!code) {
            return res.status(400).json({ error: 'Authorization code is required' });
        }

        const entry = pendingExchangeCodes.get(code);
        pendingExchangeCodes.delete(code);

        if (!entry || entry.expiresAt <= Date.now()) {
            return res.status(400).json({ error: 'Sign-in link has expired. Please try again.' });
        }

        const user = await UserModel.findById(entry.userId);
        if (!user) {
            return res.status(404).json({ error: 'Account not found' });
        }

        const token = signAuthToken(user);

        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                hasPassword: user.hasPassword,
                createdAt: user.createdAt
            }
        });
    } catch (err) {
        console.error('OAuth exchange error:', err.message);
        res.status(500).json({ error: 'Could not complete sign-in' });
    }
}
