// Claude API list prices in US cents per million tokens. Cache writes use the 5-minute TTL rate (1.25x input).
// Update this table when Anthropic changes prices or the assistant moves to a new model.
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  "claude-sonnet-5-5": {
    input: 200,
    output: 1000,
    cacheRead: 20,
    cacheWrite: 250,
  },
  "claude-sonnet-5": {
    input: 200,
    output: 1000,
    cacheRead: 20,
    cacheWrite: 250,
  },
  "claude-opus-5-5": {
    input: 400,
    output: 2000,
    cacheRead: 20,
    cacheWrite: 500,
  },
  "claude-opus-5": { input: 500, output: 2500, cacheRead: 50, cacheWrite: 625 },
  "claude-haiku-5-5": {
    input: 10,
    output: 50,
    cacheRead: 1,
    cacheWrite: 12.5,
  },
  "claude-fable-5-1": {
    input: 1000,
    output: 5000,
    cacheRead: 25,
    cacheWrite: 1250,
  },
};

// An unknown model (for example a refusal fallback) is charged at the highest price, so the budget never under-counts.
const HIGHEST_PRICE: ModelPrice = {
  input: Math.max(...Object.values(MODEL_PRICES).map((p) => p.input)),
  output: Math.max(...Object.values(MODEL_PRICES).map((p) => p.output)),
  cacheRead: Math.max(...Object.values(MODEL_PRICES).map((p) => p.cacheRead)),
  cacheWrite: Math.max(...Object.values(MODEL_PRICES).map((p) => p.cacheWrite)),
};

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export function priceOf(model: string) {
  return MODEL_PRICES[model] ?? HIGHEST_PRICE;
}

// Tokens × cents per million tokens, in millicents, rounded up.
export function usageCostMillicents(model: string, usage: TokenUsage) {
  const price = priceOf(model);
  const centsTimesMillion =
    usage.inputTokens * price.input +
    usage.outputTokens * price.output +
    usage.cacheReadTokens * price.cacheRead +
    usage.cacheWriteTokens * price.cacheWrite;
  return Math.ceil(centsTimesMillion / 1000);
}
