import { z } from 'zod';

export const AI_PROPOSAL_STATUSES = ['PENDING_APPROVAL', 'APPROVED', 'REJECTED'] as const;

export type AiProposalStatus = (typeof AI_PROPOSAL_STATUSES)[number];

export const AskAssistantSchema = z.object({
  prompt: z.string().trim().min(2, 'Prompt is required').max(1000),
  orderId: z.string().trim().optional(),
});

export type AskAssistantInput = z.infer<typeof AskAssistantSchema>;

export const ReviewAiProposalSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNote: z.string().trim().max(400).optional(),
});

export type ReviewAiProposalInput = z.infer<typeof ReviewAiProposalSchema>;

export const ProposedActionSchema = z.object({
  actionType: z.string(),
  targetId: z.string().nullable(),
  rationale: z.string(),
  riskLevel: z.enum(['LOW', 'HIGH']),
  parameters: z.record(z.unknown()),
});

export type ProposedAction = z.infer<typeof ProposedActionSchema>;

export const AiActionProposalSchema = z.object({
  id: z.string(),
  requestedByUserId: z.string(),
  threadId: z.string(),
  prompt: z.string(),
  intent: z.string(),
  actionType: z.string(),
  targetId: z.string().nullable(),
  rationale: z.string(),
  parameters: z.record(z.unknown()),
  status: z.enum(AI_PROPOSAL_STATUSES),
  reviewedByUserId: z.string().nullable(),
  reviewNote: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
});

export type AiActionProposal = z.infer<typeof AiActionProposalSchema>;

export const AskAssistantResponseSchema = z.object({
  threadId: z.string(),
  intent: z.string(),
  status: z.enum(['COMPLETED', 'AWAITING_HUMAN_APPROVAL']),
  reply: z.string(),
  requiresHumanApproval: z.boolean(),
  degraded: z.boolean(),
  proposal: AiActionProposalSchema.nullable(),
});

export type AskAssistantResponse = z.infer<typeof AskAssistantResponseSchema>;
