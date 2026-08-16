// assets/app.js — Helpers partagés par toutes les pages :
// navbar dynamique selon l'état de connexion, appels API authentifiés, etc.

const API_BASE = ""; // même origine que le frontend (servi par le backend Express)

const Auth = {
  getToken(){ return localStorage.getItem("auth_token"); },
  getUser(){
    try { return JSON.parse(localStorage.getItem("auth_user") || "null"); }
    catch(e){ return null; }
  },
  setSession(token, user){
    localStorage.setItem("auth_token", token);
    localStorage.setItem("auth_user", JSON.stringify(user));
  },
  clear(){
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_user");
  },
  isLoggedIn(){ return !!this.getToken(); }
};

// Wrapper fetch qui ajoute automatiquement le token JWT si présent.
async function apiFetch(path, options = {}){
  const headers = Object.assign({ "Content-Type": "application/json" }, options.headers || {});
  const token = Auth.getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let data = null;
  try { data = await res.json(); } catch(e){ /* pas de corps JSON */ }
  if (!res.ok){
    const err = new Error((data && data.error) || `Erreur HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function logout(){
  Auth.clear();
  window.location.href = "/accueil.html";
}

// Panier côté client (les équipes en attente d'achat) — persistant via localStorage.
const Cart = {
  KEY: "cart_teams",
  getAll(){
    try { return JSON.parse(localStorage.getItem(this.KEY) || "[]"); }
    catch(e){ return []; }
  },
  count(){ return this.getAll().length; },
  has(code){ return this.getAll().includes(code); },
  add(code){
    const items = this.getAll();
    if (!items.includes(code)) items.push(code);
    localStorage.setItem(this.KEY, JSON.stringify(items));
    refreshCartBadge();
    return items;
  },
  remove(code){
    const items = this.getAll().filter(c => c !== code);
    localStorage.setItem(this.KEY, JSON.stringify(items));
    refreshCartBadge();
    return items;
  },
  clear(){
    localStorage.removeItem(this.KEY);
    refreshCartBadge();
  }
};

function refreshCartBadge(){
  const badge = document.getElementById("navCartBadge");
  if (!badge) return;
  const n = Cart.count();
  badge.textContent = n;
  badge.style.display = n > 0 ? "inline-flex" : "none";
}

// Petite notification flottante (bas de l'écran), utilisée pour les alertes de quota.
function showToast(html, kind = "info"){
  let host = document.getElementById("toast-host");
  if (!host){
    host = document.createElement("div");
    host.id = "toast-host";
    document.body.appendChild(host);
  }
  const t = document.createElement("div");
  t.className = `toast ${kind}`;
  t.innerHTML = html;
  host.appendChild(t);
  setTimeout(() => {
    t.classList.add("hide");
    setTimeout(() => t.remove(), 400);
  }, 6500);
}

// Affiche une alerte de quota de messages si nécessaire (utilisé après chaque réponse d'agent).
function handleUsageNotice(usage){
  if (!usage || usage.unlimited) return;
  if (usage.exhausted){
    showToast(`Vous avez épuisé vos messages pour ce mois-ci. <a href="/panier.html">Rechargez votre offre →</a>`, "error");
  } else if (usage.low){
    showToast(`Il ne vous reste que <b>${usage.remaining}</b> message(s) ce mois-ci sur ${usage.quota}. <a href="/panier.html">Recharger</a>`, "warning");
  }
}

// Envoie un message à un agent/équipe et affiche la réponse au fil de l'eau
// (effet "machine à écrire"), en consommant le flux SSE exposé par les routes
// /chat/stream du backend. path doit pointer vers une route ".../chat/stream".
async function streamChatReply(path, message, replyBox, { onUsage } = {}) {
  replyBox.classList.remove("error");
  replyBox.classList.add("streaming");
  replyBox.textContent = "";

  try {
    const headers = { "Content-Type": "application/json" };
    const token = Auth.getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ message }),
      });
    } catch (e) {
      throw new Error("Impossible de contacter le serveur.");
    }

    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch (e) { /* pas de corps JSON */ }
      const err = new Error((data && data.error) || `Erreur HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let streamError = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop();

      for (const raw of events) {
        let eventName = "message";
        let dataStr = "";
        for (const line of raw.split("\n")) {
          if (line.startsWith("event:")) eventName = line.slice(6).trim();
          else if (line.startsWith("data:")) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;

        let payload;
        try { payload = JSON.parse(dataStr); } catch (e) { continue; }

        if (eventName === "chunk") {
          replyBox.textContent += payload.text;
        } else if (eventName === "done") {
          onUsage && onUsage(payload.usage);
        } else if (eventName === "error") {
          streamError = new Error(payload.error || "Erreur pendant la génération de la réponse.");
        }
      }
    }

    if (streamError) throw streamError;
  } finally {
    replyBox.classList.remove("streaming");
  }
}

function handleChatReply(data, replyBox){
  replyBox.classList.remove("error");
  replyBox.textContent = data.reply;
  handleUsageNotice(data.usage);
}

// Gère les erreurs de chat, avec message dédié quand le quota est atteint.
function handleChatError(e, replyBox){
  replyBox.classList.add("error");
  if (e.status === 402 && e.data && e.data.error === "quota_exceeded"){
    replyBox.innerHTML = `Quota de messages atteint pour ce mois-ci (${e.data.used}/${e.data.quota}). <a href="/panier.html" style="color:var(--accent);text-decoration:underline;">Rechargez votre offre →</a>`;
    showToast(`Quota de messages atteint pour ce mois-ci. <a href="/panier.html">Recharger</a>`, "error");
  } else {
    replyBox.textContent = "Erreur : " + e.message;
  }
}

// À appeler en haut d'une page protégée. Redirige vers /login.html si non connecté,
// avec un retour automatique vers la page d'origine après connexion.
function requireLogin(){
  if (!Auth.isLoggedIn()){
    const back = window.location.pathname + window.location.search;
    window.location.href = `/login.html?redirect=${encodeURIComponent(back)}`;
    return false;
  }
  return true;
}

function renderNavbar(activePage){
  const el = document.getElementById("site-header");
  if (!el) return;
  const user = Auth.getUser();

  const links = [
    { href: "/accueil.html", label: "Accueil", key: "accueil" },
    { href: "/repertoire.html", label: "Équipes", key: "repertoire" },
    { href: "/paiement.html", label: "Tarifs", key: "paiement" },
    { href: "/contact.html", label: "Contact", key: "contact" },
  ];

  const linksHtml = links.map(l =>
    `<a href="${l.href}" class="${activePage === l.key ? 'active' : ''}">${l.label}</a>`
  ).join("");

  const cartCount = Cart.count();
  const cartHtml = `
    <a href="/panier.html" class="cart-link ${activePage === 'panier' ? 'active' : ''}" title="Panier">
      🛒<span id="navCartBadge" class="cart-badge" style="${cartCount > 0 ? '' : 'display:none;'}">${cartCount}</span>
    </a>`;

  const ctaHtml = user
    ? `<a href="/profil.html" class="nav-user ${activePage === 'profil' ? 'active' : ''}">${user.name}</a>
       <button class="btn btn-ghost" onclick="logout()">Déconnexion</button>`
    : `<a href="/login.html" class="btn btn-ghost">Connexion</a>
       <a href="/signup.html" class="btn btn-primary">S'inscrire</a>`;

  el.innerHTML = `
    <div class="nav-inner">
      <a href="/accueil.html" class="brand"><span class="dot"></span>Répertoire IA</a>
      <div class="nav-links">${linksHtml}</div>
      <div class="nav-cta">${user ? cartHtml : ""}${ctaHtml}</div>
    </div>`;
}

function renderFooter(){
  const el = document.getElementById("site-footer");
  if (!el) return;
  el.innerHTML = `
    <div class="wrap">
      <span>RÉPERTOIRE D'AGENTS IA</span>
      <span>© ${new Date().getFullYear()} — Tous droits réservés</span>
    </div>`;
}

document.addEventListener("DOMContentLoaded", () => {
  renderFooter();
});
