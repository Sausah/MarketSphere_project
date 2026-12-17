import { AskAssistantResponseSchema } from '@marketsphere/shared';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { AiAssistantClient } from '../src/lib/aiClient.js';
import { InMemoryMarketplaceDb } from './helpers/inMemoryDb.js';

describe('Assessment 07: LangGraph AI Assistant & Human Approval Gate', () => {
  it('completes read-only guidance without creating a proposal and handles AI fallback gracefully', async () => {
    const db = new InMemoryMarketplaceDb();
    const unavailableAssistant: AiAssistantClient = {
      runAssistant: async () => null,
      resumeAssistant: async () => false,
    };

    const app = createApp({ db, assistantClient: unavailableAssistant });
    const buyerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'aibuyer@example.com',
      password: 'StrongPassword123!',
      fullName: 'AI Buyer',
      role: 'BUYER',
    });
    const buyerToken = buyerReg.body.tokens.accessToken as string;

    const askRes = await request(app)
      .post('/api/v1/assistant/ask')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ prompt: 'How do I browse verified audio products?' });

    expect(askRes.status).toBe(200);
    const parsed = AskAssistantResponseSchema.parse(askRes.body);
    expect(parsed.status).toBe('COMPLETED');
    expect(parsed.requiresHumanApproval).toBe(false);
    expect(parsed.degraded).toBe(true);
    expect(parsed.proposal).toBeNull();
  });

  it('pauses consequential AI actions for human ADMIN approval and blocks non-admin decisions', async () => {
    const db = new InMemoryMarketplaceDb();
    await db.seedAdmin('admin@marketsphere.local', 'AdminPassword123!');

    const resumeMock = vi.fn().mockResolvedValue(true);
    const liveAssistant: AiAssistantClient = {
      runAssistant: async (prompt, orderId) => ({
        threadId: 'thr_live_001',
        intent: 'consequential_refund',
        status: 'AWAITING_HUMAN_APPROVAL',
        reply: 'Refund proposal created; awaiting human administrator approval.',
        requiresHumanApproval: true,
        proposedAction: {
          actionType: 'REFUND_ORDER',
          targetId: orderId ?? null,
          rationale: 'Buyer requested full refund.',
          riskLevel: 'HIGH',
          parameters: { prompt, orderId: orderId ?? null },
        },
      }),
      resumeAssistant: resumeMock,
    };

    const app = createApp({ db, assistantClient: liveAssistant });

    const buyerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'refundbuyer@example.com',
      password: 'StrongPassword123!',
      fullName: 'Refund Buyer',
      role: 'BUYER',
    });
    const buyerToken = buyerReg.body.tokens.accessToken as string;

    const askRes = await request(app)
      .post('/api/v1/assistant/ask')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ prompt: 'Issue refund for order ord_999', orderId: 'ord_999' });

    expect(askRes.status).toBe(200);
    const parsed = AskAssistantResponseSchema.parse(askRes.body);
    expect(parsed.status).toBe('AWAITING_HUMAN_APPROVAL');
    expect(parsed.requiresHumanApproval).toBe(true);
    expect(parsed.degraded).toBe(false);
    expect(parsed.proposal?.status).toBe('PENDING_APPROVAL');
    const proposalId = parsed.proposal!.id;

    // Buyer cannot approve their own AI proposal (403 Forbidden).
    const buyerApprove = await request(app)
      .post(`/api/v1/admin/assistant/proposals/${proposalId}/decision`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ decision: 'APPROVED' });
    expect(buyerApprove.status).toBe(403);

    // Admin signs in and approves the proposal.
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@marketsphere.local',
      password: 'AdminPassword123!',
    });
    const adminToken = adminLogin.body.tokens.accessToken as string;

    const adminApprove = await request(app)
      .post(`/api/v1/admin/assistant/proposals/${proposalId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', reviewNote: 'Confirmed return tracking' });

    expect(adminApprove.status).toBe(200);
    expect(adminApprove.body.proposal.status).toBe('APPROVED');
    expect(resumeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        threadId: 'thr_live_001',
        approved: true,
      }),
    );

    // Second decision attempt on already-decided proposal returns 409 Conflict.
    const doubleDecision = await request(app)
      .post(`/api/v1/admin/assistant/proposals/${proposalId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECTED' });
    expect(doubleDecision.status).toBe(409);
  });
});
