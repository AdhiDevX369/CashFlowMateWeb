import "server-only";
import { getServerEnv } from "@/env";

export interface OpenRouterChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenRouterCompletionResult {
  content: string;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
}

function buildHeaders(apiKey: string) {
  const env = getServerEnv();
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": env.NEXT_PUBLIC_APP_URL,
    "X-Title": `${env.NEXT_PUBLIC_APP_NAME} Ethical RAG`,
  };
}

/**
 * Generates 1536-dim vector embeddings via OpenRouter Embeddings API.
 * Gracefully returns null if embeddings endpoint is unavailable so lexical FTS + RRF continues uninterrupted.
 */
export async function generateOpenRouterEmbedding(
  text: string
): Promise<number[] | null> {
  const env = getServerEnv();
  if (!env.OPENROUTER_API_KEY) return null;

  try {
    const res = await fetch(`${env.OPENROUTER_BASE_URL}/embeddings`, {
      method: "POST",
      headers: buildHeaders(env.OPENROUTER_API_KEY),
      body: JSON.stringify({
        model: env.OPENROUTER_EMBEDDING_MODEL,
        input: text.slice(0, 6000),
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ embedding?: number[] }>;
    };
    const vec = json.data?.[0]?.embedding;
    if (Array.isArray(vec) && vec.length === 1536) {
      return vec;
    }
    return null;
  } catch {
    return null;
  }
}

export interface OpenRouterChatOptions {
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

/**
 * Requests a grounded financial advisor completion from OpenRouter using Google Gemini 3.5 Flash
 * (`google/gemini-3.5-flash` from env) with automatic resilience fallback if a regional slug is unavailable.
 */
export async function generateOpenRouterChat(
  messages: OpenRouterChatMessage[],
  options?: OpenRouterChatOptions
): Promise<OpenRouterCompletionResult> {
  const env = getServerEnv();
  if (!env.OPENROUTER_API_KEY) {
    throw new Error(
      "OPENROUTER_API_KEY is not configured on the server environment."
    );
  }

  const candidateModels = Array.from(
    new Set([
      env.OPENROUTER_CHAT_MODEL,
      "google/gemini-2.5-flash",
      "google/gemini-2.0-flash-001",
    ])
  );

  let lastError = "OpenRouter request failed.";
  const temperature = options?.temperature ?? 0.2;
  const maxTokens = options?.maxTokens ?? 900;
  const timeoutMs = options?.timeoutMs ?? 25_000;

  for (const modelSlug of candidateModels) {
    try {
      const res = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: buildHeaders(env.OPENROUTER_API_KEY),
        body: JSON.stringify({
          model: modelSlug,
          messages,
          temperature,
          max_tokens: maxTokens,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const errBody = await res.text();
        lastError = `OpenRouter (${modelSlug}) HTTP ${res.status}: ${errBody.slice(0, 220)}`;
        // Only retry next fallback model on 400/404 invalid/unavailable model errors
        if (res.status === 400 || res.status === 404) {
          continue;
        }
        throw new Error(lastError);
      }

      const json = (await res.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };

      const content = json.choices?.[0]?.message?.content?.trim() || "";
      return {
        content,
        modelUsed: json.model || modelSlug,
        inputTokens: json.usage?.prompt_tokens ?? 0,
        outputTokens: json.usage?.completion_tokens ?? 0,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (modelSlug === candidateModels.at(-1)) {
        throw new Error(lastError);
      }
    }
  }

  throw new Error(lastError);
}
