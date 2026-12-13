import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { KeepNote, PromptTemplate, TextModelId, WorkspacePin, WorkspaceServiceId } from '../types/studio';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function subscribeTemplates(
  uid: string,
  onData: (items: PromptTemplate[]) => void,
) {
  const path = `users/${uid}/templates`;
  const q = query(
    collection(db, 'users', uid, 'templates'),
    where('ownerId', '==', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: PromptTemplate[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? ''),
          category: (data.category ?? 'general') as PromptTemplate['category'],
          model: (data.model ?? 'gemini-4-hydrogen') as TextModelId,
          systemInstruction: String(data.systemInstruction ?? ''),
          promptBody: String(data.promptBody ?? ''),
        };
      });
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function createPromptTemplate(
  uid: string,
  input: {
    title: string;
    category: PromptTemplate['category'];
    model: TextModelId;
    systemInstruction: string;
    promptBody: string;
  },
) {
  const id = makeSafeId('tpl');
  const path = `users/${uid}/templates/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'templates', id), {
      ownerId: uid,
      title: input.title.trim().slice(0, 120) || 'Untitled Template',
      category: input.category,
      model: input.model,
      systemInstruction: input.systemInstruction.slice(0, 4000),
      promptBody: input.promptBody.trim().slice(0, 8000) || 'Prompt body',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePromptTemplate(uid: string, templateId: string) {
  const path = `users/${uid}/templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'templates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeWorkspacePins(
  uid: string,
  onData: (items: WorkspacePin[]) => void,
) {
  const path = `users/${uid}/workspacePins`;
  const q = query(
    collection(db, 'users', uid, 'workspacePins'),
    where('ownerId', '==', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: WorkspacePin[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          service: (data.service ?? 'drive') as WorkspaceServiceId,
          externalId: String(data.externalId ?? ''),
          title: String(data.title ?? ''),
          snippet: String(data.snippet ?? ''),
          url: String(data.url ?? ''),
        };
      });
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function createWorkspacePin(
  uid: string,
  input: {
    service: WorkspaceServiceId;
    externalId: string;
    title: string;
    snippet: string;
    url?: string;
  },
) {
  const id = makeSafeId('pin');
  const path = `users/${uid}/workspacePins/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'workspacePins', id), {
      ownerId: uid,
      service: input.service,
      externalId: input.externalId.slice(0, 256) || id,
      title: input.title.trim().slice(0, 200) || 'Pinned Item',
      snippet: input.snippet.slice(0, 2000),
      url: (input.url ?? '').slice(0, 512),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWorkspacePin(uid: string, pinId: string) {
  const path = `users/${uid}/workspacePins/${pinId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workspacePins', pinId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeKeepNotes(
  uid: string,
  onData: (items: KeepNote[]) => void,
) {
  const path = `users/${uid}/keepNotes`;
  const q = query(
    collection(db, 'users', uid, 'keepNotes'),
    where('ownerId', '==', uid),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: KeepNote[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          pinned: Boolean(data.pinned),
        };
      });
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export async function createKeepNote(
  uid: string,
  input: { title: string; body: string; pinned?: boolean },
) {
  const id = makeSafeId('note');
  const path = `users/${uid}/keepNotes/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'keepNotes', id), {
      ownerId: uid,
      title: input.title.trim().slice(0, 160) || 'Quick Note',
      body: input.body.slice(0, 6000),
      pinned: Boolean(input.pinned),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleKeepNotePin(uid: string, noteId: string, pinned: boolean) {
  const path = `users/${uid}/keepNotes/${noteId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'keepNotes', noteId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteKeepNote(uid: string, noteId: string) {
  const path = `users/${uid}/keepNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'keepNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
