// scripts/generate-team-pages.js
// Génère une vraie page HTML statique par équipe dans frontend/equipes/<code>.html
// À relancer si tu modifies agents.js (npm run build:pages)

const fs = require("fs");
const path = require("path");
const { TEAMS } = require("../agents");

// Domaine public du site, utilisé pour les balises canonical/Open Graph et le
// sitemap. À définir via la variable d'environnement SITE_URL en production
// (ex : SITE_URL=https://repertoire-ia.exemple.com) ; valeur de repli en dev.
const SITE_URL = (process.env.SITE_URL || "https://votre-domaine.com").replace(/\/$/, "");

const OUT_DIR = path.join(__dirname, "..", "..", "frontend", "equipes");
fs.mkdirSync(OUT_DIR, { recursive: true });

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function agentPipelineItem(a, i) {
  return `
        <li>
          <div class="row-top">
            <div class="num">${String(i + 1).padStart(2, "0")}</div>
            <div class="agent-name-row">
              <span>${esc(a.name)}</span>
              <span class="agent-code">${esc(a.code)}</span>
            </div>
            <button class="test-toggle" onclick="toggleTest(event,'agent','${a.code}')">Tester</button>
          </div>
          <div id="panel-agent-${a.code}" class="test-panel">
            <textarea placeholder="Écris un message pour cet agent…"></textarea>
            <div class="row">
              <button class="send-btn" onclick="sendChat(event,'agent','${a.code}')">Envoyer</button>
            </div>
            <div class="test-reply"></div>
          </div>
        </li>`;
}

function relatedCard(t) {
  return `
      <a class="card" href="/equipes/${t.code.toLowerCase()}.html">
        <div class="card-top">
          <div class="icon-code">
            <div class="icon">${t.icon}</div>
            <div class="code">${t.code}</div>
          </div>
          <div class="count-badge">${t.agents.length} agents</div>
        </div>
        <h3>${esc(t.name)}</h3>
      </a>`;
}

function pageTemplate(team, related) {
  const slug = team.code.toLowerCase();
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(team.name)} (${team.code}) — Répertoire des Équipes IA</title>
<meta name="description" content="${esc(team.desc.slice(0, 155))}">
<link rel="canonical" href="${SITE_URL}/equipes/${slug}.html">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(team.name)} (${team.code}) — Répertoire des Équipes IA">
<meta property="og:description" content="${esc(team.desc.slice(0, 200))}">
<meta property="og:url" content="${SITE_URL}/equipes/${slug}.html">
<meta property="og:locale" content="fr_FR">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(team.name)} (${team.code}) — Répertoire des Équipes IA">
<meta name="twitter:description" content="${esc(team.desc.slice(0, 200))}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo+Expanded:wght@600;700;800&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css">
</head>
<body>

<header class="site-header" id="site-header"></header>

<main>
  <div class="wrap" id="pageContent" style="padding-top:40px;max-width:820px;display:none;">
    <a href="/repertoire.html" class="back-link">← Retour au répertoire</a>

    <div class="team-header">
      <div class="icon">${team.icon}</div>
      <div>
        <div class="code">${team.code}</div>
        <h1 style="font-size:30px;margin:4px 0 0;">${esc(team.name)}</h1>
      </div>
    </div>
    <p style="font-size:15.5px;margin-bottom:14px;">${esc(team.desc)}</p>

    <div class="team-link-row" style="margin-bottom:26px;">
      <a href="/equipes/ameliorer_${team.code.toLowerCase()}.html" class="btn btn-secondary">✨ Améliorer cette équipe</a>
      <button class="btn btn-ghost" id="cartBtn" onclick="toggleCart()">🛒 Ajouter au panier</button>
    </div>

    <div class="feature-card" style="margin-bottom:30px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <h3 style="margin:0;">Orchestrateur de l'équipe</h3>
        <button class="test-toggle" onclick="toggleTest(event,'team','${team.code}')">Tester</button>
      </div>
      <p style="margin:0;">Coordonne les ${team.agents.length} agents ci-dessous sur une mission de bout en bout.</p>
      <div id="panel-team-${team.code}" class="test-panel">
        <textarea placeholder="Écris un message pour cet orchestrateur…"></textarea>
        <div class="row">
          <button class="send-btn" onclick="sendChat(event,'team','${team.code}')">Envoyer</button>
        </div>
        <div class="test-reply"></div>
      </div>
    </div>

    <h3>Chaîne d'agents (${team.agents.length})</h3>
    <ul class="pipeline">${team.agents.map(agentPipelineItem).join("")}
    </ul>

    <div class="feature-card" style="margin:34px 0;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
      <div>
        <h3 style="margin-bottom:6px;">Prêt à déployer l'équipe ${esc(team.name)} ?</h3>
        <p style="margin:0;">Créez un compte puis choisissez un abonnement pour un accès complet.</p>
      </div>
      <a href="/paiement.html?team=${team.code}" class="btn btn-primary">Voir les tarifs</a>
    </div>

    <h3 style="margin-top:44px;">Autres équipes</h3>
    <div class="grid" style="margin-bottom:60px;">${related.map(relatedCard).join("")}
    </div>
  </div>
</main>

<footer class="site-footer" id="site-footer"></footer>

<script src="/assets/app.js"></script>
<script>
if (requireLogin()) {
  renderNavbar('repertoire');
  document.getElementById('pageContent').style.display = 'block';
  updateCartBtn();
}

function updateCartBtn(){
  const btn = document.getElementById('cartBtn');
  if (!btn) return;
  const inCart = Cart.has('${team.code}');
  btn.textContent = inCart ? '✓ Dans le panier' : '🛒 Ajouter au panier';
  btn.classList.toggle('btn-secondary', inCart);
}

function toggleCart(){
  if (Cart.has('${team.code}')) Cart.remove('${team.code}');
  else Cart.add('${team.code}');
  updateCartBtn();
}

function toggleTest(evt, kind, code){
  evt.stopPropagation();
  document.getElementById(\`panel-\${kind}-\${code}\`).classList.toggle('open');
}

async function sendChat(evt, kind, code){
  evt.stopPropagation();
  const wrap = document.getElementById(\`panel-\${kind}-\${code}\`);
  const textarea = wrap.querySelector('textarea');
  const btn = wrap.querySelector('.send-btn');
  const replyBox = wrap.querySelector('.test-reply');
  const message = textarea.value.trim();
  if(!message) return;

  btn.disabled = true;
  btn.textContent = 'Envoi…';
  replyBox.classList.remove('error');
  replyBox.textContent = '';

  try{
    const path = kind === 'agent' ? \`/api/agents/\${code}/chat\` : \`/api/teams/\${code}/chat\`;
    const data = await apiFetch(path, { method: 'POST', body: JSON.stringify({ message }) });
    handleChatReply(data, replyBox);
  }catch(e){
    handleChatError(e, replyBox);
  }finally{
    btn.disabled = false;
    btn.textContent = 'Envoyer';
  }
}
</script>
</body>
</html>
`;
}

let count = 0;
for (const team of TEAMS) {
  const related = TEAMS.filter((t) => t.code !== team.code).slice(0, 3);
  const html = pageTemplate(team, related);
  const filePath = path.join(OUT_DIR, `${team.code.toLowerCase()}.html`);
  fs.writeFileSync(filePath, html, "utf8");
  count++;
}

console.log(`✅ ${count} pages équipe générées dans frontend/equipes/`);
