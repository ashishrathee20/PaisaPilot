import {
  Briefcase,
  Car,
  CircleDollarSign,
  Clapperboard,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PiggyBank,
  ShoppingBag,
  TrendingUp,
  Utensils,
  Zap,
  GraduationCap,
  Plane,
  Receipt,
} from "lucide-react";

// Category lists offered in forms. Imported data may contain other categories; those
// still display (with a generic icon) and appear in filters.
export const EXPENSE_CATEGORIES = ["Food", "Housing", "Transport", "Shopping", "Entertainment", "Utilities", "Healthcare", "Education", "Travel", "Other"];
export const INCOME_CATEGORIES = ["Salary", "Freelance", "Investment", "Bonus", "Gift", "Other"];

const ICONS = {
  Food: Utensils,
  Housing: Home,
  Transport: Car,
  Shopping: ShoppingBag,
  Entertainment: Clapperboard,
  Utilities: Zap,
  Healthcare: HeartPulse,
  Education: GraduationCap,
  Travel: Plane,
  Salary: Briefcase,
  Freelance: Laptop,
  Investment: TrendingUp,
  Investments: TrendingUp,
  Bonus: Gift,
  Gift: Gift,
  Savings: PiggyBank,
  Bank: Landmark,
  Bills: Receipt,
};

export const categoryIcon = (category, type) => ICONS[category] ?? (type === "income" ? CircleDollarSign : Receipt);
