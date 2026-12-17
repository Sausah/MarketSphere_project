import { env } from '../config/env.js';
import { logger } from './logger.js';

export interface AiSearchCandidate {
  productId: string;
  title: string;
  description: string | null;
  categoryName: string;
}

export interface AiSemanticRankResult {
  productId: string;
  score: number;
}

export interface AiSearchClient {
  rankCandidates(
    query: string,
    candidates: AiSearchCandidate[],
    topK: number,
  ): Promise<AiSemanticRankResult[] | null>;
}

export class HttpAiSearchClient implements AiSearchClient {
  async rankCandidates(
    query: string,
    candidates: AiSearchCandidate[],
    topK: number,
  ): Promise<AiSemanticRankResult[] | null> {
    if (candidates.length === 0) {
      return [];
    }

    try {
      const response = await fetch(`${env.AI_SERVICE_URL}/ai/search/semantic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, candidates, topK }),
        signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
      });

      if (!response.ok) {
        logger.warn({
          message: 'AI search service returned non-OK status; falling back to lexical search',
          statusCode: response.status,
        });
        return null;
      }

      const payload = (await response.json()) as {
        results?: AiSemanticRankResult[];
      };
      return Array.isArray(payload.results) ? payload.results : null;
    } catch (error) {
      logger.warn({
        message: 'AI search service unreachable; degrading gracefully to lexical fallback',
        err: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }
}

export interface AiAssistantRunResult {
  threadId: string;
  intent: string;
  status: 'COMPLETED' | 'AWAITING_HUMAN_APPROVAL';
  reply: string;
  requiresHumanApproval: boolean;
  proposedAction: {
    actionType: string;
    targetId: string | null;
    rationale: string;
    riskLevel: 'LOW' | 'HIGH';
    parameters: Record<string, unknown>;
  } | null;
}

export interface AiAssistantClient {
  runAssistant(prompt: string, orderId?: string): Promise<AiAssistantRunResult | null>;
  resumeAssistant(params: {
    threadId: string;
    approved: boolean;
    reviewerId: string;
    reviewNote?: string;
  }): Promise<boolean>;
}

export class HttpAiAssistantClient implements AiAssistantClient {
  async runAssistant(prompt: string, orderId?: string): Promise<AiAssistantRunResult | null> {
    try {
      const response = await fetch(`${env.AI_SERVICE_URL}/ai/assistant/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...(orderId ? { orderId } : {}) }),
        signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
      });
      if (!response.ok) {
        logger.warn({
          message: 'AI assistant service returned non-OK status; using graceful fallback',
          statusCode: response.status,
        });
        return null;
      }
      return (await response.json()) as AiAssistantRunResult;
    } catch (error) {
      logger.warn({
        message: 'AI assistant service unreachable; degrading gracefully',
        err: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async resumeAssistant(params: {
    threadId: string;
    approved: boolean;
    reviewerId: string;
    reviewNote?: string;
  }): Promise<boolean> {
    try {
      const response = await fetch(`${env.AI_SERVICE_URL}/ai/assistant/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}
