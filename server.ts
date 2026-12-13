import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  createImageForUser,
  createRunForSession,
  createSessionForUser,
  deleteImageForUser,
  deleteSessionForUser,
  getOrCreateShortcutProfile,
  getOrCreateUser,
  listImagesForUser,
  listRunsForSession,
  listSessionsForUid,
  updateSessionForUser,
  upsertShortcutProfile,
} from './src/db/queries.ts';
import {
  ALLOWED_ASPECT_RATIOS,
  ALLOWED_IMAGE_SIZES,
  ALLOWED_TEXT_MODELS,
  formatGeminiError,
  getGeminiClient,
  ThinkingLevel,
  type TextModelId,
} from './src/lib/gemini-server.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '20mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// PostgreSQL Cloud SQL Authenticated Routes
// ---------------------------------------------------------------------------

app.get('/api/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    await getOrCreateUser(
      user.uid,
      user.email ?? '',
      typeof user.name === 'string' ? user.name : '',
      typeof user.picture === 'string' ? user.picture : '',
    );
    const sessions = await listSessionsForUid(user.uid);
    res.json({ sessions });
  } catch (error) {
    console.error('GET /api/sessions failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load sessions.' });
  }
});

app.post('/api/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    const dbUser = await getOrCreateUser(
      user.uid,
      user.email ?? '',
      typeof user.name === 'string' ? user.name : '',
      typeof user.picture === 'string' ? user.picture : '',
    );
    const { title, mode, defaultModel, systemInstruction } = req.body ?? {};
    const session = await createSessionForUser(dbUser.id, {
      title: typeof title === 'string' && title.trim() ? title.trim() : 'Untitled Workbench',
      mode: mode === 'image' ? 'image' : 'workbench',
      defaultModel: ALLOWED_TEXT_MODELS.includes(defaultModel) ? defaultModel : 'gemini-4-hydrogen',
      systemInstruction: typeof systemInstruction === 'string' ? systemInstruction : '',
    });
    res.status(201).json({ session });
  } catch (error) {
    console.error('POST /api/sessions failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create session.' });
  }
});

app.patch('/api/sessions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const { title, defaultModel, systemInstruction, isPinned } = req.body ?? {};
    const session = await updateSessionForUser(dbUser.id, sessionId, {
      title: typeof title === 'string' ? title : undefined,
      defaultModel: ALLOWED_TEXT_MODELS.includes(defaultModel) ? defaultModel : undefined,
      systemInstruction: typeof systemInstruction === 'string' ? systemInstruction : undefined,
      isPinned: typeof isPinned === 'boolean' ? isPinned : undefined,
    });
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json({ session });
  } catch (error) {
    console.error('PATCH /api/sessions/:id failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update session.' });
  }
});

app.delete('/api/sessions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const deleted = await deleteSessionForUser(dbUser.id, sessionId);
    if (!deleted) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/sessions/:id failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete session.' });
  }
});

app.get('/api/sessions/:id/runs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const runs = await listRunsForSession(dbUser.id, sessionId);
    res.json({ runs });
  } catch (error) {
    console.error('GET /api/sessions/:id/runs failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load runs.' });
  }
});

app.post('/api/sessions/:id/runs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params.id);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const {
      role,
      content,
      thoughtSummary,
      model,
      thinkingLevel,
      searchGrounded,
      groundingSources,
      attachedContext,
      latencyMs,
    } = req.body ?? {};
    if (role !== 'user' && role !== 'model') {
      res.status(400).json({ error: 'Role must be user or model.' });
      return;
    }
    if (typeof content !== 'string') {
      res.status(400).json({ error: 'Content must be a string.' });
      return;
    }
    const run = await createRunForSession(dbUser.id, sessionId, {
      role,
      content,
      thoughtSummary: typeof thoughtSummary === 'string' ? thoughtSummary : '',
      model: typeof model === 'string' ? model : 'gemini-4-hydrogen',
      thinkingLevel: typeof thinkingLevel === 'string' ? thinkingLevel : '',
      searchGrounded: Boolean(searchGrounded),
      groundingSourcesJson: JSON.stringify(Array.isArray(groundingSources) ? groundingSources : []),
      attachedContextJson: JSON.stringify(Array.isArray(attachedContext) ? attachedContext : []),
      latencyMs: typeof latencyMs === 'number' ? Math.max(0, Math.round(latencyMs)) : 0,
    });
    res.status(201).json({ run });
  } catch (error) {
    console.error('POST /api/sessions/:id/runs failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save run.' });
  }
});

app.get('/api/images', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const images = await listImagesForUser(dbUser.id);
    res.json({ images });
  } catch (error) {
    console.error('GET /api/images failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load images.' });
  }
});

app.delete('/api/images/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const imageId = Number(req.params.id);
    if (!Number.isInteger(imageId) || imageId <= 0) {
      res.status(400).json({ error: 'Invalid image ID.' });
      return;
    }
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const deleted = await deleteImageForUser(dbUser.id, imageId);
    if (!deleted) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/images/:id failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to delete image.' });
  }
});

app.get('/api/shortcuts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const profile = await getOrCreateShortcutProfile(dbUser.id);
    res.json({ profile });
  } catch (error) {
    console.error('GET /api/shortcuts failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load shortcuts.' });
  }
});

app.put('/api/shortcuts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    const dbUser = await getOrCreateUser(user.uid, user.email ?? '');
    const {
      summonShortcut,
      paletteShortcut,
      drawerShortcut,
      newPromptShortcut,
      thinkingShortcut,
      compactModeDefault,
      alwaysOnTop,
      launchAtLogin,
    } = req.body ?? {};
    const profile = await upsertShortcutProfile(dbUser.id, {
      summonShortcut: typeof summonShortcut === 'string' ? summonShortcut : undefined,
      paletteShortcut: typeof paletteShortcut === 'string' ? paletteShortcut : undefined,
      drawerShortcut: typeof drawerShortcut === 'string' ? drawerShortcut : undefined,
      newPromptShortcut: typeof newPromptShortcut === 'string' ? newPromptShortcut : undefined,
      thinkingShortcut: typeof thinkingShortcut === 'string' ? thinkingShortcut : undefined,
      compactModeDefault: typeof compactModeDefault === 'boolean' ? compactModeDefault : undefined,
      alwaysOnTop: typeof alwaysOnTop === 'boolean' ? alwaysOnTop : undefined,
      launchAtLogin: typeof launchAtLogin === 'boolean' ? launchAtLogin : undefined,
    });
    res.json({ profile });
  } catch (error) {
    console.error('PUT /api/shortcuts failed:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update shortcuts.' });
  }
});

// ---------------------------------------------------------------------------
// Server-Side Gemini AI Routes (@google/genai)
// ---------------------------------------------------------------------------

interface IncomingMessage {
  role: 'user' | 'model';
  content: string;
}

app.post('/api/gemini/stream', async (req, res) => {
  const {
    model: requestedModel,
    messages,
    prompt,
    systemInstruction,
    highThinking,
    searchGrounding,
    attachedContexts,
    inlineImage,
  } = req.body ?? {};

  const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!trimmedPrompt && !inlineImage) {
    res.status(400).json({ error: 'Prompt or image input is required.' });
    return;
  }

  // Enforce exact model selection rules:
  // - High Thinking forces gemini-4-carbon with ThinkingLevel.HIGH and NO maxOutputTokens
  // - Search Grounding routes through gemini-4-hydrogen with googleSearch tool
  let activeModel: TextModelId = ALLOWED_TEXT_MODELS.includes(requestedModel)
    ? requestedModel
    : 'gemini-4-hydrogen';

  if (highThinking) {
    activeModel = 'gemini-4-carbon';
  } else if (searchGrounding) {
    activeModel = 'gemini-4-hydrogen';
  }

  // Build context prefix from attached Google Workspace items
  let enrichedPrompt = trimmedPrompt;
  if (Array.isArray(attachedContexts) && attachedContexts.length > 0) {
    const contextBlock = attachedContexts
      .slice(0, 8)
      .map(
        (ctx: { service?: string; title?: string; content?: string }) =>
          `[${ctx.service ?? 'Workspace'}: ${ctx.title ?? 'Untitled'}]\n${(ctx.content ?? '').slice(0, 6000)}`,
      )
      .join('\n\n---\n\n');
    enrichedPrompt = `Attached Google Workspace Context:\n${contextBlock}\n\nUser Prompt:\n${trimmedPrompt}`;
  }

  const history: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> = [];
  if (Array.isArray(messages)) {
    for (const msg of messages.slice(-16) as IncomingMessage[]) {
      if ((msg.role === 'user' || msg.role === 'model') && typeof msg.content === 'string' && msg.content.trim()) {
        history.push({
          role: msg.role,
          parts: [{ text: msg.content }],
        });
      }
    }
  }

  const currentParts: Array<Record<string, unknown>> = [];
  if (
    inlineImage &&
    typeof inlineImage.data === 'string' &&
    typeof inlineImage.mimeType === 'string'
  ) {
    currentParts.push({
      inlineData: {
        data: inlineImage.data,
        mimeType: inlineImage.mimeType,
      },
    });
  }
  currentParts.push({ text: enrichedPrompt || 'Analyze the attached image.' });
  history.push({ role: 'user', parts: currentParts });

  const config: Record<string, unknown> = {};
  if (typeof systemInstruction === 'string' && systemInstruction.trim()) {
    config.systemInstruction = systemInstruction.trim();
  }
  if (highThinking) {
    config.thinkingConfig = {
      thinkingLevel: ThinkingLevel.HIGH,
      includeThoughts: true,
    };
  }
  if (searchGrounding && !highThinking) {
    config.tools = [{ googleSearch: {} }];
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, payload: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const startedAt = Date.now();
  try {
    const ai = getGeminiClient();
    const stream = await ai.models.generateContentStream({
      model: activeModel,
      contents: history as never,
      config: config as never,
    });

    const groundingMap = new Map<string, { title: string; uri: string }>();

    for await (const chunk of stream) {
      const candidate = chunk.candidates?.[0];
      const parts = candidate?.content?.parts ?? [];
      for (const part of parts) {
        const partAny = part as { thought?: boolean; text?: string };
        if (partAny.thought && partAny.text) {
          sendEvent('thought', { text: partAny.text });
        } else if (partAny.text) {
          sendEvent('chunk', { text: partAny.text });
        }
      }

      const groundingChunks = candidate?.groundingMetadata?.groundingChunks;
      if (Array.isArray(groundingChunks)) {
        for (const gc of groundingChunks) {
          const web = (gc as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            groundingMap.set(web.uri, {
              title: web.title || web.uri,
              uri: web.uri,
            });
          }
        }
      }
    }

    sendEvent('done', {
      model: activeModel,
      thinkingLevel: highThinking ? 'HIGH' : '',
      searchGrounded: Boolean(searchGrounding && !highThinking),
      groundingSources: Array.from(groundingMap.values()),
      latencyMs: Date.now() - startedAt,
    });
    res.end();
  } catch (error) {
    console.error('Gemini streaming error:', error);
    const formatted = formatGeminiError(error);
    sendEvent('error', { status: formatted.status, message: formatted.message });
    res.end();
  }
});

app.post('/api/gemini/quick-refine', async (req, res) => {
  try {
    const { text, instruction } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required.' });
      return;
    }
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `${typeof instruction === 'string' && instruction.trim() ? instruction.trim() : 'Tighten and clarify this prompt for an AI coding assistant. Return only the improved prompt text.'}\n\n---\n${text.trim()}`,
    });
    res.json({
      text: response.text ?? text,
      model: 'gemini-3.5-flash-lite',
    });
  } catch (error) {
    console.error('Quick refine error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/gemini/image', async (req: AuthRequest, res) => {
  try {
    const {
      prompt,
      imageSize,
      aspectRatio,
      searchGrounding,
      referenceImage,
      saveToHistory,
    } = req.body ?? {};

    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Image prompt is required.' });
      return;
    }

    const safeSize = ALLOWED_IMAGE_SIZES.includes(imageSize) ? imageSize : '1K';
    const safeRatio = ALLOWED_ASPECT_RATIOS.includes(aspectRatio) ? aspectRatio : '1:1';

    const parts: Array<Record<string, unknown>> = [];
    if (
      referenceImage &&
      typeof referenceImage.data === 'string' &&
      typeof referenceImage.mimeType === 'string'
    ) {
      parts.push({
        inlineData: {
          data: referenceImage.data,
          mimeType: referenceImage.mimeType,
        },
      });
    }
    parts.push({ text: prompt.trim() });

    const config: Record<string, unknown> = {
      imageConfig: {
        aspectRatio: safeRatio,
        imageSize: safeSize,
      },
    };

    if (searchGrounding) {
      config.tools = [
        {
          googleSearch: {
            searchTypes: {
              webSearch: {},
              imageSearch: {},
            },
          },
        },
      ];
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-nano-banana-3',
      contents: { parts } as never,
      config: config as never,
    });

    let imageDataUrl = '';
    let mimeType = 'image/png';
    let caption = '';

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      const partAny = part as {
        thought?: boolean;
        text?: string;
        inlineData?: { data?: string; mimeType?: string };
      };
      if (partAny.thought) continue;
      if (partAny.inlineData?.data && !imageDataUrl) {
        mimeType = partAny.inlineData.mimeType ?? 'image/png';
        imageDataUrl = `data:${mimeType};base64,${partAny.inlineData.data}`;
      } else if (partAny.text) {
        caption += partAny.text;
      }
    }

    if (!imageDataUrl) {
      res.status(502).json({
        error: caption || 'Model did not return an image. Try adjusting your prompt.',
      });
      return;
    }

    let savedRecord = null;
    if (saveToHistory && req.headers.authorization?.startsWith('Bearer ')) {
      try {
        const token = req.headers.authorization.slice('Bearer '.length).trim();
        const { adminAuth } = await import('./src/lib/firebase-admin.ts');
        const decoded = await adminAuth.verifyIdToken(token);
        const dbUser = await getOrCreateUser(decoded.uid, decoded.email ?? '');
        savedRecord = await createImageForUser(dbUser.id, {
          prompt: prompt.trim(),
          resolution: safeSize,
          aspectRatio: safeRatio,
          searchGrounded: Boolean(searchGrounding),
          mimeType,
          imageDataUrl,
        });
      } catch (persistErr) {
        console.error('Optional image history persist failed:', persistErr);
      }
    }

    res.json({
      imageDataUrl,
      mimeType,
      caption,
      resolution: safeSize,
      aspectRatio: safeRatio,
      model: 'gemini-nano-banana-3',
      savedRecord,
    });
  } catch (error) {
    console.error('Gemini image generation error:', error);
    const formatted = formatGeminiError(error);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware or Static Production Build
// ---------------------------------------------------------------------------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      } as never,
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`G AI Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
