import crypto from 'node:crypto';
import {
  ConflictError,
  NotFoundError,
  type AiActionProposal,
  type AskAssistantInput,
  type AskAssistantResponse,
} from '@marketsphere/shared';
import type { AiAssistantClient, AiAssistantRunResult } from '../lib/aiClient.js';
import type { DbAiProposalRecord, MarketplaceDb } from '../lib/db.js';
import type { AuthenticatedUser } from '../types/express.js';

function toProposal(record: DbAiProposalRecord): AiActionProposal {
  return {
    id: record.id,
    requestedByUserId: record.requestedByUserId,
    threadId: record.threadId,
    prompt: record.prompt,
    intent: record.intent,
    actionType: record.actionType,
    targetId: record.targetId,
    rationale: record.rationale,
    parameters: record.parameters,
    status: record.status,
    reviewedByUserId: record.reviewedByUserId,
    reviewNote: record.reviewNote,
    reviewedAt: record.reviewedAt ? record.reviewedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
  };
}

function deterministicFallbackRun(prompt: string, orderId?: string): AiAssistantRunResult {
  const lower = prompt.toLowerCase();
  let actionType: string | null = null;
  if (lower.includes('refund')) actionType = 'REFUND_ORDER';
  else if (lower.includes('cancel')) actionType = 'CANCEL_ORDER';
  else if (lower.includes('stock') || lower.includes('inventory')) actionType = 'ADJUST_INVENTORY';
  else if (lower.includes('suspend') || lower.includes('payout'))
    actionType = 'ADMIN_GOVERNANCE_ACTION';

  if (actionType) {
    return {
      threadId: `thr_fallback_${crypto.randomUUID().slice(0, 8)}`,
      intent: `consequential_${actionType.toLowerCase()}`,
      status: 'AWAITING_HUMAN_APPROVAL',
      requiresHumanApproval: true,
      reply: `Proposed ${actionType} requires explicit human approval before execution (graceful fallback).`,
      proposedAction: {
        actionType,
        targetId: orderId ?? null,
        rationale: 'Fallback classifier flagged consequential action.',
        riskLevel: 'HIGH',
        parameters: { prompt, orderId: orderId ?? null },
      },
    };
  }

  return {
    threadId: `thr_fallback_${crypto.randomUUID().slice(0, 8)}`,
    intent: 'read_only_catalog_qa',
    status: 'COMPLETED',
    requiresHumanApproval: false,
    reply:
      'AI assistant is running in graceful fallback mode. Use /catalog to browse products and /orders to check order status.',
    proposedAction: null,
  };
}

export class AssistantService {
  constructor(
    private readonly db: MarketplaceDb,
    private readonly aiClient: AiAssistantClient,
  ) {}

  async ask(userId: string, input: AskAssistantInput): Promise<AskAssistantResponse> {
    const liveResult = await this.aiClient.runAssistant(input.prompt, input.orderId);
    const degraded = liveResult === null;
    const result = liveResult ?? deterministicFallbackRun(input.prompt, input.orderId);

    if (!result.requiresHumanApproval || !result.proposedAction) {
      return {
        threadId: result.threadId,
        intent: result.intent,
        status: 'COMPLETED',
        reply: result.reply,
        requiresHumanApproval: false,
        degraded,
        proposal: null,
      };
    }

    const saved = await this.db.createAiProposal({
      requestedByUserId: userId,
      threadId: result.threadId,
      prompt: input.prompt,
      intent: result.intent,
      actionType: result.proposedAction.actionType,
      targetId: result.proposedAction.targetId,
      rationale: result.proposedAction.rationale,
      parameters: result.proposedAction.parameters,
    });

    return {
      threadId: result.threadId,
      intent: result.intent,
      status: 'AWAITING_HUMAN_APPROVAL',
      reply: result.reply,
      requiresHumanApproval: true,
      degraded,
      proposal: toProposal(saved),
    };
  }

  async listProposals(actor: AuthenticatedUser): Promise<AiActionProposal[]> {
    const rows =
      actor.role === 'ADMIN'
        ? await this.db.listAiProposals()
        : await this.db.listAiProposals(actor.id);
    return rows.map(toProposal);
  }

  async decideProposal(
    adminActor: AuthenticatedUser,
    proposalId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote?: string,
  ): Promise<AiActionProposal> {
    const decided = await this.db.transaction(async (tx) => {
      const existing = await tx.findAiProposalById(proposalId);
      if (!existing) {
        throw new NotFoundError('AI action proposal not found');
      }
      if (existing.status !== 'PENDING_APPROVAL') {
        throw new ConflictError(`Proposal has already been ${existing.status}`);
      }

      const updated = await tx.decideAiProposal(proposalId, {
        status: decision,
        reviewedByUserId: adminActor.id,
        reviewNote,
      });

      await tx.createAuditLog({
        actorUserId: adminActor.id,
        action: 'AI_PROPOSAL_DECIDED',
        entityType: 'AiActionProposal',
        entityId: proposalId,
        metadata: { decision, actionType: existing.actionType, targetId: existing.targetId },
      });

      return updated;
    });

    await this.aiClient.resumeAssistant({
      threadId: decided.threadId,
      approved: decision === 'APPROVED',
      reviewerId: adminActor.id,
      ...(reviewNote ? { reviewNote } : {}),
    });

    return toProposal(decided);
  }
}
