import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { extractSafeErrorMessage } from '../../src/utils/aiLogic.ts';

export const TEXT_JSON_MAX_BYTES = 32 * 1024;
export const MAX_CHAT_MESSAGES = 24;
export const MAX_MESSAGE_CHARS = 12_000;
export const MAX_SYSTEM_PROMPT_CHARS = 4_000;
export const MAX_CANVAS_CHARS = 24_000;
export const MAX_STUDY_SOURCE_CHARS = 18_000;
export const MODEL_TIMEOUT_MS = 55_000;
export const MAX_WS_FRAME_BYTES = 64 * 1024;
export const ALLOWED_LIVE_VOICES = [
  'Zephyr',
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Aoede',
] as const;

export const AttachmentSchema = z
  .object({
    id: z.string().min(1).max(128),
    name: z.string().min(1).max(260),
    kind: z.enum(['image', 'document']),
    mimeType: z.string().min(1).max(120),
    sizeBytes: z.number().int().positive(),
    base64Data: z.string().max(12 * 1024 * 1024).default(''),
    extractedText: z.string().max(16_000).optional(),
  })
  .strict();

export const ChatPayloadSchema = z
  .object({
    conversationId: z.string().max(128).optional(),
    provider: z.enum(['gemini', 'openrouter']),
    modelId: z.string().min(1).max(180),
    toolId: z
      .enum([
        'chat',
        'writing',
        'coding',
        'summarizer',
        'translator',
        'brainstorming',
        'research',
        'document-analysis',
        'image-understanding',
      ])
      .optional(),
    rolePreset: z
      .enum(['general', 'architect', 'researcher', 'creative', 'concise'])
      .optional(),
    grounding: z
      .object({
        googleSearch: z.boolean().optional(),
        googleMaps: z.boolean().optional(),
        userLocation: z
          .object({
            latitude: z.number().min(-90).max(90),
            longitude: z.number().min(-180).max(180),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    toolOptions: z.record(z.string().max(64), z.string().max(500)).optional(),
    systemPrompt: z.string().max(MAX_SYSTEM_PROMPT_CHARS).optional(),
    messages: z
      .array(
        z
          .object({
            role: z.enum(['user', 'assistant', 'system']),
            content: z.string().max(MAX_MESSAGE_CHARS),
            attachments: z.array(AttachmentSchema).max(4).optional(),
          })
          .strict()
      )
      .min(1)
      .max(MAX_CHAT_MESSAGES),
  })
  .strict();

export const ValidateKeySchema = z
  .object({
    provider: z.enum(['gemini', 'openrouter']),
    apiKey: z.string().min(1).max(400),
  })
  .strict();

export const VerifyModelsSchema = z
  .object({
    provider: z.enum(['gemini', 'openrouter']).optional(),
    modelIds: z.array(z.string().min(1).max(180)).max(20).optional(),
    allowPaidProbe: z.boolean().optional(),
  })
  .strict();

export const GenerateTitleSchema = z
  .object({
    prompt: z.string().min(1).max(2000),
    provider: z.enum(['gemini', 'openrouter']).optional(),
  })
  .strict();

export const CanvasAssistSchema = z
  .object({
    action: z.enum(['rewrite', 'polish', 'summarize', 'expand', 'clean', 'custom']),
    content: z.string().min(1).max(MAX_CANVAS_CHARS),
    instruction: z.string().max(2000).optional(),
    provider: z.enum(['gemini', 'openrouter']).optional(),
    modelId: z.string().max(180).optional(),
  })
  .strict();

export const StudyGenerateSchema = z
  .object({
    topic: z.string().max(300).optional(),
    sourceText: z.string().max(MAX_STUDY_SOURCE_CHARS).optional(),
    cardCount: z.number().int().min(4).max(16).optional(),
    provider: z.enum(['gemini', 'openrouter']).optional(),
    modelId: z.string().max(180).optional(),
  })
  .strict();

export const FileAnalyzeSchema = z
  .object({
    fileName: z.string().min(1).max(260),
    mimeType: z.string().min(1).max(120),
    sizeBytes: z.number().int().positive(),
    base64Data: z.string().min(1).max(16 * 1024 * 1024),
  })
  .strict();

export const InlineImageSchema = z
  .object({
    mimeType: z.string().min(1).max(80),
    base64Data: z.string().min(1).max(12 * 1024 * 1024),
  })
  .strict()
  .optional();

export const GenerateImageSchema = z
  .object({
    prompt: z.string().min(1).max(4000),
    modelId: z
      .enum(['gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1', 'gemini-3-pro-image'])
      .optional(),
    aspectRatio: z.enum(['1:1', '16:9', '9:16', '4:3', '3:4']).optional(),
    imageSize: z.enum(['1K', '2K', '4K']).optional(),
    useSearchGrounding: z.boolean().optional(),
    referenceImage: InlineImageSchema,
  })
  .strict();

export const GenerateMusicSchema = z
  .object({
    prompt: z.string().min(1).max(4000),
    modelId: z.enum(['lyria-3-clip-preview', 'lyria-3-pro-preview']).default('lyria-3-clip-preview'),
    referenceImage: InlineImageSchema,
  })
  .strict();

export const GenerateVideoSchema = z
  .object({
    prompt: z.string().min(1).max(4000),
    aspectRatio: z.enum(['16:9', '9:16']).optional(),
    referenceImage: InlineImageSchema,
  })
  .strict();

export const TranscribeAudioSchema = z
  .object({
    audioBase64: z.string().min(1).max(16 * 1024 * 1024),
    mimeType: z.string().min(1).max(120),
    prompt: z.string().max(1000).optional(),
  })
  .strict();

export const LiveAuthMessageSchema = z
  .object({
    type: z.literal('auth'),
    idToken: z.string().min(1).max(8192),
    sessionToken: z.string().max(128).optional().nullable(),
    voice: z.enum(ALLOWED_LIVE_VOICES).optional(),
    systemInstruction: z.string().max(2000).optional(),
  })
  .strict();

export function computeSerializedTextBytesWithoutImages(body: unknown): number {
  if (!body || typeof body !== 'object') return 0;
  try {
    const clone = JSON.stringify(body, (key, value) => {
      if (key === 'base64Data' && typeof value === 'string') {
        return '';
      }
      return value;
    });
    return Buffer.byteLength(clone, 'utf8');
  } catch {
    return TEXT_JSON_MAX_BYTES + 1;
  }
}

export function enforceChatTextBudget(
  maxTextBytes: number = TEXT_JSON_MAX_BYTES
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const textBytes = computeSerializedTextBytesWithoutImages(req.body);
    if (textBytes > maxTextBytes) {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        error: `Request exceeds the ${Math.round(maxTextBytes / 1024)} KB text limit. Shorten your message or start a new chat.`,
      });
      return;
    }
    next();
  };
}

export function createTimeoutAbortController(
  timeoutMs: number = MODEL_TIMEOUT_MS,
  parentSignals: Array<AbortSignal | undefined> = []
): {
  controller: AbortController;
  didTimeout: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('Request timed out'));
  }, timeoutMs);

  const listeners: Array<{ signal: AbortSignal; fn: () => void }> = [];
  for (const sig of parentSignals) {
    if (!sig) continue;
    if (sig.aborted) {
      controller.abort(sig.reason);
      break;
    }
    const fn = () => controller.abort(sig.reason);
    sig.addEventListener('abort', fn, { once: true });
    listeners.push({ signal: sig, fn });
  }

  return {
    controller,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      for (const { signal, fn } of listeners) {
        signal.removeEventListener('abort', fn);
      }
    },
  };
}

export function mapSafeServerError(
  err: unknown,
  options: { timedOut?: boolean; fallbackStatus?: number } = {}
): { status: number; code: string; message: string } {
  if (options.timedOut) {
    return {
      status: 504,
      code: 'GATEWAY_TIMEOUT',
      message: 'The AI request timed out after 55 seconds. Please try again.',
    };
  }
  const safeMsg = extractSafeErrorMessage(err);
  const lower = safeMsg.toLowerCase();
  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('quota')) {
    return { status: 429, code: 'RATE_LIMITED', message: safeMsg };
  }
  if (lower.includes('timed out') || lower.includes('timeout')) {
    return {
      status: 504,
      code: 'GATEWAY_TIMEOUT',
      message: 'The AI request timed out. Please try again.',
    };
  }
  return {
    status: options.fallbackStatus ?? 502,
    code: 'PROVIDER_ERROR',
    message: safeMsg,
  };
}
