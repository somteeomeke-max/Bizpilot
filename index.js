require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const bookings = [];
const invoices = [];
let nextBookingId = 1;
let nextInvoiceId = 1;

app.get("/", (req, res) => {
  res.send("Bizpilot is running");
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/bookings", (req, res) => {
  res.json(bookings);
});

app.post("/bookings", (req, res) => {
  const { customerName, service, date, time } = req.body;
  if (!customerName || !service || !date || !time) {
    return res
      .status(400)
      .json({ error: "customerName, service, date and time are required" });
  }
  const booking = {
    id: nextBookingId++,
    customerName,
    service,
    date,
    time,
    status: "confirmed",
  };
  bookings.push(booking);
  res.status(201).json(booking);
});

app.get("/invoices", (req, res) => {
  res.json(invoices);
});

app.post("/invoices", (req, res) => {
  const { customerName, description, amount } = req.body;
  if (!customerName || !description || typeof amount !== "number") {
    return res.status(400).json({
      error: "customerName, description and a numeric amount are required",
    });
  }
  const invoice = {
    id: nextInvoiceId++,
    customerName,
    description,
    amount,
    status: "unpaid",
  };
  invoices.push(invoice);
  res.status(201).json(invoice);
});

app.patch("/invoices/:id/paid", (req, res) => {
  const invoice = invoices.find((i) => i.id === Number(req.params.id));
  if (!invoice) return res.status(404).json({ error: "Invoice not found" });
  invoice.status = "paid";
  res.json(invoice);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Bizpilot running on port " + PORT);
});
