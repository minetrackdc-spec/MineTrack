import { Component, Suspense } from 'react';

class PageErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mt-route-loading" role="alert">
        <p>Impossible d’afficher cette page.</p>
        <button className="btn btn-secondary" type="button" onClick={() => window.location.reload()}>
          Recharger la page
        </button>
      </div>
    );
  }
}

export default function RouteContent({ children, path }) {
  return (
    <PageErrorBoundary key={path}>
      <Suspense fallback={<p className="mt-route-loading" role="status">Chargement de la page…</p>}>
        {children}
      </Suspense>
    </PageErrorBoundary>
  );
}
