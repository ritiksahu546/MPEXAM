import { Post } from '../types';

/**
 * Safely extracts a numeric millisecond timestamp from ISO strings, Date objects,
 * numeric epoch values, or Firestore Timestamp-like objects ({ seconds, nanoseconds }).
 */
export function parseSafeTimestamp(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      const ms = maybeTs.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    const secs = typeof maybeTs.seconds === 'number' ? maybeTs.seconds : maybeTs._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      return secs * 1000;
    }
    return 0;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : 0;
  }
  return 0;
}

export function getPostTimestamp(post: Post): number {
  return (
    parseSafeTimestamp(post.publishedAt) ||
    parseSafeTimestamp(post.createdAt) ||
    parseSafeTimestamp(post.updatedAt) ||
    0
  );
}

/**
 * Deterministic comparator: newest first, with stable slug/id tie-breaking so boards
 * (e.g. Latest Jobs, Admit Cards) always render in the exact same order across loads.
 */
export function comparePostsNewestFirst(a: Post, b: Post): number {
  const diff = getPostTimestamp(b) - getPostTimestamp(a);
  if (diff !== 0) return diff;
  const slugCmp = (a.slug || '').localeCompare(b.slug || '');
  if (slugCmp !== 0) return slugCmp;
  return (a.id || '').localeCompare(b.id || '');
}

export function comparePostsOldestFirst(a: Post, b: Post): number {
  const diff = getPostTimestamp(a) - getPostTimestamp(b);
  if (diff !== 0) return diff;
  const slugCmp = (a.slug || '').localeCompare(b.slug || '');
  if (slugCmp !== 0) return slugCmp;
  return (a.id || '').localeCompare(b.id || '');
}
