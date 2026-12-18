import { useCallback, useState } from "react";
import * as api from "./api/docker";
import { usePolling } from "./hooks/usePolling";
import { useUsageHistory } from "./hooks/useUsageHistory";
import { useDock } from "./hooks/useDock";
import { useDockerEvents } from "./hooks/useDockerEvents";
import { useLastValue, useLingering } from "./hooks/useLingering";
import { formatBytes } from "./utils/format";
import {
  BottomDock,
  InspectDrawer,
  LiveDashboard,
  RunPanel,
  Sidebar,
} from "./components/organisms";
import { SearchField, SegmentedControl } from "./components/molecules";
import { AppLayout, SideDrawer, Splash } from "./components/templates";
import ActivityPage from "./pages/ActivityPage";
import ContainersPage from "./pages/ContainersPage";
import ImagesPage from "./pages/ImagesPage";
import NetworksPage from "./pages/NetworksPage";
import VolumesPage from "./pages/VolumesPage";
import "@fontsource-variable/bricolage-grotesque";
import "./styles/tokens.css";
import "./styles/app.css";

export default function App() {
  const [current, setCurrent] = useState("containers");
  const [showAll, setShowAll] = useState(true);
  // The filter box next to Refresh; each page starts unfiltered.
  const [search, setSearch] = useState("");
  const clearSearch = useCallback(() => setSearch(""), []);
  // Shells and process lists, shown as tabs in the bottom dock.
  const dock = useDock();
  // The side bar on the right: { kind: "inspect", target: { type, id } } for
  // the details of a container, volume or network, { kind: "run", image }
  // for the run form, or null (closed).
  const [panel, setPanel] = useState(null);
  const closePanel = useCallback(() => setPanel(null), []);
  // What the bar shows stays put while it slides out.
  const shown = useLastValue(panel);
  // Room is made for the bar at once, and given back once it has slid away.
  const narrow = useLingering(Boolean(panel), 340);
  // Per page: which row's details are open, and a toggle for them.
  const inspectFor = (type) => ({
    id:
      panel?.kind === "inspect" && panel.target.type === type
        ? panel.target.id
        : null,
    narrow,
    toggle: (id) =>
      setPanel((p) =>
        p?.kind === "inspect" && p.target.type === type && p.target.id === id
          ? null
          : { kind: "inspect", target: { type, id } },
      ),
  });
  const inspect = inspectFor("container");
  const run = {
    image: panel?.kind === "run" ? panel.image : null,
    narrow,
    // `opened` gives every opening a fresh form.
    open: (image) =>
      setPanel((p) =>
        p?.kind === "run" && p.image.id === image.id
          ? null
          : { kind: "run", image, opened: Date.now() },
      ),
  };

  // Polled here rather than in the pages, so the sidebar can show
  // the counts for every page, not just the open one.
  const engine = usePolling(api.engineInfo, 5000); // also retries the connection
  const containers = usePolling(() => api.listContainers(showAll), 3000, [
    showAll,
  ]);
  const images = usePolling(api.listImages, 10000);
  const disk = usePolling(api.diskUsage, 30000); // computing sizes is slow-ish
  // Per-container disk use: Docker measures every writable layer for this.
  const sizeList = usePolling(api.containerSizes, 15000);
  const sizes = Object.fromEntries((sizeList.data ?? []).map((s) => [s.id, s]));
  const volumes = usePolling(api.listVolumes, 10000);
  // Docker measures every volume for this, like container sizes.
  const volumeSizeList = usePolling(api.volumeSizes, 30000);
  const volumeSizes = volumeSizeList.data
    ? Object.fromEntries(volumeSizeList.data.map((v) => [v.name, v.size]))
    : volumeSizeList.error
      ? {} // "Not measured", rather than "Measuring…" forever
      : null;
  const networks = usePolling(api.listNetworkDetails, 10000);
  const usage = useUsageHistory();
  // Docker's event stream, collected from startup whatever page is open.
  const activity = useDockerEvents();
  const notable = activity.events.filter((e) => !e.background);
  // Activity rows open an object's details, while it still exists.
  const openObject = {
    exists: (kind, id) => {
      switch (kind) {
        case "container":
          return Boolean(containers.data?.some((c) => c.id === id));
        case "image":
          return Boolean(
            images.data?.some((i) => i.id === id || i.tags.includes(id)),
          );
        case "volume":
          return Boolean(volumes.data?.some((v) => v.name === id));
        case "network":
          return Boolean(networks.data?.some((n) => n.id === id));
        default:
          return false;
      }
    },
    show: (kind, id) =>
      setPanel({ kind: "inspect", target: { type: kind, id } }),
  };

  const refreshAll = () =>
    Promise.all([
      containers.refresh(),
      sizeList.refresh(),
      images.refresh(),
      volumes.refresh(),
      volumeSizeList.refresh(),
      networks.refresh(),
      disk.refresh(),
      usage.refresh(),
    ]);

  const running = containers.data?.filter((c) => c.state === "running").length;
  const totalSize = images.data?.reduce((sum, i) => sum + i.size, 0);
  // Only volumes still listed: sizes are polled less often than the list.
  const volumesSize =
    volumeSizes && volumes.data
      ? volumes.data.reduce(
          (sum, v) => sum + Math.max(volumeSizes[v.name] ?? 0, 0),
          0,
        )
      : null;
  const customNetworks = networks.data?.filter((n) => !n.builtIn).length;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  const pages = [
    {
      id: "containers",
      label: "Containers",
      meta: containers.data
        ? `${running} running · ${containers.data.length} ${showAll ? "total" : "shown"}`
        : containers.error
          ? "Unavailable"
          : null,
    },
    {
      id: "images",
      label: "Images",
      meta: images.data
        ? `${images.data.length} image${images.data.length === 1 ? "" : "s"} · ${formatBytes(totalSize)}`
        : images.error
          ? "Unavailable"
          : null,
    },
    {
      id: "volumes",
      label: "Volumes",
      meta: volumes.data
        ? `${plural(volumes.data.length, "volume")}${volumesSize != null ? ` · ${formatBytes(volumesSize)}` : ""}`
        : volumes.error
          ? "Unavailable"
          : null,
    },
    {
      id: "networks",
      label: "Networks",
      meta: networks.data
        ? `${plural(networks.data.length, "network")} · ${customNetworks} custom`
        : networks.error
          ? "Unavailable"
          : null,
    },
    {
      id: "activity",
      label: "Activity",
      meta:
        activity.status === "live" || notable.length
          ? `${plural(notable.length, "event")}${activity.status === "live" ? " · live" : ""}`
          : activity.status === "lost"
            ? "Reconnecting…"
            : null,
    },
  ];
  const panelTarget = panel?.kind === "inspect" ? panel.target : null;
  const shownTarget = shown?.kind === "inspect" ? shown.target : null;
  // A volume's size and users come from the list (inspect doesn't have them).
  const volumeRow =
    shownTarget?.type === "volume"
      ? volumes.data?.find((v) => v.name === shownTarget.id)
      : null;

  return (
    <>
      <Splash ready={!engine.loading} />
      <AppLayout
        sidebar={
          <Sidebar
            pages={pages}
            current={current}
            onNavigate={(page) => {
              setCurrent(page);
              setPanel(null);
              setSearch("");
            }}
            engineInfo={engine.data}
            engineError={engine.error}
          />
        }
        dockMode={dock.tabs.length ? dock.mode : "none"}
        bottom={<BottomDock dock={dock} />}
        overlay={
          <SideDrawer
            open={Boolean(panel)}
            label={
              shown?.kind === "run"
                ? "Run container"
                : `${shownTarget?.type ?? "container"} details`.replace(
                    /^./,
                    (c) => c.toUpperCase(),
                  )
            }
            onClose={closePanel}
          >
            {shown?.kind === "inspect" && (
              <InspectDrawer
                target={panelTarget}
                context={
                  volumeRow && {
                    usedBy: volumeRow.usedBy,
                    size: volumeSizes?.[volumeRow.name],
                  }
                }
                onClose={closePanel}
              />
            )}
            {shown?.kind === "run" && (
              <RunPanel
                key={shown.opened}
                image={shown.image}
                usedPorts={usedHostPorts(containers.data)}
                onClose={closePanel}
                onStarted={async (id) => {
                  // Show the new container: its page, with its details open.
                  setShowAll(true);
                  setCurrent("containers");
                  setPanel({
                    kind: "inspect",
                    target: { type: "container", id },
                  });
                  await Promise.all([containers.refresh(), images.refresh()]);
                }}
              />
            )}
          </SideDrawer>
        }
        overlayOpen={narrow}
        top={
          <LiveDashboard
            engine={engine.data}
            usage={usage}
            disk={disk.data}
            onRefresh={refreshAll}
            actions={
              <>
                <SearchField
                  value={search}
                  onChange={setSearch}
                  label={`Filter ${current}`}
                  placeholder={`Filter ${current}…`}
                />
                {current === "containers" && (
                  <SegmentedControl
                    label="Which containers to show"
                    options={[
                      { value: false, label: "Running" },
                      { value: true, label: "All" },
                    ]}
                    value={showAll}
                    onChange={setShowAll}
                  />
                )}
              </>
            }
            compact={dock.expanded}
            narrow={narrow}
          />
        }
      >
        {current === "containers" && (
          <ContainersPage
            query={containers}
            dock={dock}
            inspect={inspect}
            search={search}
            sizes={sizes}
            onClearSearch={clearSearch}
          />
        )}
        {current === "images" && (
          <ImagesPage
            query={images}
            run={run}
            inspect={inspectFor("image")}
            search={search}
            onClearSearch={clearSearch}
          />
        )}
        {current === "volumes" && (
          <VolumesPage
            query={volumes}
            sizes={volumeSizes}
            inspect={inspectFor("volume")}
            search={search}
            onClearSearch={clearSearch}
          />
        )}
        {current === "activity" && (
          <ActivityPage
            activity={activity}
            open={openObject}
            search={search}
            onClearSearch={clearSearch}
          />
        )}
        {current === "networks" && (
          <NetworksPage
            query={networks}
            inspect={inspectFor("network")}
            search={search}
            onClearSearch={clearSearch}
          />
        )}
      </AppLayout>
    </>
  );
}

/** { "8080": "web", … }: host ports published by running containers ("8080:80"). */
function usedHostPorts(list) {
  const used = {};
  for (const c of list ?? []) {
    if (c.state !== "running") continue;
    for (const p of c.ports)
      if (p.includes(":")) used[p.split(":")[0]] = c.name;
  }
  return used;
}
