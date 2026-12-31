import type { KeyAi } from "./studioTypes";

/** Services a person can give a key for, with the address each answers at and where a key is made. */
export const SERVICES: Record<Exclude<KeyAi, "api">, { name: string; url: string; keys: string }> = {
  openrouter: { name: "OpenRouter", url: "https://openrouter.ai/api/v1", keys: "openrouter.ai/keys" },
  openai: { name: "OpenAI", url: "https://api.openai.com/v1", keys: "platform.openai.com/api-keys" },
  anthropic: { name: "Anthropic", url: "https://api.anthropic.com/v1", keys: "platform.claude.com/settings/keys" },
  google: { name: "Google Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai", keys: "aistudio.google.com/apikey" },
};

/** Others that answer in OpenAI's way, to fill in the address of "any other service". */
export const OTHERS = [
  { name: "Groq", url: "https://api.groq.com/openai/v1", keys: "console.groq.com/keys" },
  { name: "DeepSeek", url: "https://api.deepseek.com/v1", keys: "platform.deepseek.com/api_keys" },
  { name: "xAI", url: "https://api.x.ai/v1", keys: "console.x.ai" },
  { name: "Mistral", url: "https://api.mistral.ai/v1", keys: "console.mistral.ai/api-keys" },
];

export const plainUrl = (url: string) => url.trim().replace(/\/+$/, "");

/** Which service an address belongs to. */
export const serviceAt = (url: string): KeyAi => (Object.entries(SERVICES).find(([, s]) => s.url === plainUrl(url))?.[0] as KeyAi | undefined) ?? "api";
