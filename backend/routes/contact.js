// routes/contact.js — Formulaire de contact (stocké en base, consultable côté serveur)
const express = require("express");
const db = require("../db");

const router = express.Router();

router.post("/", (req, res) => {
  const { name, email, subject, message } = req.body || {};

  if (!name || !email || !message) {
    return res.status(400).json({ error: "Nom, email et message sont requis." });
  }

  db.prepare(
    "INSERT INTO contacts (name, email, subject, message) VALUES (?, ?, ?, ?)"
  ).run(name.trim(), email.trim(), subject ? subject.trim() : null, message.trim());

  res.status(201).json({ ok: true, message: "Message bien reçu, merci !" });
});

module.exports = router;
