import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";

const ThemeToggle = ({ className = "" }) => {
  const [theme, toggle] = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Light theme" : "Dark theme"}
      className={`grid place-items-center size-9 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors ${className}`}
    >
      {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  );
};

export default ThemeToggle;
