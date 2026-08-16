// plans.js — Définitions des offres, partagées entre le paiement, le panier
// et le calcul de quota de messages mensuel.

const PLANS = {
  starter: {
    label: "Starter",
    amount: 2900,
    currency: "eur",
    interval: "month",
    quota: 500,
    teamsAccess: "single", // débloque uniquement les équipes choisies (panier)
  },
  pro: {
    label: "Pro",
    amount: 9900,
    currency: "eur",
    interval: "month",
    quota: 5000,
    teamsAccess: "all", // débloque les 12 équipes
  },
  entreprise: {
    label: "Entreprise",
    amount: 29900,
    currency: "eur",
    interval: "month",
    quota: 100000, // messages "illimités" en pratique
    teamsAccess: "all",
  },
};

// Quota gratuit accordé à tout nouveau compte (aucun abonnement actif).
const FREE_PLAN = "free";
const FREE_QUOTA = 20;

module.exports = { PLANS, FREE_PLAN, FREE_QUOTA };
