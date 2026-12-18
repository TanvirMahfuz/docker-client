import { useState } from "react";
import { EmptyState, ErrorBanner } from "../components/molecules";
import { TableSkeleton, VolumeTable } from "../components/organisms";
import { PageTemplate } from "../components/templates";
import { matches } from "../hooks/useSort";

const COLUMNS = ["Name", "Created", "Size", "Used by", "Actions"];
const NARROW_COLUMNS = ["Name", "Size", "Actions"];

/**
 * `query` is the polled volume list from App: { data, error, refresh }.
 * `sizes` = { [name]: bytes }, polled less often. `inspect` drives the side
 * bar. `search` filters by name, driver, mountpoint or a container using it.
 */
export default function VolumesPage({
  query,
  sizes,
  inspect,
  search = "",
  onClearSearch,
}) {
  const { data, error, refresh } = query;
  const [actionError, setActionError] = useState(null);

  let content;
  if (!data) {
    content = error ? null : (
      <TableSkeleton columns={inspect.narrow ? NARROW_COLUMNS : COLUMNS} />
    );
  } else if (data.length === 0) {
    content = (
      <EmptyState title="No volumes" hint="Try: docker volume create my-data" />
    );
  } else {
    const shown = data.filter((v) =>
      matches(search, [
        v.name,
        v.driver,
        v.mountpoint,
        v.anonymous && "anonymous",
        ...v.usedBy.flatMap((u) => [u.name, u.destination]),
      ]),
    );
    content =
      shown.length === 0 ? (
        <EmptyState
          title={`No volumes match “${search.trim()}”`}
          hint={
            <button
              type="button"
              className="link-button"
              onClick={onClearSearch}
            >
              Clear the filter
            </button>
          }
        />
      ) : (
        <VolumeTable
          volumes={shown}
          sizes={sizes}
          inspect={inspect}
          onChanged={refresh}
          onError={setActionError}
        />
      );
  }

  return (
    <PageTemplate
      banner={
        <ErrorBanner
          message={actionError ?? error}
          onDismiss={actionError ? () => setActionError(null) : null}
        />
      }
    >
      {content}
    </PageTemplate>
  );
}
