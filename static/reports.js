
// ========================================
// EXPENSEFLOW - REPORTS JAVASCRIPT
// ========================================

// HTML elements
const reportType = document.getElementById("report-type");
const reportPeriod = document.getElementById("report-period");

const reportTotal = document.getElementById("report-total");
const reportCount = document.getElementById("report-count");

const reportHead = document.getElementById("report-head");
const reportBody = document.getElementById("report-body");
const reportFoot = document.getElementById("report-foot");

const reportMessage = document.getElementById("report-message");
const downloadPdfButton = document.getElementById("download-pdf");

// Store API data
let allCategories = [];
let allExpenses = [];

let categoryChart = null;
let trendChart = null;

// Currency formatting
function formatMoney(amount) {
    return "₹" + Number(amount).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Date formatting
function formatDate(date) {
    return date.split("-").reverse().join("/");
}

// ========================================
// LOAD DATA FROM FLASK API
// ========================================

async function loadReportData() {
    try {
        reportMessage.textContent = "Loading report...";

        const [categoryResponse, expenseResponse] =
            await Promise.all([
                fetch("/api/categories"),
                fetch("/api/expenses")
            ]);

        if (
            categoryResponse.status === 401 ||
            expenseResponse.status === 401
        ) {
            window.location.href = "/login";
            return;
        }

        if (!categoryResponse.ok || !expenseResponse.ok) {
            throw new Error("Unable to fetch report data.");
        }

        allCategories = await categoryResponse.json();
        allExpenses = await expenseResponse.json();

        populatePeriodOptions();

        reportMessage.textContent = "";

        updateReport();

    } catch (error) {
        console.error("Report loading error:", error);

        reportMessage.textContent =
            "Unable to load report. Please refresh the page.";
    }
}

// ========================================
// MONTHLY AND YEARLY PERIOD OPTIONS
// ========================================

function populatePeriodOptions() {
    const dates = allExpenses
        .map(expense => expense.spent_on)
        .filter(Boolean)
        .sort();

    const currentDate = new Date();

    const currentYear = currentDate.getFullYear();

    const earliestYear = dates.length > 0
        ? Number(dates[0].substring(0, 4))
        : currentYear;

    const earliestMonth = dates.length > 0
        ? dates[0].substring(0, 7)
        : `${currentYear}-${String(
            currentDate.getMonth() + 1
        ).padStart(2, "0")}`;

    updatePeriodOptions();

    reportPeriod.value = reportType.value === "monthly"
        ? `${currentYear}-${String(
            currentDate.getMonth() + 1
        ).padStart(2, "0")}`
        : String(currentYear);

    function updatePeriodOptions() {
        reportPeriod.innerHTML = "";

        if (reportType.value === "monthly") {

            const monthNames = [
                "January", "February", "March",
                "April", "May", "June",
                "July", "August", "September",
                "October", "November", "December"
            ];

            const start = new Date(
                Number(earliestMonth.substring(0, 4)),
                Number(earliestMonth.substring(5, 7)) - 1,
                1
            );

            const end = new Date(currentYear, currentDate.getMonth(), 1);

            for (
                let date = new Date(end);
                date >= start;
                date.setMonth(date.getMonth() - 1)
            ) {
                const year = date.getFullYear();
                const month = date.getMonth() + 1;

                const value =
                    `${year}-${String(month).padStart(2, "0")}`;

                const option = document.createElement("option");
                option.value = value;
                option.textContent =
                    `${monthNames[month - 1]} ${year}`;

                reportPeriod.appendChild(option);
            }

        } else {

            for (
                let year = currentYear;
                year >= earliestYear;
                year--
            ) {
                const option = document.createElement("option");

                option.value = String(year);
                option.textContent = String(year);

                reportPeriod.appendChild(option);
            }
        }
    }

    reportType.addEventListener("change", () => {
        updatePeriodOptions();

        reportPeriod.value = reportType.value === "monthly"
            ? `${currentYear}-${String(
                currentDate.getMonth() + 1
            ).padStart(2, "0")}`
            : String(currentYear);

        updateReport();
    });
}

// ========================================
// FILTER EXPENSES
// ========================================

function getFilteredExpenses() {
    const selectedPeriod = reportPeriod.value;

    if (!selectedPeriod) {
        return [];
    }

    if (reportType.value === "monthly") {
        return allExpenses.filter(expense =>
            expense.spent_on &&
            expense.spent_on.startsWith(selectedPeriod)
        );
    }

    return allExpenses.filter(expense =>
        expense.spent_on &&
        expense.spent_on.startsWith(selectedPeriod)
    );
}

// ========================================
// UPDATE COMPLETE REPORT
// ========================================

function updateReport() {
    const expenses = getFilteredExpenses();

    const total = expenses.reduce(
        (sum, expense) => sum + Number(expense.amount),
        0
    );

    reportTotal.textContent = formatMoney(total);
    reportCount.textContent = expenses.length;

    updateReportTable(expenses);
    updateCategoryChart(expenses);
    updateTrendChart(expenses);
}

// ========================================
// DATE-WISE AND CATEGORY-WISE TABLE
// ========================================

function updateReportTable(expenses) {

    reportHead.innerHTML = "";
    reportBody.innerHTML = "";
    reportFoot.innerHTML = "";

    const categories = allCategories;

    // Table headings
    const headerRow = document.createElement("tr");

    const headers = [
        "Date",
        ...categories.map(category => category.name),
        "Total"
    ];

    headers.forEach(name => {
        const th = document.createElement("th");
        th.textContent = name;
        headerRow.appendChild(th);
    });

    reportHead.appendChild(headerRow);

    // Group expenses by date and category
    const grouped = {};

    expenses.forEach(expense => {
        const date = expense.spent_on;
        const category = expense.category?.name || "Other";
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

    if (dates.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = categories.length + 2;
        cell.textContent = "No expenses recorded for this period.";

        row.appendChild(cell);
        reportBody.appendChild(row);
    }

    // Create date-wise rows
    dates.forEach(date => {

        const row = document.createElement("tr");

        const dateCell = document.createElement("td");
        dateCell.textContent = formatDate(date);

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

            categoryTotals[name] =
                (categoryTotals[name] || 0) + amount;

            dailyTotal += amount;
        });

        const totalCell = document.createElement("td");

        totalCell.textContent = formatMoney(dailyTotal);
        totalCell.className = "report-total-cell";

        row.appendChild(totalCell);

        reportBody.appendChild(row);

        grandTotal += dailyTotal;
    });

    // Bottom totals row
    const totalRow = document.createElement("tr");

    const labelCell = document.createElement("th");
    labelCell.textContent = "Total";

    totalRow.appendChild(labelCell);

    categories.forEach(category => {

        const cell = document.createElement("th");

        cell.textContent = formatMoney(
            categoryTotals[category.name] || 0
        );

        totalRow.appendChild(cell);
    });

    const grandTotalCell = document.createElement("th");

    grandTotalCell.textContent = formatMoney(grandTotal);

    totalRow.appendChild(grandTotalCell);

    reportFoot.appendChild(totalRow);
}

// ========================================
// CATEGORY-WISE DOUGHNUT CHART
// ========================================

function updateCategoryChart(expenses) {

    const categoryTotals = {};

    expenses.forEach(expense => {

        const category = expense.category?.name || "Other";

        categoryTotals[category] =
            (categoryTotals[category] || 0) +
            Number(expense.amount);
    });

    const labels = Object.keys(categoryTotals);
    const values = Object.values(categoryTotals);

    const chartLabels = labels.length > 0
        ? labels
        : ["No expenses"];

    const chartValues = values.length > 0
        ? values
        : [1];

    const chartColors = [
        "#6366f1",
        "#f59e0b",
        "#10b981",
        "#ec4899",
        "#06b6d4",
        "#8b5cf6",
        "#f97316"
    ];

    const ctx = document
        .getElementById("categoryChart")
        .getContext("2d");

    if (categoryChart) {
        categoryChart.destroy();
    }

    categoryChart = new Chart(ctx, {
        type: "doughnut",

        data: {
            labels: chartLabels,

            datasets: [{
                data: chartValues,
                backgroundColor: chartColors,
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
                },

                tooltip: {
                    callbacks: {
                        label: function(context) {
                            if (labels.length === 0) {
                                return "No expenses";
                            }

                            return context.label + ": " +
                                formatMoney(context.raw);
                        }
                    }
                }
            }
        }
    });
}

// ========================================
// EXPENSE TREND LINE CHART
// ========================================

function updateTrendChart(expenses) {

    const totals = {};

    expenses.forEach(expense => {

        const date = expense.spent_on;

        const key = reportType.value === "monthly"
            ? date
            : date.substring(0, 7);

        totals[key] = (totals[key] || 0) +
            Number(expense.amount);
    });

    const sortedKeys = Object.keys(totals).sort();

    const labels = sortedKeys.map(key => {

        if (reportType.value === "monthly") {
            return key.substring(8, 10) +
                "/" + key.substring(5, 7);
        }

        const [year, month] = key.split("-");

        const monthNames = [
            "Jan", "Feb", "Mar", "Apr",
            "May", "Jun", "Jul", "Aug",
            "Sep", "Oct", "Nov", "Dec"
        ];

        return monthNames[Number(month) - 1] +
            " " + year;
    });

    const values = sortedKeys.map(key => totals[key]);

    const ctx = document
        .getElementById("trendChart")
        .getContext("2d");

    if (trendChart) {
        trendChart.destroy();
    }

    trendChart = new Chart(ctx, {

        type: "line",

        data: {
            labels: labels,

            datasets: [{
                label: reportType.value === "monthly"
                    ? "Daily Expenses"
                    : "Monthly Expenses",

                data: values,

                borderColor: "#6254d9",
                backgroundColor: "rgba(98, 84, 217, 0.12)",

                borderWidth: 3,
                fill: true,
                tension: 0.35,

                pointRadius: 4,
                pointBackgroundColor: "#6254d9"
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: true
                },

                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return formatMoney(context.raw);
                        }
                    }
                }
            },

            scales: {
                y: {
                    beginAtZero: true,

                    ticks: {
                        callback: function(value) {
                            return "₹" +
                                Number(value).toLocaleString("en-IN");
                        }
                    }
                }
            }
        }
    });
}

// ========================================
// PDF DOWNLOAD
// ========================================


function downloadReportPDF() {

    try {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            throw new Error("PDF library is not loaded.");
        }

        const { jsPDF } = window.jspdf;

        const doc = new jsPDF({
            orientation: "landscape",
            unit: "mm",
            format: "a4"
        });

        if (typeof doc.autoTable !== "function") {
            throw new Error("PDF table library is not loaded.");
        }

        const expenses = getFilteredExpenses();

        const total = expenses.reduce(
            (sum, expense) => sum + Number(expense.amount),
            0
        );

        const selectedPeriod =
            reportPeriod.options[reportPeriod.selectedIndex]?.textContent || "";

        const reportTitle = reportType.value === "monthly"
            ? "Monthly Expense Report"
            : "Yearly Expense Report";

        const pageWidth = doc.internal.pageSize.getWidth();

        // =================================
        // HEADER
        // =================================

        doc.setFillColor(81, 69, 205);
        doc.rect(0, 0, pageWidth, 35, "F");

        doc.setTextColor(255, 255, 255);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(23);
        doc.text("ExpenseFlow", 14, 15);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(11);
        doc.text(reportTitle, 14, 23);

        doc.setFontSize(9);
        doc.text("Period: " + selectedPeriod, 14, 30);

        // Generated date
        doc.setFontSize(9);
        doc.text(
            "Generated: " + new Date().toLocaleDateString("en-IN"),
            pageWidth - 14,
            23,
            { align: "right" }
        );

        // =================================
        // SUMMARY CARDS
        // =================================

        const cardY = 42;
        const cardWidth = 125;
        const cardHeight = 21;

        // Total expenses card
        doc.setFillColor(245, 243, 255);
        doc.roundedRect(
            14, cardY, cardWidth, cardHeight, 3, 3, "F"
        );

        doc.setTextColor(90, 85, 115);
        doc.setFontSize(9);
        doc.text("TOTAL EXPENSES", 20, cardY + 8);

        doc.setTextColor(81, 69, 205);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(15);

        doc.text(
            "INR " + total.toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }),
            20,
            cardY + 16
        );

        // Transaction count card
        doc.setFillColor(245, 243, 255);
        doc.roundedRect(
            148, cardY, cardWidth, cardHeight, 3, 3, "F"
        );

        doc.setTextColor(90, 85, 115);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text("TOTAL TRANSACTIONS", 154, cardY + 8);

        doc.setTextColor(81, 69, 205);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(15);
        doc.text(String(expenses.length), 154, cardY + 16);

        // =================================
        // CHART SECTION
        // =================================

        doc.setTextColor(45, 40, 75);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);

        doc.text("Expense Analysis", 14, 73);

        if (expenses.length > 0) {

            const categoryCanvas =
                document.getElementById("categoryChart");

            const trendCanvas =
                document.getElementById("trendChart");

            // Chart panels
            doc.setDrawColor(225, 221, 240);

            doc.roundedRect(
                14, 77, 125, 42, 2, 2, "S"
            );

            doc.roundedRect(
                145, 77, 138, 42, 2, 2, "S"
            );

            // Category chart
            doc.addImage(
                categoryCanvas.toDataURL("image/png"),
                "PNG",
                17,
                79,
                119,
                38
            );

            // Trend chart
            doc.addImage(
                trendCanvas.toDataURL("image/png"),
                "PNG",
                148,
                79,
                132,
                38
            );

        } else {

            doc.setFont("helvetica", "normal");
            doc.setFontSize(10);
            doc.setTextColor(120, 120, 120);

            doc.text(
                "No expense data available for this period.",
                14,
                91
            );
        }

        // =================================
        // EXPENSE TABLE
        // =================================

        doc.setTextColor(45, 40, 75);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);

        doc.text("Detailed Expense Breakdown", 14, 127);

        // Group expenses by date and category
        const grouped = {};

        expenses.forEach(expense => {

            const date = expense.spent_on;
            const category = expense.category?.name || "Other";
            const amount = Number(expense.amount);

            if (!grouped[date]) {
                grouped[date] = {};
            }

            grouped[date][category] =
                (grouped[date][category] || 0) + amount;
        });

        const dates = Object.keys(grouped).sort().reverse();

        const categoryTotals = {};

        allCategories.forEach(category => {
            categoryTotals[category.name] = 0;
        });

        let grandTotal = 0;

        const headers = [
            "Date",
            ...allCategories.map(category => category.name),
            "Total"
        ];

        const rows = dates.map(date => {

            let dailyTotal = 0;

            const row = [formatDate(date)];

            allCategories.forEach(category => {

                const amount =
                    grouped[date][category.name] || 0;

                row.push(
                    amount > 0
                        ? "INR " + amount.toFixed(2)
                        : "-"
                );

                categoryTotals[category.name] += amount;
                dailyTotal += amount;
            });

            grandTotal += dailyTotal;

            row.push("INR " + dailyTotal.toFixed(2));

            return row;
        });

        if (rows.length === 0) {
            rows.push([
                "No expenses",
                ...allCategories.map(() => "-"),
                "-"
            ]);
        }

        const footer = [
            "TOTAL",

            ...allCategories.map(category =>
                "INR " +
                (categoryTotals[category.name] || 0).toFixed(2)
            ),

            "INR " + grandTotal.toFixed(2)
        ];

        // Compact table designed to fit on the first page
        doc.autoTable({

            head: [headers],
            body: rows,
            foot: [footer],

            startY: 131,

            theme: "grid",

            pageBreak: "avoid",
            rowPageBreak: "avoid",

            margin: {
                top: 8,
                left: 14,
                right: 14,
                bottom: 10
            },

            styles: {
                font: "helvetica",
                fontSize: 6.5,
                cellPadding: 1.8,
                overflow: "linebreak",
                textColor: [55, 55, 75],
                lineColor: [225, 221, 240],
                lineWidth: 0.15,
                valign: "middle"
            },

            headStyles: {
                fillColor: [81, 69, 205],
                textColor: [255, 255, 255],
                fontStyle: "bold",
                fontSize: 7
            },

            bodyStyles: {
                minCellHeight: 5
            },

            alternateRowStyles: {
                fillColor: [249, 248, 255]
            },

            footStyles: {
                fillColor: [235, 231, 250],
                textColor: [73, 59, 189],
                fontStyle: "bold",
                fontSize: 6.5
            },

            columnStyles: {
                0: {
                    cellWidth: 25
                }
            },

            didDrawPage: function() {

                const pageHeight =
                    doc.internal.pageSize.getHeight();

                doc.setDrawColor(225, 221, 240);

                doc.line(
                    14,
                    pageHeight - 8,
                    pageWidth - 14,
                    pageHeight - 8
                );

                doc.setFont("helvetica", "normal");
                doc.setFontSize(7);
                doc.setTextColor(120, 120, 130);

                doc.text(
                    "ExpenseFlow | Personal Expense Tracker",
                    14,
                    pageHeight - 4
                );

                doc.text(
                    "Page " + doc.internal.getNumberOfPages(),
                    pageWidth - 14,
                    pageHeight - 4,
                    { align: "right" }
                );
            }
        });

        doc.save("ExpenseFlow_" +
            reportType.value + "_Report.pdf");

    } catch (error) {

        console.error("PDF download error:", error);

        reportMessage.textContent =
            "Unable to generate PDF. Please try again.";
    }
}

// ========================================
// EVENT LISTENERS
// ========================================

reportPeriod.addEventListener("change", updateReport);

downloadPdfButton.addEventListener(
    "click",
    downloadReportPDF
);

// ========================================
// START REPORT PAGE
// ========================================

loadReportData();
