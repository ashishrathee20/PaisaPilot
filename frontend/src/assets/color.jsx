// constants/financeConstants.js
// constants/financeConstants.js
import { 
  Utensils, Home, Car, ShoppingCart, Gift, 
  TrendingUp, TrendingDown, IndianRupee, 
  BarChart2, ArrowUp, FileText, 
  Briefcase, CreditCard, ShoppingBag, 
  Film, Wifi, Heart
} from "lucide-react";


export const GAUGE_COLORS = {
  Income: { 
    gradientStart: '#4f46e5',
    gradientEnd: '#4338ca',
    text: 'text-indigo-600',
    bg: 'bg-indigo-100'
  },
  Spent: { 
    gradientStart: '#f43f5e',
    gradientEnd: '#e11d48',
    text: 'text-rose-600',
    bg: 'bg-rose-100'
  },
  Savings: { 
    gradientStart: '#7c3aed',
    gradientEnd: '#6d28d9',
    text: 'text-violet-600',
    bg: 'bg-violet-100'
  }
};

export const COLORS = ['#4f46e5', '#4338ca', '#7c3aed', '#6d28d9', '#f43f5e', '#e11d48', '#6366f1'];

export const INCOME_COLORS = [
  '#10b981', '#34d399', '#6ee7b7', '#a7f3d0', '#d1fae5'
];

export const CATEGORY_ICONS_Inc = {
  Salary: <TrendingUp className="w-4 h-4" />,
  Freelance: <BarChart2 className="w-4 h-4" />,
  Investment: <ArrowUp className="w-4 h-4" />,
  Bonus: <FileText className="w-4 h-4" />,
  Other: <IndianRupee className="w-4 h-4" />
};

export const CATEGORY_ICONS = {
  Food: <Utensils className="w-4 h-4" />,
  Housing: <Home className="w-4 h-4" />,
  Transport: <Car className="w-4 h-4" />,
  Shopping: <ShoppingCart className="w-4 h-4" />,
  Entertainment: <Gift className="w-4 h-4" />,
  Utilities: <Home className="w-4 h-4" />,
  Healthcare: <Gift className="w-4 h-4" />,
  Salary: <TrendingUp className="w-4 h-4" />,
  Freelance: <TrendingDown className="w-4 h-4" />,
  Other: <IndianRupee className="w-4 h-4" />
};

// Enhanced category icons with more specific icons for income categories
export const INCOME_CATEGORY_ICONS = {
  Salary: <Briefcase className="w-5 h-5 text-green-500" />,
  Freelance: <CreditCard className="w-5 h-5 text-green-500" />,
  Investment: <TrendingUp className="w-5 h-5 text-green-500" />,
  Gift: <Gift className="w-5 h-5 text-green-500" />,
  Other: <IndianRupee className="w-5 h-5 text-green-500" />,
};

export const EXPENSE_CATEGORY_ICONS = {
  Food: <Utensils className="w-5 h-5 text-rose-500" />,
  Housing: <Home className="w-5 h-5 text-rose-500" />,
  Transport: <Car className="w-5 h-5 text-rose-500" />,
  Shopping: <ShoppingBag className="w-5 h-5 text-rose-500" />,
  Entertainment: <Film className="w-5 h-5 text-rose-500" />,
  Utilities: <Wifi className="w-5 h-5 text-rose-500" />,
  Healthcare: <Heart className="w-5 h-5 text-rose-500" />,
  Other: <ShoppingCart className="w-5 h-5 text-rose-500" />,
};

export const colorClasses = {
    income: {
      bg: "bg-indigo-100",
      text: "text-indigo-600",
      border: "border-indigo-200",
      ring: "ring-indigo-500",
      button: "bg-indigo-500 hover:bg-indigo-600 text-white",
      iconBg: "bg-indigo-100 text-indigo-600",
    },
    expense: {
      bg: "bg-rose-100",
      text: "text-rose-600",
      border: "border-rose-200",
      ring: "ring-rose-500",
      button: "bg-rose-500 hover:bg-rose-600 text-white",
      iconBg: "bg-rose-100 text-rose-600",
    },
  };