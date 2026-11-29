import React, { useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronsLeft, ChevronsRight, LifeBuoy, LogOut, X } from "lucide-react";
import { NAV_GROUPS } from "./nav";
import { cn, Tooltip } from "../ui";
import logo from "../../assets/logo.svg";

function Brand({ collapsed }) {
  return (
    <div className={cn("flex h-16 items-center gap-2.5", collapsed ? "justify-center px-0" : "px-5")}>
      <img src={logo} alt="" className="h-8 w-8 shrink-0" />
      {!collapsed && (
        <span className="text-[17px] font-bold tracking-tight text-white">
          Paisa<span className="text-[#34d399]">Pilot</span>
        </span>
      )}
    </div>
  );
}

function NavItem({ item, collapsed, onNavigate }) {
  const Icon = item.icon;
  return (
    <li>
      <Tooltip content={item.label} side="right" disabled={!collapsed}>
        <NavLink
          to={item.path}
          end={item.path === "/"}
          onClick={onNavigate}
          aria-label={collapsed ? item.label : undefined}
          className={({ isActive }) =>
            cn(
              "group relative flex h-10 items-center gap-3 rounded-[10px] text-sm font-medium transition-colors",
              collapsed ? "w-10 justify-center" : "w-full px-3",
              isActive ? "bg-sidebar-active text-white" : "text-sidebar-ink hover:bg-sidebar-hover hover:text-white",
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && <span aria-hidden className="absolute -left-3 top-2 bottom-2 w-[3px] rounded-r-full bg-[#34d399]" />}
              <Icon className={cn("h-[18px] w-[18px] shrink-0", isActive ? "text-[#34d399]" : "text-sidebar-muted group-hover:text-white")} aria-hidden />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </>
          )}
        </NavLink>
      </Tooltip>
    </li>
  );
}

function NavContent({ collapsed, user, onLogout, onNavigate }) {
  const initial = (user?.name || "U").charAt(0).toUpperCase();
  return (
    <>
      <nav aria-label="Main" className={cn("flex-1 pb-4", collapsed ? "px-4" : "overflow-y-auto overflow-x-hidden px-3 custom-scrollbar")}>
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mt-5 first:mt-2">
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden />
            ) : (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted">{group.label}</p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <NavItem key={item.path} item={item} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-white/10 py-3", collapsed ? "px-4" : "px-3")}>
        <Tooltip content="Support" side="right" disabled={!collapsed}>
          <a
            href="mailto:ashishrathee2002dbz@gmail.com"
            aria-label={collapsed ? "Support" : undefined}
            className={cn("flex h-10 items-center gap-3 rounded-[10px] text-sm font-medium text-sidebar-ink hover:bg-sidebar-hover hover:text-white", collapsed ? "w-10 justify-center" : "px-3")}
          >
            <LifeBuoy className="h-[18px] w-[18px] text-sidebar-muted" aria-hidden />
            {!collapsed && "Support"}
          </a>
        </Tooltip>
        <div className={cn("mt-2 flex items-center gap-3 rounded-xl", collapsed ? "flex-col" : "bg-white/5 p-2.5")}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#34d399]/15 text-sm font-bold text-[#34d399]" aria-hidden>
            {initial}
          </span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user?.name || "User"}</p>
              <p className="truncate text-xs text-sidebar-muted">{user?.email}</p>
            </div>
          )}
          <Tooltip content="Log out" side="right">
            <button
              type="button"
              onClick={onLogout}
              aria-label="Log out"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-white"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </Tooltip>
        </div>
      </div>
    </>
  );
}

/** Desktop sidebar (lg and up): fixed, collapsible to an icon rail. */
export function Sidebar({ collapsed, onToggle, user, onLogout }) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-30 hidden flex-col bg-sidebar transition-[width] duration-200 ease-out lg:flex dark:border-r dark:border-line",
        collapsed ? "w-[72px]" : "w-[248px]",
      )}
    >
      <Brand collapsed={collapsed} />
      <NavContent collapsed={collapsed} user={user} onLogout={onLogout} />
      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        className="absolute -right-3 top-[22px] grid h-6 w-6 place-items-center rounded-full border border-line bg-surface text-ink-3 shadow-sm hover:text-ink"
      >
        {collapsed ? <ChevronsRight className="h-3.5 w-3.5" /> : <ChevronsLeft className="h-3.5 w-3.5" />}
      </button>
    </aside>
  );
}

/** Mobile / tablet navigation drawer. */
export function MobileNav({ open, onClose, user, onLogout }) {
  const { pathname } = useLocation();
  // Close when the route changes (e.g. browser back)
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
      <div className="absolute inset-0 animate-[fade-in_160ms_ease-out] bg-[rgb(5_12_24/0.55)]" onClick={onClose} aria-hidden />
      <aside className="absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] animate-[slide-in-left_220ms_cubic-bezier(0.2,0.9,0.3,1)] flex-col bg-sidebar">
        <div className="flex items-center justify-between pr-3">
          <Brand />
          <button type="button" onClick={onClose} aria-label="Close navigation" className="grid h-9 w-9 place-items-center rounded-lg text-sidebar-ink hover:bg-sidebar-hover" autoFocus>
            <X className="h-5 w-5" />
          </button>
        </div>
        <NavContent user={user} onLogout={onLogout} onNavigate={onClose} />
      </aside>
    </div>
  );
}
