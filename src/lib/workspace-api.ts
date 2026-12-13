import type { WorkspaceItem, WorkspaceServiceId } from '../types/studio';

async function workspaceFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const apiMessage =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google API error (${res.status})`;
    throw new Error(apiMessage);
  }
  return data as T;
}

export async function fetchWorkspaceItems(
  service: WorkspaceServiceId,
  accessToken: string,
  searchQuery = '',
): Promise<WorkspaceItem[]> {
  const q = searchQuery.trim();

  switch (service) {
    case 'drive': {
      const filter = q
        ? `trashed=false and name contains '${q.replace(/'/g, "\\'")}'`
        : 'trashed=false';
      const params = new URLSearchParams({
        pageSize: '15',
        q: filter,
        orderBy: 'modifiedTime desc',
        fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
      });
      const data = await workspaceFetch<{ files?: Array<Record<string, string>> }>(
        `https://www.googleapis.com/drive/v3/files?${params}`,
        accessToken,
      );
      return (data.files ?? []).map((f) => ({
        id: f.id,
        service: 'drive',
        title: f.name,
        subtitle: f.mimeType?.split('.').pop() || 'File',
        snippet: `Drive file "${f.name}" (${f.mimeType}) · Modified ${f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : 'recently'}`,
        url: f.webViewLink,
        raw: f,
      }));
    }

    case 'docs': {
      const filter = q
        ? `mimeType='application/vnd.google-apps.document' and trashed=false and name contains '${q.replace(/'/g, "\\'")}'`
        : `mimeType='application/vnd.google-apps.document' and trashed=false`;
      const params = new URLSearchParams({
        pageSize: '15',
        q: filter,
        orderBy: 'modifiedTime desc',
        fields: 'files(id,name,modifiedTime,webViewLink)',
      });
      const data = await workspaceFetch<{ files?: Array<Record<string, string>> }>(
        `https://www.googleapis.com/drive/v3/files?${params}`,
        accessToken,
      );
      return (data.files ?? []).map((f) => ({
        id: f.id,
        service: 'docs',
        title: f.name,
        subtitle: `Google Doc · ${f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : ''}`,
        snippet: `Google Doc: ${f.name}`,
        url: f.webViewLink,
        raw: f,
      }));
    }

    case 'sheets': {
      const filter = q
        ? `mimeType='application/vnd.google-apps.spreadsheet' and trashed=false and name contains '${q.replace(/'/g, "\\'")}'`
        : `mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
      const params = new URLSearchParams({
        pageSize: '15',
        q: filter,
        orderBy: 'modifiedTime desc',
        fields: 'files(id,name,modifiedTime,webViewLink)',
      });
      const data = await workspaceFetch<{ files?: Array<Record<string, string>> }>(
        `https://www.googleapis.com/drive/v3/files?${params}`,
        accessToken,
      );
      return (data.files ?? []).map((f) => ({
        id: f.id,
        service: 'sheets',
        title: f.name,
        subtitle: `Google Sheet · ${f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : ''}`,
        snippet: `Google Sheet: ${f.name}`,
        url: f.webViewLink,
        raw: f,
      }));
    }

    case 'slides': {
      const filter = q
        ? `mimeType='application/vnd.google-apps.presentation' and trashed=false and name contains '${q.replace(/'/g, "\\'")}'`
        : `mimeType='application/vnd.google-apps.presentation' and trashed=false`;
      const params = new URLSearchParams({
        pageSize: '15',
        q: filter,
        orderBy: 'modifiedTime desc',
        fields: 'files(id,name,modifiedTime,webViewLink)',
      });
      const data = await workspaceFetch<{ files?: Array<Record<string, string>> }>(
        `https://www.googleapis.com/drive/v3/files?${params}`,
        accessToken,
      );
      return (data.files ?? []).map((f) => ({
        id: f.id,
        service: 'slides',
        title: f.name,
        subtitle: `Google Slides · ${f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : ''}`,
        snippet: `Presentation: ${f.name}`,
        url: f.webViewLink,
        raw: f,
      }));
    }

    case 'forms': {
      const filter = q
        ? `mimeType='application/vnd.google-apps.form' and trashed=false and name contains '${q.replace(/'/g, "\\'")}'`
        : `mimeType='application/vnd.google-apps.form' and trashed=false`;
      const params = new URLSearchParams({
        pageSize: '12',
        q: filter,
        orderBy: 'modifiedTime desc',
        fields: 'files(id,name,modifiedTime,webViewLink)',
      });
      const data = await workspaceFetch<{ files?: Array<Record<string, string>> }>(
        `https://www.googleapis.com/drive/v3/files?${params}`,
        accessToken,
      );
      return (data.files ?? []).map((f) => ({
        id: f.id,
        service: 'forms',
        title: f.name,
        subtitle: `Google Form · ${f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : ''}`,
        snippet: `Form: ${f.name}`,
        url: f.webViewLink,
        raw: f,
      }));
    }

    case 'gmail': {
      const params = new URLSearchParams({ maxResults: '12' });
      if (q) params.set('q', q);
      const list = await workspaceFetch<{ messages?: Array<{ id: string }> }>(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params}`,
        accessToken,
      );
      const msgs = (list.messages ?? []).slice(0, 10);
      const detailed = await Promise.all(
        msgs.map((m) =>
          workspaceFetch<{
            id: string;
            snippet?: string;
            payload?: { headers?: Array<{ name: string; value: string }> };
          }>(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(m.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
            accessToken,
          ).catch(() => null),
        ),
      );
      return detailed
        .filter((d): d is NonNullable<typeof d> => d !== null)
        .map((m) => {
          const headers = m.payload?.headers ?? [];
          const subject = headers.find((h) => h.name === 'Subject')?.value || '(No Subject)';
          const from = headers.find((h) => h.name === 'From')?.value || 'Unknown sender';
          return {
            id: m.id,
            service: 'gmail' as const,
            title: subject,
            subtitle: from,
            snippet: `From: ${from}\nSubject: ${subject}\nSnippet: ${m.snippet ?? ''}`,
            url: `https://mail.google.com/mail/u/0/#inbox/${m.id}`,
          };
        });
    }

    case 'calendar': {
      const params = new URLSearchParams({
        maxResults: '15',
        singleEvents: 'true',
        orderBy: 'startTime',
        timeMin: new Date().toISOString(),
      });
      if (q) params.set('q', q);
      const data = await workspaceFetch<{
        items?: Array<{
          id: string;
          summary?: string;
          description?: string;
          htmlLink?: string;
          start?: { dateTime?: string; date?: string };
          end?: { dateTime?: string; date?: string };
        }>;
      }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, accessToken);

      return (data.items ?? []).map((ev) => {
        const start = ev.start?.dateTime || ev.start?.date || '';
        const formatted = start ? new Date(start).toLocaleString() : 'Scheduled';
        return {
          id: ev.id,
          service: 'calendar' as const,
          title: ev.summary || 'Untitled Event',
          subtitle: formatted,
          snippet: `Event: ${ev.summary || 'Untitled'}\nWhen: ${formatted}\n${ev.description ? `Notes: ${ev.description}` : ''}`,
          url: ev.htmlLink,
        };
      });
    }

    case 'tasks': {
      const lists = await workspaceFetch<{ items?: Array<{ id: string; title: string }> }>(
        'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=5',
        accessToken,
      );
      const primaryList = lists.items?.[0];
      if (!primaryList) return [];
      const tasks = await workspaceFetch<{
        items?: Array<{ id: string; title?: string; notes?: string; status?: string; due?: string }>;
      }>(
        `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(primaryList.id)}/tasks?maxResults=20&showCompleted=false`,
        accessToken,
      );
      return (tasks.items ?? [])
        .filter((t) => !q || (t.title ?? '').toLowerCase().includes(q.toLowerCase()))
        .map((t) => ({
          id: t.id,
          service: 'tasks' as const,
          title: t.title || 'Untitled Task',
          subtitle: `${primaryList.title}${t.due ? ` · Due ${new Date(t.due).toLocaleDateString()}` : ''}`,
          snippet: `Task (${primaryList.title}): ${t.title ?? ''}\n${t.notes ?? ''}`,
          raw: { listId: primaryList.id },
        }));
    }

    case 'chat': {
      const data = await workspaceFetch<{
        spaces?: Array<{ name: string; displayName?: string; spaceType?: string }>;
      }>('https://chat.googleapis.com/v1/spaces?pageSize=15', accessToken);
      return (data.spaces ?? [])
        .filter((s) => !q || (s.displayName ?? s.name).toLowerCase().includes(q.toLowerCase()))
        .map((s) => ({
          id: s.name,
          service: 'chat' as const,
          title: s.displayName || s.name,
          subtitle: s.spaceType || 'Space',
          snippet: `Google Chat Space: ${s.displayName || s.name} (${s.name})`,
        }));
    }

    case 'meet': {
      const data = await workspaceFetch<{
        conferenceRecords?: Array<{ name: string; startTime?: string; space?: string }>;
      }>('https://meet.googleapis.com/v2/conferenceRecords?pageSize=10', accessToken);
      return (data.conferenceRecords ?? []).map((c) => ({
        id: c.name,
        service: 'meet' as const,
        title: c.space || c.name,
        subtitle: c.startTime ? new Date(c.startTime).toLocaleString() : 'Conference record',
        snippet: `Meet Record: ${c.name} · Space: ${c.space ?? 'N/A'}`,
      }));
    }

    case 'contacts': {
      const data = await workspaceFetch<{
        connections?: Array<{
          resourceName: string;
          names?: Array<{ displayName?: string }>;
          emailAddresses?: Array<{ value?: string }>;
          organizations?: Array<{ name?: string; title?: string }>;
        }>;
      }>(
        'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,organizations&pageSize=30',
        accessToken,
      );
      return (data.connections ?? [])
        .filter((c) => {
          if (!q) return true;
          const hay = `${c.names?.[0]?.displayName ?? ''} ${c.emailAddresses?.[0]?.value ?? ''}`.toLowerCase();
          return hay.includes(q.toLowerCase());
        })
        .map((c) => {
          const name = c.names?.[0]?.displayName || 'Unnamed Contact';
          const email = c.emailAddresses?.[0]?.value || 'No email';
          const org = c.organizations?.[0]?.name || '';
          return {
            id: c.resourceName,
            service: 'contacts' as const,
            title: name,
            subtitle: org ? `${email} · ${org}` : email,
            snippet: `Contact: ${name} <${email}>${org ? ` (${org})` : ''}`,
          };
        });
    }

    case 'keep':
    default:
      return [];
  }
}

/**
 * Fetches rich text content for a specific Docs, Sheets, Slides, or Forms item when attaching to a prompt.
 */
export async function fetchRichItemContent(
  item: WorkspaceItem,
  accessToken: string,
): Promise<string> {
  const safeId = encodeURIComponent(item.id.trim());
  try {
    if (item.service === 'docs') {
      const doc = await workspaceFetch<{
        title?: string;
        body?: {
          content?: Array<{
            paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
          }>;
        };
      }>(`https://docs.googleapis.com/v1/documents/${safeId}`, accessToken);
      const text = (doc.body?.content ?? [])
        .flatMap((b) => b.paragraph?.elements ?? [])
        .map((e) => e.textRun?.content ?? '')
        .join('')
        .trim();
      return text ? `Google Doc "${doc.title ?? item.title}":\n${text.slice(0, 5000)}` : item.snippet;
    }

    if (item.service === 'sheets') {
      const meta = await workspaceFetch<{
        properties?: { title?: string };
        sheets?: Array<{ properties?: { title?: string } }>;
      }>(`https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=properties.title,sheets.properties.title`, accessToken);
      const sheetName = meta.sheets?.[0]?.properties?.title ?? 'Sheet1';
      const values = await workspaceFetch<{ values?: string[][] }>(
        `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${encodeURIComponent(sheetName)}!A1:J40`,
        accessToken,
      );
      const csv = (values.values ?? []).map((row) => row.join('\t')).join('\n');
      return csv ? `Google Sheet "${item.title}" (${sheetName}):\n${csv.slice(0, 5000)}` : item.snippet;
    }

    if (item.service === 'slides') {
      const pres = await workspaceFetch<{
        title?: string;
        slides?: Array<{
          pageElements?: Array<{
            shape?: { text?: { textElements?: Array<{ textRun?: { content?: string } }> } };
          }>;
        }>;
      }>(`https://slides.googleapis.com/v1/presentations/${safeId}`, accessToken);
      const lines = (pres.slides ?? []).map((slide, idx) => {
        const slideText = (slide.pageElements ?? [])
          .flatMap((el) => el.shape?.text?.textElements ?? [])
          .map((te) => te.textRun?.content ?? '')
          .join('')
          .trim();
        return `Slide ${idx + 1}: ${slideText || '(no text)'}`;
      });
      return `Google Slides "${pres.title ?? item.title}":\n${lines.join('\n').slice(0, 5000)}`;
    }

    if (item.service === 'forms') {
      const form = await workspaceFetch<{
        info?: { title?: string; description?: string };
        items?: Array<{ title?: string }>;
      }>(`https://forms.googleapis.com/v1/forms/${safeId}`, accessToken);
      const responses = await workspaceFetch<{
        responses?: Array<{ responseId?: string; createTime?: string; answers?: Record<string, unknown> }>;
      }>(`https://forms.googleapis.com/v1/forms/${safeId}/responses`, accessToken).catch(() => ({
        responses: [],
      }));
      const questions = (form.items ?? []).map((q, i) => `${i + 1}. ${q.title ?? 'Question'}`).join('\n');
      return `Google Form "${form.info?.title ?? item.title}" (${responses.responses?.length ?? 0} responses)\nQuestions:\n${questions}`;
    }
  } catch (err) {
    console.warn('Falling back to item snippet:', err);
  }
  return item.snippet;
}

// ---------------------------------------------------------------------------
// Confirmed Workspace Mutation Actions (ALWAYS called AFTER user confirmation modal)
// ---------------------------------------------------------------------------

export async function createGoogleDocWithContent(
  accessToken: string,
  title: string,
  bodyText: string,
): Promise<{ documentId: string; url: string }> {
  const created = await workspaceFetch<{ documentId: string }>(
    'https://docs.googleapis.com/v1/documents',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    },
  );
  if (bodyText.trim()) {
    await workspaceFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: bodyText,
              },
            },
          ],
        }),
      },
    );
  }
  return {
    documentId: created.documentId,
    url: `https://docs.google.com/document/d/${created.documentId}/edit`,
  };
}

export async function saveImageToGoogleDrive(
  accessToken: string,
  filename: string,
  dataUrl: string,
): Promise<{ id: string; url: string }> {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  const mimeType = match?.[1] ?? 'image/png';
  const base64Data = match?.[2] ?? '';
  const boundary = 'g_ai_studio_boundary_7941';
  const metadata = JSON.stringify({ name: filename, mimeType });
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    `Content-Type: ${mimeType}`,
    'Content-Transfer-Encoding: base64',
    '',
    base64Data,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    webViewLink?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || 'Failed to upload image to Google Drive.');
  }
  return {
    id: data.id,
    url: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

export async function createGoogleTask(
  accessToken: string,
  title: string,
  notes: string,
): Promise<{ id: string }> {
  const lists = await workspaceFetch<{ items?: Array<{ id: string }> }>(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=1',
    accessToken,
  );
  const listId = lists.items?.[0]?.id ?? '@default';
  return workspaceFetch<{ id: string }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title, notes }),
    },
  );
}

export async function createCalendarEvent(
  accessToken: string,
  summary: string,
  description: string,
  startIso: string,
  endIso: string,
): Promise<{ id: string; htmlLink?: string }> {
  return workspaceFetch<{ id: string; htmlLink?: string }>(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        summary,
        description,
        start: { dateTime: startIso },
        end: { dateTime: endIso },
      }),
    },
  );
}

export async function createGmailDraft(
  accessToken: string,
  to: string,
  subject: string,
  body: string,
): Promise<{ id: string }> {
  const rawEmail = [
    `To: ${to}`,
    `Subject: ${subject}`,
    'Content-Type: text/plain; charset=UTF-8',
    '',
    body,
  ].join('\r\n');
  const encoded = btoa(unescape(encodeURIComponent(rawEmail)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return workspaceFetch<{ id: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        message: { raw: encoded },
      }),
    },
  );
}

export async function createGoogleMeetSpace(
  accessToken: string,
): Promise<{ name: string; meetingUri?: string }> {
  return workspaceFetch<{ name: string; meetingUri?: string }>(
    'https://meet.googleapis.com/v2/spaces',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  );
}

export async function createSpreadsheetWithRows(
  accessToken: string,
  title: string,
  rows: string[][],
): Promise<{ spreadsheetId: string; url: string }> {
  const created = await workspaceFetch<{ spreadsheetId: string; spreadsheetUrl?: string }>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ properties: { title } }),
    },
  );
  if (rows.length > 0) {
    await workspaceFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values/A1:append?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values: rows }),
      },
    );
  }
  return {
    spreadsheetId: created.spreadsheetId,
    url:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
  };
}

export async function createSlidesDeck(
  accessToken: string,
  title: string,
): Promise<{ presentationId: string; url: string }> {
  const created = await workspaceFetch<{ presentationId: string }>(
    'https://slides.googleapis.com/v1/presentations',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    },
  );
  return {
    presentationId: created.presentationId,
    url: `https://docs.google.com/presentation/d/${created.presentationId}/edit`,
  };
}

export async function postGoogleChatMessage(
  accessToken: string,
  spaceName: string,
  text: string,
): Promise<{ name: string }> {
  return workspaceFetch<{ name: string }>(
    `https://chat.googleapis.com/v1/${spaceName}/messages`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ text }),
    },
  );
}
