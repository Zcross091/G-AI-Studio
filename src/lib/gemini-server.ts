import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export const ALLOWED_TEXT_MODELS = [
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
  'gemini-3.5-flash-lite',
] as const;

export type TextModelId = (typeof ALLOWED_TEXT_MODELS)[number];

export const ALLOWED_IMAGE_SIZES = ['1K', '2K', '4K'] as const;
export type ImageSizeId = (typeof ALLOWED_IMAGE_SIZES)[number];

export const ALLOWED_ASPECT_RATIOS = [
  '1:1',
  '16:9',
  '4:3',
  '3:4',
  '9:16',
  '21:9',
  '3:2',
  '2:3',
] as const;

export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach an API key.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Rate limit or free-tier quota reached for this model. Switch to gemini-4-hydrogen or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return {
      status: 403,
      message:
        'This model requires a valid or billing-enabled API key. Check your key in Settings > Secrets, or switch to gemini-4-hydrogen.',
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      message: 'Requested Gemini model is unavailable for this API key.',
    };
  }
  return {
    status: 500,
    message: raw || 'Gemini request failed.',
  };
}

export { ThinkingLevel };
