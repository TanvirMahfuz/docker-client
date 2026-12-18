import { useState } from "react";
import { EmptyState, ErrorBanner } from "../components/molecules";
import { NetworkTable, TableSkeleton } from "../components/organisms";
import { PageTemplate } from "../components/templates";
import { matches } from "../hooks/useSort";

const COLUMNS = ["Name", "Driver", "Subnet", "Containers", "Actions"];
const NARROW_COLUMNS = ["Name", "Containers", "Actions"];

/**
 * `query` is the polled network list from App: { data, error, refresh }.
 * `inspect` drives the side bar. `search` filters by name, ID, driver,
 * subnet, gateway or a connected container (name or IP).
 */
export default function NetworksPage({
  query,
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
  } else {
    const shown = data.filter((n) =>
      matches(search, [
        n.name,
        n.id.slice(0, 12),
        n.driver,
        n.scope,
        n.builtIn && "built-in",
        n.internal && "internal",
        ...n.subnets,
        ...n.gateways,
        ...n.containers.flatMap((c) => [c.name, c.ip]),
      ]),
    );
    content =
      shown.length === 0 ? (
        <EmptyState
          title={`No networks match “${search.trim()}”`}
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
        <NetworkTable
          networks={shown}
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
