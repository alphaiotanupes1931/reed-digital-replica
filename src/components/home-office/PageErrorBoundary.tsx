import { Component, ReactNode } from "react";
import { Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";

/** If one page fails to draw, the menu stays and the person gets a way forward instead of a white screen. */
export default class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("Home Office page failed:", error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Panel>
        <div role="alert" className="py-8 text-center">
          <p className="font-display text-xl font-medium">Something went wrong on this page</p>
          <p className="mt-2 text-lg text-foreground/70">Everything you already saved is safe.</p>
          <Button variant="ink" className="mt-6" onClick={() => window.location.reload()}>Open this page again</Button>
        </div>
      </Panel>
    );
  }
}
