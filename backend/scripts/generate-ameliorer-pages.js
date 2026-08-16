// scripts/generate-ameliorer-pages.js
// Génère une page "Améliorer" professionnelle et dynamique par équipe
// dans frontend/equipes/ameliorer_<code>.html
// Chaque page affiche les agents de l'équipe sous forme de bulles animées
// et cliquables, avec un testeur en direct branché sur l'API existante.
// À relancer si tu modifies agents.js (node scripts/generate-ameliorer-pages.js)

const fs = require("fs");
const path = require("path");
const { TEAMS } = require("../agents");

const OUT_DIR = path.join(__dirname, "..", "..", "frontend", "equipes");
fs.mkdirSync(OUT_DIR, { recursive: true });

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

// Petite ligne descriptive générique et sûre (aucune donnée sensible / prompt exposé)
const KEYWORD_LINES = [
  [/recruit|sourc/i, "Identifie et engage les meilleurs profils au bon moment."],
  [/screen|tri|scoring/i, "Analyse et priorise les dossiers selon des critères objectifs."],
  [/interview|entretien/i, "Prépare et structure les échanges pour une évaluation cohérente."],
  [/onboard|intégration/i, "Accompagne la prise en main et la montée en compétence."],
  [/assistant|support/i, "Répond aux demandes courantes avec rapidité et précision."],
  [/lead|prospect/i, "Repère les opportunités à plus fort potentiel."],
  [/sdr|commercial/i, "Engage la conversation et qualifie l'intérêt du contact."],
  [/crm|copilot/i, "Centralise le contexte et recommande la prochaine action."],
  [/proposal|devis|generator/i, "Rédige des livrables clairs et prêts à l'emploi."],
  [/meeting/i, "Prépare et synthétise chaque échange clé."],
  [/invoice|facture/i, "Vérifie et fiabilise le traitement des documents financiers."],
  [/analyst|analyse/i, "Transforme les données brutes en recommandations concrètes."],
  [/forecast|prévi/i, "Projette plusieurs scénarios pour éclairer la décision."],
  [/report/i, "Synthétise l'information clé dans un format lisible."],
  [/knowledge|base/i, "Retrouve la bonne information au bon moment."],
  [/routing|ticket/i, "Oriente chaque demande vers le bon interlocuteur."],
  [/satisfaction/i, "Détecte les signaux faibles pour agir avant qu'il ne soit trop tard."],
  [/engineer|dev|code/i, "Construit et fiabilise les livrables techniques."],
  [/review/i, "Relit et sécurise chaque livrable avant diffusion."],
  [/qa|test/i, "Traque les régressions et les cas limites."],
  [/devops|deploy/i, "Fiabilise la mise en production et la supervision."],
  [/product manager/i, "Cadre le besoin en spécifications actionnables."],
  [/legal|contract|compliance|conformité/i, "Réduit le risque et sécurise chaque décision."],
  [/research/i, "Fait la veille pour garder une longueur d'avance."],
  [/claims|sinistre/i, "Accélère le traitement des dossiers sensibles."],
  [/advisor|conseil/i, "Éclaire chaque choix avec des explications claires."],
  [/underwrit|risk/i, "Évalue le risque avec rigueur et traçabilité."],
  [/kyc/i, "Vérifie la conformité des dossiers avant validation."],
  [/loan|crédit/i, "Prépare l'analyse financière pour décision rapide."],
  [/banking/i, "Simplifie les opérations bancaires du quotidien."],
  [/content|writer|rédac/i, "Produit du contenu engageant et sur-mesure."],
  [/seo/i, "Optimise la visibilité dans les moteurs de recherche."],
  [/social/i, "Planifie et adapte chaque publication à sa plateforme."],
  [/ads/i, "Rédige des messages publicitaires qui convertissent."],
  [/marketing/i, "Mesure la performance et priorise les optimisations."],
  [/procurement|approvisionnement/i, "Sécurise les approvisionnements au meilleur coût."],
  [/inventory|stock/i, "Garde les niveaux de stock sous contrôle."],
  [/route|itinéraire/i, "Optimise chaque trajet pour gagner du temps."],
  [/warehouse|entrepôt/i, "Fluidifie les opérations d'entrepôt au quotidien."],
  [/shipment|tracking|expédition/i, "Suit chaque envoi et anticipe les retards."],
  [/medical|clinical|patient/i, "Allège la charge administrative des équipes soignantes."],
  [/appointment|rendez-vous/i, "Organise les plannings sans friction."],
];

function agentLine(agent) {
  for (const [re, line] of KEYWORD_LINES) {
    if (re.test(agent.name)) return line;
  }
  return "Un agent spécialisé, activable et testable en direct.";
}

function bubble(agent, i) {
  return `
        <button type="button" class="bubble" style="--i:${i}" data-code="${agent.code}"
          aria-label="Sélectionner l'agent ${esc(agent.name).replace(/"/g, "&quot;")}" aria-pressed="false"
          onclick="selectAgent('${agent.code}', '${esc(agent.name).replace(/'/g, "\\'")}')">
          <span class="bubble-num">${String(i + 1).padStart(2, "0")}</span>
          <span class="bubble-name">${esc(agent.name)}</span>
        </button>`;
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

function recoCards(team) {
  const a = team.agents;
  const n1 = a[0] ? a[0].name : "vos agents";
  const n2 = a[1] ? a[1].name : "vos agents";
  const RECOS = [
    { h: "Automatisation avancée", p: `Enchaînez automatiquement ${esc(n1)} et ${esc(n2)} sur un déclencheur métier pour supprimer les tâches répétitives.` },
    { h: "Intégrations", p: `Connectez l'équipe ${esc(team.name)} à vos outils internes (CRM, ERP, SIRH…) pour synchroniser les données en temps réel.` },
    { h: "Analytics & reporting", p: `Suivez l'usage et l'impact de chaque agent avec un tableau de bord dédié aux indicateurs clés de l'équipe.` },
    { h: "Personnalisation", p: `Ajustez le ton et les règles métier de chaque agent pour coller précisément à vos process internes.` },
  ];
  return RECOS.map(r => `
    <div class="reco-card">
      <h3>${r.h}</h3>
      <p>${r.p}</p>
    </div>`).join("");
}

function pageTemplate(team, related) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Améliorer ${esc(team.name)} (${team.code}) — Répertoire des Équipes IA</title>
<meta name="description" content="Explorez et testez en direct les agents de l'équipe ${esc(team.name)}, et découvrez des pistes d'optimisation.">
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo+Expanded:wght@600;700;800&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css">
</head>
<body>

<header class="site-header" id="site-header"></header>

<main>
  <div class="wrap" id="pageContent" style="padding-top:40px;display:none;">
    <a href="/equipes/${team.code.toLowerCase()}.html" class="back-link">← Retour à l'équipe ${esc(team.name)}</a>

    <section class="amel-hero">
      <div class="team-header">
        <div class="icon">${team.icon}</div>
        <div>
          <div class="code">${team.code}</div>
          <h1 style="font-size:30px;margin:4px 0 0;">Améliorer ${esc(team.name)}</h1>
        </div>
      </div>
      <p style="font-size:15.5px;max-width:720px;">Explorez chaque agent de l'équipe sous forme de bulle interactive, testez-le en direct, et découvrez des pistes concrètes pour aller plus loin avec ${esc(team.name)}.</p>
    </section>

    <h3 style="margin-top:36px;">Agents de l'équipe (${team.agents.length})</h3>
    <p style="margin-top:-10px;font-size:13.6px;">Cliquez sur une bulle pour sélectionner un agent et le tester en direct.</p>
    <div class="bubble-field" role="group" aria-label="Agents de l'équipe ${esc(team.name)}">${team.agents.map(bubble).join("")}
    </div>

    <div id="agentDetail" class="feature-card agent-detail">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;flex-wrap:wrap;">
        <h3 style="margin:0;" id="detailName">Sélectionnez un agent ci-dessus</h3>
        <span class="agent-code" id="detailCode">—</span>
      </div>
      <p id="detailLine" style="margin:0 0 14px;font-size:13.6px;">Choisissez une bulle pour afficher les détails et lancer un test.</p>
      <textarea id="detailTextarea" placeholder="Écris un message pour cet agent…"></textarea>
      <div class="row">
        <button class="send-btn" id="detailSendBtn" onclick="sendDetailChat()">Envoyer</button>
      </div>
      <div class="test-reply" id="detailReply"></div>
    </div>

    <h3 style="margin-top:44px;">Pistes d'amélioration</h3>
    <div class="reco-grid">${recoCards(team)}
    </div>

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
}

const AGENT_LINES = ${JSON.stringify(
    Object.fromEntries(team.agents.map(a => [a.code, agentLine(a)]))
  )};

let currentAgent = null;

function selectAgent(code, name){
  currentAgent = code;
  document.querySelectorAll('.bubble').forEach(b => {
    const isActive = b.dataset.code === code;
    b.classList.toggle('active', isActive);
    b.setAttribute('aria-pressed', String(isActive));
  });
  document.getElementById('detailName').textContent = name;
  document.getElementById('detailCode').textContent = code;
  document.getElementById('detailLine').textContent = AGENT_LINES[code] || '';
  document.getElementById('detailTextarea').value = '';
  const replyBox = document.getElementById('detailReply');
  replyBox.textContent = '';
  replyBox.classList.remove('error');
  document.getElementById('agentDetail').classList.add('visible');
  document.getElementById('agentDetail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function sendDetailChat(){
  if(!currentAgent) return;
  const textarea = document.getElementById('detailTextarea');
  const btn = document.getElementById('detailSendBtn');
  const replyBox = document.getElementById('detailReply');
  const message = textarea.value.trim();
  if(!message) return;

  btn.disabled = true;
  btn.textContent = 'Envoi…';
  replyBox.classList.remove('error');
  replyBox.textContent = '';

  try{
    await streamChatReply(\`/api/agents/\${currentAgent}/chat/stream\`, message, replyBox, { onUsage: handleUsageNotice });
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
  const filePath = path.join(OUT_DIR, `ameliorer_${team.code.toLowerCase()}.html`);
  fs.writeFileSync(filePath, html, "utf8");
  count++;
}

console.log(`✅ ${count} pages "améliorer" générées dans frontend/equipes/`);
