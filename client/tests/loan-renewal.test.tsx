import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const custodian = {
  id: 1,
  name: 'Napat Srisuk',
  email: 'custodian.embedded@example.com',
  role: 'CUSTODIAN',
};

const lab = { id: 1, name: 'Embedded Systems Lab' };

function loan(id: number, assetTag: string, dueDate: string, renewed: boolean) {
  return {
    id,
    borrower: { id: 100 + id, name: `Borrower ${id}` },
    equipmentType: { id: 10 + id, name: 'Logic analyzer' },
    lab,
    assetTag,
    checkedOutAt: '2026-11-03T08:30:00.000Z',
    dueDate,
    status: 'ACTIVE',
    overdue: false,
    renewed,
  };
}

type Handler = (init?: RequestInit) => Response | Promise<Response>;

function errorBody(status: number, code: string, message: string) {
  return json({ error: { code, message } }, status);
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubApi(handlers: Record<string, Handler>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    if (handlers[key]) return handlers[key](init);
    if (key === 'GET /api/health') return json({ status: 'ok', database: 'ok' });
    throw new Error(`Unexpected request ${key}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/custodian/loans']}>
      <App />
    </MemoryRouter>,
  );
}

const LIST = 'GET /api/custodian/loans';
const RENEW = 'POST /api/custodian/loans/7/renew';
const asCustodian = { 'GET /api/auth/me': () => json(custodian) };

function listCalls(fetchMock: ReturnType<typeof stubApi>) {
  return fetchMock.mock.calls.filter(([input]) => String(input) === '/api/custodian/loans').length;
}

async function clickRenew() {
  await screen.findByText('EMB-1');
  await userEvent.click(screen.getByRole('button', { name: 'Renew' }));
}

describe('TEST-F16-07 the renew button (AC-F16-07, FR-18, SR-02)', () => {
  it('shows Renewed instead of a button for a renewed loan', async () => {
    stubApi({
      ...asCustodian,
      [LIST]: () =>
        json({
          items: [loan(7, 'EMB-1', '2026-11-20', true), loan(8, 'EMB-2', '2026-11-13', false)],
        }),
    });
    renderApp();

    const renewedRow = (await screen.findByText('EMB-1')).closest('tr')!;
    const freshRow = screen.getByText('EMB-2').closest('tr')!;

    expect(within(renewedRow).getByText('Renewed')).toBeInTheDocument();
    expect(within(renewedRow).queryByRole('button', { name: 'Renew' })).toBeNull();
    expect(within(freshRow).getByRole('button', { name: 'Renew' })).toBeInTheDocument();
  });

  it('renews, shows the new due date, and reloads the list', async () => {
    let renewed = false;
    const fetchMock = stubApi({
      ...asCustodian,
      [LIST]: () =>
        json({ items: [loan(7, 'EMB-1', renewed ? '2026-11-20' : '2026-11-13', renewed)] }),
      'POST /api/custodian/loans/7/renew': () => {
        renewed = true;
        return json({ id: 7, dueDate: '2026-11-20', renewedAt: '2026-11-10T05:00:00.000Z' });
      },
    });
    renderApp();
    await screen.findByText('EMB-1');

    await userEvent.click(screen.getByRole('button', { name: 'Renew' }));

    expect(await screen.findByText('Renewed EMB-1. New due date 2026-11-20.')).toBeInTheDocument();
    expect(await screen.findByText('Renewed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Renew' })).toBeNull();
    expect(
      fetchMock.mock.calls.filter(([input]) => String(input) === '/api/custodian/loans').length,
    ).toBe(2);
  });

  // Contract section 3: each button stays disabled while its own renewal is in progress, even
  // when another row is renewed at the same time.
  it('keeps a row disabled until its own answer arrives while another row is renewed', async () => {
    const renewed = new Set<number>();
    let answerFirst: () => void = () => {};
    stubApi({
      ...asCustodian,
      [LIST]: () =>
        json({
          items: [
            loan(7, 'EMB-1', '2026-11-13', renewed.has(7)),
            loan(8, 'EMB-2', '2026-11-13', renewed.has(8)),
          ],
        }),
      [RENEW]: () =>
        new Promise<Response>((resolve) => {
          answerFirst = () => {
            renewed.add(7);
            resolve(json({ id: 7, dueDate: '2026-11-20', renewedAt: '2026-11-10T05:00:00.000Z' }));
          };
        }),
      'POST /api/custodian/loans/8/renew': () => {
        renewed.add(8);
        return json({ id: 8, dueDate: '2026-11-20', renewedAt: '2026-11-10T05:00:00.000Z' });
      },
    });
    renderApp();
    const firstRow = (await screen.findByText('EMB-1')).closest('tr')!;
    const firstButton = within(firstRow).getByRole('button', { name: 'Renew' });

    await userEvent.click(firstButton);
    expect(firstButton).toBeDisabled();
    await userEvent.click(
      within(screen.getByText('EMB-2').closest('tr')!).getByRole('button', { name: 'Renew' }),
    );

    expect(await screen.findByText('Renewed EMB-2. New due date 2026-11-20.')).toBeInTheDocument();
    expect(
      within(screen.getByText('EMB-1').closest('tr')!).getByRole('button', { name: 'Renew' }),
    ).toBeDisabled();

    answerFirst();

    expect(await screen.findByText('Renewed EMB-1. New due date 2026-11-20.')).toBeInTheDocument();
    expect(
      await within(screen.getByText('EMB-1').closest('tr')!).findByText('Renewed'),
    ).toBeVisible();
  });

  it('shows the server message on a 409 and reloads the list', async () => {
    const fetchMock = stubApi({
      ...asCustodian,
      [LIST]: () => json({ items: [loan(7, 'EMB-1', '2026-11-13', false)] }),
      [RENEW]: () => errorBody(409, 'LOAN_OVERDUE', 'An overdue loan cannot be renewed.'),
    });
    renderApp();

    await clickRenew();

    expect(await screen.findByText('An overdue loan cannot be renewed.')).toBeInTheDocument();
    await waitFor(() => expect(listCalls(fetchMock)).toBe(2));
  });

  it('shows Loan not found on a 404 and reloads the list', async () => {
    const fetchMock = stubApi({
      ...asCustodian,
      [LIST]: () => json({ items: [loan(7, 'EMB-1', '2026-11-13', false)] }),
      [RENEW]: () => errorBody(404, 'NOT_FOUND', 'This loan could not be found.'),
    });
    renderApp();

    await clickRenew();

    expect(await screen.findByText('Loan not found.')).toBeInTheDocument();
    await waitFor(() => expect(listCalls(fetchMock)).toBe(2));
  });

  it('checks the session again on a 401 and shows the Log in page (SDS 4.2)', async () => {
    let ended = false;
    stubApi({
      'GET /api/auth/me': () =>
        ended ? errorBody(401, 'UNAUTHENTICATED', 'Sign in to continue.') : json(custodian),
      [LIST]: () => json({ items: [loan(7, 'EMB-1', '2026-11-13', false)] }),
      [RENEW]: () => {
        ended = true;
        return errorBody(401, 'UNAUTHENTICATED', 'Sign in to continue.');
      },
    });
    renderApp();

    await clickRenew();

    expect(await screen.findByRole('button', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.queryByText('Could not reach the server.')).toBeNull();
  });

  it('shows the unreadable answer message and reloads when a 200 body is unreadable', async () => {
    let renewed = false;
    const fetchMock = stubApi({
      ...asCustodian,
      [LIST]: () => json({ items: [loan(7, 'EMB-1', '2026-11-13', renewed)] }),
      [RENEW]: () => {
        renewed = true;
        return new Response('not json', { status: 200 });
      },
    });
    renderApp();

    await clickRenew();

    expect(
      await screen.findByText(
        'The request went through, but the answer was unreadable. Reload to check.',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(listCalls(fetchMock)).toBe(2));
    expect(await screen.findByText('Renewed')).toBeInTheDocument();
  });

  it.each([
    [503, 'SERVICE_BUSY', 'The service is busy. Try again.'],
    [403, 'INVALID_ORIGIN', 'This request came from an origin that is not allowed.'],
  ])(
    'shows the server message on a %i and keeps the list as it is',
    async (status, code, message) => {
      const fetchMock = stubApi({
        ...asCustodian,
        [LIST]: () => json({ items: [loan(7, 'EMB-1', '2026-11-13', false)] }),
        [RENEW]: () => errorBody(status, code, message),
      });
      renderApp();

      await clickRenew();

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByText('Could not reach the server.')).toBeNull();
      expect(listCalls(fetchMock)).toBe(1);
      expect(screen.getByRole('button', { name: 'Renew' })).toBeEnabled();
    },
  );

  it('shows Could not reach the server. only when no answer arrives', async () => {
    stubApi({
      ...asCustodian,
      [LIST]: () => json({ items: [loan(7, 'EMB-1', '2026-11-13', false)] }),
      [RENEW]: () => {
        throw new TypeError('Failed to fetch');
      },
    });
    renderApp();

    await clickRenew();

    expect(await screen.findByText('Could not reach the server.')).toBeInTheDocument();
  });
});
