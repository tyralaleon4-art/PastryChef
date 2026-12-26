import OpenAI from "openai";
export const openai = new OpenAI({
  apiKey:
    process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY,
  ...(process.env.AI_INTEGRATIONS_OPENAI_BASE_URL && {
    baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  }),
  timeout: 90000,
  maxRetries: 0,
});
// Some gateways explicitly reject legacy models. Never retry a timeout or a paid completion.
const unsupportedUntil = new Map<string, number>();
export async function compatible<T>(
  model: string,
  call: (m: string) => Promise<T>,
) {
  if ((unsupportedUntil.get(model) ?? 0) > Date.now())
    return call("gpt-6-luna");
  try {
    return await call(model);
  } catch (e) {
    if (
      e instanceof OpenAI.APIError &&
      (e.status === 400 || e.status === 404) &&
      /unsupported_model|model_not_found|model.*not supported/i.test(
        `${e.code} ${e.message}`,
      )
    ) {
      unsupportedUntil.set(model, Date.now() + 3600000);
      return call("gpt-6-luna");
    }
    throw e;
  }
}
