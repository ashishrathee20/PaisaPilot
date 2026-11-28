import incomeModel from "../models/incomeModel.js";
import expenseModel from "../models/expenseModel.js";
import { percentOf, sumRupees, toPaise, fromPaise } from "../utils/money.js";

// Current-month overview for the dashboard. All totals are computed in integer paise.
export async function getDashboardOverview(req, res) {
    const userId = req.user._id;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const range = { userId, date: { $gte: startOfMonth, $lte: now } };

    const [incomes, expenses] = await Promise.all([
        incomeModel.find(range).lean(),
        expenseModel.find(range).lean(),
    ]);

    const monthlyIncome = sumRupees(incomes);
    const monthlyExpense = sumRupees(expenses);
    const savings = fromPaise(toPaise(monthlyIncome) - toPaise(monthlyExpense));
    const savingsRate = percentOf(savings, monthlyIncome);

    const recentTransactions = [
        ...incomes.map((i) => ({ ...i, type: "income" })),
        ...expenses.map((e) => ({ ...e, type: "expense" })),
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const paiseByCategory = {};
    for (const exp of expenses) {
        const cat = exp.category || "Other";
        paiseByCategory[cat] = (paiseByCategory[cat] || 0) + toPaise(exp.amount);
    }
    const spendByCategory = Object.fromEntries(
        Object.entries(paiseByCategory).map(([cat, paise]) => [cat, fromPaise(paise)]),
    );
    const expenseDistribution = Object.entries(spendByCategory).map(([category, amount]) => ({
        category,
        amount,
        percent: percentOf(amount, monthlyExpense),
    }));

    res.status(200).json({
        success: true,
        data: {
            monthlyIncome,
            monthlyExpense,
            savings,
            savingsRate,
            recentTransactions,
            spendByCategory,
            expenseDistribution,
        },
    });
}
