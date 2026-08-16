// routes/payment.js — Paiement réel via Stripe Checkout (abonnement seul
// ou panier avec plusieurs équipes).
const express = require("express");
const Stripe = require("stripe");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const { PLANS } = require("../plans");
const { grantPurchase } = require("../purchases");

const router = express.Router();

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;
const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;

router.get("/plans", (req, res) => {
  res.json(PLANS);
});

// POST /api/payment/create-checkout-session
// Body: { plan: "starter"|"pro"|"entreprise", team: "RH-01" }  (achat direct depuis une fiche équipe)
//   ou : { plan, teams: ["RH-01","VNT-02"] }                   (panier)
router.post("/create-checkout-session", requireAuth, async (req, res) => {
  if (!stripe) {
    return res.status(503).json({
      error: "Stripe n'est pas configuré. Ajoute STRIPE_SECRET_KEY dans le fichier .env du backend.",
    });
  }

  const { plan, team, teams } = req.body || {};
  const planDef = PLANS[plan];
  if (!planDef) {
    return res.status(400).json({ error: "Plan inconnu." });
  }

  const teamCodes = Array.isArray(teams) && teams.length ? teams : team ? [team] : [];

  if (planDef.teamsAccess === "single" && teamCodes.length === 0) {
    return res.status(400).json({ error: "Choisissez au moins une équipe pour le plan Starter." });
  }

  // Starter : on facture une fois le prix du plan par équipe du panier.
  // Pro / Entreprise : prix fixe, l'accès aux 12 équipes est inclus.
  const quantity = planDef.teamsAccess === "single" ? Math.max(1, teamCodes.length) : 1;

  const origin = req.headers.origin || process.env.FRONTEND_URL || `${req.protocol}://${req.get("host")}`;

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      customer_email: req.user.email,
      line_items: [
        {
          price_data: {
            currency: planDef.currency,
            product_data: { name: `Abonnement ${planDef.label} — Répertoire d'agents IA` },
            unit_amount: planDef.amount,
            recurring: { interval: planDef.interval },
          },
          quantity,
        },
      ],
      success_url: `${origin}/paiement.html?status=succes&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/paiement.html?status=annule`,
      metadata: { userId: String(req.user.id), plan, teams: JSON.stringify(teamCodes) },
    });

    db.prepare(
      "INSERT INTO payments (user_id, plan, stripe_session_id, status, amount_cents, currency, team_code) VALUES (?, ?, ?, 'pending', ?, ?, ?)"
    ).run(req.user.id, plan, session.id, planDef.amount * quantity, planDef.currency, teamCodes.join(","));

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Échec de la création de la session de paiement", detail: err.message });
  }
});

// Vérifie qu'une session Stripe appartient bien à l'utilisateur connecté.
// Extrait en fonction pure (plutôt que laissé inline dans la route) pour
// pouvoir être testée unitairement de façon fiable : c'est le correctif de
// la faille IDOR découverte lors de l'audit de sécurité (voir CHANGELOG /
// conversation) et c'est le point le plus critique à couvrir par un test.
function isSessionOwnedByUser(session, userId) {
  return Boolean(session && session.metadata && session.metadata.userId === String(userId));
}

// GET /api/payment/session/:sessionId — vérifie le statut après redirection Stripe
// et débloque les équipes / recharge le quota de messages si le paiement est validé.
router.get("/session/:sessionId", requireAuth, async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Stripe n'est pas configuré." });

  try {
    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);

    // Sécurité : cette session Stripe doit appartenir à l'utilisateur connecté.
    // Sans cette vérification, quiconque récupère un session_id (URL partagée,
    // historique navigateur, etc.) pourrait débloquer gratuitement le plan/les
    // équipes payées par un autre client en appelant cette route depuis son
    // propre compte.
    if (!isSessionOwnedByUser(session, req.user.id)) {
      return res.status(403).json({ error: "Cette session de paiement ne vous appartient pas." });
    }

    const status = session.payment_status === "paid" ? "paid" : session.status;

    db.prepare("UPDATE payments SET status = ? WHERE stripe_session_id = ?").run(status, session.id);

    const plan = session.metadata?.plan || null;
    let teams = [];
    try { teams = JSON.parse(session.metadata?.teams || "[]"); } catch (e) { teams = []; }

    let grantedTeams = [];
    if (status === "paid" && plan) {
      grantedTeams = grantPurchase(req.user.id, plan, teams);
    }

    res.json({ status, plan, team: teams[0] || null, teams: grantedTeams });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Impossible de vérifier la session.", detail: err.message });
  }
});

// POST /api/payment/webhook — appelé directement par Stripe (pas par le navigateur).
// Reçoit le corps BRUT (raw) : voir server.js, qui monte express.raw() sur cette
// route AVANT express.json(). Signature vérifiée avec STRIPE_WEBHOOK_SECRET.
// Rend l'activation de l'abonnement fiable même si l'utilisateur ferme l'onglet
// avant la redirection vers success_url.
function stripeWebhookHandler(req, res) {
  if (!stripe) return res.status(503).send("Stripe non configuré.");

  const sig = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    if (webhookSecret) {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } else {
      // Pas de secret configuré (dev local sans `stripe listen`) : on retombe sur
      // un parsing simple, MOINS SÛR — à éviter en production.
      console.warn("⚠️  STRIPE_WEBHOOK_SECRET absent : signature du webhook non vérifiée.");
      event = JSON.parse(req.body.toString("utf8"));
    }
  } catch (err) {
    console.error("Webhook signature invalide :", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    const userId = session.metadata?.userId;
    const plan = session.metadata?.plan;
    let teams = [];
    try { teams = JSON.parse(session.metadata?.teams || "[]"); } catch (e) { teams = []; }

    db.prepare("UPDATE payments SET status = 'paid' WHERE stripe_session_id = ?").run(session.id);

    if (userId && plan && session.payment_status === "paid") {
      try {
        grantPurchase(Number(userId), plan, teams);
      } catch (err) {
        console.error("Erreur lors de l'activation via webhook :", err);
      }
    }
  }

  res.json({ received: true });
}

// Historique des paiements de l'utilisateur connecté
router.get("/history", requireAuth, (req, res) => {
  const rows = db
    .prepare("SELECT plan, status, amount_cents, currency, created_at FROM payments WHERE user_id = ? ORDER BY created_at DESC")
    .all(req.user.id);
  res.json(rows);
});

module.exports = router;
module.exports.stripeWebhookHandler = stripeWebhookHandler;
module.exports.isSessionOwnedByUser = isSessionOwnedByUser;
