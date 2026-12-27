import {registerStripeWebhook} from "./webhookHandlers";
import {initCheckout} from "./checkout";
import express, { type Request, Response, NextFunction } from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./db";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { startReminders } from "./mail";
import { ensureRuntimeSchema } from "./ensure-schema";

const app = express();
app.set("trust proxy", 1); // Required for Render/Heroku reverse proxy (secure cookies)
// Never serialize a raw recipe token, even on nested admin and plan responses.
app.set("json replacer", (key: string, value: unknown) =>
  key === "publicShareToken" || key === "public_share_token" ? undefined : value);
app.use(["/share", "/api/public/recipes", "/api/recipes/:id/share"], (_req, res, next) => {
  res.set({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" });
  next();
});
registerStripeWebhook(app);
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const PgSession = connectPgSimple(session);
const sessionSecret = process.env.SESSION_SECRET;
if (process.env.NODE_ENV === "production" && !sessionSecret) {
  throw new Error("SESSION_SECRET must be configured in production.");
}

app.use(session({
  store: new PgSession({
    pool,
    tableName: "session",
    createTableIfMissing: true,
  }),
  // This fallback is intentionally limited to local development.
  secret: sessionSecret || "development-only-session-secret-not-for-production",
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    sameSite: "lax",
  },
}));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  res.on("finish", () => {
    if (path.startsWith("/api")) {
      const route = req.route?.path ?? "/api/unknown";
      log(`${req.method} ${route} ${res.statusCode} in ${Date.now() - start}ms`);
    }
  });
  next();
});

(async () => {
  await ensureRuntimeSchema();
  const server = await registerRoutes(app);
  startReminders();
  void initCheckout();

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    if (/^\/(share|api\/public|api\/recipes\/[^/]+\/share)/i.test(_req.path)) {
      if (!res.headersSent) res.status(status).json({ message: "Unavailable" });
      return;
    }
    console.error(err);
    if (!res.headersSent) {
      res.status(status).json({ message });
    }
  });

  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = parseInt(process.env.PORT || '5000', 10);
  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
  });
})();
