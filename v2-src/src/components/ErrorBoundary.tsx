import { Component, type ReactNode } from 'react';

// Shows a friendly message (never a blank screen) if a page fails to load or crashes.
export default class ErrorBoundary extends Component<{ children: ReactNode; full?: boolean }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error('[LCL] page error', err); }
  render() {
    if (!this.state.err) return this.props.children;
    const box = <div className="card card-pad mx-auto mt-6 max-w-md text-center">
      <div className="text-[42px] leading-none">🏏</div>
      <h2 className="mt-2 font-disp text-[26px] font-bold uppercase">This page didn’t load</h2>
      <p className="mt-1 text-[13.5px] text-sub">The website may have just been updated, or the connection dropped. Reloading usually fixes it.</p>
      <div className="mt-4 grid grid-cols-2 gap-2"><button className="btn-ghost" onClick={() => { location.hash = '#/'; location.reload(); }}>Home</button><button className="btn-gold" onClick={() => location.reload()}>Reload</button></div>
    </div>;
    return this.props.full ? <div className="min-h-[100dvh] bg-bg p-4 text-ink">{box}</div> : box;
  }
}
