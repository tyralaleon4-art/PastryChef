import type { Request, Response, NextFunction } from "express";

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyGenerator: (req: Request) => string;
  message: string;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: RateLimitOptions) {
  const store = new Map<string, RateLimitEntry>();

  // Periodically prune expired entries to prevent unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    store.forEach((entry, key) => {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    });
  }, Math.min(options.windowMs, 15 * 60 * 1000));
  cleanupTimer.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = options.keyGenerator(req);
    const now = Date.now();
    const existing = store.get(key);

    if (!existing || existing.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (existing.count >= options.max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({ message: options.message });
    }

    existing.count += 1;
    return next();
  };
}

// Max 10 login attempts per 15 minutes per IP
export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => `login:${req.ip || req.socket.remoteAddress || "unknown"}`,
  message: "Zbyt wiele prób logowania. Spróbuj ponownie za kilka minut. / Too many login attempts. Please try again later.",
});

// Max 30 AI requests per hour per user (fallback to IP)
export const aiRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => `ai:${req.session?.userId || req.ip || "unknown"}`,
  message: "Przekroczono limit zapytań AI (30/godz.). Spróbuj ponownie później. / AI request limit exceeded (30/hour). Please try again later.",
});
