import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bot,
  FileSpreadsheet,
  Landmark,
  Lock,
  PiggyBank,
  Repeat,
  ScanLine,
  ShieldCheck,
  Target,
} from "lucide-react";
import logo from "../assets/logo.svg";
import ThemeToggle from "../components/ThemeToggle";

const GITHUB = "https://github.com/ashishrathee20/PaisaPilot";
const AUTHOR = "https://portfolio-ochre-phi-rs0vmljfgq.vercel.app";

const FEATURES = [
  { icon: Target, title: "Budgets that keep up", text: "Weekly or monthly limits per category, a daily allowance, alerts at the thresholds you choose, and suggestions from your past spending." },
  { icon: Repeat, title: "Recurring payments & EMIs", text: "Add rent, salary, subscriptions or a loan EMI once. Entries appear on every due date, without duplicates, and stop on the end date." },
  { icon: BarChart3, title: "Insights & forecast", text: "Twelve months of cash flow, category trends and top merchants, plus a 30–90 day balance forecast with a likely range." },
  { icon: Bot, title: "AI that answers questions", text: "Ask “How much did I spend on food this month?” or “Am I over budget?” and get answers from your own numbers." },
  { icon: ScanLine, title: "Receipt scanning", text: "Snap a bill. The merchant, date, items and total are read for you, checked, and shown for review before saving." },
  { icon: FileSpreadsheet, title: "Bank statement import", text: "Upload a CSV from your bank. Debit/credit columns, Indian date formats and UPI descriptions are understood, and re-imports never duplicate." },
  { icon: PiggyBank, title: "Savings goals", text: "Set a target and a date, log what you put aside, and see how much to save each month and when you'll get there." },
  { icon: Landmark, title: "Net worth", text: "Bank balances, investments, gold and loans in one place, with gain/loss on investments and a monthly history." },
];

function Shot({ light, dark, alt }) {
  return (
    <div className="relative rounded-2xl border border-gray-200 bg-white p-2 shadow-2xl shadow-indigo-500/10">
      <img src={light} alt={alt} className="w-full rounded-xl dark:hidden" />
      <img src={dark} alt={alt} className="hidden w-full rounded-xl dark:block" />
    </div>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      {/* nav */}
      <header className="sticky top-0 z-40 border-b border-gray-200/70 bg-white/80 backdrop-blur">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6" aria-label="Main">
          <Link to="/welcome" className="flex items-center gap-2.5">
            <img src={logo} alt="" className="size-9 rounded-xl" />
            <span className="text-xl font-extrabold tracking-tight">
              Paisa<span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">Pilot</span>
            </span>
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:text-gray-900">Log in</Link>
            <Link to="/signup" className="rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700">Get started</Link>
          </div>
        </nav>
      </header>

      <main>
        {/* hero */}
        <section className="mx-auto max-w-6xl px-4 pt-14 pb-10 text-center sm:px-6 sm:pt-20">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            Built for India: ₹, UPI statements, April–March financial year
          </p>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight sm:text-6xl">
            Know where your money goes.{" "}
            <span className="bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent">Plan where it's going.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-gray-600">
            PaisaPilot tracks your income and spending, keeps you inside your budgets, handles recurring bills, and forecasts the weeks
            ahead, with an AI assistant that answers questions about your own money.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/signup" className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 font-medium text-white shadow-lg shadow-indigo-500/25 hover:brightness-110">
              Create a free account <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
            <a href={GITHUB} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-6 py-3 font-medium text-gray-700 hover:border-indigo-400 hover:text-indigo-700">
              View the code
            </a>
          </div>
          <div className="mx-auto mt-12 max-w-5xl">
            <Shot light="/landing/dashboard-light.png" dark="/landing/dashboard-dark.png" alt="PaisaPilot dashboard with balance, income, expenses, savings rate and recent transactions" />
          </div>
        </section>

        {/* features */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="features-title">
          <h2 id="features-title" className="text-center text-3xl font-bold tracking-tight">Everything in one place</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-gray-600">From a single chai to your home loan, PaisaPilot keeps the full picture up to date.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="rounded-2xl border border-gray-200 bg-white p-5">
                  <div className="grid size-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon className="size-5" /></div>
                  <h3 className="mt-4 font-semibold text-gray-900">{feature.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{feature.text}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* trust */}
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-6 rounded-3xl border border-gray-200 bg-white p-6 sm:p-10 md:grid-cols-3">
            <div className="md:col-span-1">
              <ShieldCheck className="size-8 text-indigo-600" />
              <h2 className="mt-3 text-2xl font-bold tracking-tight">Your data stays yours</h2>
              <p className="mt-2 text-gray-600">Honest about what it does, and what it doesn't.</p>
            </div>
            <ul className="grid gap-4 text-sm text-gray-600 sm:grid-cols-2 md:col-span-2">
              <li className="flex gap-3"><Lock className="mt-0.5 size-4 shrink-0 text-indigo-500" /> Every record is tied to your account and checked on every request; other users can never read or change it.</li>
              <li className="flex gap-3"><Lock className="mt-0.5 size-4 shrink-0 text-indigo-500" /> Passwords are hashed with bcrypt. API keys stay on the server, never in your browser.</li>
              <li className="flex gap-3"><Lock className="mt-0.5 size-4 shrink-0 text-indigo-500" /> The AI assistant is optional and sees a summary of your data, not your full history. Receipt photos aren't stored.</li>
              <li className="flex gap-3"><Lock className="mt-0.5 size-4 shrink-0 text-indigo-500" /> No bank connection: you add or import transactions yourself. Open source, with 100+ automated tests.</li>
            </ul>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-20 pt-6 sm:px-6">
          <div className="rounded-3xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-12 text-center text-white sm:px-12">
            <h2 className="text-3xl font-bold tracking-tight">Start tracking in under a minute</h2>
            <p className="mx-auto mt-3 max-w-xl text-indigo-100">Free to use. Sign up with your email, add a few transactions or import a statement, and set your first budget.</p>
            <Link to="/signup" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold text-indigo-700 hover:bg-indigo-50">
              Get started <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-gray-500 sm:px-6">
          <p>© {new Date().getFullYear()} PaisaPilot · Built by <a href={AUTHOR} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">Ashish Rathee</a></p>
          <a href={GITHUB} target="_blank" rel="noreferrer" className="hover:text-gray-800">Source on GitHub</a>
        </div>
      </footer>
    </div>
  );
}
