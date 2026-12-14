import Storage from 'expo-sqlite/kv-store';
import { File, UploadType } from 'expo-file-system';
import { request, ApiError } from '../lib/api';
import { API_URL } from '../lib/config';
import type { ServerMessage } from '../types';

/**
 * The outbox: every message goes here first, then gets sent.
 * It's saved to on-device storage, so messages written offline survive
 * closing the app and are sent automatically when the connection returns.
 */
export interface OutboxItem {
  clientId: string;
  conversationId: string;
  type: 'text' | 'image';
  text: string;
  replyToId?: string;
  createdAt: string;
  localImage?: { uri: string; width: number; height: number; mimeType: string };
  uploadedUrl?: string; // set after the photo upload succeeds, so a retry doesn't upload it twice
}

const KEY = 'chatwave.outbox';
let items: OutboxItem[] | null = null;

async function load(): Promise<OutboxItem[]> {
  if (items) return items;
  try {
    items = JSON.parse((await Storage.getItem(KEY)) ?? '[]') as OutboxItem[];
  } catch {
    items = [];
  }
  return items;
}

async function save() {
  await Storage.setItem(KEY, JSON.stringify(items ?? []));
}

export async function getOutbox(): Promise<OutboxItem[]> {
  return [...(await load())];
}

export async function enqueue(item: OutboxItem) {
  (await load()).push(item);
  await save();
}

export async function remove(clientId: string) {
  items = (await load()).filter((i) => i.clientId !== clientId);
  await save();
}

export async function clearOutbox() {
  items = [];
  await save();
}

async function update(clientId: string, patch: Partial<OutboxItem>) {
  const list = await load();
  const i = list.findIndex((x) => x.clientId === clientId);
  if (i >= 0) list[i] = { ...list[i], ...patch };
  await save();
}

async function uploadImage(token: string, image: NonNullable<OutboxItem['localImage']>): Promise<string> {
  // SDK 58's fetch no longer accepts React Native's old { uri, name, type } FormData file shape,
  // so the photo is uploaded natively with expo-file-system (multipart, field "image").
  let res: { status: number; body: string };
  try {
    res = await new File(image.uri).upload(`${API_URL}/api/uploads`, {
      uploadType: UploadType.MULTIPART,
      fieldName: 'image',
      mimeType: image.mimeType,
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError(0, 'Upload failed: no connection');
  }
  let data: { url?: string; message?: string } | null = null;
  try {
    data = JSON.parse(res.body);
  } catch {
    // non-JSON body (e.g. a proxy error page)
  }
  // The promise resolves for error responses too, so check the status ourselves.
  if (res.status < 200 || res.status >= 300 || !data?.url) throw new ApiError(res.status, data?.message ?? 'Upload failed');
  return data.url;
}

export type SendOutcome =
  | { kind: 'sent'; message: ServerMessage }
  | { kind: 'retry-later' } // offline / server unreachable: keep it in the outbox
  | { kind: 'rejected'; reason: string }; // the server said no (e.g. 400): won't succeed by retrying

/** Try to deliver one outbox item. Safe to call again: the server de-duplicates by clientId. */
export async function deliver(token: string, item: OutboxItem): Promise<SendOutcome> {
  try {
    let imageUrl = item.uploadedUrl;
    if (item.type === 'image' && !imageUrl) {
      if (!item.localImage) return { kind: 'rejected', reason: 'Photo is missing' };
      imageUrl = await uploadImage(token, item.localImage);
      await update(item.clientId, { uploadedUrl: imageUrl });
    }
    const message = await request<ServerMessage>(`/conversations/${item.conversationId}/messages`, {
      method: 'POST',
      token,
      body: {
        clientId: item.clientId,
        type: item.type,
        text: item.text,
        replyToId: item.replyToId,
        image: item.type === 'image' ? { url: imageUrl, width: Math.round(item.localImage?.width ?? 0), height: Math.round(item.localImage?.height ?? 0) } : undefined,
      },
    });
    await remove(item.clientId);
    return { kind: 'sent', message };
  } catch (err) {
    if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 408 && err.status !== 429) {
      return { kind: 'rejected', reason: err.message };
    }
    if (err instanceof ApiError && err.status === 401) throw err; // logged out: let the caller handle it
    return { kind: 'retry-later' };
  }
}

/** For tests. */
export function __resetOutboxCache() {
  items = null;
}
