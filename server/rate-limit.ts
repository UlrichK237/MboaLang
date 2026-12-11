import type {NextFunction, Request, Response} from 'express';
import {
  createPrivilegedServiceClient,
  isServerSupabaseConfigured,
} from './supabase';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string;
  backend: 'upstash' | 'postgres' | 'local-preview';
}

const localFallbackStore = new Map<string, {windowStart: number; count: number}>();

export function buildRateLimitKey(prefix: string, req: Request): string {
  const actor = req.auth?.user.id ?? req.ip ?? 'anonymous';
  return `${prefix}:${actor}`;
}

async function consumeUpstashRateLimit(
  key: string,
  windowSeconds: number,
  maxRequests: number,
): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL!.replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const redisKey = `rl:${key}:${bucket}`;

  const response = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      ['INCR', redisKey],
      ['EXPIRE', redisKey, windowSeconds, 'NX'],
    ]),
  });

  if (!response.ok) {
    throw new Error('Échec du stockage Upstash pour la limitation de débit.');
  }

  const data = (await response.json()) as Array<{result?: number}>;
  const count = Number(data[0]?.result ?? 1);
  const resetAt = new Date((bucket + 1) * windowSeconds * 1000).toISOString();

  return {
    allowed: count <= maxRequests,
    remaining: Math.max(0, maxRequests - count),
    resetAt,
    backend: 'upstash',
  };
}

async function consumePostgresRateLimit(
  key: string,
  windowSeconds: number,
  maxRequests: number,
): Promise<RateLimitResult> {
  const client = createPrivilegedServiceClient('rate-limit');
  const {data, error} = await client.rpc('consume_rate_limit', {
    p_key: key,
    p_window_seconds: windowSeconds,
    p_max_requests: maxRequests,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    throw new Error('Échec de la limitation de débit Postgres.');
  }

  const row = data[0] as {
    allowed: boolean;
    remaining: number;
    reset_at: string;
  };

  return {
    allowed: Boolean(row.allowed),
    remaining: Number(row.remaining ?? 0),
    resetAt: row.reset_at,
    backend: 'postgres',
  };
}

export async function consumeSharedRateLimit(
  key: string,
  windowSeconds: number,
  maxRequests: number,
): Promise<RateLimitResult> {
  if (
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  ) {
    return consumeUpstashRateLimit(key, windowSeconds, maxRequests);
  }

  if (
    isServerSupabaseConfigured() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  ) {
    return consumePostgresRateLimit(key, windowSeconds, maxRequests);
  }

  // Repli local uniquement en mode aperçu sans Supabase ni Upstash
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const existing = localFallbackStore.get(key);

  if (!existing || existing.windowStart + windowMs <= now) {
    localFallbackStore.set(key, {windowStart: now, count: 1});
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      resetAt: new Date(now + windowMs).toISOString(),
      backend: 'local-preview',
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= maxRequests,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: new Date(existing.windowStart + windowMs).toISOString(),
    backend: 'local-preview',
  };
}

export function createRateLimitMiddleware(options: {
  prefix: string;
  windowSeconds: number;
  maxRequests: number;
}) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const key = buildRateLimitKey(options.prefix, req);
      const result = await consumeSharedRateLimit(
        key,
        options.windowSeconds,
        options.maxRequests,
      );

      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
      res.setHeader('X-RateLimit-Reset', result.resetAt);

      if (!result.allowed) {
        res.status(429).json({
          error: 'Trop de requêtes. Veuillez patienter avant de réessayer.',
          resetAt: result.resetAt,
        });
        return;
      }

      next();
    } catch {
      res.status(503).json({
        error: 'Service de limitation de débit temporairement indisponible.',
      });
    }
  };
}
