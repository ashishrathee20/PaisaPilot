import {
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  BarChart3,
  Goal,
  Landmark,
  LayoutDashboard,
  Repeat,
  ScanLine,
  Target,
  User,
  Wallet,
} from "lucide-react";

// Sidebar navigation, grouped by what the user is trying to do.
export const NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", path: "/", icon: LayoutDashboard },
      { label: "Insights", path: "/insights", icon: BarChart3 },
    ],
  },
  {
    label: "Money",
    items: [
      { label: "Transactions", path: "/transactions", icon: ArrowLeftRight },
      { label: "Income", path: "/income", icon: ArrowUpCircle },
      { label: "Expenses", path: "/expense", icon: ArrowDownCircle },
      { label: "Accounts", path: "/accounts", icon: Wallet },
      { label: "Recurring", path: "/recurring", icon: Repeat },
    ],
  },
  {
    label: "Planning",
    items: [
      { label: "Budgets", path: "/budgets", icon: Target },
      { label: "Goals", path: "/goals", icon: Goal },
      { label: "Net worth", path: "/networth", icon: Landmark },
    ],
  },
  {
    label: "Tools",
    items: [
      { label: "Scan & Import", path: "/import", icon: ScanLine },
      { label: "Profile", path: "/profile", icon: User },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);
export const titleForPath = (pathname) => ALL_NAV_ITEMS.find((i) => i.path === pathname)?.label ?? "PaisaPilot";
