// middleware/rateLimit.js — Limiteur de débit en mémoire (fenêtre glissante simple).
// Suffisant pour une instance unique (SQLite/WAL). Si le projet passe en
// multi-instance (voir suggestion PostgreSQL), remplacer par un store partagé
// (Redis) pour que la limite soit cohérente entre instances.

const buckets = new Map(); // clé -> { count, resetAt }

// Nettoyage périodique pour éviter une fuite mémoire sur le long terme.
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 5 * 60 * 1000).unref();

/**
 * @param {Object} options
 * @param {number} options.windowMs - durée de la fenêtre en millisecondes
 * @param {number} options.max - nombre max de requêtes autorisées sur la fenêtre
 * @param {string} options.prefix - préfixe pour isoler ce limiteur des autres
 * @param {(req) => string} [options.keyGenerator] - clé d'identification (défaut : IP)
 * @param {string} [options.message] - message renvoyé en cas de dépassement
 */
function rateLimit({ windowMs, max, prefix, keyGenerator, message }) {
  return function rateLimitMiddleware(req, res, next) {
    const identity = keyGenerator ? keyGenerator(req) : req.ip;
    const key = `${prefix}:${identity}`;
    const now = Date.now();

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    if (bucket.count > max) {
      const retryAfterSec = Math.ceil((bucket.resetAt - now) / 1000);
      res.set("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        error: message || "Trop de requêtes, réessayez plus tard.",
        retryAfterSeconds: retryAfterSec,
      });
    }

    next();
  };
}

// Anti brute-force sur /api/auth/login : limite par IP + email combinés,
// pour éviter qu'un attaquant ne "noie" une IP surveillée en variant les emails
// tout en gardant une limite raisonnable pour un utilisateur légitime qui se trompe.
const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  prefix: "login",
  keyGenerator: (req) => `${req.ip}:${(req.body?.email || "").toLowerCase()}`,
  message: "Trop de tentatives de connexion. Réessayez dans quelques minutes.",
});

// Limite de débit sur les endpoints de chat (par utilisateur authentifié) :
// protège l'API Gemini contre le spam d'un compte, indépendamment du quota
// mensuel (qui peut être élevé sur les offres Pro/Entreprise).
const chatRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 20,
  prefix: "chat",
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`),
  message: "Trop de messages envoyés en peu de temps. Merci de ralentir un instant.",
});

module.exports = { rateLimit, loginRateLimit, chatRateLimit };
