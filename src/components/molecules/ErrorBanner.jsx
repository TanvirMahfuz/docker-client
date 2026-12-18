import { IconButton } from "../atoms";

export default function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div className="error-banner glass-tint" role="alert">
      <pre>{message}</pre>
      {onDismiss && (
        <IconButton icon="close" label="Dismiss" tooltipAlign="end" onClick={onDismiss} />
      )}
    </div>
  );
}
