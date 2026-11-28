require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function setup() {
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
}

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/bookings", async (req, res) => {
  try {
    const r = await pool.query("SELECT * FROM bookings ORDER BY id");
    res.json(r.rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/bookings", async (req, res) => {
  const { customerName, service, date, time } = req.body;
  if (!customerName || !service || !date || !time) {
    return res
      .status(400)
      .json({ error: "customerName, service, date and time are required" });
  }
  try {
    const r = await pool.query(
      'INSERT INTO bookings ("customerName", service, date, time) VALUES ($1, $2, $3, $4) RETURNING *',
      [customerName, service, date, time]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/invoices", async (req, res) => {
  try {
    const r = await pool.query("SELECT * FROM invoices ORDER BY id");
    res.json(r.rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/invoices", async (req, res) => {
  const { customerName, description, amount } = req.body;
  if (!customerName || !description || typeof amount !== "number") {
    return res.status(400).json({
      error: "customerName, description and a numeric amount are required",
    });
  }
  try {
    const r = await pool.query(
      'INSERT INTO invoices ("customerName", description, amount) VALUES ($1, $2, $3) RETURNING *',
      [customerName, description, amount]
    );
    res.status(201).json(r.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

app.patch("/invoices/:id/paid", async (req, res) => {
  try {
    const r = await pool.query(
      "UPDATE invoices SET status = 'paid' WHERE id = $1 RETURNING *",
      [Number(req.params.id)]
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
