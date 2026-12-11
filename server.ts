import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Modality } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { buildToolSystemPrompt, extractSafeErrorMessage } from './src/utils/aiLogic.ts';
import { trimContextMessages, validateProviderKeyFormat } from './src/utils/validation.ts';
import {
  FirebaseTokenError,
  optionalFirebaseAuth,
  requireFirebaseAuth,
  verifyFirebaseIdToken,
  type FirebaseAuthRequest,
} from './server/middleware/firebaseAuth.ts';
import {
  CanvasAssistSchema,
  ChatPayloadSchema,
  FileAnalyzeSchema,
  GenerateImageSchema,
  GenerateMusicSchema,
  GenerateTitleSchema,
  GenerateVideoSchema,
  LiveAuthMessageSchema,
  MAX_WS_FRAME_BYTES,
  MODEL_TIMEOUT_MS,
  StudyGenerateSchema,
  TEXT_JSON_MAX_BYTES,
  TranscribeAudioSchema,
  ValidateKeySchema,
  VerifyModelsSchema,
  createTimeoutAbortController,
  enforceChatTextBudget,
  mapSafeServerError,
} from './server/middleware/requestValidation.ts';
import {
  checkWsConnectionRateLimit,
  createDailyModelQuotaLimiter,
  createRateLimiter,
  ensureSessionToken,
  getSessionTokenFromRequest,
} from './server/middleware/sessionAndRateLimit.ts';
import { analyzeUploadedFile } from './server/services/attachmentService.ts';
import {
  disconnectSessionKey,
  executeChat,
  generateStudyDeckWithAI,
  generateTopicTitleWithAI,
  getProviderStatuses,
  getPublicServerStatus,
  listAllModels,
  resolveEffectiveApiKey,
  runCanvasAssist,
  streamChat,
  validateAndStoreSessionKey,
  verifyAllModels,
} from './server/services/aiService.ts';
import { createGeminiClient, mapGeminiError } from './server/providers/gemini/geminiAdapter.ts';
import {
  checkStudioServicesHealth,
  generateMusicTrack,
  generateOrAnimateVideo,
  generateOrEditImage,
  transcribeAudioClip,
} from './server/services/mediaService.ts';
import type {
  AttachmentInput,
  ChatRoleId,
  ProviderId,
  StreamEvent,
  ToolId,
} from './src/shared/chatTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveMapsBrowserKey(): string {
  const candidate =
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    '';
  if (!candidate || candidate.startsWith('MY_')) return '';
  return candidate;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    process.argv.includes('--prod');

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const textJsonParser = express.json({ limit: TEXT_JSON_MAX_BYTES });
  const attachmentJsonParser = express.json({ limit: '16mb' });
  const readLimiter = createRateLimiter(120, 60_000);
  const computeLimiter = createRateLimiter(45, 60_000);
  const dailyModelQuotaLimiter = createDailyModelQuotaLimiter(120);

  app.get('/api/health', readLimiter, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.get('/api/status', readLimiter, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const sessionToken = getSessionTokenFromRequest(req);
    res.json(getPublicServerStatus(sessionToken));
  });

  app.get('/api/studio/health', readLimiter, optionalFirebaseAuth, async (req: FirebaseAuthRequest, res: Response) => {
    const sessionToken = getSessionTokenFromRequest(req);
    const summary = await checkStudioServicesHealth(sessionToken, Boolean(req.firebaseUser));
    res.json(summary);
  });

  app.get('/api/maps/config', readLimiter, (_req: Request, res: Response) => {
    const apiKey = resolveMapsBrowserKey();
    res.json({
      apiKey,
      configured: Boolean(apiKey),
    });
  });

  app.get('/api/providers', readLimiter, (req: Request, res: Response) => {
    const existing = getSessionTokenFromRequest(req);
    const sessionToken = ensureSessionToken(existing);
    res.json({
      sessionToken,
      providers: getProviderStatuses(sessionToken),
    });
  });

  app.post('/api/providers/validate', computeLimiter, textJsonParser, async (req: Request, res: Response) => {
    const parsed = ValidateKeySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        valid: false,
        message: 'Invalid provider or API key payload.',
      });
      return;
    }

    const { provider, apiKey } = parsed.data;
    const formatCheck = validateProviderKeyFormat(provider, apiKey);
    if (!formatCheck.valid) {
      res.status(400).json({
        valid: false,
        message: formatCheck.reason || 'API key format is invalid.',
      });
      return;
    }

    const sessionToken = ensureSessionToken(getSessionTokenFromRequest(req));
    const result = await validateAndStoreSessionKey(sessionToken, provider, apiKey);

    res.status(result.valid ? 200 : 400).json({
      ...result,
      sessionToken,
      providers: getProviderStatuses(sessionToken),
    });
  });

  app.delete('/api/providers/:provider', computeLimiter, (req: Request, res: Response) => {
    const providerParam = req.params.provider;
    if (providerParam !== 'gemini' && providerParam !== 'openrouter') {
      res.status(400).json({ error: 'Unknown provider.' });
      return;
    }
    const sessionToken = getSessionTokenFromRequest(req);
    disconnectSessionKey(sessionToken, providerParam as ProviderId);
    res.json({
      ok: true,
      providers: getProviderStatuses(sessionToken),
    });
  });

  app.get('/api/models', readLimiter, optionalFirebaseAuth, async (req: FirebaseAuthRequest, res: Response) => {
    try {
      const sessionToken = getSessionTokenFromRequest(req);
      const providerQuery = req.query.provider;
      const filter =
        providerQuery === 'gemini' || providerQuery === 'openrouter'
          ? (providerQuery as ProviderId)
          : undefined;
      const models = await listAllModels(sessionToken, filter);
      res.json({
        models,
        providers: getProviderStatuses(sessionToken),
      });
    } catch (err) {
      const safe = mapSafeServerError(err, { fallbackStatus: 500 });
      res.status(safe.status).json({
        code: safe.code,
        error: safe.message,
      });
    }
  });

  app.post(
    '/api/models/verify',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    textJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = VerifyModelsSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid verification request payload.' });
        return;
      }

      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      try {
        const sessionToken = getSessionTokenFromRequest(req);
        const models = await Promise.race([
          verifyAllModels(
            sessionToken,
            parsed.data.provider,
            parsed.data.modelIds,
            Boolean(parsed.data.allowPaidProbe)
          ),
          new Promise<never>((_, reject) => {
            timeout.controller.signal.addEventListener(
              'abort',
              () => reject(new Error('Request timed out')),
              { once: true }
            );
          }),
        ]);
        res.json({
          models,
          providers: getProviderStatuses(sessionToken),
        });
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({
          code: safe.code,
          error: safe.message,
        });
      } finally {
        timeout.cleanup();
      }
    }
  );

  app.post(
    '/api/titles/generate',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    textJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = GenerateTitleSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid title generation request.' });
        return;
      }
      try {
        const sessionToken = getSessionTokenFromRequest(req);
        const result = await generateTopicTitleWithAI(
          sessionToken,
          parsed.data.prompt,
          parsed.data.provider
        );
        res.json(result);
      } catch (err) {
        const safe = mapSafeServerError(err, { fallbackStatus: 500 });
        res.status(safe.status).json({ code: safe.code, error: safe.message });
      }
    }
  );

  app.post(
    '/api/canvas/assist',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    textJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = CanvasAssistSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid canvas AI assist request.' });
        return;
      }

      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      const handleClose = () => {
        if (!res.writableFinished) timeout.controller.abort();
      };
      req.on('close', handleClose);

      try {
        const sessionToken = getSessionTokenFromRequest(req);
        const result = await runCanvasAssist(sessionToken, {
          action: parsed.data.action,
          content: parsed.data.content,
          instruction: parsed.data.instruction,
          provider: parsed.data.provider,
          modelId: parsed.data.modelId,
          signal: timeout.controller.signal,
        });
        res.json(result);
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({ code: safe.code, error: safe.message });
      } finally {
        timeout.cleanup();
      }
    }
  );

  app.post(
    '/api/study/generate',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    textJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = StudyGenerateSchema.safeParse(req.body ?? {});
      if (!parsed.success || (!parsed.data.topic?.trim() && !parsed.data.sourceText?.trim())) {
        res.status(400).json({
          code: 'INVALID_REQUEST',
          error: 'Provide a topic or conversation text to generate flashcards.',
        });
        return;
      }

      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      const handleClose = () => {
        if (!res.writableFinished) timeout.controller.abort();
      };
      req.on('close', handleClose);

      try {
        const sessionToken = getSessionTokenFromRequest(req);
        const deck = await generateStudyDeckWithAI(sessionToken, {
          topic: parsed.data.topic,
          sourceText: parsed.data.sourceText,
          cardCount: parsed.data.cardCount,
          provider: parsed.data.provider,
          modelId: parsed.data.modelId,
          signal: timeout.controller.signal,
        });
        res.json(deck);
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({ code: safe.code, error: safe.message });
      } finally {
        timeout.cleanup();
      }
    }
  );

  app.post(
    '/api/files/analyze',
    computeLimiter,
    requireFirebaseAuth,
    attachmentJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = FileAnalyzeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'INVALID_REQUEST',
          error: 'Invalid file upload request. Ensure file size and metadata are valid.',
        });
        return;
      }

      try {
        const analyzed = await analyzeUploadedFile(parsed.data);
        res.json({ attachment: analyzed });
      } catch (err) {
        res.status(400).json({
          code: 'INVALID_FILE',
          error: extractSafeErrorMessage(err),
        });
      }
    }
  );

  // Multimodal Studio: Image Creation & Editing
  app.post(
    '/api/media/image',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    attachmentJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = GenerateImageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid image generation request payload.' });
        return;
      }
      const sessionToken = getSessionTokenFromRequest(req);
      const { apiKey } = resolveEffectiveApiKey('gemini', sessionToken);
      if (!apiKey) {
        res.status(400).json({ code: 'MISSING_KEY', error: 'Gemini API key is not configured. Connect one in Settings.' });
        return;
      }
      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      try {
        const result = await generateOrEditImage({
          apiKey,
          prompt: parsed.data.prompt,
          modelId: parsed.data.modelId,
          aspectRatio: parsed.data.aspectRatio,
          imageSize: parsed.data.imageSize,
          useSearchGrounding: parsed.data.useSearchGrounding,
          referenceImage: parsed.data.referenceImage,
          signal: timeout.controller.signal,
        });
        res.json(result);
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({ code: safe.code, error: safe.message });
      } finally {
        timeout.cleanup();
      }
    }
  );

  // Multimodal Studio: Music Generation
  app.post(
    '/api/media/music',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    attachmentJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = GenerateMusicSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid music generation request payload.' });
        return;
      }
      const sessionToken = getSessionTokenFromRequest(req);
      const { apiKey } = resolveEffectiveApiKey('gemini', sessionToken);
      if (!apiKey) {
        res.status(400).json({ code: 'MISSING_KEY', error: 'Gemini API key is not configured. Connect one in Settings.' });
        return;
      }
      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      try {
        const result = await generateMusicTrack({
          apiKey,
          prompt: parsed.data.prompt,
          modelId: parsed.data.modelId,
          referenceImage: parsed.data.referenceImage,
          signal: timeout.controller.signal,
        });
        res.json(result);
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({ code: safe.code, error: safe.message });
      } finally {
        timeout.cleanup();
      }
    }
  );

  // Multimodal Studio: Video Generation & Image Animation
  app.post(
    '/api/media/video',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    attachmentJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = GenerateVideoSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid video generation request payload.' });
        return;
      }
      const sessionToken = getSessionTokenFromRequest(req);
      const { apiKey } = resolveEffectiveApiKey('gemini', sessionToken);
      if (!apiKey) {
        res.status(400).json({ code: 'MISSING_KEY', error: 'Gemini API key is not configured. Connect one in Settings.' });
        return;
      }
      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      try {
        const result = await Promise.race([
          generateOrAnimateVideo({
            apiKey,
            prompt: parsed.data.prompt,
            aspectRatio: parsed.data.aspectRatio,
            referenceImage: parsed.data.referenceImage,
          }),
          new Promise<never>((_, reject) => {
            timeout.controller.signal.addEventListener(
              'abort',
              () => reject(new Error('Request timed out')),
              { once: true }
            );
          }),
        ]);
        res.json(result);
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({ code: safe.code, error: safe.message });
      } finally {
        timeout.cleanup();
      }
    }
  );

  // Audio Transcription
  app.post(
    '/api/audio/transcribe',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    attachmentJsonParser,
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = TranscribeAudioSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ code: 'INVALID_REQUEST', error: 'Invalid audio transcription payload.' });
        return;
      }
      const sessionToken = getSessionTokenFromRequest(req);
      const { apiKey } = resolveEffectiveApiKey('gemini', sessionToken);
      if (!apiKey) {
        res.status(400).json({ code: 'MISSING_KEY', error: 'Gemini API key is not configured. Connect one in Settings.' });
        return;
      }
      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      try {
        const result = await transcribeAudioClip({
          apiKey,
          audioBase64: parsed.data.audioBase64,
          mimeType: parsed.data.mimeType,
          prompt: parsed.data.prompt,
          signal: timeout.controller.signal,
        });
        res.json(result);
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({ code: safe.code, error: safe.message });
      } finally {
        timeout.cleanup();
      }
    }
  );

  app.post(
    '/api/chat',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    attachmentJsonParser,
    enforceChatTextBudget(TEXT_JSON_MAX_BYTES),
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = ChatPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'INVALID_REQUEST',
          error: 'Invalid chat payload. Check model, provider, message limits, and fields.',
        });
        return;
      }

      const sessionToken = getSessionTokenFromRequest(req);
      const { provider, modelId, toolId, rolePreset, grounding, toolOptions, systemPrompt, messages } =
        parsed.data;
      const baseSystem = buildToolSystemPrompt(
        toolId as ToolId | undefined,
        toolOptions,
        rolePreset as ChatRoleId | undefined
      );
      const effectiveSystem = systemPrompt?.trim()
        ? `${baseSystem}\n\n${systemPrompt.trim()}`
        : baseSystem;
      const trimmedMessages = trimContextMessages(messages);

      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      const handleAbort = () => {
        if (!res.writableFinished) {
          timeout.controller.abort();
        }
      };
      res.on('close', handleAbort);
      req.on('close', handleAbort);

      try {
        const result = await executeChat(provider, sessionToken, {
          modelId,
          systemPrompt: effectiveSystem,
          grounding: provider === 'gemini' ? grounding : undefined,
          messages: trimmedMessages.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments as AttachmentInput[] | undefined,
          })),
          signal: timeout.controller.signal,
        });

        res.json({
          text: result.text,
          provider,
          modelId,
          resolvedModelId: result.resolvedModelId,
          groundingSources: result.groundingSources,
          searchQueries: result.searchQueries,
        });
      } catch (err) {
        const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
        res.status(safe.status).json({
          code: safe.code,
          error: safe.message,
        });
      } finally {
        timeout.cleanup();
      }
    }
  );

  app.post(
    '/api/chat/stream',
    computeLimiter,
    requireFirebaseAuth,
    dailyModelQuotaLimiter,
    attachmentJsonParser,
    enforceChatTextBudget(TEXT_JSON_MAX_BYTES),
    async (req: FirebaseAuthRequest, res: Response) => {
      const parsed = ChatPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          code: 'INVALID_REQUEST',
          error: 'Invalid streaming chat payload. Check message count, length, and fields.',
        });
        return;
      }

      const sessionToken = getSessionTokenFromRequest(req);
      const { provider, modelId, toolId, rolePreset, grounding, toolOptions, systemPrompt, messages } =
        parsed.data;
      const baseSystem = buildToolSystemPrompt(
        toolId as ToolId | undefined,
        toolOptions,
        rolePreset as ChatRoleId | undefined
      );
      const effectiveSystem = systemPrompt?.trim()
        ? `${baseSystem}\n\n${systemPrompt.trim()}`
        : baseSystem;
      const trimmedMessages = trimContextMessages(messages);

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const writeEvent = (event: StreamEvent) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      };

      const timeout = createTimeoutAbortController(MODEL_TIMEOUT_MS);
      let clientClosed = false;
      const handleClose = () => {
        if (!res.writableFinished) {
          clientClosed = true;
          timeout.controller.abort();
        }
      };
      res.on('close', handleClose);
      req.on('close', handleClose);

      try {
        writeEvent({ type: 'meta', provider, modelId });
        writeEvent({
          type: 'activity',
          activity: {
            kind: 'understanding',
            title: 'Understanding your question',
            status: 'active',
          },
        });

        const result = await streamChat(
          provider,
          sessionToken,
          {
            modelId,
            systemPrompt: effectiveSystem,
            grounding: provider === 'gemini' ? grounding : undefined,
            messages: trimmedMessages.map((m) => ({
              role: m.role,
              content: m.content,
              attachments: m.attachments as AttachmentInput[] | undefined,
            })),
            signal: timeout.controller.signal,
          },
          {
            onMeta: (meta) => {
              if (
                !clientClosed &&
                (meta.resolvedModelId || meta.groundingSources || meta.searchQueries)
              ) {
                writeEvent({
                  type: 'meta',
                  provider,
                  modelId,
                  resolvedModelId: meta.resolvedModelId,
                  groundingSources: meta.groundingSources,
                  searchQueries: meta.searchQueries,
                });
              }
            },
            onActivity: (activity) => {
              if (!clientClosed) {
                writeEvent({
                  type: 'activity',
                  activity,
                });
              }
            },
            onDelta: (text) => {
              if (!clientClosed) {
                writeEvent({ type: 'delta', text });
              }
            },
          }
        );

        if (timeout.didTimeout() && !clientClosed) {
          writeEvent({
            type: 'error',
            code: 'GATEWAY_TIMEOUT',
            message: 'The AI request timed out after 60 seconds. Please try again.',
          });
          res.end();
          return;
        }

        if (!clientClosed) {
          writeEvent({
            type: 'done',
            fullText: result.text,
            provider,
            modelId,
            resolvedModelId: result.resolvedModelId,
            groundingSources: result.groundingSources,
            searchQueries: result.searchQueries,
          });
          res.end();
        }
      } catch (err) {
        if (!clientClosed) {
          const safe = mapSafeServerError(err, { timedOut: timeout.didTimeout(), fallbackStatus: 502 });
          writeEvent({
            type: 'error',
            code: safe.code,
            message: safe.message,
          });
          res.end();
        }
      } finally {
        timeout.cleanup();
      }
    }
  );

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'API endpoint not found.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const bodyErr = err as { type?: string; status?: number };
    if (bodyErr?.type === 'entity.too.large' || bodyErr?.status === 413) {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload is too large (max 32 KB for text requests).',
      });
      return;
    }
    if (bodyErr?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({
        code: 'INVALID_JSON',
        error: 'Request body must be valid JSON.',
      });
      return;
    }
    const safe = mapSafeServerError(err, { fallbackStatus: 500 });
    res.status(safe.status).json({
      code: safe.code,
      error: safe.message,
    });
  });

  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: {
          server: httpServer,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(500).send('Production build not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`NEXTGEN AI server running on http://0.0.0.0:${port} (${isProd ? 'prod' : 'dev'})`);
  });

  // WebSocket bridge for Gemini 3.8 Live bidirectional audio sessions (/ws/live)
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_FRAME_BYTES });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', 'http://localhost');
      if (parsedUrl.pathname !== '/ws/live') {
        return;
      }
      if (!checkWsConnectionRateLimit(request.socket.remoteAddress)) {
        socket.write('HTTP/1.1 429 Too Many Requests\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<ReturnType<typeof createGeminiClient>['live']['connect']>> | null =
      null;
    let authenticated = false;
    let connecting = false;
    let closed = false;

    const sendToClient = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const authTimeout = setTimeout(() => {
      if (!authenticated && !closed) {
        sendToClient({
          type: 'error',
          message: 'Google sign-in handshake timed out. Please reconnect.',
        });
        clientWs.close();
      }
    }, 5_000);

    clientWs.on('message', async (raw) => {
      if (closed) return;
      let msg: {
        type?: unknown;
        data?: unknown;
        text?: unknown;
        idToken?: unknown;
        sessionToken?: unknown;
        voice?: unknown;
        systemInstruction?: unknown;
      };
      try {
        msg = JSON.parse(raw.toString()) as typeof msg;
      } catch {
        return;
      }

      if (!authenticated) {
        if (connecting) return;
        const parsedAuth = LiveAuthMessageSchema.safeParse(msg);
        if (!parsedAuth.success) {
          clearTimeout(authTimeout);
          sendToClient({
            type: 'error',
            message: 'Sign in with Google to use Live Voice.',
          });
          clientWs.close();
          return;
        }
        connecting = true;
        try {
          await verifyFirebaseIdToken(parsedAuth.data.idToken);
        } catch (err) {
          clearTimeout(authTimeout);
          const friendlyMsg =
            err instanceof FirebaseTokenError
              ? err.message
              : 'Sign in with Google to use Live Voice.';
          sendToClient({ type: 'error', message: friendlyMsg });
          clientWs.close();
          return;
        }

        const voiceName = parsedAuth.data.voice || 'Zephyr';
        const systemInstruction =
          parsedAuth.data.systemInstruction?.trim() ||
          'You are NEXTGEN AI, a crisp, friendly, helpful real-time voice assistant. Keep spoken answers natural and concise.';
        const { apiKey } = resolveEffectiveApiKey('gemini', parsedAuth.data.sessionToken ?? null);
        if (!apiKey) {
          clearTimeout(authTimeout);
          sendToClient({
            type: 'error',
            message: 'Gemini API key is not configured on the server.',
          });
          clientWs.close();
          return;
        }

        try {
          const ai = createGeminiClient(apiKey);
          liveSession = await ai.live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                authenticated = true;
                clearTimeout(authTimeout);
                sendToClient({ type: 'ready', model: 'gemini-3.8-live', voice: voiceName });
              },
              onmessage: (liveMsg) => {
                const serverContent = liveMsg.serverContent;
                if (!serverContent) return;

                if (serverContent.interrupted) {
                  sendToClient({ type: 'interrupted' });
                }
                if (serverContent.inputTranscription?.text) {
                  sendToClient({
                    type: 'input_transcript',
                    text: serverContent.inputTranscription.text,
                  });
                }
                if (serverContent.outputTranscription?.text) {
                  sendToClient({
                    type: 'output_transcript',
                    text: serverContent.outputTranscription.text,
                  });
                }
                const parts = serverContent.modelTurn?.parts ?? [];
                for (const part of parts) {
                  if (part.inlineData?.data) {
                    sendToClient({
                      type: 'audio',
                      data: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                    });
                  }
                }
                if (serverContent.turnComplete) {
                  sendToClient({ type: 'turn_complete' });
                }
              },
              onerror: (err) => {
                const mapped = mapGeminiError(err, 'gemini-3.8-live');
                sendToClient({
                  type: 'error',
                  message: mapped.message,
                });
              },
              onclose: (closeEv?: { code?: number; reason?: string }) => {
                const reason =
                  closeEv && typeof closeEv.reason === 'string' && closeEv.reason.trim()
                    ? closeEv.reason.trim()
                    : undefined;
                sendToClient({ type: 'closed', ...(reason ? { reason } : {}) });
              },
            },
          });
        } catch (err) {
          clearTimeout(authTimeout);
          sendToClient({
            type: 'error',
            message: mapGeminiError(err, 'gemini-3.8-live').message,
          });
          clientWs.close();
        }
        return;
      }

      if (!liveSession) return;
      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        liveSession.sendRealtimeInput({
          audio: {
            data: msg.data,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        liveSession.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: msg.text.slice(0, 4000) }] }],
          turnComplete: true,
        });
      }
    });

    clientWs.on('close', () => {
      closed = true;
      clearTimeout(authTimeout);
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEXTGEN AI server:', err);
  process.exit(1);
});
