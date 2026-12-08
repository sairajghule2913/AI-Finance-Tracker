const Transaction = require("../models/Transaction");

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

    const transaction = await Transaction.create({
      user: req.user.id,
      type,
      category: category.trim(),
      amount: numericAmount,
      description: description ? description.trim() : "",
      date: date || Date.now(),
    });

    res.status(201).json({
      message: "Transaction added successfully",
      transaction,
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
    const filter = { user: req.user.id };

    if (type && ["income", "expense"].includes(type)) {
      filter.type = type;
    }

    if (category && category !== "all") {
      filter.category = category;
    }

    if (month) {
      const start = new Date(`${month}-01T00:00:00.000Z`);
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + 1);
      filter.date = { $gte: start, $lt: end };
    }

    if (search) {
      const regex = new RegExp(search.trim(), "i");
      filter.$or = [{ category: regex }, { description: regex }];
    }

    const transactions = await Transaction.find(filter).sort({
      date: -1,
      createdAt: -1,
    });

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
    const transactions = await Transaction.find({
      user: req.user.id,
    });

    let totalIncome = 0;
    let totalExpense = 0;
    let currentMonthExpense = 0;
    const categoryTotals = {};
    const monthlyMap = {};

    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    transactions.forEach((t) => {
      const d = new Date(t.date);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}`;

      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = { month: monthKey, income: 0, expense: 0 };
      }

      if (t.type === "income") {
        totalIncome += t.amount;
        monthlyMap[monthKey].income += t.amount;
      } else if (t.type === "expense") {
        totalExpense += t.amount;
        monthlyMap[monthKey].expense += t.amount;
        categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;

        if (monthKey === currentMonthKey) {
          currentMonthExpense += t.amount;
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
    const transaction = await Transaction.findOne({
      _id: req.params.id,
      user: req.user.id,
    });

    if (!transaction) {
      return res.status(404).json({
        message: "Transaction not found",
      });
    }

    if (type) {
      if (!["income", "expense"].includes(type)) {
        return res.status(400).json({
          message: "Type must be income or expense",
        });
      }
      transaction.type = type;
    }

    if (category) {
      transaction.category = category.trim();
    }

    if (amount !== undefined) {
      const numericAmount = Number(amount);
      if (Number.isNaN(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({
          message: "Amount must be greater than 0",
        });
      }
      transaction.amount = numericAmount;
    }

    if (description !== undefined) {
      transaction.description = description.trim();
    }

    if (date) {
      transaction.date = date;
    }

    await transaction.save();

    res.status(200).json({
      message: "Transaction updated successfully",
      transaction,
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
    const transaction = await Transaction.findOne({
      _id: req.params.id,
      user: req.user.id,
    });

    if (!transaction) {
      return res.status(404).json({
        message: "Transaction not found",
      });
    }

    await transaction.deleteOne();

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
