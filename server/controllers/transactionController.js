const supabase = require("../config/supabase");

const formatTransaction = (t) => ({
  id: t.id,
  type: t.type,
  category: t.category,
  amount: Number(t.amount),
  description: t.description || "",
  date: t.date,
  createdAt: t.created_at,
});

// Add transaction
const addTransaction = async (req, res) => {
  try {
    const { type, category, amount, description, date } = req.body;
    const numericAmount = Number(amount);

    if (!type || !category || !amount) {
      return res.status(400).json({
        message: "Type, category and amount are required",
      });
    }

    if (!["income", "expense"].includes(type)) {
      return res.status(400).json({
        message: "Type must be income or expense",
      });
    }

    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        message: "Amount must be greater than 0",
      });
    }

    const { data: transaction, error } = await supabase
      .from("transactions")
      .insert({
        user_id: req.user.id,
        type,
        category: category.trim(),
        amount: numericAmount,
        description: description ? description.trim() : "",
        date: date ? new Date(date).toISOString() : new Date().toISOString(),
      })
      .select("*")
      .single();

    if (error) throw error;

    res.status(201).json({
      message: "Transaction added successfully",
      transaction: formatTransaction(transaction),
    });
  } catch (error) {
    res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
};

// Get logged-in user's transactions (with optional filters)
const getTransactions = async (req, res) => {
  try {
    const { type, category, search, month } = req.query;

    let query = supabase
      .from("transactions")
      .select("*")
      .eq("user_id", req.user.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });

    if (type && ["income", "expense"].includes(type)) {
      query = query.eq("type", type);
    }

    if (category && category !== "all") {
      query = query.eq("category", category);
    }

    if (month) {
      const start = new Date(`${month}-01T00:00:00.000Z`);
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + 1);
      query = query.gte("date", start.toISOString()).lt("date", end.toISOString());
    }

    if (search && search.trim()) {
      const term = search.trim();
      query = query.or(`category.ilike.%${term}%,description.ilike.%${term}%`);
    }

    const { data, error } = await query;
    if (error) throw error;

    const transactions = (data || []).map(formatTransaction);

    res.status(200).json({
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
};

// Dashboard summary for logged-in user
const getSummary = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("transactions")
      .select("type, category, amount, date")
      .eq("user_id", req.user.id);

    if (error) throw error;

    let totalIncome = 0;
    let totalExpense = 0;
    let currentMonthExpense = 0;
    const categoryTotals = {};
    const monthlyMap = {};

    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    (data || []).forEach((t) => {
      const amount = Number(t.amount);
      const d = new Date(t.date);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}`;

      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = { month: monthKey, income: 0, expense: 0 };
      }

      if (t.type === "income") {
        totalIncome += amount;
        monthlyMap[monthKey].income += amount;
      } else if (t.type === "expense") {
        totalExpense += amount;
        monthlyMap[monthKey].expense += amount;
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + amount;

        if (monthKey === currentMonthKey) {
          currentMonthExpense += amount;
        }
      }
    });

    const expenseByCategory = Object.entries(categoryTotals)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    const monthlySummary = Object.values(monthlyMap)
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);

    res.status(200).json({
      totalIncome,
      totalExpense,
      balance: totalIncome - totalExpense,
      currentMonthExpense,
      expenseByCategory,
      monthlySummary,
    });
  } catch (error) {
    res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
};

// Update one transaction of the logged-in user
const updateTransaction = async (req, res) => {
  try {
    const { type, category, amount, description, date } = req.body;
    const updates = {};

    if (type) {
      if (!["income", "expense"].includes(type)) {
        return res.status(400).json({
          message: "Type must be income or expense",
        });
      }
      updates.type = type;
    }

    if (category) {
      updates.category = category.trim();
    }

    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (Number.isNaN(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({
          message: "Amount must be greater than 0",
        });
      }
      updates.amount = numericAmount;
    }

    if (description !== undefined) {
      updates.description = description.trim();
    }

    if (date) {
      updates.date = new Date(date).toISOString();
    }

    const { data: transaction, error } = await supabase
      .from("transactions")
      .update(updates)
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .select("*")
      .maybeSingle();

    if (error) throw error;

    if (!transaction) {
      return res.status(404).json({
        message: "Transaction not found",
      });
    }

    res.status(200).json({
      message: "Transaction updated successfully",
      transaction: formatTransaction(transaction),
    });
  } catch (error) {
    res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
};

// Delete one transaction of the logged-in user
const deleteTransaction = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .select("id")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return res.status(404).json({
        message: "Transaction not found",
      });
    }

    res.status(200).json({
      message: "Transaction deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: "Server error",
      error: error.message,
    });
  }
};

module.exports = {
  addTransaction,
  getTransactions,
  getSummary,
  updateTransaction,
  deleteTransaction,
};
