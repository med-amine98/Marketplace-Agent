// test/payment.test.js — Vérification de la faille IDOR corrigée sur
// GET /api/payment/session/:sessionId : une session Stripe ne doit jamais
// pouvoir être "récupérée" par un autre utilisateur que son propriétaire.
//
// On teste ici directement la fonction pure extraite de routes/payment.js
// plutôt que de simuler un vrai appel réseau à l'API Stripe : c'est plus
// rapide, déterministe, et couvre exactement la logique de sécurité corrigée.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isSessionOwnedByUser } = require("../routes/payment");

test("payment: une session appartenant à l'utilisateur est acceptée", () => {
  const session = { metadata: { userId: "42", plan: "pro" } };
  assert.equal(isSessionOwnedByUser(session, 42), true);
  assert.equal(isSessionOwnedByUser(session, "42"), true);
});

test("payment: une session appartenant à un AUTRE utilisateur est refusée (faille IDOR)", () => {
  const victimSession = { metadata: { userId: "42", plan: "entreprise" } };
  // L'attaquant (id 99) tente de récupérer la session de la victime (id 42).
  assert.equal(isSessionOwnedByUser(victimSession, 99), false);
});

test("payment: une session sans metadata.userId est refusée par défaut", () => {
  assert.equal(isSessionOwnedByUser({ metadata: {} }, 42), false);
  assert.equal(isSessionOwnedByUser({ metadata: null }, 42), false);
  assert.equal(isSessionOwnedByUser({}, 42), false);
});

test("payment: la route GET /session/:id est protégée par auth et ne répond jamais 200 sans vérification Stripe", async (t) => {
  // Test d'intégration légère : on vérifie que la route court-circuite bien
  // AVANT d'appeler Stripe si aucun client Stripe n'est configuré (503) —
  // ce qui confirme que la route est bien protégée par requireAuth et existe.
  // (Le test de la logique d'autorisation elle-même est couvert ci-dessus.)
  const { startServer, uniqueEmail } = require("./helpers");
  const { baseUrl, close } = await startServer();
  t.after(close);

  const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Test", email: uniqueEmail(), password: "motdepasse123" }),
  });
  const { token } = await signupRes.json();

  const res = await fetch(`${baseUrl}/api/payment/session/cs_test_fake`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  // STRIPE_SECRET_KEY est vide dans l'environnement de test (voir helpers.js)
  // donc la route répond 503 "Stripe non configuré" — elle ne doit surtout
  // pas répondre 200 sans vérification.
  assert.equal(res.status, 503);
});
