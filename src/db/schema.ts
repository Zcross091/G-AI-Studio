import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default('').notNull(),
  photoUrl: text('photo_url').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const promptSessions = pgTable('prompt_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  mode: text('mode').default('workbench').notNull(),
  defaultModel: text('default_model').default('gemini-4-hydrogen').notNull(),
  systemInstruction: text('system_instruction').default('').notNull(),
  isPinned: boolean('is_pinned').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const promptRuns = pgTable('prompt_runs', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => promptSessions.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'user' | 'model'
  content: text('content').notNull(),
  thoughtSummary: text('thought_summary').default('').notNull(),
  model: text('model').default('gemini-4-hydrogen').notNull(),
  thinkingLevel: text('thinking_level').default('').notNull(),
  searchGrounded: boolean('search_grounded').default(false).notNull(),
  groundingSourcesJson: text('grounding_sources_json').default('[]').notNull(),
  attachedContextJson: text('attached_context_json').default('[]').notNull(),
  latencyMs: integer('latency_ms').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const imageGenerations = pgTable('image_generations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  sessionId: integer('session_id').references(() => promptSessions.id, {
    onDelete: 'set null',
  }),
  prompt: text('prompt').notNull(),
  resolution: text('resolution').default('1K').notNull(), // '1K' | '2K' | '4K'
  aspectRatio: text('aspect_ratio').default('1:1').notNull(),
  searchGrounded: boolean('search_grounded').default(false).notNull(),
  mimeType: text('mime_type').default('image/png').notNull(),
  imageDataUrl: text('image_data_url').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const shortcutProfiles = pgTable('shortcut_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  summonShortcut: text('summon_shortcut')
    .default('CommandOrControl+Shift+G')
    .notNull(),
  paletteShortcut: text('palette_shortcut')
    .default('CommandOrControl+K')
    .notNull(),
  drawerShortcut: text('drawer_shortcut')
    .default('CommandOrControl+Shift+W')
    .notNull(),
  newPromptShortcut: text('new_prompt_shortcut')
    .default('CommandOrControl+Shift+N')
    .notNull(),
  thinkingShortcut: text('thinking_shortcut')
    .default('CommandOrControl+Shift+T')
    .notNull(),
  compactModeDefault: boolean('compact_mode_default').default(false).notNull(),
  alwaysOnTop: boolean('always_on_top').default(true).notNull(),
  launchAtLogin: boolean('launch_at_login').default(true).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  sessions: many(promptSessions),
  runs: many(promptRuns),
  images: many(imageGenerations),
  shortcutProfile: one(shortcutProfiles, {
    fields: [users.id],
    references: [shortcutProfiles.userId],
  }),
}));

export const promptSessionsRelations = relations(promptSessions, ({ one, many }) => ({
  owner: one(users, {
    fields: [promptSessions.userId],
    references: [users.id],
  }),
  runs: many(promptRuns),
}));

export const promptRunsRelations = relations(promptRuns, ({ one }) => ({
  session: one(promptSessions, {
    fields: [promptRuns.sessionId],
    references: [promptSessions.id],
  }),
  owner: one(users, {
    fields: [promptRuns.userId],
    references: [users.id],
  }),
}));

export const imageGenerationsRelations = relations(imageGenerations, ({ one }) => ({
  owner: one(users, {
    fields: [imageGenerations.userId],
    references: [users.id],
  }),
}));
