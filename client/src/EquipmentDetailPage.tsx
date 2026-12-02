import { Link, useParams } from 'react-router-dom';
import { ApiRequestError, fetchEquipmentType } from './api';
import { useAuth } from './auth';
import { RequestForm } from './RequestForm';
import { errorMessage, useLoad } from './useLoad';

function BackLink() {
  return <Link to="/catalog">Back to catalog</Link>;
}

// One equipment type (F-02, FR-05). The slot at the end holds the F-03 request form, or a
// message in its place when no copy is Available. The API checks availability again on submit.
export function EquipmentDetailPage() {
  const { recheck } = useAuth();
  const { typeId = '' } = useParams();
  const { state, reload } = useLoad(() => fetchEquipmentType(typeId), typeId);

  if (state.status === 'loading') {
    return <p className="text-body-secondary">Loading...</p>;
  }
  if (state.status === 'error') {
    if (state.error instanceof ApiRequestError && state.error.status === 404) {
      return (
        <section>
          <p>Equipment type not found.</p>
          <BackLink />
        </section>
      );
    }
    return (
      <section>
        <div className="alert alert-warning d-flex align-items-center gap-3">
          <span>{errorMessage(state.error, 'Could not load this equipment type.')}</span>
          <button type="button" className="btn btn-outline-dark btn-sm" onClick={reload}>
            Retry
          </button>
        </div>
        <BackLink />
      </section>
    );
  }

  const type = state.data;
  return (
    <section>
      <p className="mb-2">
        <BackLink />
      </p>
      <h1 className="h3">{type.name}</h1>
      <p>{type.description}</p>
      <dl className="row">
        <dt className="col-sm-3">Lab</dt>
        <dd className="col-sm-9">{type.lab.name}</dd>
        <dt className="col-sm-3">Category</dt>
        <dd className="col-sm-9">{type.category}</dd>
        <dt className="col-sm-3">Loan period</dt>
        <dd className="col-sm-9">
          {type.loanPeriodDays} {type.loanPeriodDays === 1 ? 'day' : 'days'}
        </dd>
        <dt className="col-sm-3">Availability</dt>
        <dd className="col-sm-9">{type.availableCount} available</dd>
      </dl>
      <div data-testid="request-form-slot">
        {type.availableCount > 0 ? (
          <RequestForm equipmentTypeId={type.id} onSessionEnded={recheck} />
        ) : (
          <p className="text-body-secondary">
            No copies of this equipment are available right now.
          </p>
        )}
      </div>
    </section>
  );
}
