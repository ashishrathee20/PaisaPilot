import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu as MenuIcon, Moon, Plus, Search, Sun, User } from "lucide-react";
import { Button, Menu, Tooltip } from "../ui";
import { useTheme } from "../../lib/theme";
import { useTransactionForm } from "../transactions/form-context";
import { titleForPath } from "./nav";

export function Topbar({ user, onLogout, onOpenNav }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [theme, toggleTheme] = useTheme();
  const { openForm } = useTransactionForm();
  const [query, setQuery] = useState(() => (pathname === "/transactions" ? new URLSearchParams(search).get("q") ?? "" : ""));

  // Search runs against the full transaction history on the Transactions page.
  const submitSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/transactions?q=${encodeURIComponent(q)}` : "/transactions");
  };

  const defaultType = pathname === "/income" ? "income" : "expense";
  const initial = (user?.name || "U").charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/75">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <Button variant="ghost" size="icon" onClick={onOpenNav} aria-label="Open navigation" className="lg:hidden">
          <MenuIcon className="h-5 w-5" />
        </Button>
        <p className="truncate text-base font-semibold text-ink md:hidden">{titleForPath(pathname)}</p>

        <form role="search" onSubmit={submitSearch} className="relative hidden max-w-md flex-1 md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <label htmlFor="global-search" className="sr-only">
            Search transactions
          </label>
          <input
            id="global-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transactions"
            className="h-10 w-full rounded-[10px] border border-line bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-3 hover:border-line-strong focus:border-brand focus:outline-none focus:ring-3 focus:ring-brand/20"
          />
        </form>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate("/transactions")} aria-label="Search transactions" className="md:hidden">
            <Search className="h-5 w-5" />
          </Button>
          <Tooltip content={theme === "dark" ? "Light theme" : "Dark theme"} side="bottom">
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>
              {theme === "dark" ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </Button>
          </Tooltip>
          <Button icon={Plus} onClick={() => openForm({ type: defaultType })} className="max-sm:w-10 max-sm:justify-center max-sm:px-0" aria-label="Add transaction">
            <span className="max-sm:sr-only">Add transaction</span>
          </Button>
          <Menu
            label="Account menu"
            trigger={(props) => (
              <button {...props} type="button" className="flex items-center gap-2 rounded-[10px] p-1 pr-1.5 hover:bg-surface-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-navy text-[13px] font-bold text-white dark:bg-brand-soft dark:text-brand-ink" aria-hidden>
                  {initial}
                </span>
                <ChevronDown className="hidden h-4 w-4 text-ink-3 sm:block" aria-hidden />
              </button>
            )}
            items={[
              { label: "Profile & settings", icon: User, onSelect: () => navigate("/profile") },
              { separator: true, key: "sep" },
              { label: "Log out", icon: LogOut, onSelect: onLogout, danger: true },
            ]}
          />
        </div>
      </div>
    </header>
  );
}
