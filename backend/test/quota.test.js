// test/quota.test.js — Quota mensuel : valeur par défaut, blocage à 402 une
// fois épuisé, incrémentation après un message réussi.
//
// Les appels réels à l'API Gemini sont remplacés par un mock de global.fetch
// (server.js appelle `fetch(...)` directement) afin que ces tests soient
// rapides, déterministes et n'exigent ni clé API ni accès réseau.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { startServer, uniqueEmail } = require("./helpers");

const REAL_FETCH = global.fetch;

function mockGeminiFetchSuccess() {
  global.fetch = async (url, ...rest) => {
    if (String(url).includes("generativelanguage.googleapis.com")) {
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "Réponse simulée de l'agent." }] } }] }),
      };
    }
    return REAL_FETCH(url, ...rest);
  };
}

function restoreFetch() {
  global.fetch = REAL_FETCH;
}

async function signupAndLogin(baseUrl) {
  const email = uniqueEmail();
  const res = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Quota Test", email, password: "motdepasse123" }),
  });
  const data = await res.json();
  return { token: data.token, userId: data.user.id };
}

test("quota: un nouveau compte a 20 messages gratuits par défaut", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);
  const { token } = await signupAndLogin(baseUrl);

  const res = await fetch(`${baseUrl}/api/usage/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const usage = await res.json();
  assert.equal(usage.quota, 20);
  assert.equal(usage.used, 0);
  assert.equal(usage.exhausted, false);
});

test("quota: un message réussi incrémente le compteur d'usage", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);
  const { token } = await signupAndLogin(baseUrl);

  mockGeminiFetchSuccess();
  t.after(restoreFetch);

  const chatRes = await fetch(`${baseUrl}/api/agents/RH-01-01/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: "Bonjour" }),
  });
  assert.equal(chatRes.status, 200);
  const chatData = await chatRes.json();
  assert.equal(chatData.reply, "Réponse simulée de l'agent.");

  const usageRes = await fetch(`${baseUrl}/api/usage/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const usage = await usageRes.json();
  assert.equal(usage.used, 1);
});

test("quota: une fois le quota épuisé, le chat renvoie 402 sans appeler Gemini", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);
  const { token, userId } = await signupAndLogin(baseUrl);

  // Simule un compte ayant déjà consommé tout son quota gratuit (20/20),
  // en insérant directement l'usage du mois en cours.
  const db = require("../db");
  const { currentMonth } = require("../purchases");
  db.prepare(
    "INSERT INTO usage (user_id, team_code, month, count) VALUES (?, ?, ?, ?)"
  ).run(userId, "RH-01", currentMonth(), 20);

  // Si le fetch mocké n'est PAS appelé POUR GEMINI, ce test prouve que la
  // vérification de quota intervient bien AVANT tout appel à l'API Gemini.
  let geminiFetchCalled = false;
  global.fetch = async (url, ...rest) => {
    if (String(url).includes("generativelanguage.googleapis.com")) {
      geminiFetchCalled = true;
    }
    return REAL_FETCH(url, ...rest);
  };
  t.after(restoreFetch);

  const res = await fetch(`${baseUrl}/api/agents/RH-01-01/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: "Bonjour" }),
  });

  assert.equal(res.status, 402);
  const data = await res.json();
  assert.equal(data.error, "quota_exceeded");
  assert.equal(geminiFetchCalled, false, "Gemini ne doit pas être appelé quand le quota est épuisé");
});
