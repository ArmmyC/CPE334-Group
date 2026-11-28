import { dueDateFor } from './due-date.js';

// F-10 (BR-09, NFR-08). The only place that works out today's date for the overdue rule, so the
// overdue field, the overdue=true filter, and later BR-11 agree. The result has the same form as
// a stored due date: midnight UTC of the Asia/Bangkok calendar date.
export function bangkokToday(now: Date): Date {
  return dueDateFor(now, 0);
}

// A loan is overdue when its due date is before today. On the due date it is not overdue.
// Overdue is calculated on read and never stored.
export function isOverdue(dueDate: Date, now: Date): boolean {
  return dueDate < bangkokToday(now);
}
