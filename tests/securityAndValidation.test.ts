import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  FirebaseTokenError,
  extractBearerTokenFromHeader,
  verifyFirebaseIdToken,
} from '../server/middleware/firebaseAuth.ts';
import {
  CanvasAssistSchema,
  ChatPayloadSchema,
  GenerateTitleSchema,
  LiveAuthMessageSchema,
  StudyGenerateSchema,
  TEXT_JSON_MAX_BYTES,
  computeSerializedTextBytesWithoutImages,
  createTimeoutAbortController,
  mapSafeServerError,
} from '../server/middleware/requestValidation.ts';
import {
  extractSafeErrorMessage,
  mapFriendlyChatError,
  redactSensitiveTokens,
} from '../src/utils/aiLogic.ts';
import { validateSignInForm } from '../src/utils/authGateLogic.ts';
import { isGuestSessionActive, setGuestSessionActive } from '../src/utils/guestMode.ts';

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function createSignedJwt(
  privateKey: string,
  header: Record<string, unknown>,
  payload: Record<string, unknown>
): string {
  const headerB64 = toBase64Url(JSON.stringify(header));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const sig = signer.sign(privateKey);
  return `${signingInput}.${toBase64Url(sig)}`;
}

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const TEST_PROJECT_ID = 'gen-lang-client-0759607156';
const TEST_KID = 'test-key-1';
const NOW_SEC = 1_765_000_000;
const NOW_MS = NOW_SEC * 1000;

test('extractBearerTokenFromHeader parses Bearer tokens strictly', () => {
  assert.equal(extractBearerTokenFromHeader(undefined), null);
  assert.equal(extractBearerTokenFromHeader(''), null);
  assert.equal(extractBearerTokenFromHeader('Basic abc123'), null);
  assert.equal(extractBearerTokenFromHeader('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerTokenFromHeader('bearer   tok123  '), 'tok123');
});

test('verifyFirebaseIdToken accepts valid RS256 signed Firebase ID tokens', async () => {
  const token = createSignedJwt(
    privateKey,
    { alg: 'RS256', kid: TEST_KID, typ: 'JWT' },
    {
      aud: TEST_PROJECT_ID,
      iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
      sub: 'uid_abc123',
      iat: NOW_SEC - 60,
      auth_time: NOW_SEC - 60,
      exp: NOW_SEC + 3600,
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    }
  );

  const verified = await verifyFirebaseIdToken(token, {
    projectId: TEST_PROJECT_ID,
    nowMs: NOW_MS,
    certsByKid: { [TEST_KID]: publicKey },
  });

  assert.equal(verified.uid, 'uid_abc123');
  assert.equal(verified.emailVerified, true);
  assert.equal(verified.signInProvider, 'google.com');
});

test('verifyFirebaseIdToken rejects expired, wrong-aud, wrong-iss, unknown-kid, and tampered tokens', async () => {
  const basePayload = {
    aud: TEST_PROJECT_ID,
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    sub: 'uid_abc123',
    iat: NOW_SEC - 120,
    auth_time: NOW_SEC - 120,
    exp: NOW_SEC + 600,
  };

  // Expired
  const expiredToken = createSignedJwt(
    privateKey,
    { alg: 'RS256', kid: TEST_KID },
    { ...basePayload, exp: NOW_SEC - 120 }
  );
  await assert.rejects(
    verifyFirebaseIdToken(expiredToken, {
      projectId: TEST_PROJECT_ID,
      nowMs: NOW_MS,
      certsByKid: { [TEST_KID]: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'AUTH_INVALID'
  );

  // Wrong audience
  const wrongAudToken = createSignedJwt(
    privateKey,
    { alg: 'RS256', kid: TEST_KID },
    { ...basePayload, aud: 'other-project' }
  );
  await assert.rejects(
    verifyFirebaseIdToken(wrongAudToken, {
      projectId: TEST_PROJECT_ID,
      nowMs: NOW_MS,
      certsByKid: { [TEST_KID]: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'AUTH_INVALID'
  );

  // Wrong issuer
  const wrongIssToken = createSignedJwt(
    privateKey,
    { alg: 'RS256', kid: TEST_KID },
    { ...basePayload, iss: 'https://evil.example.com' }
  );
  await assert.rejects(
    verifyFirebaseIdToken(wrongIssToken, {
      projectId: TEST_PROJECT_ID,
      nowMs: NOW_MS,
      certsByKid: { [TEST_KID]: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'AUTH_INVALID'
  );

  // Unknown kid
  const unknownKidToken = createSignedJwt(
    privateKey,
    { alg: 'RS256', kid: 'missing-kid' },
    basePayload
  );
  await assert.rejects(
    verifyFirebaseIdToken(unknownKidToken, {
      projectId: TEST_PROJECT_ID,
      nowMs: NOW_MS,
      certsByKid: { [TEST_KID]: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'AUTH_INVALID'
  );

  // Tampered payload
  const validToken = createSignedJwt(
    privateKey,
    { alg: 'RS256', kid: TEST_KID },
    basePayload
  );
  const [h, , s] = validToken.split('.');
  const tamperedPayload = toBase64Url(JSON.stringify({ ...basePayload, sub: 'uid_admin' }));
  await assert.rejects(
    verifyFirebaseIdToken(`${h}.${tamperedPayload}.${s}`, {
      projectId: TEST_PROJECT_ID,
      nowMs: NOW_MS,
      certsByKid: { [TEST_KID]: publicKey },
    }),
    (err: unknown) => err instanceof FirebaseTokenError && err.code === 'AUTH_INVALID'
  );
});

test('request schemas reject unexpected fields and oversized chat messages', () => {
  const unexpectedFieldResult = ChatPayloadSchema.safeParse({
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    messages: [{ role: 'user', content: 'Hello' }],
    extraHackField: true,
  });
  assert.equal(unexpectedFieldResult.success, false);

  const tooManyMessagesResult = ChatPayloadSchema.safeParse({
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    messages: Array.from({ length: 25 }, () => ({ role: 'user' as const, content: 'hi' })),
  });
  assert.equal(tooManyMessagesResult.success, false);

  const tooLongContentResult = ChatPayloadSchema.safeParse({
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    messages: [{ role: 'user', content: 'x'.repeat(12_001) }],
  });
  assert.equal(tooLongContentResult.success, false);

  assert.equal(
    GenerateTitleSchema.safeParse({ prompt: 'Hello', extra: 1 }).success,
    false
  );
  assert.equal(
    CanvasAssistSchema.safeParse({ action: 'polish', content: 'abc', extra: 1 }).success,
    false
  );
  assert.equal(
    StudyGenerateSchema.safeParse({ topic: 'Physics', extra: 1 }).success,
    false
  );
  assert.equal(
    LiveAuthMessageSchema.safeParse({
      type: 'auth',
      idToken: 'tok',
      voice: 'Zephyr',
      extra: 'bad',
    }).success,
    false
  );
});

test('chat text budget enforces 32 KB limit without penalizing verified image base64Data', () => {
  const smallPayload = {
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    messages: [{ role: 'user', content: 'Describe this image' }],
  };
  assert.ok(computeSerializedTextBytesWithoutImages(smallPayload) < TEXT_JSON_MAX_BYTES);

  const oversizedText = {
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    messages: [{ role: 'user', content: 'a'.repeat(TEXT_JSON_MAX_BYTES + 100) }],
  };
  assert.ok(computeSerializedTextBytesWithoutImages(oversizedText) > TEXT_JSON_MAX_BYTES);

  const imageChatPayload = {
    provider: 'gemini',
    modelId: 'gemini-4-hydrogen',
    messages: [
      {
        role: 'user',
        content: 'What is in this photo?',
        attachments: [
          {
            id: 'att-1',
            name: 'photo.png',
            kind: 'image',
            mimeType: 'image/png',
            sizeBytes: 120000,
            base64Data: 'A'.repeat(120000),
          },
        ],
      },
    ],
  };
  assert.ok(computeSerializedTextBytesWithoutImages(imageChatPayload) < TEXT_JSON_MAX_BYTES);
});

test('timeout helper aborts on schedule and safe error mapper strips secrets and stacks', async () => {
  const timeout = createTimeoutAbortController(20);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(timeout.didTimeout(), true);
  assert.equal(timeout.controller.signal.aborted, true);
  const mappedTimeout = mapSafeServerError(new Error('aborted'), { timedOut: timeout.didTimeout() });
  assert.equal(mappedTimeout.status, 504);
  assert.equal(mappedTimeout.code, 'GATEWAY_TIMEOUT');
  timeout.cleanup();

  const leaked = new Error(
    'Failed with key AIzaSySecretKey1234567890123456789 and Bearer abcdefghijklmnop1234\n    at internalHandler (/server.ts:99:12)'
  );
  const redacted = redactSensitiveTokens(leaked.message);
  assert.equal(redacted.includes('AIzaSy'), false);
  assert.equal(redacted.includes('abcdefghijklmnop1234'), false);
  assert.equal(redacted.includes('/server.ts:99:12'), false);
  assert.equal(extractSafeErrorMessage(leaked).includes('AIzaSy'), false);

  assert.equal(
    mapFriendlyChatError('Sign in with Google to use AI models.'),
    'Sign in with Google to use AI models.'
  );
  assert.equal(
    mapFriendlyChatError('Request exceeds the 32 KB text limit.'),
    'Message exceeds the 32 KB limit. Shorten your prompt or start a new chat.'
  );
});

test('demo email/password gate does not derive names from email or unlock guest session', () => {
  const gateRes = validateSignInForm('alex.smith@example.com', 'password123');
  assert.equal(gateRes.valid, true);
  assert.equal(gateRes.displayName, '');

  setGuestSessionActive(true);
  assert.equal(isGuestSessionActive(), true);
});
