// generate-success-pages.js
// Génère une page de succès premium par équipe : frontend/team_success_<slug>.html
const fs = require("fs");
const path = require("path");
const { TEAMS } = require("../agents");

const path2 = require("path");
const OUT_DIR = path2.join(__dirname, "..", "..", "frontend");

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

const DOMAIN_LABELS = {
  interne: "Usage interne",
  client: "Orienté client",
  reglemente: "Secteur réglementé",
  logistique: "Logistique",
};

function agentChip(a, i) {
  return `
        <div class="succ-agent">
          <span class="succ-agent-num">${String(i + 1).padStart(2, "0")}</span>
          <span class="succ-agent-name">${esc(a.name)}</span>
          <span class="succ-agent-code">${esc(a.code)}</span>
        </div>`;
}

function pageTemplate(team) {
  const slug = team.code.toLowerCase();
  const domainLabel = DOMAIN_LABELS[team.domain] || team.domain;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Bienvenue dans ${esc(team.name)} — Paiement confirmé</title>
<meta name="description" content="Paiement confirmé pour ${esc(team.name)} (${team.code}).">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo+Expanded:wght@600;700;800&family=Inter:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css">
<style>
  .succ-hero{
    position:relative;overflow:hidden;padding:72px 0 40px;text-align:center;
  }
  .succ-confetti{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0;}
  .succ-confetti span{
    position:absolute;top:-10%;width:8px;height:14px;opacity:0;border-radius:2px;
    animation:succ-fall 2.6s ease-in forwards;
  }
  @keyframes succ-fall{
    0%{opacity:0;transform:translateY(0) rotate(0deg);}
    8%{opacity:1;}
    100%{opacity:0;transform:translateY(420px) rotate(340deg);}
  }
  .succ-check{
    width:76px;height:76px;margin:0 auto 26px;position:relative;z-index:1;
    border-radius:50%;background:var(--secondary-soft);display:flex;align-items:center;justify-content:center;
    animation:succ-pop .55s cubic-bezier(.34,1.56,.64,1) both;
  }
  @keyframes succ-pop{0%{transform:scale(0);opacity:0;}100%{transform:scale(1);opacity:1;}}
  .succ-check svg{width:36px;height:36px;}
  .succ-check svg path{
    stroke:var(--secondary);stroke-width:3;fill:none;stroke-linecap:round;stroke-linejoin:round;
    stroke-dasharray:48;stroke-dashoffset:48;animation:succ-draw .5s .35s ease-out forwards;
  }
  @keyframes succ-draw{to{stroke-dashoffset:0;}}
  .succ-eyebrow{position:relative;z-index:1;}
  .succ-hero h1{position:relative;z-index:1;font-size:clamp(28px,4.2vw,44px);margin:0 auto 14px;max-width:780px;}
  .succ-hero p.lead{position:relative;z-index:1;}

  .succ-team-card{
    max-width:820px;margin:0 auto 36px;background:var(--surface);border:1px solid var(--border);
    border-radius:var(--radius);padding:32px;display:flex;gap:22px;align-items:flex-start;flex-wrap:wrap;
    animation:succ-rise .5s .1s ease-out both;
  }
  @keyframes succ-rise{from{opacity:0;transform:translateY(14px);}to{opacity:1;transform:translateY(0);}}
  .succ-team-icon{
    width:64px;height:64px;border-radius:16px;background:var(--surface-2);display:flex;align-items:center;
    justify-content:center;font-size:32px;flex-shrink:0;border:1px solid var(--border);
  }
  .succ-team-meta{flex:1;min-width:220px;}
  .succ-team-meta .code{font-family:'IBM Plex Mono',monospace;color:var(--accent);font-size:12px;letter-spacing:.06em;}
  .succ-team-meta h2{margin:4px 0 10px;font-size:24px;}
  .succ-domain-badge{
    display:inline-flex;align-items:center;gap:6px;font-family:'IBM Plex Mono',monospace;font-size:11px;
    letter-spacing:.05em;color:var(--secondary);background:var(--secondary-soft);padding:5px 11px;border-radius:999px;
    margin-bottom:14px;text-transform:uppercase;
  }

  .succ-stats{max-width:820px;margin:0 auto 36px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;}
  .succ-stat{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:18px 20px;text-align:center;}
  .succ-stat b{display:block;font-family:'Archivo Expanded',sans-serif;font-size:22px;color:var(--accent);}
  .succ-stat span{font-size:11.5px;color:var(--text-muted);font-family:'IBM Plex Mono',monospace;letter-spacing:.04em;}

  .succ-agents-wrap{max-width:820px;margin:0 auto 36px;}
  .succ-agents-wrap h3{font-size:16px;margin-bottom:14px;}
  .succ-agents{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;}
  .succ-agent{
    display:flex;align-items:center;gap:10px;background:var(--surface);border:1px solid var(--border);
    border-radius:10px;padding:11px 14px;font-size:13px;
  }
  .succ-agent-num{
    width:22px;height:22px;border-radius:50%;background:var(--surface-2);display:flex;align-items:center;
    justify-content:center;font-family:'IBM Plex Mono',monospace;font-size:10px;color:var(--accent);flex-shrink:0;
  }
  .succ-agent-name{flex:1;font-weight:600;color:var(--text);}
  .succ-agent-code{font-family:'IBM Plex Mono',monospace;font-size:9.5px;color:var(--text-muted);}

  .succ-cta{
    max-width:820px;margin:0 auto 60px;background:linear-gradient(135deg,var(--surface),var(--surface-2));
    border:1px solid var(--accent);border-radius:var(--radius);padding:30px 32px;display:flex;align-items:center;
    justify-content:space-between;gap:20px;flex-wrap:wrap;
  }
  .succ-cta h3{margin:0 0 6px;font-size:19px;}
  .succ-cta p{margin:0;font-size:13.6px;}
  .succ-links{max-width:820px;margin:0 auto;display:flex;justify-content:center;gap:24px;flex-wrap:wrap;padding-bottom:20px;}
  .succ-links a{font-size:13.5px;color:var(--text-muted);text-decoration:none;font-family:'IBM Plex Mono',monospace;}
  .succ-links a:hover{color:var(--accent);}
</style>
</head>
<body>

<header class="site-header" id="site-header"></header>

<main>
  <div class="wrap" id="pageContent" style="display:none;">

    <section class="succ-hero">
      <div class="succ-confetti" id="confetti"></div>
      <div class="succ-check">
        <svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6"/></svg>
      </div>
      <div class="eyebrow succ-eyebrow" style="justify-content:center;">Paiement confirmé</div>
      <h1>Bienvenue dans <span>${esc(team.name)}</span></h1>
      <p class="lead">Votre abonnement est actif. L'équipe ${esc(team.code)} et ses ${team.agents.length} agents sont prêts à travailler pour vous, dès maintenant.</p>
    </section>

    <div class="succ-team-card">
      <div class="succ-team-icon">${team.icon}</div>
      <div class="succ-team-meta">
        <div class="succ-domain-badge">${esc(domainLabel)}</div>
        <div class="code">${team.code}</div>
        <h2>${esc(team.name)}</h2>
        <p style="margin:0;font-size:14px;">${esc(team.desc)}</p>
      </div>
    </div>

    <div class="succ-stats">
      <div class="succ-stat"><b>${team.agents.length}</b><span>AGENTS SPÉCIALISÉS</span></div>
      <div class="succ-stat"><b>1</b><span>ORCHESTRATEUR DÉDIÉ</span></div>
      <div class="succ-stat"><b>24/7</b><span>DISPONIBILITÉ</span></div>
      <div class="succ-stat"><b>✓</b><span>ACCÈS ACTIVÉ</span></div>
    </div>

    <div class="succ-agents-wrap">
      <h3>Votre chaîne d'agents</h3>
      <div class="succ-agents">${team.agents.map(agentChip).join("")}
      </div>
    </div>

    <div class="succ-cta">
      <div>
        <h3>Prêt à démarrer avec ${esc(team.name)} ?</h3>
        <p>Testez l'orchestrateur et chaque agent directement depuis la page complète de l'équipe.</p>
      </div>
      <a href="/equipes/${slug}.html" class="btn btn-primary">Démarrer avec l'équipe →</a>
    </div>

    <div class="succ-links">
      <a href="/repertoire.html">← Explorer toutes les équipes</a>
      <a href="/paiement.html">Voir mon abonnement</a>
      <a href="/contact.html">Besoin d'aide ?</a>
    </div>

  </div>
</main>

<footer class="site-footer" id="site-footer"></footer>

<script src="/assets/app.js"></script>
<script>
if (requireLogin()) {
  renderNavbar('repertoire');
  document.getElementById('pageContent').style.display = 'block';
  spawnConfetti();
}

function spawnConfetti(){
  const colors = ['#E8A33D', '#5B8C7B', '#EDEEF2', '#c98f2e'];
  const host = document.getElementById('confetti');
  const count = 46;
  for (let i = 0; i < count; i++){
    const s = document.createElement('span');
    s.style.left = (Math.random() * 100) + '%';
    s.style.background = colors[Math.floor(Math.random() * colors.length)];
    s.style.animationDelay = (Math.random() * 0.5) + 's';
    s.style.animationDuration = (2 + Math.random() * 1.2) + 's';
    s.style.transform = 'rotate(' + Math.floor(Math.random()*360) + 'deg)';
    host.appendChild(s);
  }
  setTimeout(() => { host.innerHTML = ''; }, 4200);
}
</script>
</body>
</html>
`;
}

let count = 0;
for (const team of TEAMS) {
  const slug = team.code.toLowerCase();
  const html = pageTemplate(team);
  const filePath = path.join(OUT_DIR, `team_success_${slug}.html`);
  fs.writeFileSync(filePath, html, "utf8");
  count++;
  console.log("✓", filePath);
}
console.log(`\n✅ ${count} pages de succès générées.`);
