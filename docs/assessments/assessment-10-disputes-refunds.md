# Assessment 10: Disputes, Refunds & Resolution Workflow

## Overview

Assessment 10 implements buyer-initiated vendor sub-order disputes, role-scoped dispute tracking, transactional administrative resolution (`APPROVED_REFUND` / `REJECTED`), and governance audit logging.

## Database Schema (`packages/db/prisma/schema.prisma`)

- `DisputeStatus` (`OPEN`, `UNDER_REVIEW`, `APPROVED_REFUND`, `REJECTED`)
- `DisputeReason` (`DAMAGED_ITEM`, `WRONG_ITEM`, `NOT_DELIVERED`, `QUALITY_ISSUE`, `OTHER`)
- `Dispute`: One-to-one with `VendorOrder` (`vendorOrderId` unique), capturing `refundAmountCents`, `resolutionNote`, `resolvedByUserId`, and `resolvedAt`.

## Security & Transactional Invariants

1. **Order Ownership**: Only the buyer who owns the parent `Order` may open a dispute on its `VendorOrder` (`403 Forbidden` otherwise).
2. **One Dispute Per Sub-Order**: Enforced cleanly via `findDisputeByVendorOrderId` (`409 Conflict`) and a unique DB constraint.
3. **Atomic Resolution & Audit Trail**: `DisputeService.resolveDispute` requires `ADMIN` role, prevents double resolution (`409`), cancels the `VendorOrder` (updating parent `Order` status) on `APPROVED_REFUND`, and records a `DISPUTE_RESOLVED` entry in `AuditLog` inside the same transaction.

## Endpoints & Web UI

- `POST /api/v1/disputes` (Buyer owner)
- `GET /api/v1/disputes` (Scoped to `BUYER`, `SELLER`, or all for `ADMIN`)
- `POST /api/v1/admin/disputes/:disputeId/resolve` (`ADMIN` only)
- Web UI: `/disputes` ([disputes/page.tsx](file:///c:/Users/saurabh/OneDrive/Desktop/project_4/apps/web/src/app/disputes/page.tsx)) and quick dispute links on `/orders`.
