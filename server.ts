import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Modality } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { createApiApp } from './server/apiApp.ts';
import {
  FirebaseTokenError,
  verifyFirebaseIdToken,
} from './server/middleware/firebaseAuth.ts';
import {
  LiveAuthMessageSchema,
  MAX_WS_FRAME_BYTES,
} from './server/middleware/requestValidation.ts';
import { checkWsConnectionRateLimit } from './server/middleware/sessionAndRateLimit.ts';
import { resolveEffectiveApiKey } from './server/services/aiService.ts';
import { createGeminiClient, mapGeminiError } from './server/providers/gemini/geminiAdapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = createApiApp();
  const port = Number(process.env.PORT) || 3000;
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.npm_lifecycle_event === 'start' ||
    process.argv.includes('--prod');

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
