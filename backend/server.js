// server.js — Backend du répertoire d'équipes IA
// Reçoit les requêtes du frontend, récupère le prompt système de l'agent/équipe
// demandé (jamais exposé côté client) et appelle l'API Gemini à sa place.
// Gère aussi l'authentification, le paiement (Stripe) et le contact.

require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const db = require("./db");
const { requireAuth } = require("./middleware/auth");

const authRoutes = require("./routes/auth");
const paymentRoutes = require("./routes/payment");
const { stripeWebhookHandler } = require("./routes/payment");
const contactRoutes = require("./routes/contact");
const { publicCatalog, findTeam, findAgent } = require("./agents");
const { listPurchases, getUsageSummary } = require("./purchases");
const { chatRateLimit } = require("./middleware/rateLimit");

const app = express();

// CORS : en production, on restreint à l'origine du frontend (FRONTEND_URL).
// En développement (pas de NODE_ENV=production), on reste permissif pour
// simplifier les tests locaux (ex : ouvrir le frontend sur un autre port).
const isProduction = process.env.NODE_ENV === "production";
const allowedOrigins = (process.env.FRONTEND_URL || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors(
    isProduction
      ? {
          origin: (origin, callback) => {
            // Pas d'en-tête Origin (ex : appel serveur-à-serveur, curl) : on laisse passer.
            if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
            return callback(new Error("Origine non autorisée par la politique CORS."));
          },
          credentials: true,
        }
      : undefined
  )
);

// Webhook Stripe : DOIT recevoir le corps brut (raw) pour vérifier la
// signature Stripe-Signature. Monté AVANT express.json() qui parserait
// sinon le corps en JSON et casserait la vérification de signature.
app.post("/api/payment/webhook", express.raw({ type: "application/json" }), stripeWebhookHandler);

app.use(express.json({ limit: "1mb" }));

const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";

if (!GEMINI_API_KEY) {
  console.warn(
    "⚠️  GEMINI_API_KEY est absente du fichier .env — les appels à Gemini échoueront."
  );
}
if (!process.env.STRIPE_SECRET_KEY) {
  console.warn(
    "⚠️  STRIPE_SECRET_KEY est absente du fichier .env — la page paiement ne pourra pas créer de session Stripe."
  );
}

// --- Appel générique à l'API Gemini -----------------------------------
async function callGemini(systemPrompt, message, history = []) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const contents = [
    ...history.map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.text }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
  return text;
}

// --- Appel à l'API Gemini en streaming (SSE) ---------------------------
// Utilisé par les routes /chat/stream : on relaie les morceaux de texte
// au fur et à mesure qu'ils arrivent de Gemini, pour un effet "machine à
// écrire" côté client au lieu d'attendre la réponse complète.
async function streamGemini(systemPrompt, message, history = [], onChunk) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse&key=${GEMINI_API_KEY}`;

  const contents = [
    ...history.map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.text }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // Le flux SSE de Gemini envoie des blocs séparés par une ligne vide,
    // chacun préfixé par "data: ". On ne traite que les lignes complètes
    // et on garde le reste (potentiellement coupé) pour le prochain tour.
    const lines = buffer.split("\n");
    buffer = lines.pop();

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const jsonStr = line.slice(5).trim();
      if (!jsonStr) continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const piece = parsed?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
        if (piece) {
          fullText += piece;
          onChunk(piece);
        }
      } catch (e) {
        // Ligne partielle/non-JSON : ignorée, elle sera de toute façon
        // recomposée si elle était coupée par le découpage en morceaux.
      }
    }
  }

  return fullText;
}



app.use("/api/auth", authRoutes);
app.use("/api/payment", paymentRoutes);
app.use("/api/contact", contactRoutes);

// Catalogue public : codes + noms uniquement, jamais les prompts.
app.get("/api/teams", (req, res) => {
  res.json(publicCatalog());
});

// Détail d'une équipe (sans le prompt) — utilisé par la page équipe.
app.get("/api/teams/:teamCode", (req, res) => {
  const team = findTeam(req.params.teamCode);
  if (!team) return res.status(404).json({ error: "Équipe introuvable" });
  const { prompt, agents, ...publicTeam } = team;
  res.json({ ...publicTeam, agents: agents.map((a) => ({ code: a.code, name: a.name })) });
});

// Faire parler un agent précis (ex : RH-01-01).
app.post("/api/agents/:agentCode/chat", requireAuth, chatRateLimit, async (req, res) => {
  const { message, history } = req.body || {};
  if (!message) return res.status(400).json({ error: "Le champ 'message' est requis." });

  const found = findAgent(req.params.agentCode);
  if (!found) return res.status(404).json({ error: "Agent introuvable" });

  const before = getUsageSummary(req.user.id);
  if (before.exhausted) {
    return res.status(402).json({
      error: "quota_exceeded",
      message: "Vous avez atteint votre quota de messages ce mois-ci. Rechargez votre offre pour continuer.",
      used: before.used,
      quota: before.quota,
    });
  }

  try {
    const reply = await callGemini(found.agent.prompt, message, history);
    // Increment usage for this user/team
    incrementUsage(req.user.id, found.team.code);
    res.json({
      teamCode: found.team.code,
      agentCode: found.agent.code,
      agentName: found.agent.name,
      reply,
      usage: getUsageSummary(req.user.id),
    });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Échec de l'appel à Gemini", detail: err.message });
  }
});

// Version streaming (SSE) : même logique, mais renvoie le texte au fil de
// l'eau ("event: chunk") puis un événement final ("event: done") avec le
// quota mis à jour, plutôt que d'attendre la réponse complète de Gemini.
app.post("/api/agents/:agentCode/chat/stream", requireAuth, chatRateLimit, async (req, res) => {
  const { message, history } = req.body || {};
  if (!message) return res.status(400).json({ error: "Le champ 'message' est requis." });

  const found = findAgent(req.params.agentCode);
  if (!found) return res.status(404).json({ error: "Agent introuvable" });

  const before = getUsageSummary(req.user.id);
  if (before.exhausted) {
    return res.status(402).json({
      error: "quota_exceeded",
      message: "Vous avez atteint votre quota de messages ce mois-ci. Rechargez votre offre pour continuer.",
      used: before.used,
      quota: before.quota,
    });
  }

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders?.();

  try {
    await streamGemini(found.agent.prompt, message, history, (chunk) => {
      res.write(`event: chunk\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
    });
    incrementUsage(req.user.id, found.team.code);
    res.write(
      `event: done\ndata: ${JSON.stringify({
        teamCode: found.team.code,
        agentCode: found.agent.code,
        agentName: found.agent.name,
        usage: getUsageSummary(req.user.id),
      })}\n\n`
    );
  } catch (err) {
    console.error(err);
    res.write(`event: error\ndata: ${JSON.stringify({ error: "Échec de l'appel à Gemini", detail: err.message })}\n\n`);
  } finally {
    res.end();
  }
});

// Faire parler l'orchestrateur d'une équipe (ex : RH-01).
app.post("/api/teams/:teamCode/chat", requireAuth, chatRateLimit, async (req, res) => {
  const { message, history } = req.body || {};
  if (!message) return res.status(400).json({ error: "Le champ 'message' est requis." });

  const team = findTeam(req.params.teamCode);
  if (!team) return res.status(404).json({ error: "Équipe introuvable" });

  const before = getUsageSummary(req.user.id);
  if (before.exhausted) {
    return res.status(402).json({
      error: "quota_exceeded",
      message: "Vous avez atteint votre quota de messages ce mois-ci. Rechargez votre offre pour continuer.",
      used: before.used,
      quota: before.quota,
    });
  }

  try {
    const reply = await callGemini(team.prompt, message, history);
    // Increment usage for this user/team
    incrementUsage(req.user.id, team.code);
    res.json({ teamCode: team.code, teamName: team.name, reply, usage: getUsageSummary(req.user.id) });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Échec de l'appel à Gemini", detail: err.message });
  }
});

// Version streaming (SSE) de l'orchestrateur d'équipe — voir le commentaire
// équivalent au-dessus de /api/agents/:agentCode/chat/stream.
app.post("/api/teams/:teamCode/chat/stream", requireAuth, chatRateLimit, async (req, res) => {
  const { message, history } = req.body || {};
  if (!message) return res.status(400).json({ error: "Le champ 'message' est requis." });

  const team = findTeam(req.params.teamCode);
  if (!team) return res.status(404).json({ error: "Équipe introuvable" });

  const before = getUsageSummary(req.user.id);
  if (before.exhausted) {
    return res.status(402).json({
      error: "quota_exceeded",
      message: "Vous avez atteint votre quota de messages ce mois-ci. Rechargez votre offre pour continuer.",
      used: before.used,
      quota: before.quota,
    });
  }

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders?.();

  try {
    await streamGemini(team.prompt, message, history, (chunk) => {
      res.write(`event: chunk\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
    });
    incrementUsage(req.user.id, team.code);
    res.write(
      `event: done\ndata: ${JSON.stringify({
        teamCode: team.code,
        teamName: team.name,
        usage: getUsageSummary(req.user.id),
      })}\n\n`
    );
  } catch (err) {
    console.error(err);
    res.write(`event: error\ndata: ${JSON.stringify({ error: "Échec de l'appel à Gemini", detail: err.message })}\n\n`);
  } finally {
    res.end();
  }
});

// Équipes achetées par le client connecté (affichées sur la page profil).
app.get("/api/purchases", requireAuth, (req, res) => {
  res.json(listPurchases(req.user.id));
});

// Compteur de messages du mois en cours pour le client connecté.
app.get("/api/usage/me", requireAuth, (req, res) => {
  res.json(getUsageSummary(req.user.id));
});

app.get("/health", (req, res) => res.json({ status: "ok" }));

// --- Frontend statique ------------------------------------------------
// Sert toutes les pages (accueil, login, signup, paiement, contact, équipe...)
// depuis le même serveur/port que l'API : ça évite les soucis de CORS et
// permet d'utiliser le token d'auth en toute simplicité.
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");
app.use(express.static(FRONTEND_DIR));
app.get("/", (req, res) => res.sendFile(path.join(FRONTEND_DIR, "accueil.html")));

// --- 404 personnalisée --------------------------------------------------
// Routes /api/* inconnues : réponse JSON (cohérent avec le reste de l'API).
app.use("/api", (req, res) => {
  res.status(404).json({ error: "Route API introuvable." });
});

// Toute autre URL inconnue (page HTML) : page 404 stylée plutôt que l'erreur
// par défaut d'Express.
app.use((req, res) => {
  res.status(404).sendFile(path.join(FRONTEND_DIR, "404.html"));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`✅ Backend + frontend du répertoire d'agents IA lancés sur http://localhost:${PORT}`);
  });
}

module.exports = app;

// Helper to increment monthly usage counter
function incrementUsage(userId, teamCode) {
  const month = new Date().toISOString().slice(0, 7); // YYYY-MM
  const stmt = db.prepare(`
    INSERT INTO usage (user_id, team_code, month, count)
    VALUES (?, ?, ?, 1)
    ON CONFLICT(user_id, team_code, month) DO UPDATE SET count = count + 1
  `);
  stmt.run(userId, teamCode, month);
}
