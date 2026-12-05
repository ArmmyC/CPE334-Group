import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { apiErrorSchema } from '@cpe334-group/shared';
import { prisma } from '../src/db.js';
import { resetDatabase } from './helpers/database.js';
import { createAccount, createTestApp, logIn, sessionCookie, testPassword } from './helpers/app.js';
import { createCopy, createEquipmentType, createRequest } from './helpers/fixtures.js';

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function borrowerSession() {
  const app = createTestApp();
  const account = await createAccount('BORROWER');
  const cookie = sessionCookie(await logIn(app, account.email, testPassword))!;
  return { app, account, cookie };
}

// LAB-02 (#74): the cancel route took `0x1`, `1.0` and `1e0` as id 1 because it used Number().
describe('TEST-LAB02-01 the cancel route accepts only a plain positive integer id (SDS 5.1)', () => {
  it.each(['0x1', '1.0', '1e0', '+1', ' 1', '01x'])(
    'gives 404 NOT_FOUND for %j and changes nothing',
    async (id) => {
      const { app, account, cookie } = await borrowerSession();
      const type = await createEquipmentType();
      await createCopy(type.id);
      const pending = await createRequest(account.id, type.id, 'PENDING');

      const response = await request(app)
        .post(`/api/requests/${encodeURIComponent(id)}/cancel`)
        .set('Cookie', cookie);

      expect(response.status).toBe(404);
      expect(apiErrorSchema.parse(response.body).error.code).toBe('NOT_FOUND');
      const stored = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: pending.id } });
      expect(stored.status).toBe('PENDING');
    },
  );

  it('still cancels the own Pending request with its plain id', async () => {
    const { app, account, cookie } = await borrowerSession();
    const type = await createEquipmentType();
    await createCopy(type.id);
    const pending = await createRequest(account.id, type.id, 'PENDING');

    const response = await request(app)
      .post(`/api/requests/${pending.id}/cancel`)
      .set('Cookie', cookie);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('CANCELLED');
  });
});

// LAB-04 (#76): the borrower lists ignored unknown query parameters, unlike the catalog.
describe('TEST-LAB04-01 the borrower lists refuse unknown query parameters (SDS 5.1)', () => {
  it.each([
    ['/api/requests?foo=1', 'foo'],
    ['/api/loans?status=X', 'status'],
  ])('gives 400 VALIDATION_ERROR for %s', async (path, field) => {
    const { app, cookie } = await borrowerSession();

    const response = await request(app).get(path).set('Cookie', cookie);

    expect(response.status).toBe(400);
    const error = apiErrorSchema.parse(response.body).error;
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.fields?.[field]).toBe('Unknown parameter.');
  });

  it('still returns the lists when no parameter is given', async () => {
    const { app, cookie } = await borrowerSession();

    expect((await request(app).get('/api/requests').set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).get('/api/loans').set('Cookie', cookie)).status).toBe(200);
  });
});
