// =============================================================================
// Server only: the one wire every model call goes over (OpenRouter, the one
// key: Jed, Oct 8). Brought back from mvp-testrun2-final for the upload engine
// (Phase 3) and cut down to what it needs. OPENROUTER_API_KEY never reaches a
// client component (TECH_RULES 6).
//
// PRIVACY (TECH_RULES 5): rosters name minors. Every request tells OpenRouter
// to route only to providers that keep nothing (zdr) and don't collect or
// train on prompts (data_collection: deny), with require_parameters so a
// provider that would drop either setting is never picked. If none matches,
// the call fails rather than going somewhere that keeps it. No temperature.
// Nothing in the request or the reply is logged; a failure is its code.
// =============================================================================

export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

/** Claude Sonnet 5.5 reads every upload (SPEC, Individual Team Section: Upload). */
export const UPLOAD_MODEL = "anthropic/claude-sonnet-5.5";

/** The privacy settings every request carries. Exported so a test can hold the request to them. */
export const PROVIDER_POLICY = { zdr: true, data_collection: "deny", require_parameters: true } as const;

/** How hard the model may think, as OpenRouter's reasoning.effort; "none" turns thinking off. */
export type ReasoningEffort = "none" | "low" | "medium" | "high";

export type ContentPart =
  { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } } | { type: "file"; file: { filename: string; file_data: string } };

export const textPart = (text: string): ContentPart => ({ type: "text", text });

export const imagePart = (mediaType: string, base64: string): ContentPart => ({
  type: "image_url",
  image_url: { url: `data:${mediaType};base64,${base64}` },
});

/** A PDF, read by the model itself (page images included), so a table's columns survive. Never the person's file name. */
export const pdfPart = (base64: string): ContentPart => ({
  type: "file",
  file: { filename: "upload.pdf", file_data: `data:application/pdf;base64,${base64}` },
});

export interface ChatRequest {
  model: string;
  system: string;
  content: ContentPart[];
  /** A strict JSON schema: every object closed, every property required. */
  schema: Record<string, unknown>;
  schemaName: string;
  maxTokens: number;
  reasoning: ReasoningEffort;
}

/** The usage block of an OpenRouter reply, as far as cost goes. */
export interface OpenRouterUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  /** What OpenRouter charged, in dollars. */
  cost?: number;
  prompt_tokens_details?: { cached_tokens?: number };
}

interface ChatReply {
  choices?: Array<{ finish_reason?: string | null; message?: { content?: string | null; refusal?: string | null } }>;
  usage?: OpenRouterUsage;
}

/** How one call ended. `text` is the model's JSON, unparsed. */
export type ChatOutcome =
  { kind: "text"; text: string; usage: OpenRouterUsage } | { kind: "length"; usage: OpenRouterUsage } | { kind: "empty"; usage: OpenRouterUsage };

export interface OpenRouterClient {
  apiKey: string;
  fetch: typeof fetch;
}

export function createOpenRouterClient(apiKey: string, fetcher: typeof fetch = fetch): OpenRouterClient {
  return { apiKey, fetch: fetcher };
}

/** Why a call failed, as a code. Carries nothing from the request or the reply. */
export type AiCode =
  | "ai_key_rejected"
  | "ai_no_model_access"
  | "ai_no_private_provider"
  | "ai_bad_request"
  | "ai_timeout"
  | "ai_rate_limited"
  | "ai_overloaded"
  | "ai_unreachable"
  | "ai_refused"
  | "ai_failed";

export class AiError extends Error {
  readonly code: AiCode;
  constructor(code: AiCode) {
    super(code);
    this.name = "AiError";
    this.code = code;
  }
}

/** The request body. Exported so a test can read exactly what is sent. */
export function chatBody(request: ChatRequest) {
  const hasPdf = request.content.some((part) => part.type === "file");
  return {
    model: request.model,
    max_tokens: request.maxTokens,
    // No temperature (TECH_RULES 5): Claude with thinking on doesn't take one,
    // and with require_parameters on that would leave no provider.
    reasoning: request.reasoning === "none" ? { enabled: false } : { effort: request.reasoning },
    messages: [
      { role: "system", content: request.system },
      { role: "user", content: request.content },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: request.schemaName, strict: true, schema: request.schema },
    },
    // A PDF goes to the model as itself, never through OpenRouter's own text
    // or OCR parsers: a stats table's meaning is in its columns.
    ...(hasPdf ? { plugins: [{ id: "file-parser", pdf: { engine: "native" } }] } : {}),
    provider: PROVIDER_POLICY,
    usage: { include: true },
  };
}

/** HTTP statuses as codes. */
export function failureFor(status: number): AiError {
  if (status === 401) return new AiError("ai_key_rejected");
  if (status === 402 || status === 403) return new AiError("ai_no_model_access");
  // Also what OpenRouter says when no provider meets the privacy settings.
  if (status === 404) return new AiError("ai_no_private_provider");
  if (status === 400 || status === 413 || status === 422) return new AiError("ai_bad_request");
  if (status === 408 || status === 504) return new AiError("ai_timeout");
  if (status === 429) return new AiError("ai_rate_limited");
  if (status >= 500) return new AiError("ai_overloaded");
  return new AiError("ai_failed");
}

function isTimeout(error: unknown): boolean {
  const name = error instanceof Error ? error.name : "";
  return name === "AbortError" || name === "TimeoutError";
}

/**
 * One call. Transport failures, HTTP errors and refusals throw an AiError.
 * `onUsage` hears about every reply that arrives, refused and cut-off ones
 * too, because those are paid for.
 */
export async function chat(
  client: OpenRouterClient,
  request: ChatRequest,
  signal: AbortSignal,
  onUsage?: (usage: OpenRouterUsage) => void,
): Promise<ChatOutcome> {
  let response: Response;
  try {
    response = await client.fetch(OPENROUTER_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${client.apiKey}`, "Content-Type": "application/json", "X-Title": "StatCast" },
      body: JSON.stringify(chatBody(request)),
      signal,
    });
  } catch (error) {
    throw new AiError(isTimeout(error) ? "ai_timeout" : "ai_unreachable");
  }

  if (!response.ok) throw failureFor(response.status);

  let reply: ChatReply;
  try {
    reply = (await response.json()) as ChatReply;
  } catch (error) {
    if (isTimeout(error)) throw new AiError("ai_timeout");
    return { kind: "empty", usage: {} };
  }

  const usage = reply.usage ?? {};
  onUsage?.(usage);

  const choice = reply.choices?.[0];
  if (choice?.message?.refusal || choice?.finish_reason === "content_filter") throw new AiError("ai_refused");
  if (choice?.finish_reason === "length") return { kind: "length", usage };

  const text = choice?.message?.content;
  if (typeof text !== "string" || text.length === 0) return { kind: "empty", usage };
  return { kind: "text", text, usage };
}
