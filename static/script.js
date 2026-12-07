// =====================================
// PERSONAL EXPENSE TRACKER DASHBOARD
// =====================================

// Get HTML elements
const expenseForm = document.getElementById("expense-form");
const categorySelect = document.getElementById("category");
const expenseList = document.getElementById("expense-list");
const totalExpenses = document.getElementById("total-expenses");
const message = document.getElementById("message");

let allExpenses = [];
let monthlyChart = null;
let categoryChart = null;

// Currency formatting
function formatCurrency(amount) {
    return "₹" + Number(amount || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Get local date in YYYY-MM-DD format
function getLocalDate() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// Check login
async function checkLogin(response) {
    if (response.status === 401) {
        window.location.href = "/login";
        return false;
    }

    return true;
}

// =====================================
// LOAD CATEGORIES
// =====================================

async function loadCategories() {
    const response = await fetch("/api/categories");

    if (!await checkLogin(response)) return;

    if (!response.ok) {
        throw new Error("Could not load categories");
    }

    const categories = await response.json();

    categorySelect.innerHTML =
        '<option value="">Select category</option>';

    categories.forEach(category => {
        const option = document.createElement("option");

        option.value = category.id;
        option.textContent = category.name;

        categorySelect.appendChild(option);
    });
}

// =====================================
// LOAD EXPENSES
// =====================================

async function loadExpenses() {
    const response = await fetch("/api/expenses");

    if (!await checkLogin(response)) return;

    if (!response.ok) {
        throw new Error("Could not load expenses");
    }

    const expenses = await response.json();

    allExpenses = expenses;

    displayExpenses(expenses);
    updateDashboard(expenses);
}

// =====================================
// DISPLAY RECENT TRANSACTIONS
// =====================================

function displayExpenses(expenses) {
    expenseList.innerHTML = "";

    if (expenses.length === 0) {
        expenseList.textContent = "No expenses added yet.";
        return;
    }

    const sortedExpenses = [...expenses].sort((a, b) =>
        String(b.spent_on).localeCompare(String(a.spent_on))
    );

    sortedExpenses.forEach(expense => {
        const item = document.createElement("div");
        item.className = "expense-item";

        const details = document.createElement("p");
        details.className = "expense-details";

        details.textContent =
            `${expense.description} - ` +
            `${formatCurrency(expense.amount)} - ` +
            `${expense.category.name} - ` +
            `${expense.spent_on}`;

        const actions = document.createElement("div");
        actions.className = "expense-actions";

        const updateButton = document.createElement("button");
        updateButton.textContent = "Update";
        updateButton.className = "update-btn";

        updateButton.addEventListener("click", () => {
            updateExpense(expense.id);
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-btn";

        deleteButton.addEventListener("click", () => {
            deleteExpense(expense.id);
        });

        actions.appendChild(updateButton);
        actions.appendChild(deleteButton);

        item.appendChild(details);
        item.appendChild(actions);

        expenseList.appendChild(item);
    });
}

// =====================================
// UPDATE SUMMARY CARDS
// =====================================

function updateDashboard(expenses) {
    const today = getLocalDate();

    const currentDate = new Date();
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();

    let total = 0;
    let monthlyTotal = 0;
    let todayTotal = 0;

    expenses.forEach(expense => {
        const amount = Number(expense.amount) || 0;

        total += amount;

        if (expense.spent_on === today) {
            todayTotal += amount;
        }

        // Calculate current month expenses
        const expenseDate = new Date(
            expense.spent_on + "T00:00:00"
        );

        if (
            !isNaN(expenseDate.getTime()) &&
            expenseDate.getMonth() === currentMonth &&
            expenseDate.getFullYear() === currentYear
        ) {
            monthlyTotal += amount;
        }
    });

    totalExpenses.textContent = formatCurrency(total);

    const monthlyElement =
        document.getElementById("monthly-expenses");

    const todayElement =
        document.getElementById("today-expenses");

    const transactionElement =
        document.getElementById("total-transactions");

    if (monthlyElement) {
        monthlyElement.textContent =
            formatCurrency(monthlyTotal);
    }

    if (todayElement) {
        todayElement.textContent =
            formatCurrency(todayTotal);
    }

    if (transactionElement) {
        transactionElement.textContent = expenses.length;
    }

    // Update charts
    updateMonthlyChart(expenses);
    updateCategoryChart(expenses);
}

// =====================================
// MONTHLY EXPENSE CHART
// =====================================

function updateMonthlyChart(expenses) {
    const canvas = document.getElementById("monthlyChart");

    if (!canvas || typeof Chart === "undefined") return;

    const labels = [];
    const values = [];

    const today = new Date();

    // Last six months including current month
    for (let i = 5; i >= 0; i--) {
        const date = new Date(
            today.getFullYear(),
            today.getMonth() - i,
            1
        );

        const month = date.getMonth();
        const year = date.getFullYear();

        labels.push(
            date.toLocaleString("en-IN", {
                month: "short",
                year: "2-digit"
            })
        );

        let total = 0;

        expenses.forEach(expense => {
            const expenseDate = new Date(
                expense.spent_on + "T00:00:00"
            );

            if (
                !isNaN(expenseDate.getTime()) &&
                expenseDate.getMonth() === month &&
                expenseDate.getFullYear() === year
            ) {
                total += Number(expense.amount) || 0;
            }
        });

        values.push(total);
    }

    if (monthlyChart) {
        monthlyChart.destroy();
    }

    monthlyChart = new Chart(canvas, {
        type: "bar",

        data: {
            labels: labels,

            datasets: [{
                label: "Monthly Expenses (₹)",
                data: values,
                backgroundColor: "#f59e0b",
                borderRadius: 7,
                barThickness: 25
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: false
                }
            },

            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

// =====================================
// CATEGORY-WISE EXPENSE CHART
// =====================================

function updateCategoryChart(expenses) {
    const canvas = document.getElementById("categoryChart");

    if (!canvas || typeof Chart === "undefined") return;

    const categoryTotals = {};

    expenses.forEach(expense => {
        const categoryName =
            expense.category?.name || "Other";

        const amount = Number(expense.amount) || 0;

        categoryTotals[categoryName] =
            (categoryTotals[categoryName] || 0) + amount;
    });

    const labels = Object.keys(categoryTotals);
    const values = Object.values(categoryTotals);

    if (categoryChart) {
        categoryChart.destroy();
    }

    categoryChart = new Chart(canvas, {
        type: "doughnut",

        data: {
            labels: labels,

            datasets: [{
                data: values,

                backgroundColor: [
                    "#6366f1",
                    "#f59e0b",
                    "#10b981",
                    "#ec4899",
                    "#06b6d4",
                    "#8b5cf6",
                    "#f97316"
                ],

                borderWidth: 2,
                borderColor: "#ffffff"
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    position: "bottom"
                }
            }
        }
    });
}

// =====================================
// ADD NEW EXPENSE
// =====================================

expenseForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const expense = {
        description:
            document.getElementById("description").value,

        amount:
            document.getElementById("amount").value,

        spent_on:
            document.getElementById("spent_on").value ||
            getLocalDate(),

        category_id:
            Number(categorySelect.value)
    };

    try {
        const response = await fetch("/api/expenses", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(expense)
        });

        if (!await checkLogin(response)) return;

        const result = await response.json();

        if (!response.ok) {
            message.textContent =
                result.error || "Could not add expense.";

            return;
        }

        message.textContent =
            "Expense added successfully!";

        expenseForm.reset();

        await loadExpenses();
        await loadExpenseReport();

    } catch (error) {
        console.error(error);

        message.textContent =
            "Unable to connect to the backend.";
    }
});
// =====================================
// UPDATE EXPENSE USING CUSTOM MODAL
// =====================================

let currentEditingExpenseId = null;

const updateModal = document.getElementById("updateModal");
const updateForm = document.getElementById("updateExpenseForm");
const editCategory = document.getElementById("edit-category");

// Open update form
async function updateExpense(id) {

    try {
        const response = await fetch(`/api/expenses/${id}`);

        if (!await checkLogin(response)) return;

        if (!response.ok) {
            message.textContent = "Could not load expense.";
            return;
        }

        const expense = await response.json();

        currentEditingExpenseId = id;

        document.getElementById("edit-description").value =
            expense.description;

        document.getElementById("edit-amount").value =
            expense.amount;

        document.getElementById("edit-date").value =
            expense.spent_on;

        // Load existing categories
        editCategory.innerHTML = "";

        Array.from(categorySelect.options).forEach(option => {
            if (option.value) {
                const newOption = option.cloneNode(true);
                editCategory.appendChild(newOption);
            }
        });

        editCategory.value = expense.category.id;

        // Show modal
        updateModal.style.display = "flex";

    } catch (error) {
        console.error(error);
        message.textContent = "Unable to load expense.";
    }
}

// Save updated expense
updateForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const updatedExpense = {
        description:
            document.getElementById("edit-description").value,

        amount:
            document.getElementById("edit-amount").value,

        spent_on:
            document.getElementById("edit-date").value,

        category_id:
            Number(editCategory.value)
    };

    try {
        const response = await fetch(
            `/api/expenses/${currentEditingExpenseId}`,
            {
                method: "PATCH",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(updatedExpense)
            }
        );

        if (!await checkLogin(response)) return;

        const result = await response.json();

        if (!response.ok) {
            message.textContent =
                result.error || "Could not update expense.";
            return;
        }

        updateModal.style.display = "none";

        message.textContent =
            "Expense updated successfully!";

        await loadExpenses();
        await loadExpenseReport();

    } catch (error) {
        console.error(error);
        message.textContent = "Unable to update expense.";
    }
});

// Cancel button
document.getElementById("cancelUpdate").addEventListener("click", () => {
    updateModal.style.display = "none";
});

// Close when clicking outside the form
updateModal.addEventListener("click", (event) => {
    if (event.target === updateModal) {
        updateModal.style.display = "none";
    }
});

// =====================================
// DELETE EXPENSE
// =====================================

async function deleteExpense(id) {
    try {
        const response = await fetch(
            `/api/expenses/${id}`,
            {
                method: "DELETE"
            }
        );

        if (!await checkLogin(response)) return;

        if (response.ok) {
            message.textContent =
                "Expense deleted successfully!";

            await loadExpenses();

        } else {
            message.textContent =
                "Could not delete expense.";
        }

    } catch (error) {
        console.error(error);

        message.textContent =
            "Unable to connect to the backend.";
    }
}
async function loadExpenseReport() {
    const head = document.getElementById("report-head");
    const body = document.getElementById("report-body");
    const foot = document.getElementById("report-foot");

    try {
        const [categoryResponse, expenseResponse] = await Promise.all([
            fetch("/api/categories"),
            fetch("/api/expenses")
        ]);

        if (!await checkLogin(categoryResponse)) return;
        if (!await checkLogin(expenseResponse)) return;

        const categories = await categoryResponse.json();
        const expenses = await expenseResponse.json();

        const formatMoney = amount =>
            "₹" + Number(amount).toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });

        // Create table headings
        head.innerHTML = "";

        const headerRow = document.createElement("tr");

        ["Date", ...categories.map(category => category.name), "Total"]
            .forEach(name => {
                const th = document.createElement("th");
                th.textContent = name;
                headerRow.appendChild(th);
            });

        head.appendChild(headerRow);

        // Group expenses by date and category
        const grouped = {};

        expenses.forEach(expense => {
            const date = expense.spent_on;
            const category = expense.category.name;
            const amount = Number(expense.amount);

            if (!grouped[date]) {
                grouped[date] = {};
            }

            grouped[date][category] =
                (grouped[date][category] || 0) + amount;
        });

        const dates = Object.keys(grouped).sort().reverse();

        const categoryTotals = {};
        categories.forEach(category => {
            categoryTotals[category.name] = 0;
        });

        let grandTotal = 0;

        // Create date-wise rows
        body.innerHTML = "";

        if (dates.length === 0) {
            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = categories.length + 2;
            cell.textContent = "No expenses recorded yet.";

            row.appendChild(cell);
            body.appendChild(row);
        }

        dates.forEach(date => {
            const row = document.createElement("tr");

            const dateCell = document.createElement("td");
            dateCell.textContent = date.split("-").reverse().join("/");
            row.appendChild(dateCell);

            let dailyTotal = 0;

            categories.forEach(category => {
                const name = category.name;
                const amount = grouped[date][name] || 0;

                const cell = document.createElement("td");
                cell.textContent = amount > 0
                    ? formatMoney(amount)
                    : "—";

                row.appendChild(cell);

                categoryTotals[name] += amount;
                dailyTotal += amount;
            });

            const totalCell = document.createElement("td");
            totalCell.textContent = formatMoney(dailyTotal);
            totalCell.className = "report-total-cell";

            row.appendChild(totalCell);
            body.appendChild(row);

            grandTotal += dailyTotal;
        });

        // Create bottom totals row
        foot.innerHTML = "";

        const totalRow = document.createElement("tr");

        const labelCell = document.createElement("th");
        labelCell.textContent = "Total";
        totalRow.appendChild(labelCell);

        categories.forEach(category => {
            const cell = document.createElement("th");
            cell.textContent = formatMoney(
                categoryTotals[category.name]
            );
            totalRow.appendChild(cell);
        });

        const grandTotalCell = document.createElement("th");
        grandTotalCell.textContent = formatMoney(grandTotal);
        totalRow.appendChild(grandTotalCell);

        foot.appendChild(totalRow);

    } catch (error) {
        console.error("Report loading error:", error);
        body.innerHTML = "<tr><td>Unable to load report.</td></tr>";
    }
}

// =====================================
// START APPLICATION
// =====================================

async function startApp() {
    try {
        await loadCategories();
        await loadExpenses();
        await loadExpenseReport();

    } catch (error) {
        console.error(error);

        message.textContent =
            "Unable to connect to the backend.";
    }
}

startApp();