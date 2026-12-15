
// ========================================
// EXPENSEFLOW - TRANSACTION HISTORY
// ========================================

// DOM ELEMENTS
const transactionCount = document.getElementById("transaction-count");
const transactionTotal = document.getElementById("transaction-total");

const searchInput = document.getElementById("search-transaction");
const categoryFilter = document.getElementById("filter-category");
const dateFilter = document.getElementById("filter-date");
const clearFiltersButton = document.getElementById("clear-filters");

const transactionTableBody = document.getElementById("transaction-table-body");
const transactionMessage = document.getElementById("transaction-message");

// UPDATE MODAL ELEMENTS
const updateModal = document.getElementById("updateModal");
const updateForm = document.getElementById("updateExpenseForm");

const editDescription = document.getElementById("edit-description");
const editAmount = document.getElementById("edit-amount");
const editDate = document.getElementById("edit-date");
const editCategory = document.getElementById("edit-category");
const cancelUpdateButton = document.getElementById("cancelUpdate");

// DATA
let allExpenses = [];
let allCategories = [];
let editingExpenseId = null;


// ========================================
// CHECK LOGIN
// ========================================

function checkLogin(response) {
    if (response.status === 401) {
        window.location.href = "/login";
        return false;
    }

    return response.ok;
}


// ========================================
// LOAD CATEGORIES
// ========================================

async function loadCategories() {
    try {
        const response = await fetch("/api/categories");

        if (!checkLogin(response)) {
            throw new Error("Unable to load categories.");
        }

        allCategories = await response.json();

        // Populate category filter
        categoryFilter.innerHTML = '<option value="">All Categories</option>';

        // Populate edit category dropdown
        editCategory.innerHTML = "";

        allCategories.forEach(category => {
            const filterOption = document.createElement("option");
            filterOption.value = category.id;
            filterOption.textContent = category.name;
            categoryFilter.appendChild(filterOption);

            const editOption = document.createElement("option");
            editOption.value = category.id;
            editOption.textContent = category.name;
            editCategory.appendChild(editOption);
        });

    } catch (error) {
        console.error("Category loading error:", error);
        showMessage("Unable to load categories.");
    }
}


// ========================================
// LOAD EXPENSES
// ========================================

async function loadExpenses() {
    try {
        const response = await fetch("/api/expenses");

        if (!checkLogin(response)) {
            throw new Error("Unable to load expenses.");
        }

        allExpenses = await response.json();

        // Sort expenses by date, newest first
        allExpenses.sort((a, b) => {
            return new Date(b.spent_on) - new Date(a.spent_on);
        });

        displayExpenses(allExpenses);

    } catch (error) {
        console.error("Expense loading error:", error);
        showMessage("Unable to load transactions.");
    }
}


// ========================================
// DISPLAY EXPENSES
// ========================================

function displayExpenses(expenses) {
    transactionTableBody.innerHTML = "";

    updateSummary(expenses);

    if (expenses.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 6;
        cell.textContent = "No transactions found.";

        row.appendChild(cell);
        transactionTableBody.appendChild(row);

        return;
    }

    expenses.forEach((expense, index) => {
        const row = document.createElement("tr");

        const serialCell = document.createElement("td");
        serialCell.textContent = index + 1;

        const descriptionCell = document.createElement("td");
        descriptionCell.textContent = expense.description;

        const categoryCell = document.createElement("td");
        categoryCell.textContent = expense.category?.name || "Other";

        const dateCell = document.createElement("td");
        dateCell.textContent = formatDate(expense.spent_on);

        const amountCell = document.createElement("td");
        amountCell.textContent = formatMoney(expense.amount);

        const actionCell = document.createElement("td");
        const actionButtons = document.createElement("div");

        actionButtons.className = "action-buttons";

        // EDIT BUTTON
        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "update-btn";

        editButton.addEventListener("click", () => {
            openUpdateModal(expense);
        });

        // DELETE BUTTON
        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-btn";

        deleteButton.addEventListener("click", () => { 
           deleteExpense(expense.id);
});
        

        actionButtons.appendChild(editButton);
        actionButtons.appendChild(deleteButton);

        actionCell.appendChild(actionButtons);

        row.appendChild(serialCell);
        row.appendChild(descriptionCell);
        row.appendChild(categoryCell);
        row.appendChild(dateCell);
        row.appendChild(amountCell);
        row.appendChild(actionCell);

        transactionTableBody.appendChild(row);
    });
}


// ========================================
// UPDATE SUMMARY CARDS
// ========================================

function updateSummary(expenses) {
    const total = expenses.reduce((sum, expense) => {
        return sum + Number(expense.amount);
    }, 0);

    transactionCount.textContent = expenses.length;

    transactionTotal.textContent = formatMoney(total);
}


// ========================================
// FORMAT CURRENCY
// ========================================

function formatMoney(amount) {
    return Number(amount).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2
    });
}


// ========================================
// FORMAT DATE
// ========================================

function formatDate(date) {
    if (!date) return "-";

    const parts = date.split("-");

    if (parts.length !== 3) return date;

    return `${parts[2]}-${parts[1]}-${parts[0]}`;
}


// ========================================
// SEARCH AND FILTER
// ========================================

function filterExpenses() {
    const searchText = searchInput.value.toLowerCase().trim();
    const selectedCategory = categoryFilter.value;
    const selectedDate = dateFilter.value;

    const filteredExpenses = allExpenses.filter(expense => {

        // Search by description or category
        const description = (expense.description || "").toLowerCase();
        const category = (expense.category?.name || "").toLowerCase();

        const matchesSearch =
            description.includes(searchText) ||
            category.includes(searchText);

        // Filter by category
        const matchesCategory =
            selectedCategory === "" ||
            String(expense.category?.id) === selectedCategory;

        // Filter by date
        const matchesDate =
            selectedDate === "" ||
            expense.spent_on === selectedDate;

        return matchesSearch && matchesCategory && matchesDate;
    });

    displayExpenses(filteredExpenses);
}


// ========================================
// CLEAR FILTERS
// ========================================

function clearFilters() {
    searchInput.value = "";
    categoryFilter.value = "";
    dateFilter.value = "";

    displayExpenses(allExpenses);
}


// ========================================
// SHOW MESSAGE
// ========================================

function showMessage(message) {
    transactionMessage.textContent = message;
}


// ========================================
// OPEN UPDATE MODAL
// ========================================

function openUpdateModal(expense) {
    editingExpenseId = expense.id;

    editDescription.value = expense.description;
    editAmount.value = expense.amount;
    editDate.value = expense.spent_on;
    editCategory.value = expense.category?.id || "";

    updateModal.style.display = "flex";
}


// ========================================
// CLOSE UPDATE MODAL
// ========================================

function closeUpdateModal() {
    updateModal.style.display = "none";
    updateForm.reset();
    editingExpenseId = null;
}


// ========================================
// UPDATE EXPENSE
// ========================================

updateForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!editingExpenseId) return;

    const updatedExpense = {
        description: editDescription.value.trim(),
        amount: editAmount.value,
        spent_on: editDate.value,
        category_id: Number(editCategory.value)
    };

    if (!updatedExpense.description ||
        !updatedExpense.amount ||
        !updatedExpense.spent_on ||
        !updatedExpense.category_id) {

        showMessage("Please fill in all fields.");
        return;
    }

    try {
        const response = await fetch(`/api/expenses/${editingExpenseId}`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(updatedExpense)
        });

        if (!checkLogin(response)) {
            showMessage("Unable to update transaction.");
            return;
        }

        showMessage("Transaction updated successfully!");

        closeUpdateModal();

        await loadExpenses();

    } catch (error) {
        console.error("Update error:", error);
        showMessage("Something went wrong while updating.");
    }
});

// ========================================
// DELETE EXPENSE
// ========================================
const deleteModal = document.getElementById("deleteModal");
const cancelDeleteButton = document.getElementById("cancelDelete");
const confirmDeleteButton = document.getElementById("confirmDelete");

let expenseToDelete = null;


// OPEN DELETE POPUP
function deleteExpense(expenseId) {
    expenseToDelete = expenseId;
    deleteModal.style.display = "flex";
}


// CLOSE DELETE POPUP
function closeDeleteModal() {
    deleteModal.style.display = "none";
    expenseToDelete = null;
}


// CONFIRM AND DELETE EXPENSE
async function confirmDeleteExpense() {

    if (expenseToDelete === null) return;

    const expenseId = expenseToDelete;
    confirmDeleteButton.disabled = true;

    try {
        const response = await fetch(`/api/expenses/${expenseId}`, {
            method: "DELETE"
        });

        if (!checkLogin(response)) {
            showMessage("Unable to delete transaction.");
            closeDeleteModal();
            return;
        }

        closeDeleteModal();

        showMessage("Transaction deleted successfully!");

        await loadExpenses();

    } catch (error) {
        console.error("Delete error:", error);
        showMessage("Something went wrong while deleting.");

    } finally {
        confirmDeleteButton.disabled = false;
    }
}


// POPUP BUTTON EVENTS
cancelDeleteButton.addEventListener("click", closeDeleteModal);

confirmDeleteButton.addEventListener("click", confirmDeleteExpense);

// ========================================
// EVENT LISTENERS
// ========================================

searchInput.addEventListener("input", filterExpenses);
categoryFilter.addEventListener("change", filterExpenses);
dateFilter.addEventListener("change", filterExpenses);

clearFiltersButton.addEventListener("click", clearFilters);

cancelUpdateButton.addEventListener("click", closeUpdateModal);


// ========================================
// START TRANSACTION PAGE
// ========================================

async function startTransactionsPage() {
    await loadCategories();
    await loadExpenses();
}

startTransactionsPage();