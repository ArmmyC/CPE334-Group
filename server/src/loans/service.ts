import type { PrismaClient } from '@prisma/client';
import type {
  CustodianLoan,
  Loan,
  RenewLoanResult,
  ReturnLoanBody,
  ReturnLoanResult,
} from '@cpe334-group/shared';
import type { Clock } from '../clock.js';
import { HttpError } from '../http/errors.js';
import { recordStatusChange } from '../history/service.js';
import { addDays } from './due-date.js';
import { bangkokToday, isOverdue } from './overdue.js';

// SDS 2.5: the transaction waits up to 5 seconds for a pool connection and runs up to 10.
const TRANSACTION_OPTIONS = { maxWait: 5000, timeout: 10000 };

// Loan reads: the borrower's own loans (F-03) and the custodian's active loans (F-05). F-04 is
// the first feature that writes loans.
export function createLoanService({ prisma, clock }: { prisma: PrismaClient; clock: Clock }) {
  return {
    async listOwn(borrowerId: number): Promise<Loan[]> {
      const now = clock.now();
      const rows = await prisma.loan.findMany({
        where: { borrowerId },
        include: { copy: { include: { equipmentType: true } } },
        orderBy: [{ checkedOutAt: 'desc' }, { id: 'desc' }],
      });
      return rows.map((row) => ({
        id: row.id,
        equipmentType: { id: row.copy.equipmentType.id, name: row.copy.equipmentType.name },
        assetTag: row.copy.assetTag,
        checkedOutAt: row.checkedOutAt.toISOString(),
        // The due date is a calendar date (SDS 8), stored with no time.
        dueDate: row.dueDate.toISOString().slice(0, 10),
        status: row.status,
        overdue: row.status === 'ACTIVE' && isOverdue(row.dueDate, now),
      }));
    },

    // F-05 (contract section 1.3). One query: the lab filter is part of the where clause, so a
    // loan in a lab the custodian is not assigned to (BR-15) is never read. A custodian with no
    // assignment matches nothing and gets an empty list.
    // F-10: the overdue filter is part of the query, and the clock is read once so that the filter
    // and the overdue fields agree.
    async listActiveForCustodian(
      custodianId: number,
      {
        overdueOnly,
        labId,
        borrowerId,
      }: { overdueOnly: boolean; labId?: number; borrowerId?: number },
    ): Promise<CustodianLoan[]> {
      const now = clock.now();
      const rows = await prisma.loan.findMany({
        where: {
          status: 'ACTIVE',
          ...(overdueOnly && { dueDate: { lt: bangkokToday(now) } }),
          ...(borrowerId && { borrowerId }),
          // F-17: the lab filter sits next to the assigned-lab scope, so it can only narrow it.
          copy: {
            equipmentType: {
              lab: { assignments: { some: { custodianId } } },
              ...(labId && { labId }),
            },
          },
        },
        select: {
          id: true,
          checkedOutAt: true,
          dueDate: true,
          renewedAt: true,
          borrower: { select: { id: true, name: true } },
          copy: {
            select: {
              assetTag: true,
              equipmentType: {
                select: { id: true, name: true, lab: { select: { id: true, name: true } } },
              },
            },
          },
        },
        orderBy: [{ dueDate: 'asc' }, { checkedOutAt: 'asc' }, { id: 'asc' }],
      });
      return rows.map((row) => ({
        id: row.id,
        borrower: row.borrower,
        equipmentType: { id: row.copy.equipmentType.id, name: row.copy.equipmentType.name },
        lab: row.copy.equipmentType.lab,
        assetTag: row.copy.assetTag,
        checkedOutAt: row.checkedOutAt.toISOString(),
        dueDate: row.dueDate.toISOString().slice(0, 10),
        status: 'ACTIVE',
        overdue: isOverdue(row.dueDate, now),
        renewed: row.renewedAt !== null,
      }));
    },

    // F-09 (contract section 1.3). One transaction: scope check, a conditional update that lets
    // only one of several parallel returns win (BR-07), the copy update (BR-08), and two history
    // entries (F-07). Any refusal rolls everything back.
    async returnLoan(
      custodianId: number,
      loanId: number,
      body: ReturnLoanBody,
    ): Promise<ReturnLoanResult> {
      return prisma.$transaction(async (tx) => {
        const found = await tx.loan.findFirst({
          where: {
            id: loanId,
            copy: { equipmentType: { lab: { assignments: { some: { custodianId } } } } },
          },
          include: { copy: true },
        });
        if (!found) {
          throw new HttpError(404, 'NOT_FOUND', 'This loan could not be found.');
        }

        const now = clock.now();
        const updated = await tx.loan.updateMany({
          where: { id: loanId, status: 'ACTIVE' },
          data: {
            status: 'RETURNED',
            returnedAt: now,
            returnedById: custodianId,
            returnNote: body.note,
          },
        });
        if (updated.count === 0) {
          throw new HttpError(409, 'INVALID_STATUS', 'This loan was already returned.');
        }

        const copyStatus = body.damaged ? ('IN_MAINTENANCE' as const) : ('AVAILABLE' as const);
        const copyUpdated = await tx.copy.updateMany({
          where: { id: found.copyId, status: 'ON_LOAN' },
          data: { status: copyStatus },
        });
        if (copyUpdated.count === 0) {
          // An Active loan always has an On loan copy, so this is a broken invariant, not a
          // client mistake. The error rolls the loan update back.
          throw new Error(`Copy ${found.copyId} of active loan ${loanId} is not On loan.`);
        }

        await recordStatusChange(tx, clock, {
          entityType: 'LOAN',
          entityId: loanId,
          actorId: custodianId,
          oldStatus: 'ACTIVE',
          newStatus: 'RETURNED',
        });
        await recordStatusChange(tx, clock, {
          entityType: 'COPY',
          entityId: found.copyId,
          actorId: custodianId,
          oldStatus: 'ON_LOAN',
          newStatus: copyStatus,
        });

        return {
          id: loanId,
          status: 'RETURNED' as const,
          returnedAt: now.toISOString(),
          copy: { id: found.copyId, assetTag: found.copy.assetTag, status: copyStatus },
        };
      }, TRANSACTION_OPTIONS);
    },

    // F-16 (contract section 1.3). Scope check, state checks in a fixed order, then a conditional
    // update that lets only one of several parallel renewals win (BR-14), and one history row.
    // The clock is read once, so the overdue check, renewed_at and the history row agree.
    async renewLoan(custodianId: number, loanId: number): Promise<RenewLoanResult> {
      const now = clock.now();
      return prisma.$transaction(async (tx) => {
        const found = await tx.loan.findFirst({
          where: {
            id: loanId,
            copy: { equipmentType: { lab: { assignments: { some: { custodianId } } } } },
          },
          include: { copy: { include: { equipmentType: true } } },
        });
        if (!found) {
          throw new HttpError(404, 'NOT_FOUND', 'This loan could not be found.');
        }
        if (found.status !== 'ACTIVE') {
          throw new HttpError(409, 'INVALID_STATUS', 'Only an active loan can be renewed.');
        }
        if (found.renewedAt !== null) {
          throw new HttpError(409, 'ALREADY_RENEWED', 'This loan was already renewed.');
        }
        if (isOverdue(found.dueDate, now)) {
          throw new HttpError(409, 'LOAN_OVERDUE', 'An overdue loan cannot be renewed.');
        }

        const dueDate = addDays(found.dueDate, found.copy.equipmentType.loanPeriodDays);
        const updated = await tx.loan.updateMany({
          where: { id: loanId, status: 'ACTIVE', renewedAt: null, dueDate: found.dueDate },
          data: { dueDate, renewedAt: now },
        });
        if (updated.count === 0) {
          // Another transaction changed the loan after the checks. A return that won leaves it
          // no longer Active, and only a renewal that won gives ALREADY_RENEWED.
          const current = await tx.loan.findUniqueOrThrow({
            where: { id: loanId },
            select: { status: true },
          });
          if (current.status !== 'ACTIVE') {
            throw new HttpError(409, 'INVALID_STATUS', 'Only an active loan can be renewed.');
          }
          throw new HttpError(409, 'ALREADY_RENEWED', 'This loan was already renewed.');
        }

        await recordStatusChange(
          tx,
          { now: () => now },
          {
            entityType: 'LOAN',
            entityId: loanId,
            actorId: custodianId,
            oldStatus: 'ACTIVE',
            newStatus: 'ACTIVE',
          },
        );

        return {
          id: loanId,
          dueDate: dueDate.toISOString().slice(0, 10),
          renewedAt: now.toISOString(),
        };
      }, TRANSACTION_OPTIONS);
    },
  };
}

export type LoanService = ReturnType<typeof createLoanService>;
