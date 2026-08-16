// db.js — Base de données SQLite (fichier local, aucun serveur externe requis)
const path = require("path");
const Database = require("better-sqlite3");

// DATABASE_PATH permet d'isoler la base utilisée par les tests automatisés
// (ex : ":memory:" ou un fichier temporaire) sans toucher aux données réelles.
const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, "data", "app.db");
const db = new Database(DB_PATH);

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'free',
    monthly_quota INTEGER NOT NULL DEFAULT 20,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    plan TEXT NOT NULL,
    stripe_session_id TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    amount_cents INTEGER,
    currency TEXT DEFAULT 'eur',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    team_code TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    team_code TEXT,
    month TEXT, -- format YYYY-MM
    count INTEGER DEFAULT 0,
    UNIQUE(user_id, team_code, month),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  -- Équipes achetées/débloquées par un client (panier validé)
  CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    team_code TEXT NOT NULL,
    plan TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, team_code),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// Migration douce pour les bases SQLite existantes (fichier data/app.db déjà
// présent avant l'ajout d'une colonne) : `CREATE TABLE IF NOT EXISTS` ne
// modifie jamais une table déjà créée, donc toute colonne ajoutée après coup
// au schéma ci-dessus doit aussi être ajoutée ici via ALTER TABLE, sans quoi
// les anciennes bases locales gardent l'ancien schéma et l'app plante au
// premier INSERT/SELECT référençant la colonne manquante.
function ensureColumn(table, column, definition) {
  const existing = db.prepare(`PRAGMA table_info(${table})`).all();
  const hasColumn = existing.some((c) => c.name === column);
  if (!hasColumn) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("users", "plan", "TEXT NOT NULL DEFAULT 'free'");
ensureColumn("users", "monthly_quota", "INTEGER NOT NULL DEFAULT 20");
ensureColumn("payments", "team_code", "TEXT");
ensureColumn("payments", "amount_cents", "INTEGER");
ensureColumn("payments", "currency", "TEXT DEFAULT 'eur'");

module.exports = db;
