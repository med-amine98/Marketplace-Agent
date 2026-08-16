// test/auth.test.js — Routes sensibles : inscription, connexion, /me,
// anti brute-force sur /login.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { startServer, uniqueEmail } = require("./helpers");

test("auth: signup crée un compte puis /me le retourne", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);

  const email = uniqueEmail();
  const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Alice", email, password: "motdepasse123" }),
  });
  assert.equal(signupRes.status, 201);
  const signupData = await signupRes.json();
  assert.ok(signupData.token, "un token JWT doit être renvoyé");
  assert.equal(signupData.user.email, email);

  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${signupData.token}` },
  });
  assert.equal(meRes.status, 200);
  const me = await meRes.json();
  assert.equal(me.email, email);
  assert.equal(me.plan, "free");
  assert.equal(me.monthly_quota, 20);
});

test("auth: signup refuse un email déjà utilisé (409)", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);

  const email = uniqueEmail();
  const payload = { name: "Bob", email, password: "motdepasse123" };
  const first = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  assert.equal(first.status, 201);

  const second = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  assert.equal(second.status, 409);
});

test("auth: signup refuse un mot de passe trop court (400)", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);

  const res = await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Bob", email: uniqueEmail(), password: "court" }),
  });
  assert.equal(res.status, 400);
});

test("auth: /me sans token est rejeté (401)", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);

  const res = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(res.status, 401);
});

test("auth: login avec mauvais mot de passe échoue (401)", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);

  const email = uniqueEmail();
  await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Carla", email, password: "bonmotdepasse" }),
  });

  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "mauvais-mot-de-passe" }),
  });
  assert.equal(res.status, 401);
});

test("auth: login réussi renvoie un token valide", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);

  const email = uniqueEmail();
  await fetch(`${baseUrl}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Dan", email, password: "bonmotdepasse" }),
  });

  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "bonmotdepasse" }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.token);
});

test("auth: brute-force sur /login est bloqué après 10 tentatives (429)", async (t) => {
  const { baseUrl, close } = await startServer();
  t.after(close);

  const email = uniqueEmail();
  const attempt = () =>
    fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "mauvais-mot-de-passe" }),
    });

  const statuses = [];
  for (let i = 0; i < 11; i++) {
    const res = await attempt();
    statuses.push(res.status);
  }

  // Les 10 premières tentatives sont traitées normalement (401 car mauvais
  // mot de passe), la 11e doit être bloquée par le rate-limiter (429).
  assert.equal(statuses.slice(0, 10).every((s) => s === 401), true);
  assert.equal(statuses[10], 429);
});
