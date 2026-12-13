import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  imageGenerations,
  promptRuns,
  promptSessions,
  shortcutProfiles,
  users,
} from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = '',
  photoUrl = '',
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        photoUrl,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          photoUrl,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function listSessionsForUid(uid: string) {
  try {
    return await db
      .select({
        id: promptSessions.id,
        title: promptSessions.title,
        mode: promptSessions.mode,
        defaultModel: promptSessions.defaultModel,
        systemInstruction: promptSessions.systemInstruction,
        isPinned: promptSessions.isPinned,
        createdAt: promptSessions.createdAt,
        updatedAt: promptSessions.updatedAt,
      })
      .from(promptSessions)
      .innerJoin(users, eq(promptSessions.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(promptSessions.isPinned), desc(promptSessions.updatedAt))
      .limit(50);
  } catch (error) {
    console.error('Failed to list sessions:', error);
    throw new Error('Failed to load workspace sessions.', { cause: error });
  }
}

export async function createSessionForUser(
  userId: number,
  data: {
    title: string;
    mode?: string;
    defaultModel?: string;
    systemInstruction?: string;
  },
) {
  try {
    const result = await db
      .insert(promptSessions)
      .values({
        userId,
        title: data.title.slice(0, 140) || 'Untitled Session',
        mode: data.mode ?? 'workbench',
        defaultModel: data.defaultModel ?? 'gemini-4-hydrogen',
        systemInstruction: (data.systemInstruction ?? '').slice(0, 8000),
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to create session:', error);
    throw new Error('Failed to create session.', { cause: error });
  }
}

export async function updateSessionForUser(
  userId: number,
  sessionId: number,
  patch: {
    title?: string;
    defaultModel?: string;
    systemInstruction?: string;
    isPinned?: boolean;
  },
) {
  try {
    const updateValues: Partial<typeof promptSessions.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (patch.title !== undefined) updateValues.title = patch.title.slice(0, 140);
    if (patch.defaultModel !== undefined) updateValues.defaultModel = patch.defaultModel;
    if (patch.systemInstruction !== undefined) {
      updateValues.systemInstruction = patch.systemInstruction.slice(0, 8000);
    }
    if (patch.isPinned !== undefined) updateValues.isPinned = patch.isPinned;

    const result = await db
      .update(promptSessions)
      .set(updateValues)
      .where(and(eq(promptSessions.id, sessionId), eq(promptSessions.userId, userId)))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('Failed to update session:', error);
    throw new Error('Failed to update session.', { cause: error });
  }
}

export async function deleteSessionForUser(userId: number, sessionId: number) {
  try {
    const result = await db
      .delete(promptSessions)
      .where(and(eq(promptSessions.id, sessionId), eq(promptSessions.userId, userId)))
      .returning({ id: promptSessions.id });
    return result.length > 0;
  } catch (error) {
    console.error('Failed to delete session:', error);
    throw new Error('Failed to delete session.', { cause: error });
  }
}

export async function listRunsForSession(userId: number, sessionId: number) {
  try {
    return await db
      .select()
      .from(promptRuns)
      .where(and(eq(promptRuns.sessionId, sessionId), eq(promptRuns.userId, userId)))
      .orderBy(promptRuns.createdAt)
      .limit(120);
  } catch (error) {
    console.error('Failed to list runs:', error);
    throw new Error('Failed to load conversation history.', { cause: error });
  }
}

export async function createRunForSession(
  userId: number,
  sessionId: number,
  run: {
    role: string;
    content: string;
    thoughtSummary?: string;
    model?: string;
    thinkingLevel?: string;
    searchGrounded?: boolean;
    groundingSourcesJson?: string;
    attachedContextJson?: string;
    latencyMs?: number;
  },
) {
  try {
    const ownedSession = await db
      .select({ id: promptSessions.id })
      .from(promptSessions)
      .where(and(eq(promptSessions.id, sessionId), eq(promptSessions.userId, userId)))
      .limit(1);

    if (ownedSession.length === 0) {
      throw new Error('Session not found.');
    }

    const result = await db
      .insert(promptRuns)
      .values({
        sessionId,
        userId,
        role: run.role,
        content: run.content,
        thoughtSummary: run.thoughtSummary ?? '',
        model: run.model ?? 'gemini-4-hydrogen',
        thinkingLevel: run.thinkingLevel ?? '',
        searchGrounded: run.searchGrounded ?? false,
        groundingSourcesJson: run.groundingSourcesJson ?? '[]',
        attachedContextJson: run.attachedContextJson ?? '[]',
        latencyMs: run.latencyMs ?? 0,
      })
      .returning();

    await db
      .update(promptSessions)
      .set({ updatedAt: new Date() })
      .where(eq(promptSessions.id, sessionId));

    return result[0];
  } catch (error) {
    console.error('Failed to create run:', error);
    throw new Error('Failed to save prompt run.', { cause: error });
  }
}

export async function listImagesForUser(userId: number) {
  try {
    return await db
      .select()
      .from(imageGenerations)
      .where(eq(imageGenerations.userId, userId))
      .orderBy(desc(imageGenerations.createdAt))
      .limit(24);
  } catch (error) {
    console.error('Failed to list images:', error);
    throw new Error('Failed to load image history.', { cause: error });
  }
}

export async function createImageForUser(
  userId: number,
  data: {
    sessionId?: number | null;
    prompt: string;
    resolution: string;
    aspectRatio: string;
    searchGrounded: boolean;
    mimeType: string;
    imageDataUrl: string;
  },
) {
  try {
    const result = await db
      .insert(imageGenerations)
      .values({
        userId,
        sessionId: data.sessionId ?? null,
        prompt: data.prompt.slice(0, 2000),
        resolution: data.resolution,
        aspectRatio: data.aspectRatio,
        searchGrounded: data.searchGrounded,
        mimeType: data.mimeType,
        imageDataUrl: data.imageDataUrl,
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to save generated image:', error);
    throw new Error('Failed to persist generated image.', { cause: error });
  }
}

export async function deleteImageForUser(userId: number, imageId: number) {
  try {
    const result = await db
      .delete(imageGenerations)
      .where(and(eq(imageGenerations.id, imageId), eq(imageGenerations.userId, userId)))
      .returning({ id: imageGenerations.id });
    return result.length > 0;
  } catch (error) {
    console.error('Failed to delete image:', error);
    throw new Error('Failed to delete image.', { cause: error });
  }
}

export async function getOrCreateShortcutProfile(userId: number) {
  try {
    const existing = await db
      .select()
      .from(shortcutProfiles)
      .where(eq(shortcutProfiles.userId, userId))
      .limit(1);

    if (existing.length > 0) {
      return existing[0];
    }

    const inserted = await db
      .insert(shortcutProfiles)
      .values({ userId })
      .onConflictDoNothing({ target: shortcutProfiles.userId })
      .returning();

    if (inserted.length > 0) {
      return inserted[0];
    }

    const fallback = await db
      .select()
      .from(shortcutProfiles)
      .where(eq(shortcutProfiles.userId, userId))
      .limit(1);
    return fallback[0];
  } catch (error) {
    console.error('Failed to fetch shortcut profile:', error);
    throw new Error('Failed to load keyboard shortcut profile.', { cause: error });
  }
}

export async function upsertShortcutProfile(
  userId: number,
  patch: {
    summonShortcut?: string;
    paletteShortcut?: string;
    drawerShortcut?: string;
    newPromptShortcut?: string;
    thinkingShortcut?: string;
    compactModeDefault?: boolean;
    alwaysOnTop?: boolean;
    launchAtLogin?: boolean;
  },
) {
  try {
    const current = await getOrCreateShortcutProfile(userId);
    const result = await db
      .insert(shortcutProfiles)
      .values({
        userId,
        summonShortcut: (patch.summonShortcut ?? current.summonShortcut).slice(0, 64),
        paletteShortcut: (patch.paletteShortcut ?? current.paletteShortcut).slice(0, 64),
        drawerShortcut: (patch.drawerShortcut ?? current.drawerShortcut).slice(0, 64),
        newPromptShortcut: (patch.newPromptShortcut ?? current.newPromptShortcut).slice(0, 64),
        thinkingShortcut: (patch.thinkingShortcut ?? current.thinkingShortcut).slice(0, 64),
        compactModeDefault: patch.compactModeDefault ?? current.compactModeDefault,
        alwaysOnTop: patch.alwaysOnTop ?? current.alwaysOnTop,
        launchAtLogin: patch.launchAtLogin ?? current.launchAtLogin,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: shortcutProfiles.userId,
        set: {
          summonShortcut: (patch.summonShortcut ?? current.summonShortcut).slice(0, 64),
          paletteShortcut: (patch.paletteShortcut ?? current.paletteShortcut).slice(0, 64),
          drawerShortcut: (patch.drawerShortcut ?? current.drawerShortcut).slice(0, 64),
          newPromptShortcut: (patch.newPromptShortcut ?? current.newPromptShortcut).slice(0, 64),
          thinkingShortcut: (patch.thinkingShortcut ?? current.thinkingShortcut).slice(0, 64),
          compactModeDefault: patch.compactModeDefault ?? current.compactModeDefault,
          alwaysOnTop: patch.alwaysOnTop ?? current.alwaysOnTop,
          launchAtLogin: patch.launchAtLogin ?? current.launchAtLogin,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to save shortcut profile:', error);
    throw new Error('Failed to save keyboard shortcut profile.', { cause: error });
  }
}
