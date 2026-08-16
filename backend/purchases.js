// purchases.js — Gestion des équipes achetées, et calcul du quota de messages
// mensuel par client (compteur, alerte "il en reste peu", recharge).

const db = require("./db");
const { TEAMS } = require("./agents");
const { PLANS, FREE_QUOTA } = require("./plans");

function currentMonth() {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

// Débloque les équipes achetées, met à jour le plan/quota du client et
// "recharge" son compteur de messages du mois en cours (repart à zéro).
function grantPurchase(userId, plan, teamCodes = []) {
  const planDef = PLANS[plan];
  if (!planDef) throw new Error(`Plan inconnu: ${plan}`);

  const codes =
    planDef.teamsAccess === "all"
      ? TEAMS.map((t) => t.code)
      : Array.from(new Set(teamCodes.filter(Boolean)));

  const upsert = db.prepare(`
    INSERT INTO purchases (user_id, team_code, plan)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, team_code) DO UPDATE SET plan = excluded.plan, created_at = datetime('now')
  `);
  const tx = db.transaction((list) => {
    for (const code of list) upsert.run(userId, code, plan);
  });
  tx(codes);

  db.prepare("UPDATE users SET plan = ?, monthly_quota = ? WHERE id = ?").run(
    plan,
    planDef.quota,
    userId
  );

  // Recharge : on repart sur un compteur de messages frais pour le mois en cours.
  db.prepare("DELETE FROM usage WHERE user_id = ? AND month = ?").run(userId, currentMonth());

  return codes;
}

function listPurchases(userId) {
  const rows = db
    .prepare("SELECT team_code, plan, created_at FROM purchases WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId);

  return rows.map((r) => {
    const team = TEAMS.find((t) => t.code === r.team_code);
    return {
      teamCode: r.team_code,
      plan: r.plan,
      purchasedAt: r.created_at,
      teamName: team ? team.name : r.team_code,
      icon: team ? team.icon : "🤖",
      domain: team ? team.domain : null,
      agentsCount: team ? team.agents.length : 0,
    };
  });
}

function getUsageSummary(userId) {
  const month = currentMonth();
  const usageRow = db
    .prepare("SELECT COALESCE(SUM(count),0) AS total FROM usage WHERE user_id = ? AND month = ?")
    .get(userId, month);
  const user = db.prepare("SELECT plan, monthly_quota FROM users WHERE id = ?").get(userId);

  const quota = (user && user.monthly_quota) || FREE_QUOTA;
  const used = usageRow.total || 0;
  const remaining = Math.max(0, quota - used);
  const lowThreshold = Math.max(3, Math.ceil(quota * 0.15));
  const unlimited = quota >= 100000;

  return {
    month,
    used,
    quota,
    remaining,
    plan: (user && user.plan) || "free",
    unlimited,
    low: !unlimited && remaining > 0 && remaining <= lowThreshold,
    exhausted: !unlimited && remaining <= 0,
  };
}

module.exports = { grantPurchase, listPurchases, getUsageSummary, currentMonth };
