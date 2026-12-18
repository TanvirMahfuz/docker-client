import { useState } from "react";
import { EmptyState, ErrorBanner } from "../components/molecules";
import { ContainerTable, TableSkeleton } from "../components/organisms";
import { PageTemplate } from "../components/templates";
import { matches } from "../hooks/useSort";

const COLUMNS = ["Name", "Image", "Status", "Network", "Ports", "Actions"];
const NARROW_COLUMNS = ["Name", "Image", "Status", "Actions"];

/**
 * `query` is the polled container list from App: { data, error, refresh }.
 * `dock` (useDock) holds the shells and process lists shown in the bottom dock.
 * `inspect` = { id, toggle(id) } drives the details panel on the right.
 * `search` filters the rows (name, image, ID, status, networks, ports…);
 * `sizes` is { [id]: { rw, rootFs } }, polled less often than the list.
 */
export default function ContainersPage({
  query,
  dock,
  inspect,
  search = "",
  sizes,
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
      <EmptyState
        title="No containers"
        hint="Try: docker run -d --name web -p 8080:80 nginx"
      />
    );
  } else if (shownOf(data, search).length === 0) {
    content = (
      <EmptyState
        title={`No containers match “${search.trim()}”`}
        hint={
          <button type="button" className="link-button" onClick={onClearSearch}>
            Clear the filter
          </button>
        }
      />
    );
  } else {
    content = (
      <ContainerTable
        containers={shownOf(data, search)}
        sizes={sizes}
        dock={dock}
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

function shownOf(containers, search) {
  return containers.filter((c) =>
    matches(search, [
      c.name,
      c.image,
      c.id.slice(0, 12),
      c.state,
      c.status,
      c.command,
      ...c.ports,
      ...c.networks.flatMap((n) => [n.name, n.ip]),
    ]),
  );
}
