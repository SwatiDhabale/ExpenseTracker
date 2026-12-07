import os
from dotenv import load_dotenv
load_dotenv()
from datetime import date
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import sqlite3
from functools import wraps

from flask import(
     Flask, g, jsonify, request, render_template,redirect,url_for,session,flash)

from werkzeug.security import generate_password_hash,check_password_hash

app = Flask(__name__)
app.config["SECRET_KEY"]=os.getenv("SECRET_KEY")
if not app.config["SECRET_KEY"]:
    raise RuntimeError("SECRET_KEY is missing!")
app.config["DATABASE"]="expenses.db"
@app.route("/signup", methods=["GET", "POST"])
def signup():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        email = request.form.get("email", "").strip()
        password = request.form.get("password", "")

        if not username or not email or not password:
            flash("Please fill in all fields.")
            return render_template("signup.html")

        if len(password) < 8:
            flash("Password must be at least 8 characters.")
            return render_template("signup.html")

        db = get_db()

        try:
            db.execute(
                """INSERT INTO users (username, email, password_hash)
                   VALUES (?, ?, ?)""",
                (username, email, generate_password_hash(password))
            )
            db.commit()
        except sqlite3.IntegrityError:
            flash("This email is already registered.")
            return render_template("signup.html")

        flash("Account created! Please sign in.")
        return redirect(url_for("login"))

    return render_template("signup.html")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        email = request.form.get("email", "").strip()
        password = request.form.get("password", "")

        user = get_db().execute(
            "SELECT * FROM users WHERE email = ?",
            (email,)
        ).fetchone()

        if user and check_password_hash(user["password_hash"], password):
            session["user_id"] = user["id"]
            session["username"] = user["username"]
            return redirect(url_for("home"))

        flash("Invalid email or password.")

    return render_template("login.html")


@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return redirect(url_for("home"))

@app.route("/")
def home():
    if "user_id" in session:
            return render_template("index.html")
    else:
            return render_template("home.html")

@app.route("/transactions")
def transactions():
    if "user_id" not in session:
        return redirect(url_for("login"))

    return render_template(
        "transactions.html",
        username=session.get("username")
    )


@app.route("/reports")
def reports():
    if "user_id" not in session:
        return redirect(url_for("login"))

    return render_template(
        "reports.html",
        username=session.get("username")
    )

DEFAULT_CATEGORIES = ["Food", "Transport", "Housing", "Utilities", "Health", "Entertainment", "Other"]
def login_required(function):
    @wraps(function)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Please sign in first."}), 401

        return function(*args, **kwargs)

    return wrapper


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(app.config["DATABASE"])
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db


@app.teardown_appcontext
def close_db(_error=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()

def init_db():
    db = get_db()

    db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL COLLATE NOCASE UNIQUE
        );

        CREATE TABLE IF NOT EXISTS expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            description TEXT NOT NULL,
            amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
            spent_on TEXT NOT NULL,
            category_id INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (category_id) REFERENCES categories(id)
        );
    """)

    # Add user_id to an existing expenses table if it is missing.
    columns = db.execute("PRAGMA table_info(expenses)").fetchall()
    column_names = [column["name"] for column in columns]

    if "user_id" not in column_names:
        db.execute("""
            ALTER TABLE expenses
            ADD COLUMN user_id INTEGER REFERENCES users(id)
        """)

    db.executemany(
        "INSERT OR IGNORE INTO categories (name) VALUES (?)",
        [(name,) for name in DEFAULT_CATEGORIES],
    )

    db.commit()

def error(message, status=400):
    return jsonify({"error": message}), status


def read_json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None, error("Request body must be a JSON object.")
    return data, None


def amount_to_cents(value):
    try:
        amount = Decimal(str(value))
        if not amount.is_finite() or amount <= 0:
            raise ValueError
        return int((amount * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError("Amount must be a positive number.")


def expense_json(row):
    return {
        "id": row["id"],
        "description": row["description"],
        "amount": f"{row['amount_cents'] / 100:.2f}",
        "spent_on": row["spent_on"],
        "category": {"id": row["category_id"], "name": row["category_name"]},
    }


@app.get("/api/categories")
@login_required
def list_categories():
    rows = get_db().execute("SELECT id, name FROM categories ORDER BY name").fetchall()
    return jsonify([dict(row) for row in rows])


@app.post("/api/categories")
@login_required
def create_category():
    data, problem = read_json()
    if problem:
        return problem

    name = data.get("name")
    if not isinstance(name, str) or not name.strip():
        return error("'name' is required.")
    name = name.strip()

    try:
        db = get_db()
        cursor = db.execute("INSERT INTO categories (name) VALUES (?)", (name,))
        db.commit()
    except sqlite3.IntegrityError:
        return error("A category with that name already exists.", 409)

    return jsonify({"id": cursor.lastrowid, "name": name}), 201


@app.delete("/api/categories/<int:category_id>")
@login_required
def delete_category(category_id):
    db = get_db()
    category = db.execute("SELECT id FROM categories WHERE id = ?", (category_id,)).fetchone()
    if category is None:
        return error("Category not found.", 404)

    used = db.execute(
        "SELECT 1 FROM expenses WHERE category_id = ? LIMIT 1", (category_id,)
    ).fetchone()
    if used:
        return error("Cannot delete a category that has expenses.", 409)

    db.execute("DELETE FROM categories WHERE id = ?", (category_id,))
    db.commit()
    return "", 204


@app.get("/api/expenses")
@login_required
def list_expenses():
    db = get_db()
    sql = """
        SELECT e.id, e.description, e.amount_cents, e.spent_on,
               c.id AS category_id, c.name AS category_name
        FROM expenses e
        JOIN categories c ON c.id = e.category_id
        WHERE e.user_id=?
    """
    params = [session["user_id"]]

    for query_key, column in (
        ("category_id", "e.category_id"),
        ("from", "e.spent_on"),
        ("to", "e.spent_on"),
    ):
        value = request.args.get(query_key)
        if value:
            if query_key == "category_id":
                try:
                    value = int(value)
                except ValueError:
                    return error("'category_id' must be an integer.")
                sql += f" AND {column} = ?"
            elif query_key == "from":
                sql += f" AND {column} >= ?"
            else:
                sql += f" AND {column} <= ?"
            params.append(value)

    sql += " ORDER BY e.spent_on DESC, e.id DESC"
    rows = db.execute(sql, params).fetchall()
    return jsonify([expense_json(row) for row in rows])


@app.post("/api/expenses")
@login_required
def create_expense():
    data, problem = read_json()
    if problem:
        return problem

    description = data.get("description")
    if not isinstance(description, str) or not description.strip():
        return error("'description' is required.")
    description = description.strip()

    try:
        cents = amount_to_cents(data.get("amount"))
    except ValueError as exc:
        return error(str(exc))

    spent_on = data.get("spent_on", date.today().isoformat())
    if not isinstance(spent_on, str):
        return error("'spent_on' must be a date in YYYY-MM-DD format.")
    try:
        date.fromisoformat(spent_on)
    except ValueError:
        return error("'spent_on' must be a valid date in YYYY-MM-DD format.")

    try:
        category_id = int(data.get("category_id"))
    except (ValueError, TypeError):
        return error("'category_id' must be an integer.")

    db = get_db()
    category = db.execute(
        "SELECT id, name FROM categories WHERE id = ?", (category_id,)
    ).fetchone()
    if category is None:
        return error("Category not found.", 404)

    cursor = db.execute(
        """INSERT INTO expenses (description, amount_cents, spent_on, category_id,user_id)
           VALUES (?, ?, ?, ?,?)""",
        (description, cents, spent_on, category_id,session["user_id"]),
    )
    db.commit()

    row = db.execute(
        """SELECT e.id, e.description, e.amount_cents, e.spent_on,
                  c.id AS category_id, c.name AS category_name
           FROM expenses e JOIN categories c ON c.id = e.category_id
           WHERE e.id = ?""",
        (cursor.lastrowid,),
    ).fetchone()
    return jsonify(expense_json(row)), 201


@app.get("/api/expenses/<int:expense_id>")
@login_required
def get_expense(expense_id):
    row = get_db().execute(
        """SELECT e.id, e.description, e.amount_cents, e.spent_on,
                  c.id AS category_id, c.name AS category_name
           FROM expenses e JOIN categories c ON c.id = e.category_id
           WHERE e.id = ? AND e.user_id=?""",
        (expense_id,session["user_id"]),
    ).fetchone()
    if row is None:
        return error("Expense not found.", 404)
    return jsonify(expense_json(row))


@app.patch("/api/expenses/<int:expense_id>")
@login_required
def update_expense(expense_id):
    data, problem = read_json()
    if problem:
        return problem

    db = get_db()
    row = db.execute("SELECT * FROM expenses WHERE id = ? AND user_id=?", (expense_id,session["user_id"])).fetchone()
    if row is None:
        return error("Expense not found.", 404)

    description = row["description"]
    cents = row["amount_cents"]
    spent_on = row["spent_on"]
    category_id = row["category_id"]

    if "description" in data:
        if not isinstance(data["description"], str) or not data["description"].strip():
            return error("'description' cannot be empty.")
        description = data["description"].strip()

    if "amount" in data:
        try:
            cents = amount_to_cents(data["amount"])
        except ValueError as exc:
            return error(str(exc))

    if "spent_on" in data:
        try:
            date.fromisoformat(data["spent_on"])
            spent_on = data["spent_on"]
        except (ValueError, TypeError):
            return error("'spent_on' must be a valid date in YYYY-MM-DD format.")

    if "category_id" in data:
        try:
            category_id = int(data["category_id"])
        except (ValueError, TypeError):
            return error("'category_id' must be an integer.")
        if not db.execute("SELECT 1 FROM categories WHERE id = ?", (category_id,)).fetchone():
            return error("Category not found.", 404)

    db.execute(
        """UPDATE expenses
           SET description = ?, amount_cents = ?, spent_on = ?, category_id = ?
           WHERE id = ? AND user_id=?""",
        (description, cents, spent_on, category_id, expense_id ,session["user_id"]),
    )
    db.commit()
    return get_expense(expense_id)


@app.delete("/api/expenses/<int:expense_id>")
@login_required
def delete_expense(expense_id):
    db = get_db()
    cursor = db.execute("DELETE FROM expenses WHERE id = ? AND user_id=?", (expense_id,session["user_id"]))
    db.commit()
    if cursor.rowcount == 0:
        return error("Expense not found.", 404)
    return "", 204


@app.get("/api/summary")
@login_required
def expense_summary():
    db = get_db()
    total = db.execute(
       """SELECT COALESCE(SUM(amount_cents), 0) FROM expenses WHERE user_id=?""",(session["user_id"],)
    ).fetchone()[0]

    categories = db.execute("""
        SELECT c.id, c.name, COALESCE(SUM(e.amount_cents), 0) AS total_cents,
               COUNT(e.id) AS expense_count
        FROM categories c
        LEFT JOIN expenses e ON e.category_id = c.id AND e.user_id=?
        GROUP BY c.id, c.name
        ORDER BY total_cents DESC, c.name
    """,(session["user_id"],)).fetchall()

    return jsonify({
        "total": f"{total / 100:.2f}",
        "by_category": [
            {
                "category_id": row["id"],
                "category": row["name"],
                "total": f"{row['total_cents'] / 100:.2f}",
                "expense_count": row["expense_count"],
            }
            for row in categories
        ],
    })


with app.app_context():
    init_db()


if __name__ == "__main__":
    app.run()