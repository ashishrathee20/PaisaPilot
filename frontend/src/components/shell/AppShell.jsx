import React, { Component, Suspense, useCallback, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Sidebar, MobileNav } from "./Sidebar";
import { Topbar } from "./Topbar";
import { FinanceProvider } from "../../context/FinanceContext";
import { TransactionFormProvider } from "../transactions/TransactionForm";
import AiAssistant from "../AiAssistant";
import { Button, cn, Skeleton } from "../ui";

const COLLAPSE_KEY = "sidebarCollapsed";
const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
};

/** Keeps one broken page from taking down the whole app; resets when the route changes. */
class PageErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("Page crashed:", error, info.componentStack);
  }
  componentDidUpdate(prev) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md rounded-[var(--radius-card)] border border-line bg-surface p-8 text-center">
        <p className="text-base font-semibold text-ink">This page ran into a problem</p>
        <p className="mt-1 text-sm text-ink-3">Your data is safe. Reload the page to try again.</p>
        <Button className="mt-5" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}

export function PageFallback() {
  return (
    <div aria-busy="true" aria-label="Loading page">
      <Skeleton className="mb-2 h-8 w-56" />
      <Skeleton className="mb-8 h-4 w-80 max-w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="mt-4 h-80" />
    </div>
  );
}

export default function AppShell({ user, onLogout }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [navOpen, setNavOpen] = useState(false);
  const { pathname } = useLocation();

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* preference just isn't remembered */
      }
      return !c;
    });
  const closeNav = useCallback(() => setNavOpen(false), []);

  return (
    <FinanceProvider>
      <TransactionFormProvider>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-[var(--shadow-pop)]">
          Skip to content
        </a>
        <Sidebar collapsed={collapsed} onToggle={toggle} user={user} onLogout={onLogout} />
        <MobileNav open={navOpen} onClose={closeNav} user={user} onLogout={onLogout} />
        <div className={cn("min-h-dvh transition-[padding] duration-200 ease-out", collapsed ? "lg:pl-[72px]" : "lg:pl-[248px]")}>
          <Topbar user={user} onLogout={onLogout} onOpenNav={() => setNavOpen(true)} />
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-4 pb-24 pt-6 focus:outline-none sm:px-6 lg:px-8 lg:pt-8">
            <PageErrorBoundary resetKey={pathname}>
              <Suspense fallback={<PageFallback />}>
                <div key={pathname} className="animate-[fade-in_200ms_ease-out]">
                  <Outlet />
                </div>
              </Suspense>
            </PageErrorBoundary>
          </main>
        </div>
        <AiAssistant />
        <ToastContainer position="bottom-left" autoClose={3500} hideProgressBar newestOnTop closeButton={false} theme="light" />
      </TransactionFormProvider>
    </FinanceProvider>
  );
}
