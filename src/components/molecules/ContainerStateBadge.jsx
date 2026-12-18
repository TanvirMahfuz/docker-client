import { Badge, StatusDot } from "../atoms";

const TONES = {
  running: "success",
  paused: "warning",
  restarting: "warning",
  created: "info",
  exited: "neutral",
  dead: "danger",
  removing: "danger",
};

export default function ContainerStateBadge({ state }) {
  const tone = TONES[state] ?? "neutral";
  return (
    <Badge tone={tone}>
      <StatusDot tone={tone === "info" ? "neutral" : tone} />
      {state || "unknown"}
    </Badge>
  );
}
