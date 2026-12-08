import { useEffect, useState } from "react";
import Charts from "./Charts";
import { API_BASE } from "./config";

const todayDate = () => new Date().toISOString().split("T")[0];

const EMPTY_FORM = {
  type: "expense",
  category: "",
  amount: "",
  description: "",
  date: todayDate(),
};

const QUICK_CATEGORIES = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Entertainment",
  "Health",
  "Education",
  "Salary",
  "Freelance",
];

function Dashboard({ user, token, onLogout, onUserUpdate }) {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [insights, setInsights] = useState([]);
  const [aiSource, setAiSource] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Add / edit form state
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);

  // Filters state
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterMonth, setFilterMonth] = useState("");

  // Budget state
  const [budgetInput, setBudgetInput] = useState(user.monthlyBudget || "");
  const [budgetMsg, setBudgetMsg] = useState("");

  // AI chat state
  const [question, setQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [askingAi, setAskingAi] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);

  const reloadAll = () => setRefreshCount((c) => c + 1);

  useEffect(() => {
    let cancelled = false;
    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch(`${API_BASE}/api/transactions/summary`, { headers }),
      fetch(`${API_BASE}/api/ai/insights`, { headers }),
    ])
      .then(async ([summaryRes, insightsRes]) => {
        if (!summaryRes.ok) throw new Error("Could not load dashboard summary");
        const summaryData = await summaryRes.json();
        const insightsData = insightsRes.ok ? await insightsRes.json() : null;

        if (!cancelled) {
          setSummary(summaryData);
          if (insightsData) {
            setInsights(insightsData.insights || []);
            setAiSource(insightsData.source || "");
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [token, refreshCount]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (filterType !== "all") params.set("type", filterType);
    if (search.trim()) params.set("search", search.trim());
    if (filterMonth) params.set("month", filterMonth);

    const query = params.toString() ? `?${params.toString()}` : "";

    fetch(`${API_BASE}/api/transactions${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load transactions");
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setTransactions(data.transactions || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [token, filterType, search, filterMonth, refreshCount]);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleAutoCategory = async () => {
    if (!form.description.trim()) {
      setMessage("Enter a description first so AI can detect the category.");
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/api/ai/categorize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          description: form.description,
          type: form.type,
        }),
      });
      const data = await res.json();
      if (res.ok && data.category) {
        setForm((prev) => ({ ...prev, category: data.category }));
      }
    } catch {
      // Ignore quietly if offline
    }
  };

  const handleSubmitTransaction = async (e) => {
    e.preventDefault();
    setMessage("");

    try {
      const url = editingId
        ? `${API_BASE}/api/transactions/${editingId}`
        : `${API_BASE}/api/transactions`;

      const res = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Could not save transaction");
      }

      setMessage(
        editingId
          ? "Transaction updated successfully."
          : "Transaction added successfully."
      );
      setForm({ ...EMPTY_FORM, date: todayDate() });
      setEditingId(null);

      reloadAll();
    } catch (err) {
      setMessage(err.message);
    }
  };

  const handleEditClick = (t) => {
    setEditingId(t._id);
    setForm({
      type: t.type,
      category: t.category,
      amount: String(t.amount),
      description: t.description || "",
      date: t.date ? new Date(t.date).toISOString().split("T")[0] : todayDate(),
    });
    setMessage("Editing selected transaction.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteClick = async (id) => {
    setMessage("");
    try {
      const res = await fetch(`${API_BASE}/api/transactions/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Could not delete transaction");
      }

      if (editingId === id) {
        setEditingId(null);
        setForm({ ...EMPTY_FORM, date: todayDate() });
      }

      setMessage("Transaction deleted.");
      reloadAll();
    } catch (err) {
      setMessage(err.message);
    }
  };

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    setBudgetMsg("");

    try {
      const res = await fetch(`${API_BASE}/api/auth/budget`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ monthlyBudget: Number(budgetInput || 0) }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Could not update budget");

      onUserUpdate({ ...user, monthlyBudget: data.monthlyBudget });
      setBudgetMsg("Budget saved!");
      reloadAll();
    } catch (err) {
      setBudgetMsg(err.message);
    }
  };

  const askAiQuestion = async (textToAsk) => {
    const query = (textToAsk ?? question).trim();
    if (!query) return;

    setAskingAi(true);
    setAiAnswer("");
    try {
      const res = await fetch(`${API_BASE}/api/ai/ask`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: query }),
      });
      const data = await res.json();
      setAiAnswer(data.answer || data.message || "No response");
    } catch {
      setAiAnswer("Could not reach AI assistant right now.");
    } finally {
      setAskingAi(false);
    }
  };

  const handleExportCsv = () => {
    if (transactions.length === 0) return;

    const header = "Date,Type,Category,Amount,Description";
    const rows = transactions.map((t) => {
      const dateStr = new Date(t.date).toISOString().split("T")[0];
      const safeDesc = `"${(t.description || "").replace(/"/g, '""')}"`;
      return `${dateStr},${t.type},${t.category},${t.amount},${safeDesc}`;
    });

    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "finance-transactions.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const formatAmount = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN")}`;

  if (error) {
    return (
      <div className="dashboard-container">
        <p className="error-text">{error}</p>
        <button onClick={onLogout}>Back to Login</button>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="dashboard-container">
        <p>Loading dashboard...</p>
      </div>
    );
  }

  const savingsRate =
    summary.totalIncome > 0
      ? Math.round(
          ((summary.totalIncome - summary.totalExpense) / summary.totalIncome) *
            100
        )
      : 0;

  const monthlyBudget = Number(user.monthlyBudget || 0);
  const monthSpent = Number(summary.currentMonthExpense || 0);
  const budgetPercent =
    monthlyBudget > 0 ? Math.round((monthSpent / monthlyBudget) * 100) : 0;

  return (
    <div className="dashboard-page">
      <header className="topbar">
        <div>
          <h1>AI Finance Tracker</h1>
          <p className="muted">Welcome back, {user.name}</p>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleExportCsv}
            disabled={transactions.length === 0}
          >
            Export CSV
          </button>
          <button type="button" className="btn-danger" onClick={onLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="dashboard-container">
        {/* Summary Cards */}
        <section className="summary-grid">
          <div className="card stat-card">
            <span className="stat-label">Total Income</span>
            <strong className="stat-value income-text">
              {formatAmount(summary.totalIncome)}
            </strong>
          </div>
          <div className="card stat-card">
            <span className="stat-label">Total Expense</span>
            <strong className="stat-value expense-text">
              {formatAmount(summary.totalExpense)}
            </strong>
          </div>
          <div className="card stat-card">
            <span className="stat-label">Net Balance</span>
            <strong
              className={`stat-value ${
                summary.balance >= 0 ? "income-text" : "expense-text"
              }`}
            >
              {formatAmount(summary.balance)}
            </strong>
          </div>
          <div className="card stat-card">
            <span className="stat-label">Savings Rate</span>
            <strong className="stat-value">{savingsRate}%</strong>
          </div>
        </section>

        {/* Budget & Add Transaction */}
        <section className="two-col-grid">
          <div className="card">
            <h3>{editingId ? "Edit Transaction" : "Add Transaction"}</h3>
            <form className="tx-form" onSubmit={handleSubmitTransaction}>
              <div className="form-row">
                <select name="type" value={form.type} onChange={handleChange}>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
                <input
                  type="date"
                  name="date"
                  value={form.date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-row">
                <input
                  name="category"
                  list="category-suggestions"
                  placeholder="Category (e.g. Food, Salary)"
                  value={form.category}
                  onChange={handleChange}
                  required
                />
                <datalist id="category-suggestions">
                  {QUICK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>

                <input
                  type="number"
                  name="amount"
                  placeholder="Amount (₹)"
                  value={form.amount}
                  onChange={handleChange}
                  min="1"
                  step="any"
                  required
                />
              </div>

              <div className="form-row">
                <input
                  name="description"
                  placeholder="Description (e.g. Swiggy dinner)"
                  value={form.description}
                  onChange={handleChange}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleAutoCategory}
                  title="Auto-detect category from description"
                >
                  Auto Category
                </button>
              </div>

              <div className="form-actions">
                <button type="submit" className="btn-primary">
                  {editingId ? "Save Changes" : "Add Transaction"}
                </button>
                {editingId && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setEditingId(null);
                      setForm({ ...EMPTY_FORM, date: todayDate() });
                      setMessage("");
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
            {message && <p className="status-msg">{message}</p>}
          </div>

          <div className="card">
            <h3>Monthly Budget Tracker</h3>
            <p className="muted">
              Spent this month: <strong>{formatAmount(monthSpent)}</strong>
              {monthlyBudget > 0 && ` of ${formatAmount(monthlyBudget)}`}
            </p>

            {monthlyBudget > 0 && (
              <div className="budget-progress">
                <div className="bar-track large">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.min(budgetPercent, 100)}%`,
                      backgroundColor:
                        budgetPercent > 100
                          ? "#ef4444"
                          : budgetPercent >= 80
                          ? "#f59e0b"
                          : "#10b981",
                    }}
                  />
                </div>
                <span className="muted">{budgetPercent}% used</span>
              </div>
            )}

            <form className="budget-form" onSubmit={handleSaveBudget}>
              <input
                type="number"
                min="0"
                placeholder="Set monthly budget (₹)"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
              />
              <button type="submit" className="btn-primary">
                Save Budget
              </button>
            </form>
            {budgetMsg && <p className="status-msg">{budgetMsg}</p>}
          </div>
        </section>

        {/* Charts */}
        <Charts
          expenseByCategory={summary.expenseByCategory}
          monthlySummary={summary.monthlySummary}
        />

        {/* AI Financial Insights & Assistant */}
        <section className="card ai-card">
          <div className="ai-header">
            <div>
              <h3>AI Financial Assistant</h3>
              <span className="badge">
                {aiSource === "gemini" ? "Gemini AI" : "Smart Analyzer"}
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={reloadAll}
            >
              Refresh Insights
            </button>
          </div>

          <ul className="insights-list">
            {insights.map((tip, index) => (
              <li key={index}>{tip}</li>
            ))}
          </ul>

          <form
            className="ai-ask-form"
            onSubmit={(e) => {
              e.preventDefault();
              askAiQuestion();
            }}
          >
            <input
              type="text"
              placeholder="Ask about your finances (e.g. How much did I spend on Food?)"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" className="btn-primary" disabled={askingAi}>
              {askingAi ? "Thinking..." : "Ask AI"}
            </button>
          </form>

          <div className="quick-prompts">
            {[
              "How can I save more?",
              "What is my biggest expense?",
              "Am I within budget?",
            ].map((q) => (
              <button
                key={q}
                type="button"
                className="chip-btn"
                onClick={() => {
                  setQuestion(q);
                  askAiQuestion(q);
                }}
              >
                {q}
              </button>
            ))}
          </div>

          {aiAnswer && <div className="ai-answer">{aiAnswer}</div>}
        </section>

        {/* Transactions Table */}
        <section className="card">
          <div className="table-header">
            <h3>Transactions ({transactions.length})</h3>
            <div className="filters-row">
              <input
                type="text"
                placeholder="Search category or note..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
              >
                <option value="all">All Types</option>
                <option value="expense">Expenses</option>
                <option value="income">Income</option>
              </select>
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
              />
              {(search || filterType !== "all" || filterMonth) && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setSearch("");
                    setFilterType("all");
                    setFilterMonth("");
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {transactions.length === 0 ? (
            <p className="muted">No matching transactions found.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Category</th>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t._id}>
                      <td>{new Date(t.date).toLocaleDateString("en-IN")}</td>
                      <td>
                        <span className={`type-badge ${t.type}`}>{t.type}</span>
                      </td>
                      <td>{t.category}</td>
                      <td>{t.description || "-"}</td>
                      <td
                        className={
                          t.type === "income" ? "income-text" : "expense-text"
                        }
                      >
                        {t.type === "income" ? "+" : "-"}
                        {formatAmount(t.amount)}
                      </td>
                      <td className="row-actions">
                        <button
                          type="button"
                          className="btn-small"
                          onClick={() => handleEditClick(t)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-small btn-danger"
                          onClick={() => handleDeleteClick(t._id)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default Dashboard;
