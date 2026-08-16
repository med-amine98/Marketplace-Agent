# Répertoire d'agents IA — Site complet

Marketplace d'équipes d'agents IA avec : page d'accueil, répertoire d'équipes,
fiche détaillée par équipe (avec test des agents en direct), connexion /
inscription, paiement par abonnement (Stripe), et formulaire de contact.

## Démarrage rapide

```bash
cd backend
npm install
cp .env.example .env   # si absent, .env existe déjà avec des valeurs à compléter
# édite .env : GEMINI_API_KEY, JWT_SECRET, STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY
npm start
```

Ouvre **http://localhost:3000** — le backend sert à la fois l'API et tout le
frontend (une seule origine, pas de configuration CORS à faire).

## Pages du site (`frontend/`)

| Page | Fichier | Description |
|---|---|---|
| Accueil | `accueil.html` | Page d'atterrissage, présentation, liens vers les autres pages |
| Répertoire | `repertoire.html` | Liste filtrable des 12 équipes |
| Fiche équipe | `equipes/rh-01.html` (une vraie page par équipe) | Détail d'une équipe + test en direct de chaque agent |
| Connexion | `login.html` | Connexion par email / mot de passe |
| Inscription | `signup.html` | Création de compte |
| Paiement | `paiement.html` | 3 plans d'abonnement, paiement Stripe Checkout |
| Contact | `contact.html` | Formulaire de contact (stocké en base) |

La navigation (`assets/app.js`) affiche automatiquement "Connexion / Inscription"
ou le nom de l'utilisateur + "Déconnexion" selon l'état de la session (token JWT
stocké dans `localStorage`).

## Backend (`backend/`)

```
backend/
├── agents.js          # Données : 12 équipes, ~54 agents, codes + prompts système
├── db.js              # Base SQLite (fichier local backend/data/app.db)
├── middleware/auth.js # Vérification du token JWT
├── routes/auth.js     # POST /api/auth/signup, /login — GET /api/auth/me
├── routes/payment.js  # Stripe Checkout — plans, création de session, statut
├── routes/contact.js  # POST /api/contact
├── scripts/generate-team-pages.js # Génère frontend/equipes/<code>.html (12 pages)
├── server.js          # Serveur Express (API + fichiers statiques du frontend)
└── data/app.db         # Créé automatiquement au premier lancement
```

### Pages équipe statiques (`frontend/equipes/`)

Chaque équipe a sa **propre page HTML** (ex : `frontend/equipes/rh-01.html`),
générée automatiquement à partir de `agents.js` — pas de page unique avec
paramètre d'URL. Ces pages sont générées :

# Marketplace

## Description
A web marketplace for AI agents.

## Project Structure
```
marketplace/
├─ backend/            # Node.js API server
├─ frontend/           # Static HTML/CSS/JS
│   ├─ assets/         # Images, fonts, CSS
│   │   ├─ images/      # UI assets (placeholder images)
│   │   └─ style.css    # Global stylesheet
│   ├─ components/     # Reusable HTML components
│   │   └─ team-card.html
│   ├─ scripts/        # JavaScript modules
│   │   └─ team.js
│   ├─ index.html       # Home page
│   └─ equipe.html      # Team page (updated)
└─ README.md           # This file
```

The frontend now uses a modular component (`team-card.html`) and a dedicated script (`team.js`) to render team information with a premium UI.

Chaque page reste dynamique pour le test des agents (elle appelle l'API
`/api/agents/:code/chat` et `/api/teams/:code/chat` en direct), seul le
contenu est généré à l'avance.

### Authentification

- Mots de passe hashés avec `bcryptjs`.
- Connexion renvoie un token JWT (7 jours) stocké côté client dans `localStorage`.
- Toute requête authentifiée envoie `Authorization: Bearer <token>`.

### Paiement (Stripe — vraie intégration)

1. Crée un compte sur [dashboard.stripe.com](https://dashboard.stripe.com) et
   récupère tes clés **test** dans *Developers → API keys*.
2. Renseigne-les dans `.env` :
   ```
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_PUBLISHABLE_KEY=pk_test_...
   ```
3. La page `paiement.html` appelle `POST /api/payment/create-checkout-session`
   (utilisateur connecté requis), qui crée une session **Stripe Checkout**
   (mode abonnement) et redirige vers la page de paiement hébergée par Stripe.
4. Après paiement, Stripe redirige vers `paiement.html?status=succes&session_id=...`
   qui vérifie le statut via `GET /api/payment/session/:id`.
5. En mode test, utilise la carte `4242 4242 4242 4242`, une date future et
   n'importe quel CVC.

Les plans (Starter / Pro / Entreprise) sont définis dans `routes/payment.js`
(objet `PLANS`) — modifie librement les prix et libellés.

> Pour aller plus loin en production : ajoute un endpoint webhook Stripe
> (`checkout.session.completed`) pour confirmer les paiements de façon fiable
> côté serveur plutôt que seulement au retour du navigateur.

### Base de données

SQLite via `better-sqlite3`, fichier unique `backend/data/app.db` (créé
automatiquement, ignoré par git). Tables : `users`, `contacts`, `payments`.

## Endpoints API

- `GET  /api/teams` — catalogue public (sans les prompts)
- `GET  /api/teams/:teamCode` — détail d'une équipe (sans le prompt)
- `POST /api/agents/:agentCode/chat` — fait répondre un agent précis
- `POST /api/teams/:teamCode/chat` — fait répondre l'orchestrateur d'une équipe
- `POST /api/auth/signup` / `POST /api/auth/login` / `GET /api/auth/me`
- `GET  /api/payment/plans` / `POST /api/payment/create-checkout-session` /
  `GET /api/payment/session/:sessionId` / `GET /api/payment/history`
- `POST /api/contact`
- `GET  /health`

## Sécurité

- `GEMINI_API_KEY`, `JWT_SECRET` et les clés Stripe ne doivent **jamais** être
  commitées (voir `backend/.gitignore`).
- `agents.js` (prompts système) reste uniquement côté serveur.
- Les routes de paiement exigent une authentification (`requireAuth`).
- Change `JWT_SECRET` avant toute mise en production.
