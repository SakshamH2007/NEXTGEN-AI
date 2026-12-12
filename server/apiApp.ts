import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { buildToolSystemPrompt, extractSafeErrorMessage } from '../src/utils/aiLogic.ts';
import { trimContextMessages, validateProviderKeyFormat } from '../src/utils/validation.ts';
import {
  optionalFirebaseAuth,
  requireFirebaseAuth,
  type FirebaseAuthRequest,
} from './middleware/firebaseAuth.ts';
import {
  CanvasAssistSchema,
  ChatPayloadSchema,
  FileAnalyzeSchema,
  GenerateImageSchema,
  GenerateMusicSchema,
  GenerateTitleSchema,
  GenerateVideoSchema,
  MODEL_TIMEOUT_MS,
  StudyGenerateSchema,
  TEXT_JSON_MAX_BYTES,
  TranscribeAudioSchema,
  ValidateKeySchema,
  VerifyModelsSchema,
  createTimeoutAbortController,
  enforceChatTextBudget,
  mapSafeServerError,
} from './middleware/requestValidation.ts';
import {
  createDailyModelQuotaLimiter,
  createRateLimiter,
  ensureSessionToken,
  getSessionTokenFromRequest,
} from './middleware/sessionAndRateLimit.ts';
import { analyzeUploadedFile } from './services/attachmentService.ts';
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
} from './services/aiService.ts';
import {
  checkStudioServicesHealth,
  generateMusicTrack,
  generateOrAnimateVideo,
  generateOrEditImage,
  transcribeAudioClip,
} from './services/mediaService.ts';
import type {
  AttachmentInput,
  ChatRoleId,
  ProviderId,
  StreamEvent,
  ToolId,
} from '../src/shared/chatTypes.ts';

function resolveMapsBrowserKey(): string {
  const candidate =
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    '';
  if (!candidate || candidate.startsWith('MY_')) return '';
  return candidate;
}

/**
 * Wraps express.json so pre-parsed bodies in serverless runtimes (where the
 * incoming stream has already ended and req.body is populated) do not stall
 * waiting for stream 'end' events, while still enforcing byte limits.
 */
function createSafeJsonParser(limitBytes: number) {
  const parser = express.json({ limit: limitBytes });
  return (req: Request, res: Response, next: NextFunction): void => {
    const reqWithFlags = req as Request & { _body?: boolean; readableEnded?: boolean };
    if (reqWithFlags._body) {
      next();
      return;
    }
    if (reqWithFlags.readableEnded && req.body !== undefined) {
      try {
        const serialized = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
        if (Buffer.byteLength(serialized ?? '', 'utf8') > limitBytes) {
          res.status(413).json({
            code: 'PAYLOAD_TOO_LARGE',
            error: 'Request payload is too large (max 32 KB for text requests).',
          });
          return;
        }
        if (typeof req.body === 'string') {
          req.body = req.body.trim() ? (JSON.parse(req.body) as unknown) : {};
        }
      } catch {
        res.status(400).json({
          code: 'INVALID_JSON',
          error: 'Request body must be valid JSON.',
        });
        return;
      }
      reqWithFlags._body = true;
      next();
      return;
    }
    parser(req, res, next);
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const textJsonParser = createSafeJsonParser(TEXT_JSON_MAX_BYTES);
  const attachmentJsonParser = createSafeJsonParser(16 * 1024 * 1024);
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

  app.get(
    '/api/studio/health',
    readLimiter,
    optionalFirebaseAuth,
    async (req: FirebaseAuthRequest, res: Response) => {
      const sessionToken = getSessionTokenFromRequest(req);
      const summary = await checkStudioServicesHealth(sessionToken, Boolean(req.firebaseUser));
      res.json(summary);
    }
  );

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

  app.post(
    '/api/providers/validate',
    computeLimiter,
    textJsonParser,
    async (req: Request, res: Response) => {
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
    }
  );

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

  app.get(
    '/api/models',
    readLimiter,
    optionalFirebaseAuth,
    async (req: FirebaseAuthRequest, res: Response) => {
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
    }
  );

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
        req.off?.('close', handleClose);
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
        req.off?.('close', handleClose);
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
        res.status(400).json({
          code: 'MISSING_KEY',
          error: 'Gemini API key is not configured. Connect one in Settings.',
        });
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
        res.status(400).json({
          code: 'MISSING_KEY',
          error: 'Gemini API key is not configured. Connect one in Settings.',
        });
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
        res.status(400).json({
          code: 'MISSING_KEY',
          error: 'Gemini API key is not configured. Connect one in Settings.',
        });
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
        res.status(400).json({
          code: 'MISSING_KEY',
          error: 'Gemini API key is not configured. Connect one in Settings.',
        });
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
        res.off?.('close', handleAbort);
        req.off?.('close', handleAbort);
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
      res.setHeader('Content-Encoding', 'none');
      res.socket?.setNoDelay?.(true);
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
            message: 'The AI request timed out after 55 seconds. Please try again.',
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
        res.off?.('close', handleClose);
        req.off?.('close', handleClose);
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

  return app;
}
