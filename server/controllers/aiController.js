const supabase = require("../config/supabase");

const CATEGORY_KEYWORDS = {
  Food: ["food", "swiggy", "zomato", "lunch", "dinner", "breakfast", "coffee", "tea", "grocery", "groceries", "restaurant", "pizza", "burger", "snacks"],
  Transport: ["uber", "ola", "auto", "cab", "bus", "train", "metro", "petrol", "fuel", "diesel", "flight", "ticket", "parking"],
  Shopping: ["amazon", "flipkart", "myntra", "clothes", "shoes", "shopping", "mall", "store", "gift"],
  Bills: ["rent", "electricity", "water", "wifi", "internet", "recharge", "mobile", "gas", "bill", "emi"],
  Entertainment: ["netflix", "spotify", "movie", "cinema", "hotstar", "prime", "game", "concert"],
  Health: ["doctor", "medicine", "pharmacy", "hospital", "gym", "clinic", "checkup"],
  Education: ["book", "course", "udemy", "tuition", "fees", "exam", "college", "stationery"],
  Salary: ["salary", "stipend", "payroll", "bonus", "wages"],
  Freelance: ["freelance", "client", "project", "consulting", "gig"],
  Investment: ["dividend", "interest", "stock", "mutual fund", "sip", "crypto", "profit"],
};

// Calculate key stats from user's transactions
const buildStats = (transactions, monthlyBudget = 0) => {
  let totalIncome = 0;
  let totalExpense = 0;
  let currentMonthExpense = 0;
  const categoryTotals = {};

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  transactions.forEach((t) => {
    const amount = Number(t.amount);
    const d = new Date(t.date);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

    if (t.type === "income") {
      totalIncome += amount;
    } else {
      totalExpense += amount;
      categoryTotals[t.category] = (categoryTotals[t.category] || 0) + amount;
      if (monthKey === currentMonth) {
        currentMonthExpense += amount;
      }
    }
  });

  const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const topCategory = sortedCategories[0] || null;
  const balance = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : 0;
  const budgetUsedPercent = monthlyBudget > 0 ? Math.round((currentMonthExpense / monthlyBudget) * 100) : null;

  return {
    totalIncome,
    totalExpense,
    balance,
    savingsRate,
    currentMonthExpense,
    monthlyBudget,
    budgetUsedPercent,
    topCategory,
    categoryTotals,
  };
};

// Optional Gemini API helper (falls back cleanly if no API key is configured)
const callGemini = async (prompt) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });

    if (!response.ok) return null;
    const data = await response.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
  } catch {
    return null;
  }
};

// Smart rule-based insights when Gemini key is not provided
const generateRuleBasedInsights = (stats, count) => {
  if (count === 0) {
    return [
      "Add your first few income and expense transactions to unlock personalized AI insights.",
      "Tip: Set a monthly budget above so you can track how close you are to your spending limit.",
    ];
  }

  const insights = [];

  if (stats.totalIncome > 0) {
    if (stats.savingsRate >= 20) {
      insights.push(`Great job! You are saving ${stats.savingsRate}% of your income (recommended minimum is 20%).`);
    } else if (stats.savingsRate > 0) {
      insights.push(`Your current savings rate is ${stats.savingsRate}%. Try trimming non-essential expenses to reach 20%.`);
    } else {
      insights.push("Your expenses are currently higher than your income. Review your top spending categories below.");
    }
  } else {
    insights.push("You have recorded expenses but no income yet. Add your income sources for an accurate savings rate.");
  }

  if (stats.topCategory) {
    const [cat, amt] = stats.topCategory;
    const share = stats.totalExpense > 0 ? Math.round((amt / stats.totalExpense) * 100) : 0;
    insights.push(`Highest spending category is ${cat} (₹${amt.toLocaleString("en-IN")}), making up ${share}% of total expenses.`);
  }

  if (stats.monthlyBudget > 0) {
    if (stats.budgetUsedPercent > 100) {
      insights.push(`Alert: You crossed your monthly budget of ₹${stats.monthlyBudget.toLocaleString("en-IN")} (${stats.budgetUsedPercent}% used this month).`);
    } else if (stats.budgetUsedPercent >= 80) {
      insights.push(`Heads up: You have used ${stats.budgetUsedPercent}% of your monthly budget so far.`);
    } else {
      insights.push(`You are within budget: ${stats.budgetUsedPercent}% of your ₹${stats.monthlyBudget.toLocaleString("en-IN")} monthly limit used.`);
    }
  } else {
    insights.push("Set a monthly budget limit to get automatic overspending alerts.");
  }

  return insights;
};

const fetchUserAndTransactions = async (userId) => {
  const [txResult, userResult] = await Promise.all([
    supabase
      .from("transactions")
      .select("type, category, amount, description, date")
      .eq("user_id", userId)
      .order("date", { ascending: false }),
    supabase
      .from("users")
      .select("monthly_budget, name")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  if (txResult.error) throw txResult.error;
  if (userResult.error) throw userResult.error;

  return {
    transactions: txResult.data || [],
    monthlyBudget: Number(userResult.data?.monthly_budget || 0),
  };
};

// GET /api/ai/insights
const getInsights = async (req, res) => {
  try {
    const { transactions, monthlyBudget } = await fetchUserAndTransactions(req.user.id);
    const stats = buildStats(transactions, monthlyBudget);

    if (transactions.length > 0 && process.env.GEMINI_API_KEY) {
      const prompt = `You are a concise student-friendly personal finance assistant. Currency is INR (₹).
User stats: Income ₹${stats.totalIncome}, Expense ₹${stats.totalExpense}, Balance ₹${stats.balance}, Savings rate ${stats.savingsRate}%, Monthly budget ₹${stats.monthlyBudget}, Current month spent ₹${stats.currentMonthExpense}.
Expense breakdown: ${JSON.stringify(stats.categoryTotals)}.
Give 3 short, practical bullet-point insights (max 1 sentence each, plain text, no markdown asterisks).`;

      const aiText = await callGemini(prompt);
      if (aiText) {
        const insights = aiText
          .split("\n")
          .map((line) => line.replace(/^[-•*\d.)\s]+/, "").trim())
          .filter(Boolean)
          .slice(0, 4);

        if (insights.length > 0) {
          return res.status(200).json({ insights, stats, source: "gemini" });
        }
      }
    }

    const insights = generateRuleBasedInsights(stats, transactions.length);
    res.status(200).json({ insights, stats, source: "smart-analyzer" });
  } catch (error) {
    res.status(500).json({
      message: "Could not generate insights",
      error: error.message,
    });
  }
};

// POST /api/ai/ask
const askAssistant = async (req, res) => {
  try {
    const { question } = req.body;
    if (!question || !question.trim()) {
      return res.status(400).json({ message: "Please enter a question" });
    }

    const { transactions, monthlyBudget } = await fetchUserAndTransactions(req.user.id);
    const stats = buildStats(transactions, monthlyBudget);

    if (process.env.GEMINI_API_KEY) {
      const recent = transactions.slice(0, 15);
      const prompt = `You are a helpful personal finance assistant. Currency is INR (₹).
Summary: Income ₹${stats.totalIncome}, Expense ₹${stats.totalExpense}, Balance ₹${stats.balance}, Monthly Budget ₹${stats.monthlyBudget}, Spent this month ₹${stats.currentMonthExpense}.
Category totals: ${JSON.stringify(stats.categoryTotals)}.
Recent transactions: ${JSON.stringify(recent)}.
User question: "${question.trim()}"
Reply in 2-4 clear, helpful sentences.`;

      const aiText = await callGemini(prompt);
      if (aiText) {
        return res.status(200).json({ answer: aiText.trim(), source: "gemini" });
      }
    }

    // Rule-based Q&A fallback using real transaction data
    const q = question.toLowerCase();
    let answer = "";

    const matchedCategory = Object.keys(stats.categoryTotals).find((cat) =>
      q.includes(cat.toLowerCase())
    );

    if (transactions.length === 0) {
      answer = "You don't have any transactions recorded yet. Add some income or expenses first, and I can analyze them for you.";
    } else if (matchedCategory) {
      const spent = stats.categoryTotals[matchedCategory];
      const share = stats.totalExpense > 0 ? Math.round((spent / stats.totalExpense) * 100) : 0;
      answer = `You have spent ₹${spent.toLocaleString("en-IN")} on ${matchedCategory}, which is ${share}% of your total expenses.`;
    } else if (q.includes("save") || q.includes("saving")) {
      const targetSave = Math.round(stats.totalIncome * 0.2);
      answer = `Your current savings rate is ${stats.savingsRate}% (balance: ₹${stats.balance.toLocaleString("en-IN")}). A good target is saving 20% of income (around ₹${targetSave.toLocaleString("en-IN")})${stats.topCategory ? `, starting by trimming ${stats.topCategory[0]}` : ""}.`;
    } else if (q.includes("budget")) {
      if (stats.monthlyBudget > 0) {
        const left = stats.monthlyBudget - stats.currentMonthExpense;
        answer = left >= 0
          ? `This month you have spent ₹${stats.currentMonthExpense.toLocaleString("en-IN")} out of your ₹${stats.monthlyBudget.toLocaleString("en-IN")} budget, leaving ₹${left.toLocaleString("en-IN")}.`
          : `You are over your ₹${stats.monthlyBudget.toLocaleString("en-IN")} monthly budget by ₹${Math.abs(left).toLocaleString("en-IN")}.`;
      } else {
        answer = "You haven't set a monthly budget yet. Use the Budget box on your dashboard to set a monthly limit.";
      }
    } else if (q.includes("biggest") || q.includes("most") || q.includes("top") || q.includes("highest")) {
      if (stats.topCategory) {
        answer = `Your biggest expense category is ${stats.topCategory[0]} at ₹${stats.topCategory[1].toLocaleString("en-IN")}.`;
      } else {
        answer = "You don't have any expense transactions yet.";
      }
    } else {
      answer = `Here is your snapshot: Total Income is ₹${stats.totalIncome.toLocaleString("en-IN")}, Total Expenses are ₹${stats.totalExpense.toLocaleString("en-IN")}, and your Balance is ₹${stats.balance.toLocaleString("en-IN")}.${stats.topCategory ? ` Your highest spending category is ${stats.topCategory[0]} (₹${stats.topCategory[1].toLocaleString("en-IN")}).` : ""}`;
    }

    res.status(200).json({ answer, source: "smart-analyzer" });
  } catch (error) {
    res.status(500).json({
      message: "Could not process question",
      error: error.message,
    });
  }
};

// POST /api/ai/categorize
const categorizeText = async (req, res) => {
  try {
    const { description = "", type = "expense" } = req.body;
    const text = description.toLowerCase();

    for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
      if (keywords.some((word) => text.includes(word))) {
        return res.status(200).json({ category });
      }
    }

    const fallback = type === "income" ? "Other Income" : "General";
    res.status(200).json({ category: fallback });
  } catch (error) {
    res.status(500).json({
      message: "Could not suggest category",
      error: error.message,
    });
  }
};

module.exports = {
  getInsights,
  askAssistant,
  categorizeText,
};
