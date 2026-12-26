---
name: AI provider compatibility
description: Model availability for Pastry Pro AI features
---
Do not infer provider support from working TypeScript or other pre-existing routes.
**Why:** The development AI provider returned HTTP 400 UNSUPPORTED_MODEL for gpt-4o-mini on 2026-12-26. Production on Render may use a different provider configuration.
**How to apply:** Use a synthetic input to verify compatibility, latency and response fields without logging payloads. Check provider support separately for deployment.
