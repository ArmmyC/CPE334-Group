import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const borrower = {
  id: 3,
  name: 'Arisa Kittipong',
  email: 'borrower1@example.com',
  role: 'BORROWER',
};

const pendingRequest = {
  id: 10,
  equipmentType: { id: 4, name: 'Oscilloscope' },
  lab: { name: 'Embedded Lab' },
  purpose: 'Sensor test',
  status: 'PENDING',
  createdAt: '2026-11-06T03:00:00.000Z',
  decidedAt: null,
};

const typeDetail = {
  id: 4,
  name: 'Oscilloscope',
  category: 'Instruments',
  description: 'Two channels',
  loanPeriodDays: 14,
  lab: { id: 1, name: 'Embedded Lab' },
  availableCount: 2,
};

type Handler = (init?: RequestInit) => Response | Promise<Response>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sessionEnded = () =>
  json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' } }, 401);

function stubApi(handlers: Record<string, Handler>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const key = `${init?.method ?? 'GET'} ${String(input)}`;
      if (handlers[key]) return handlers[key](init);
      if (key === 'GET /api/health') return json({ status: 'ok', database: 'ok' });
      throw new Error(`Unexpected request ${key}`);
    }),
  );
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

// LAB-01 (#73): a 401 on these three borrower screens left the user "signed in" with a failing
// Retry. SDS 4.2: a 401 checks the session again and a signed-out user goes to the Log in page.
describe('TEST-LAB01-01 borrower screens check the session again on a 401 (SDS 4.2)', () => {
  it('My requests: a 401 while loading shows the Log in page', async () => {
    let ended = false;
    stubApi({
      'GET /api/auth/me': () => (ended ? sessionEnded() : json(borrower)),
      'GET /api/requests': () => {
        ended = true;
        return sessionEnded();
      },
      'GET /api/loans': sessionEnded,
    });
    renderApp('/my');

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });

  it('My requests: a 401 on Cancel shows the Log in page', async () => {
    let ended = false;
    stubApi({
      'GET /api/auth/me': () => (ended ? sessionEnded() : json(borrower)),
      'GET /api/requests': () => json({ items: [pendingRequest] }),
      'GET /api/loans': () => json({ items: [] }),
      'POST /api/requests/10/cancel': () => {
        ended = true;
        return sessionEnded();
      },
    });
    renderApp('/my');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel request for Oscilloscope' }),
    );

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });

  it('Submit request: a 401 shows the Log in page', async () => {
    let ended = false;
    stubApi({
      'GET /api/auth/me': () => (ended ? sessionEnded() : json(borrower)),
      'GET /api/equipment-types/4': () => json(typeDetail),
      'POST /api/requests': () => {
        ended = true;
        return sessionEnded();
      },
    });
    renderApp('/catalog/4');

    await userEvent.click(await screen.findByRole('button', { name: 'Submit request' }));

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });
});
