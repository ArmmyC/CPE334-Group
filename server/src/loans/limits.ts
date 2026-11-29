import type { Prisma } from '@prisma/client';
import { HttpError } from '../http/errors.js';
import { bangkokToday } from './overdue.js';

// F-11 (BR-10, BR-11). Both checks read through the caller's transaction, which already holds
// the borrower row lock (SDS 2.5), so a parallel request waits and then sees the first one.
export const MAX_ACTIVE_LOANS = 3;

const hasOverdueLoan = () =>
  new HttpError(
    409,
    'HAS_OVERDUE_LOAN',
    'You have an overdue loan. Return it before you borrow more.',
  );

const loanLimitReached = () =>
  new HttpError(409, 'LOAN_LIMIT_REACHED', 'You already have 3 active loans or Pending requests.');

// BR-11: any active loan due before today in Asia/Bangkok (F-10).
export async function assertNoOverdueLoan(
  tx: Prisma.TransactionClient,
  borrowerId: number,
  now: Date,
): Promise<void> {
  const overdue = await tx.loan.count({
    where: { borrowerId, status: 'ACTIVE', dueDate: { lt: bangkokToday(now) } },
  });
  if (overdue > 0) {
    throw hasOverdueLoan();
  }
}

// BR-10. A new request counts Pending requests as well. A checkout does not, because the
// request it fulfils is one of them.
export async function assertBelowLoanLimit(
  tx: Prisma.TransactionClient,
  borrowerId: number,
  { countPending }: { countPending: boolean },
): Promise<void> {
  const active = await tx.loan.count({ where: { borrowerId, status: 'ACTIVE' } });
  const pending = countPending
    ? await tx.borrowRequest.count({ where: { borrowerId, status: 'PENDING' } })
    : 0;
  if (active + pending >= MAX_ACTIVE_LOANS) {
    throw loanLimitReached();
  }
}
