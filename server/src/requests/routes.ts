import type { RequestHandler } from 'express';
import { createRequestSchema, noQuerySchema } from '@cpe334-group/shared';
import { checkQuery } from '../http/query.js';
import { HttpError } from '../http/errors.js';
import { validateBody } from '../http/validate.js';
import type { RequestService } from './service.js';

// Ids are 32-bit integer columns, so a larger value would fail inside Prisma with a 500.
const MAX_ID = 2_147_483_647;
const DIGITS_ONLY = /^[0-9]+$/;

// A route id arrives as text. A value that is not a positive integer in the column range cannot
// be a request of this borrower, so it gets the same 404 as a missing one.
function parseId(value: string): number {
  // Number() would also accept 0x1, 1.0 and 1e0, so only plain digits are read (LAB-02).
  const id = DIGITS_ONLY.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(id) || id <= 0 || id > MAX_ID) {
    throw new HttpError(404, 'NOT_FOUND', 'This request could not be found.');
  }
  return id;
}

export function requestHandlers({ requests }: { requests: RequestService }) {
  const create: RequestHandler = async (request, response) => {
    const body = validateBody(createRequestSchema, request.body);
    const created = await requests.submit(response.locals.user!.id, body);
    response.status(201).json(created);
  };

  const list: RequestHandler = async (request, response) => {
    checkQuery(noQuerySchema, [], request.query);
    response.json({ items: await requests.listOwn(response.locals.user!.id) });
  };

  const cancel: RequestHandler = async (request, response) => {
    const cancelled = await requests.cancel(
      response.locals.user!.id,
      parseId(String(request.params.id)),
    );
    response.json(cancelled);
  };

  return { create, list, cancel };
}
