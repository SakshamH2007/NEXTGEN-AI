import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const DEFAULT_CLOCK_SKEW_MS = 30_000;
const MAX_FUTURE_IAT_SKEW_MS = 300_000;
const DEFAULT_CERT_TTL_MS = 60 * 60 * 1000;
const MAX_JWT_LENGTH = 8192;

export interface VerifiedFirebaseUser {
  uid: string;
  emailVerified: boolean;
  signInProvider?: string;
}

export interface FirebaseAuthRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

export interface VerifyFirebaseTokenOptions {
  projectId?: string;
  nowMs?: number;
  certsByKid?: Record<string, string>;
  fetchFn?: typeof fetch;
}

export class FirebaseTokenError extends Error {
  readonly code: 'AUTH_REQUIRED' | 'AUTH_INVALID' | 'AUTH_UNAVAILABLE';
  readonly status: number;

  constructor(
    code: 'AUTH_REQUIRED' | 'AUTH_INVALID' | 'AUTH_UNAVAILABLE',
    message: string,
    status = 401
  ) {
    super(message);
    this.name = 'FirebaseTokenError';
    this.code = code;
    this.status = status;
  }
}

let cachedProjectId: string | null = null;

export function getFirebaseProjectId(): string {
  const envId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envId) return envId;
  if (cachedProjectId) return cachedProjectId;

  const candidatePaths = [
    path.resolve(__dirname, '../../firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];

  for (const configPath of candidatePaths) {
    try {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw) as { projectId?: unknown };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        cachedProjectId = parsed.projectId.trim();
        return cachedProjectId;
      }
    } catch {
      // Try next candidate path
    }
  }
  return '';
}

interface CertCacheState {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCacheState | null = null;
let inFlightCertFetch: Promise<Record<string, string>> | null = null;

export function clearFirebaseCertCache(): void {
  certCache = null;
  inFlightCertFetch = null;
}

function parseCacheControlMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return DEFAULT_CERT_TTL_MS;
  const match = /max-age=(\d+)/i.exec(cacheControlHeader);
  if (!match) return DEFAULT_CERT_TTL_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return 60_000;
  return Math.min(seconds * 1000, 24 * 60 * 60 * 1000);
}

async function fetchGooglePublicCerts(
  fetchFn: typeof fetch = fetch,
  forceRefresh = false
): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && certCache.expiresAtMs > now) {
    return certCache.certs;
  }
  if (!forceRefresh && inFlightCertFetch) {
    return inFlightCertFetch;
  }

  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetchFn(GOOGLE_SECURETOKEN_CERTS_URL, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new FirebaseTokenError(
          'AUTH_UNAVAILABLE',
          'Unable to verify Google sign-in right now. Please try again shortly.',
          503
        );
      }
      const rawJson = (await res.json()) as unknown;
      if (!rawJson || typeof rawJson !== 'object' || Array.isArray(rawJson)) {
        throw new FirebaseTokenError(
          'AUTH_UNAVAILABLE',
          'Google sign-in certificate store returned an unexpected format.',
          503
        );
      }
      const certs: Record<string, string> = {};
      for (const [kid, pem] of Object.entries(rawJson as Record<string, unknown>)) {
        if (typeof kid === 'string' && typeof pem === 'string' && pem.includes('BEGIN ')) {
          certs[kid] = pem;
        }
      }
      if (Object.keys(certs).length === 0) {
        throw new FirebaseTokenError(
          'AUTH_UNAVAILABLE',
          'No signing certificates were available to verify Google sign-in.',
          503
        );
      }
      const ttlMs = parseCacheControlMaxAgeMs(res.headers.get('cache-control'));
      certCache = {
        certs,
        expiresAtMs: Date.now() + ttlMs,
      };
      return certs;
    } catch (err) {
      if (err instanceof FirebaseTokenError) throw err;
      throw new FirebaseTokenError(
        'AUTH_UNAVAILABLE',
        'Unable to reach Google authentication certificates. Please retry shortly.',
        503
      );
    } finally {
      clearTimeout(timer);
      inFlightCertFetch = null;
    }
  })();

  if (!forceRefresh) {
    inFlightCertFetch = promise;
  }
  return promise;
}

function decodeBase64UrlToBuffer(segment: string): Buffer {
  if (!/^[A-Za-z0-9\-_]+$/.test(segment)) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your sign-in token is malformed. Please sign in with Google again.'
    );
  }
  return Buffer.from(segment, 'base64url');
}

function parseJsonSegment<T>(segment: string): T {
  try {
    const raw = decodeBase64UrlToBuffer(segment).toString('utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Not a JSON object');
    }
    return parsed as T;
  } catch {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your sign-in token is malformed. Please sign in with Google again.'
    );
  }
}

export function extractBearerTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const trimmed = authHeader.trim();
  const match = /^Bearer\s+(\S+)$/i.exec(trimmed);
  if (!match) return null;
  const token = match[1].trim();
  if (!token || token.length > MAX_JWT_LENGTH) return null;
  return token;
}

export async function verifyFirebaseIdToken(
  rawToken: string,
  options: VerifyFirebaseTokenOptions = {}
): Promise<VerifiedFirebaseUser> {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token || token.length > MAX_JWT_LENGTH) {
    throw new FirebaseTokenError(
      'AUTH_REQUIRED',
      'Sign in with Google to use AI models.'
    );
  }

  const parts = token.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your sign-in session is invalid. Please sign in with Google again.'
    );
  }

  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const header = parseJsonSegment<{ alg?: unknown; kid?: unknown; typ?: unknown }>(headerSeg);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Unsupported sign-in token format. Please sign in with Google again.'
    );
  }

  const payload = parseJsonSegment<{
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    auth_time?: unknown;
    email_verified?: unknown;
    firebase?: { sign_in_provider?: unknown };
  }>(payloadSeg);

  const projectId = (options.projectId || getFirebaseProjectId()).trim();
  if (!projectId) {
    throw new FirebaseTokenError(
      'AUTH_UNAVAILABLE',
      'Firebase project configuration is missing on the server.',
      503
    );
  }

  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your sign-in token does not belong to this application. Please sign in again.'
    );
  }

  if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 128) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your sign-in account identifier is invalid. Please sign in again.'
    );
  }

  const nowMs = options.nowMs ?? Date.now();
  if (
    typeof payload.exp !== 'number' ||
    !Number.isFinite(payload.exp) ||
    payload.exp * 1000 <= nowMs - DEFAULT_CLOCK_SKEW_MS
  ) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your Google sign-in session expired. Please sign in again.'
    );
  }

  if (
    typeof payload.iat !== 'number' ||
    !Number.isFinite(payload.iat) ||
    payload.iat * 1000 > nowMs + MAX_FUTURE_IAT_SKEW_MS
  ) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your sign-in token timestamp is invalid. Check your device clock and sign in again.'
    );
  }

  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' ||
      !Number.isFinite(payload.auth_time) ||
      payload.auth_time * 1000 > nowMs + MAX_FUTURE_IAT_SKEW_MS)
  ) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your sign-in session timestamp is invalid. Please sign in again.'
    );
  }

  const kid = header.kid.trim();
  let certs = options.certsByKid ?? (await fetchGooglePublicCerts(options.fetchFn, false));
  let pem = certs[kid];

  if (!pem && !options.certsByKid) {
    certs = await fetchGooglePublicCerts(options.fetchFn, true);
    pem = certs[kid];
  }

  if (!pem) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Unable to verify your Google sign-in signature. Please sign in again.'
    );
  }

  const signingInput = `${headerSeg}.${payloadSeg}`;
  const signatureBuf = decodeBase64UrlToBuffer(signatureSeg);
  let verified = false;
  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(signingInput);
    verifier.end();
    verified = verifier.verify(pem, signatureBuf);
  } catch {
    verified = false;
  }

  if (!verified) {
    throw new FirebaseTokenError(
      'AUTH_INVALID',
      'Your Google sign-in token signature could not be verified. Please sign in again.'
    );
  }

  return {
    uid: payload.sub.trim(),
    emailVerified: Boolean(payload.email_verified),
    signInProvider:
      typeof payload.firebase?.sign_in_provider === 'string'
        ? payload.firebase.sign_in_provider
        : undefined,
  };
}

export async function requireFirebaseAuth(
  req: FirebaseAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerTokenFromHeader(req.header('authorization'));
  if (!token) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      error: 'Sign in with Google to use AI models.',
    });
    return;
  }

  try {
    req.firebaseUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    if (err instanceof FirebaseTokenError) {
      res.status(err.status).json({
        code: err.code,
        error: err.message,
      });
      return;
    }
    res.status(401).json({
      code: 'AUTH_INVALID',
      error: 'Your Google sign-in session could not be verified. Please sign in again.',
    });
  }
}

export async function optionalFirebaseAuth(
  req: FirebaseAuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerTokenFromHeader(req.header('authorization'));
  if (!token) {
    next();
    return;
  }
  try {
    req.firebaseUser = await verifyFirebaseIdToken(token);
  } catch {
    // Treat invalid optional tokens as unauthenticated
  }
  next();
}
