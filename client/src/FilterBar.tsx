import { fetchCustodianEquipmentTypes } from './api';
import { useLoad } from './useLoad';

export type CustodianFilters = { labId?: number; borrowerId?: number };

export type FilterOption = { id: number; name: string };

// The Borrower options of a custodian list. The page takes them from an unfiltered answer, so they
// stay when a filter returns nothing (F-17).
export function borrowerOptions(items: { borrower: FilterOption }[]): FilterOption[] {
  const unique = new Map(items.map(({ borrower }) => [borrower.id, borrower]));
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function hasFilters(filters: CustodianFilters): boolean {
  return filters.labId !== undefined || filters.borrowerId !== undefined;
}

const pick = (value: string) => (value === '' ? undefined : Number(value));

// Lab and Borrower selects above a custodian list. The API does the filtering. The Lab options are
// the assigned labs (F-12). If they cannot be read, only the Lab control is disabled.
export function CustodianFilterBar({
  borrowers,
  filters,
  onChange,
}: {
  borrowers: FilterOption[];
  filters: CustodianFilters;
  onChange: (filters: CustodianFilters) => void;
}) {
  const { state } = useLoad(fetchCustodianEquipmentTypes, 'custodian-filter-labs');
  const labs = state.status === 'ready' ? state.data.labs : [];
  return (
    <div className="d-flex flex-wrap gap-3 mb-3">
      <div>
        <label htmlFor="filter-lab" className="form-label">
          Lab
        </label>
        <select
          id="filter-lab"
          className="form-select"
          disabled={state.status !== 'ready'}
          value={filters.labId ?? ''}
          onChange={(event) => onChange({ ...filters, labId: pick(event.target.value) })}
        >
          <option value="">All labs</option>
          {labs.map((lab) => (
            <option key={lab.id} value={lab.id}>
              {lab.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="filter-borrower" className="form-label">
          Borrower
        </label>
        <select
          id="filter-borrower"
          className="form-select"
          value={filters.borrowerId ?? ''}
          onChange={(event) => onChange({ ...filters, borrowerId: pick(event.target.value) })}
        >
          <option value="">All borrowers</option>
          {borrowers.map((borrower) => (
            <option key={borrower.id} value={borrower.id}>
              {borrower.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

// The sentence for a filtered list with no rows, with a button that clears the filters.
export function NoMatches({ onClear }: { onClear: () => void }) {
  return (
    <div className="d-flex align-items-center gap-3">
      <p className="text-body-secondary mb-0">Nothing matches these filters.</p>
      <button type="button" className="btn btn-outline-dark btn-sm" onClick={onClear}>
        Clear filters
      </button>
    </div>
  );
}
