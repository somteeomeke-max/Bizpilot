require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const JWT_SECRET = process.env.JWT_SECRET || process.env.NEW_SECRET;
if (!JWT_SECRET) {
  console.error("JWT_SECRET (or NEW_SECRET) is not set. Add it in Render > Environment.");
  process.exit(1);
}

async function setup() {
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    business_name TEXT NOT NULL
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    "customerName" TEXT NOT NULL,
    service TEXT NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed'
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    "customerName" TEXT NOT NULL,
    description TEXT NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    status TEXT NOT NULL DEFAULT 'unpaid'
  )`);
  await pool.query("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_id INTEGER");
  await pool.query("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS user_id INTEGER");
}

function makeToken(userId) {
  return jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: "30d" });
}

function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Please log in" });
  try {
    req.userId = jwt.verify(token, JWT_SECRET).id;
    next();
  } catch (e) {
    res.status(401).json({ error: "Session expired, please log in again" });
  }
}

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/signup", async (req, res) => {
  const { businessName, email, password } = req.body || {};
  if (!businessName || !email || !password) {
    return res
      .status(400)
      .json({ error: "Business name, email and password are required" });
  }
  if (String(password).length < 6) {
    return res
      .status(400)
      .json({ error: "Password must be at least 6 characters" });
  }
  try {
    const hash = await bcrypt.hash(String(password), 10);
    const r = await pool.query(
      "INSERT INTO users (email, password_hash, business_name) VALUES ($1, $2, $3) RETURNING id, business_name",
      [String(email).trim().toLowerCase(), hash, String(businessName).trim()]
    );
    const u = r.rows[0];
    res.status(201).json({
      token: makeToken(u.id),
      businessName: u.business_name,
    });
  } catch (e) {
    if (e.code === "23505") {
      return res.status(409).json({ error: "This email is already registered" });
    }
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }
  try {
    const r = await pool.query(
      "SELECT id, password_hash, business_name FROM users WHERE email = $1",
      [String(email).trim().toLowerCase()]
    );
    const u = r.rows[0];
    const ok = u && (await bcrypt.compare(String(password), u.password_hash));
    if (!ok) {
      return res.status(401).json({ error: "Wrong email or password" });
    }
    res.json({ token: makeToken(u.id), businessName: u.business_name });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/bookings", auth, async (req, res) => {
  try {
    const r = await pool.query(
      "SELECT * FROM bookings WHERE user_id = $1 ORDER BY date, time",
      [req.userId]
    );
    res.json(r.rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/bookings", auth, async (req, res) => {
  const { customerName, service, date, time } = req.body || {};
  if (!customerName || !service || !date || !time) {
    return res
      .status(400)
      .json({ error: "customerName, service, date and time are required" });
  }
  try {
    const r = await pool.query(
      'INSERT INTO bookings ("customerName", service, date, time, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [customerName, service, date, time, req.userId]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/invoices", auth, async (req, res) => {
  try {
    const r = await pool.query(
      "SELECT * FROM invoices WHERE user_id = $1 ORDER BY id DESC",
      [req.userId]
    );
    res.json(r.rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/invoices", auth, async (req, res) => {
  const { customerName, description, amount } = req.body || {};
  const amt = Number(amount);
  if (!customerName || !description || !Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({
      error: "customerName, description and a valid amount are required",
    });
  }
  try {
    const r = await pool.query(
      'INSERT INTO invoices ("customerName", description, amount, user_id) VALUES ($1, $2, $3, $4) RETURNING *',
      [customerName, description, amt, req.userId]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.patch("/invoices/:id/paid", auth, async (req, res) => {
  try {
    const r = await pool.query(
      "UPDATE invoices SET status = 'paid' WHERE id = $1 AND user_id = $2 RETURNING *",
      [Number(req.params.id), req.userId]
    );
    if (r.rows.length === 0) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    res.json(r.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});app.delete("/bookings/:id", auth, async (req, res) => {
  try {
    const r = await pool.query(
      "DELETE FROM bookings WHERE id = $1 AND user_id = $2",
      [Number(req.params.id), req.userId]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ error: "Booking not found" });
    }
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.delete("/invoices/:id", auth, async (req, res) => {
  try {
    const r = await pool.query(
      "DELETE FROM invoices WHERE id = $1 AND user_id = $2",
      [Number(req.params.id), req.userId]
    );
    if (r.rowCount === 0) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.put("/bookings/:id", auth, async (req, res) => {
  const { customerName, service, date, time } = req.body || {};
  if (!customerName || !service || !date || !time) {
    return res
      .status(400)
      .json({ error: "customerName, service, date and time are required" });
  }
  try {
    const r = await pool.query(
      'UPDATE bookings SET "customerName" = $1, service = $2, date = $3, time = $4 WHERE id = $5 AND user_id = $6 RETURNING *',
      [customerName, service, date, time, Number(req.params.id), req.userId]
    );
    if (r.rows.length === 0) {
      return res.status(404).json({ error: "Booking not found" });
    }
    res.json(r.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.put("/invoices/:id", auth, async (req, res) => {
  const { customerName, description, amount } = req.body || {};
  const amt = Number(amount);
  if (!customerName || !description || !Number.isFinite(amt) || amt <= 0) {
    return res.status(400).json({
      error: "customerName, description and a valid amount are required",
    });
  }
  try {
    const r = await pool.query(
      'UPDATE invoices SET "customerName" = $1, description = $2, amount = $3 WHERE id = $4 AND user_id = $5 RETURNING *',
      [customerName, description, amt, Number(req.params.id), req.userId]
    );
    if (r.rows.length === 0) {
      return res.status(404).json({ error: "Invoice not found" });
    }
    res.json(r.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

const PORT = process.env.PORT || 3000;
setup()
  .then(() => {
    app.listen(PORT, () => {
      console.log("Bizpilot running on port " + PORT);
    });
  })
  .catch((e) => {
    console.error("Database setup failed", e);
    process.exit(1);
  });
