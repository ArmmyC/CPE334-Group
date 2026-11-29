import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { returnLoanBodySchema, type CustodianLoan } from '@cpe334-group/shared';
import { ApiRequestError, fetchActiveLoans, renewLoan, returnLoan } from './api';
import { useAuth } from './auth';
import {
  CustodianFilterBar,
  NoMatches,
  borrowerOptions,
  hasFilters,
  type CustodianFilters,
  type FilterOption,
} from './FilterBar';
import { formatDateTime } from './MyRequestsPage';
import { OverdueBadge } from './OverdueBadge';
import { errorMessage, useLoad } from './useLoad';

// The return dialog (F-09). The note is required and the custodian can mark the copy damaged.
// A 409 or 404 means the list is out of date, so the dialog closes and the page reloads.
function ReturnDialog({
  loan,
  onClose,
  onDone,
  onStale,
}: {
  loan: CustodianLoan;
  onClose: () => void;
  onDone: () => void;
  onStale: (message: string) => void;
}) {
  const [note, setNote] = useState('');
  const [damaged, setDamaged] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { recheck } = useAuth();

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  async function handleConfirm() {
    setMessage(null);
    setNoteError(null);
    const parsed = returnLoanBodySchema.safeParse({ note, damaged });
    if (!parsed.success) {
      setNoteError(parsed.error.issues[0]?.message ?? 'Enter a note about the condition.');
      return;
    }
    setSubmitting(true);
    try {
      await returnLoan(loan.id, parsed.data);
      onDone();
    } catch (error) {
      if (error instanceof ApiRequestError) {
        if (error.status === 401) recheck();
        // The return happened, so the row on screen is out of date.
        if (error.code === 'UNREADABLE_ANSWER') {
          onStale(error.message);
          return;
        }
        if (error.status === 409 || error.status === 404) {
          onStale(error.status === 404 ? 'Loan not found.' : 'This loan was already returned.');
          return;
        }
        if (error.fields.note) setNoteError(error.fields.note);
        else setMessage(error.message);
      } else {
        setMessage('Could not reach the server.');
      }
      setSubmitting(false);
    }
  }

  const titleId = `return-title-${loan.id}`;

  return (
    <>
      <div className="modal-backdrop fade show" />
      <div
        ref={dialogRef}
        className="modal fade show d-block"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !submitting) onClose();
        }}
      >
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title h5" id={titleId}>
                Return {loan.assetTag}
              </h2>
            </div>
            <div className="modal-body">
              <p className="mb-3">
                {loan.equipmentType.name}, borrowed by {loan.borrower.name}.
              </p>
              {message && (
                <div role="alert" className="alert alert-danger">
                  {message}
                </div>
              )}
              <div className="mb-3">
                <label htmlFor="return-note" className="form-label">
                  Note
                </label>
                <textarea
                  id="return-note"
                  className={`form-control${noteError ? ' is-invalid' : ''}`}
                  rows={3}
                  value={note}
                  disabled={submitting}
                  aria-describedby={noteError ? 'return-note-error' : undefined}
                  onChange={(event) => setNote(event.target.value)}
                />
                {noteError && (
                  <div id="return-note-error" className="invalid-feedback d-block">
                    {noteError}
                  </div>
                )}
              </div>
              <div className="form-check">
                <input
                  id="return-damaged"
                  type="checkbox"
                  className="form-check-input"
                  checked={damaged}
                  disabled={submitting}
                  onChange={(event) => setDamaged(event.target.checked)}
                />
                <label htmlFor="return-damaged" className="form-check-label">
                  Copy is damaged
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline-secondary"
                disabled={submitting}
                onClick={onClose}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => void handleConfirm()}
              >
                {submitting ? 'Returning...' : 'Confirm return'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// F-05: the active loans in the custodian's labs, in the order the API sends them (earliest due
// date first). The API decides which loans are shown, and the page only displays its answer.
export function ActiveLoansPage() {
  const [selected, setSelected] = useState<CustodianLoan | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'warning'; text: string } | null>(null);
  // F-10: the filter stays on when the list reloads after a return or a retry.
  const [overdueOnly, setOverdueOnly] = useState(false);
  // F-16: the ids of the loans whose renewal is in progress, so each button stays disabled until
  // its own answer arrives, even while another row is renewed.
  const [renewing, setRenewing] = useState<ReadonlySet<number>>(new Set());
  const { recheck } = useAuth();
  // F-17: the chosen filters stay when the list reloads. Each answer carries its own query, so
  // the page never reads a filtered answer as the full list.
  const [filters, setFilters] = useState<CustodianFilters>({});
  const [borrowers, setBorrowers] = useState<FilterOption[]>([]);
  const { state, reload } = useLoad(
    async () => {
      const query = { overdueOnly, ...filters };
      return { query, items: await fetchActiveLoans(query) };
    },
    `custodian-loans-${overdueOnly}-${filters.labId ?? ''}-${filters.borrowerId ?? ''}`,
  );
  const unfiltered =
    state.status === 'ready' && !state.data.query.overdueOnly && !hasFilters(state.data.query);
  const shownBorrowers = unfiltered ? borrowerOptions(state.data.items) : borrowers;

  useEffect(() => {
    if (
      state.status === 'ready' &&
      !state.data.query.overdueOnly &&
      !hasFilters(state.data.query)
    ) {
      setBorrowers(borrowerOptions(state.data.items));
    }
  }, [state]);

  function clearFilters() {
    setNotice(null);
    setFilters({});
    setOverdueOnly(false);
  }

  // F-16 (contract section 3): one click renews the loan. A refusal or an unreadable success
  // means the row is out of date, so the list reloads. A 401 checks the session again. Any other
  // error shows the server message, and only a request with no answer is a network failure.
  async function handleRenew(loan: CustodianLoan) {
    setNotice(null);
    setRenewing((ids) => new Set(ids).add(loan.id));
    try {
      const result = await renewLoan(loan.id);
      setNotice({
        kind: 'success',
        text: `Renewed ${loan.assetTag}. New due date ${result.dueDate}.`,
      });
      reload();
    } catch (error) {
      if (!(error instanceof ApiRequestError)) {
        setNotice({ kind: 'warning', text: 'Could not reach the server.' });
      } else if (error.status === 401) {
        recheck();
      } else if (
        error.code === 'UNREADABLE_ANSWER' ||
        error.status === 409 ||
        error.status === 404
      ) {
        setNotice({
          kind: 'warning',
          text: error.status === 404 ? 'Loan not found.' : error.message,
        });
        reload();
      } else {
        setNotice({ kind: 'warning', text: error.message });
      }
    } finally {
      setRenewing((ids) => {
        const next = new Set(ids);
        next.delete(loan.id);
        return next;
      });
    }
  }

  return (
    <section>
      <h1 className="h3">Active loans</h1>
      <div className="form-check mb-3">
        <input
          id="overdue-only"
          type="checkbox"
          className="form-check-input"
          checked={overdueOnly}
          onChange={(event) => {
            setNotice(null);
            setOverdueOnly(event.target.checked);
          }}
        />
        <label htmlFor="overdue-only" className="form-check-label">
          Overdue only
        </label>
      </div>
      <CustodianFilterBar
        borrowers={shownBorrowers}
        filters={filters}
        onChange={(next) => {
          setNotice(null);
          setFilters(next);
        }}
      />
      {notice && (
        <div role="status" className={`alert alert-${notice.kind}`}>
          {notice.text}
        </div>
      )}
      {state.status === 'loading' && <p className="text-body-secondary">Loading...</p>}
      {state.status === 'error' && (
        <div className="alert alert-warning d-flex align-items-center gap-3">
          <span>{errorMessage(state.error, 'Could not load active loans.')}</span>
          <button type="button" className="btn btn-outline-dark btn-sm" onClick={reload}>
            Retry
          </button>
        </div>
      )}
      {state.status === 'ready' &&
        state.data.items.length === 0 &&
        (hasFilters(state.data.query) ? (
          <NoMatches onClear={clearFilters} />
        ) : (
          <p className="text-body-secondary">
            {state.data.query.overdueOnly
              ? 'No overdue loans in your labs.'
              : 'No active loans in your labs.'}
          </p>
        ))}
      {state.status === 'ready' && state.data.items.length > 0 && (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th scope="col">Borrower</th>
                <th scope="col">Equipment</th>
                <th scope="col">Lab</th>
                <th scope="col">Asset tag</th>
                <th scope="col">Checked out</th>
                <th scope="col">Due date</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {state.data.items.map((loan) => (
                <tr key={loan.id}>
                  <td>
                    <Link to={`/custodian/borrowers/${loan.borrower.id}/loans`}>
                      {loan.borrower.name}
                    </Link>
                  </td>
                  <td>{loan.equipmentType.name}</td>
                  <td>{loan.lab.name}</td>
                  <td>{loan.assetTag}</td>
                  <td>{formatDateTime(loan.checkedOutAt)}</td>
                  <td>
                    {loan.dueDate}
                    {loan.overdue && <OverdueBadge />}
                  </td>
                  <td className="text-nowrap">
                    {loan.renewed ? (
                      <span className="text-body-secondary me-2">Renewed</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm me-2"
                        disabled={renewing.has(loan.id)}
                        onClick={() => void handleRenew(loan)}
                      >
                        Renew
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      onClick={() => {
                        setNotice(null);
                        setSelected(loan);
                      }}
                    >
                      Return
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <ReturnDialog
          loan={selected}
          onClose={() => setSelected(null)}
          onDone={() => {
            setNotice({ kind: 'success', text: `Returned ${selected.assetTag}.` });
            setSelected(null);
            reload();
          }}
          onStale={(text) => {
            setNotice({ kind: 'warning', text });
            setSelected(null);
            reload();
          }}
        />
      )}
    </section>
  );
}
