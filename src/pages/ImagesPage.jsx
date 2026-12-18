import { useState } from "react";
import { EmptyState, ErrorBanner } from "../components/molecules";
import { ImageTable, TableSkeleton } from "../components/organisms";
import { PageTemplate } from "../components/templates";
import { matches } from "../hooks/useSort";

const COLUMNS = ["Image", "Created", "Size", "Actions"];
const NARROW_COLUMNS = ["Image", "Size", "Actions"];

/**
 * `query` is the polled image list from App: { data, error, refresh }.
 * `run` = { image, open(img), narrow } drives the run form in the side bar.
 * `search` filters the rows by tag or ID.
 */
export default function ImagesPage({
  query,
  run,
  inspect,
  search = "",
  onClearSearch,
}) {
  const { data, error, refresh } = query;
  const [actionError, setActionError] = useState(null);

  let content;
  if (!data) {
    content = error ? null : (
      <TableSkeleton columns={run.narrow ? NARROW_COLUMNS : COLUMNS} />
    );
  } else if (data.length === 0) {
    content = <EmptyState title="No images" hint="Try: docker pull alpine" />;
  } else {
    const shown = data.filter((img) =>
      matches(search, [
        ...img.tags,
        img.id.replace(/^sha256:/, "").slice(0, 12),
      ]),
    );
    content =
      shown.length === 0 ? (
        <EmptyState
          title={`No images match “${search.trim()}”`}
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
        <ImageTable
          images={shown}
          run={run}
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
