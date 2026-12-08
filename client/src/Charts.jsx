const COLORS = [
  "#2563eb",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
];

const formatAmount = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

function Charts({ expenseByCategory = [], monthlySummary = [] }) {
  const totalCategoryExpense = expenseByCategory.reduce(
    (sum, item) => sum + item.amount,
    0
  );

  const maxMonthlyValue = Math.max(
    1,
    ...monthlySummary.flatMap((m) => [m.income, m.expense])
  );

  return (
    <section className="charts-grid">
      <div className="card">
        <h3>Expenses by Category</h3>
        {expenseByCategory.length === 0 ? (
          <p className="muted">Add some expenses to see category breakdown.</p>
        ) : (
          <div className="category-bars">
            {expenseByCategory.slice(0, 6).map((item, idx) => {
              const percent = totalCategoryExpense
                ? Math.round((item.amount / totalCategoryExpense) * 100)
                : 0;
              return (
                <div key={item.category} className="bar-row">
                  <div className="bar-label">
                    <span>{item.category}</span>
                    <span>
                      {formatAmount(item.amount)} ({percent}%)
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${percent}%`,
                        backgroundColor: COLORS[idx % COLORS.length],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        <h3>Monthly Income vs Expense</h3>
        {monthlySummary.length === 0 ? (
          <p className="muted">No monthly trend data yet.</p>
        ) : (
          <>
            <div className="monthly-chart">
              {monthlySummary.map((m) => {
                const incomeHeight = Math.round((m.income / maxMonthlyValue) * 100);
                const expenseHeight = Math.round(
                  (m.expense / maxMonthlyValue) * 100
                );
                return (
                  <div key={m.month} className="month-group">
                    <div className="month-bars">
                      <div
                        className="month-bar income-bar"
                        style={{ height: `${Math.max(incomeHeight, 4)}%` }}
                        title={`Income: ${formatAmount(m.income)}`}
                      />
                      <div
                        className="month-bar expense-bar"
                        style={{ height: `${Math.max(expenseHeight, 4)}%` }}
                        title={`Expense: ${formatAmount(m.expense)}`}
                      />
                    </div>
                    <span className="month-label">{m.month.slice(2)}</span>
                  </div>
                );
              })}
            </div>
            <div className="chart-legend">
              <span>
                <i className="dot income-dot" /> Income
              </span>
              <span>
                <i className="dot expense-dot" /> Expense
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default Charts;
