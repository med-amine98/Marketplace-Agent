// test/helpers.js — Démarre une instance isolée du serveur (base SQLite en
// mémoire, port éphémère) pour chaque fichier de test, et fournit un petit
// client HTTP basé sur fetch.

process.env.DATABASE_PATH = ":memory:";
process.env.JWT_SECRET = "test-secret";
process.env.GEMINI_API_KEY = "test-gemini-key";
process.env.GEMINI_MODEL = "gemini-test";
process.env.STRIPE_SECRET_KEY = ""; // Stripe non nécessaire pour ces tests (voir payment.test.js)
process.env.NODE_ENV = "test";

async function startServer() {
  // Chaque test file doit requérir ce module APRÈS avoir positionné ses
  // propres variables d'environnement si besoin (elles sont déjà lues au
  // chargement de server.js/db.js).
  const app = require("../server");
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

let counter = 0;
function uniqueEmail() {
  counter += 1;
  return `user${Date.now()}${counter}@example.com`;
}

module.exports = { startServer, uniqueEmail };
