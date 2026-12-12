import React from 'react';

export default class AppErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error('Application rendering failed', error, info); }
  render() {
    if (this.state.error) return <main className="fatal-error" role="alert"><div className="fatal-error-card"><div className="fatal-error-mark">!</div><h1>We couldn’t load this page</h1><p>The portal hit an unexpected display error. Your account and business data are unchanged.</p><details><summary>Technical details</summary><pre>{String(this.state.error?.message || this.state.error)}</pre></details><button className="primary" onClick={() => window.location.reload()}>Retry</button></div></main>;
    return this.props.children;
  }
}
