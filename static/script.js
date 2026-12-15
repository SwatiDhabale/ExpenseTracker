
// =====================================
// EXPENSEFLOW DASHBOARD
// =====================================

const expenseForm = document.getElementById("expense-form");
const categorySelect = document.getElementById("category");
const expenseList = document.getElementById("expense-list");
const totalExpenses = document.getElementById("total-expenses");
const message = document.getElementById("message");

let allExpenses = [];
let monthlyChart = null;
let categoryChart = null;


// =====================================
// CURRENCY FORMATTING
// =====================================

function formatCurrency(amount) {
    return "₹" + Number(amount || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}


// =====================================
// DATE FORMATTING
// =====================================

function formatDate(dateString) {
    if (!dateString) return "—";

    const parts = String(dateString).split("-");

    if (parts.length !== 3) return dateString;

    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}


function getLocalDate() {
    const date = new Date();

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// =====================================
// LOGIN CHECK
// =====================================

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
        throw new Error("Could not load categories.");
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
        throw new Error("Could not load expenses.");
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

    if (!expenses || expenses.length === 0) {

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 4;
        cell.className = "empty-transactions";
        cell.textContent = "No expenses added yet.";

        row.appendChild(cell);
        expenseList.appendChild(row);

        return;
    }

    // Sort by date, newest first.
    // If dates match, show the latest transaction ID first.

    const sortedExpenses = [...expenses].sort((a, b) => {

        const dateCompare = String(b.spent_on || "")
            .localeCompare(String(a.spent_on || ""));

        if (dateCompare !== 0) {
            return dateCompare;
        }

        return Number(b.id || 0) - Number(a.id || 0);
    });

    // Display only the latest seven transactions.

    const recentExpenses = sortedExpenses.slice(0, 7);

    recentExpenses.forEach(expense => {

        const row = document.createElement("tr");

        const dateCell = document.createElement("td");
        dateCell.textContent = formatDate(expense.spent_on);

        const descriptionCell = document.createElement("td");
        descriptionCell.textContent = expense.description || "—";

        const categoryCell = document.createElement("td");
        categoryCell.textContent =
            expense.category?.name || "Other";

        const amountCell = document.createElement("td");
        amountCell.textContent = formatCurrency(expense.amount);
        amountCell.className = "recent-amount";

        row.appendChild(dateCell);
        row.appendChild(descriptionCell);
        row.appendChild(categoryCell);
        row.appendChild(amountCell);

        expenseList.appendChild(row);
    });
}


// =====================================
// UPDATE DASHBOARD SUMMARY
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

        const expenseDate =
            new Date(expense.spent_on + "T00:00:00");

        if (
            !isNaN(expenseDate.getTime()) &&
            expenseDate.getMonth() === currentMonth &&
            expenseDate.getFullYear() === currentYear
        ) {
            monthlyTotal += amount;
        }
    });

    totalExpenses.textContent = formatCurrency(total);

    document.getElementById("monthly-expenses")
        .textContent = formatCurrency(monthlyTotal);

    document.getElementById("today-expenses")
        .textContent = formatCurrency(todayTotal);

    document.getElementById("total-transactions")
        .textContent = expenses.length;

    updateMonthlyChart(expenses);
    updateCategoryChart(expenses);
}


// =====================================
// MONTHLY EXPENSE BAR CHART
// =====================================

function updateMonthlyChart(expenses) {

    const canvas = document.getElementById("monthlyChart");

    if (!canvas || typeof Chart === "undefined") return;

    const labels = [];
    const values = [];

    const today = new Date();

    // Show the last six months.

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

            const expenseDate =
                new Date(expense.spent_on + "T00:00:00");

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
// CATEGORY-WISE DOUGHNUT CHART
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
            document.getElementById("description").value.trim(),

        amount:
            document.getElementById("amount").value,

        spent_on:
            document.getElementById("spent_on").value || getLocalDate(),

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

        message.textContent = "Expense added successfully!";

        expenseForm.reset();

        // Reload transactions, summary cards and charts.

        await loadExpenses();

    } catch (error) {

        console.error("Add expense error:", error);

        message.textContent =
            "Unable to connect to the backend.";
    }
});


// =====================================
// START DASHBOARD
// =====================================

async function startApp() {

    try {

        await loadCategories();
        await loadExpenses();

    } catch (error) {

        console.error("Dashboard loading error:", error);

        message.textContent =
            "Unable to load dashboard data.";
    }
}

startApp();