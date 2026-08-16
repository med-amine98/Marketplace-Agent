// team.js — Module for dynamic team page rendering and testing panels

// Functions for test panels, toggling, sending chat, and rendering team data.
function testPanel(kind, agentCode){
  const key = `${kind}:${agentCode}`;
  const open = openTests.has(key);
  return `
    <div id="panel-${kind}-${agentCode}" class="test-panel ${open?'open':''}">
      <textarea placeholder="Écris un message pour cet ${kind==='agent'?'agent':'orchestrateur'}…"></textarea>
      <div class="row">
        <button class="send-btn" onclick="sendChat(event,'${kind}','${agentCode}')">Envoyer</button>
      </div>
      <div class="test-reply"></div>
    </div>`;
}

function toggleTest(evt, key){
  evt.stopPropagation();
  if(openTests.has(key)) openTests.delete(key); else openTests.add(key);
  renderTeam(window.__team);
}

async function sendChat(evt, kind, agentCode){
  evt.stopPropagation();
  const wrap = document.getElementById(`panel-${kind}-${agentCode}`);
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
    const path = kind === 'agent' ? `/api/agents/${agentCode}/chat/stream` : `/api/teams/${agentCode}/chat/stream`;
    await streamChatReply(path, message, replyBox, { onUsage: handleUsageNotice });
  }catch(e){
    handleChatError(e, replyBox);
  }finally{
    btn.disabled = false;
    btn.textContent = 'Envoyer';
  }
}

function renderTeam(team){
  window.__team = team;
  document.title = `${team.name} — Répertoire des Équipes IA`;
  const el = document.getElementById('content');
  el.innerHTML = `
    <div class="team-header">
      <div class="icon">${team.icon}</div>
      <div>
        <div class="code">${team.code}</div>
        <h1 style="font-size:30px;margin:4px 0 0;">${team.name}</h1>
      </div>
    </div>
    <p style="font-size:15.5px;margin-bottom:30px;">${team.desc}</p>

    <div class="feature-card" style="margin-bottom:30px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <h3 style="margin:0;">Orchestrateur de l'équipe</h3>
        <button class="test-toggle" onclick="toggleTest(event,'team:${team.code}')">Tester</button>
      </div>
      <p style="margin:0;">Coordonne les ${team.agents.length} agents ci-dessous sur une mission de bout en bout.</p>
      ${testPanel('team', team.code)}
    </div>

    <h3>Chaîne d'agents (${team.agents.length})</h3>
    <ul class="pipeline">
      ${team.agents.map((a,i)=>`<li>
        <div class="row-top">
          <div class="num">${String(i+1).padStart(2,'0')}</div>
          <div class="agent-name-row">
            <span>${a.name}</span>
            <span class="agent-code">${a.code}</span>
          </div>
          <button class="test-toggle" onclick="toggleTest(event,'agent:${a.code}')">Tester</button>
        </div>
        ${testPanel('agent', a.code)}
      </li>`).join('')}
    </ul>
  `;
}

async function load(){
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  if (!code){
    document.getElementById('content').innerHTML = `<div class="empty">Aucune équipe spécifiée. <a href="repertoire.html">Retourner au répertoire</a>.</div>`;
    return;
  }
  try{
    const team = await apiFetch(`/api/teams/${encodeURIComponent(code)}`);
    renderTeam(team);
  }catch(e){
    document.getElementById('content').innerHTML = `<div class="empty">Équipe introuvable ou backend injoignable. <a href="repertoire.html">Retourner au répertoire</a>.</div>`;
  }
}

// Initialize state
let openTests = new Set();
load();
