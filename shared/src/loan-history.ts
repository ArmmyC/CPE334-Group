import { z } from 'zod';

// F-18 loan history of a copy or a borrower (FR-20), used by the API and the UI.

export const LOAN_HISTORY_DEFAULT_LIMIT = 50;
export const LOAN_HISTORY_MAX_LIMIT = 100;

const refSchema = z.object({ id: z.number().int().positive(), name: z.string() });

export const loanHistoryItemSchema = z.object({
  id: z.number().int().positive(),
  borrower: refSchema,
  copyId: z.number().int().positive(),
  assetTag: z.string(),
  equipmentType: refSchema,
  lab: refSchema,
  checkedOutAt: z.string(),
  dueDate: z.string(),
  status: z.enum(['ACTIVE', 'RETURNED']),
  // F-10: calculated when read, and false for a Returned loan (BR-09).
  overdue: z.boolean(),
  returnedAt: z.string().nullable(),
  returnNote: z.string().nullable(),
  renewed: z.boolean(),
});

export type LoanHistoryItem = z.infer<typeof loanHistoryItemSchema>;

export const loanHistoryResponseSchema = z.object({
  items: z.array(loanHistoryItemSchema),
  nextBeforeId: z.number().int().positive().nullable(),
});

export type LoanHistoryResponse = z.infer<typeof loanHistoryResponseSchema>;
