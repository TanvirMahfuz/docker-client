import { Component } from "react";

/**
 * Catches a render crash anywhere below it and shows the error with a reload
 * button, instead of React unmounting everything and leaving a blank window.
 */
export default class CrashScreen extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash">
        <div className="crash__card glass">
          <h1>Something broke while drawing the app</h1>
          <pre className="crash__message">{String(error?.stack || error)}</pre>
          <button type="button" className="btn btn--primary glass-tint" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
