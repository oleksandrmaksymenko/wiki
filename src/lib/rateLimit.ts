import "server-only";

const buckets = new Map<string, { count: number; resetAt: number }>();

export function tooManyAttempts(key: string, limit: number): boolean {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= Date.now()) return false;
  return bucket.count >= limit;
}

export function recordAttempt(key: string, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + windowMs });
  else bucket.count++;
  if (buckets.size <= 10_000) return;
  for (const [bucketKey, entry] of buckets) if (entry.resetAt <= now) buckets.delete(bucketKey);
}

export function clearAttempts(key: string) {
  return buckets.delete(key);
}
