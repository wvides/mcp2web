const BRIDGE_SCRIPT = `
<script>
document.addEventListener('click', function(e) {
  var link = e.target.closest('a');
  if (link && link.href && link.href.startsWith('mcp2web://')) {
    e.preventDefault();
    window.parent.postMessage({ type: 'navigate', uri: link.href }, '*');
  }
});
document.addEventListener('submit', function(e) {
  var form = e.target.closest('form');
  if (form && form.action && form.action.startsWith('mcp2web-tool://')) {
    e.preventDefault();
    var toolName = form.action.replace('mcp2web-tool://', '');
    var formData = new FormData(form);
    var args = Object.fromEntries(formData.entries());
    window.parent.postMessage({ type: 'tool-call', tool: toolName, args: args }, '*');
  }
});
<\/script>
`;

// DOM elements
const urlInput = document.getElementById("url-input");
const goBtn = document.getElementById("go-btn");
const connectBtn = document.getElementById("connect-btn");
const connectLabel = connectBtn.querySelector(".connect-label");
const resourceList = document.getElementById("resource-list");
const toolList = document.getElementById("tool-list");
const contentFrame = document.getElementById("content-frame");
const welcomeScreen = document.getElementById("welcome-screen");
const statusText = document.getElementById("status-text");
const statusDot = document.getElementById("status-dot");
const statusUri = document.getElementById("status-uri");
const sidebar = document.getElementById("sidebar");
const contentArea = document.getElementById("content");
const backBtn = document.getElementById("back-btn");
const forwardBtn = document.getElementById("forward-btn");
const autocompleteList = document.getElementById("autocomplete-list");

let connected = false;
let navHistory = [];
let historyIndex = -1;
let acSelectedIndex = -1;
let acItems = [];
let acDebounceTimer = null;

function formatUri(uri) {
  return uri.replace("mcp2web://", "");
}

function ensureUri(raw) {
  return raw.startsWith("mcp2web://") ? raw : "mcp2web://" + raw;
}

function setStatus(text, state) {
  statusText.textContent = text;
  statusDot.className = state || "";
}

function updateNavButtons() {
  backBtn.disabled = historyIndex <= 0;
  forwardBtn.disabled = historyIndex >= navHistory.length - 1;
}

function pushHistory(uri) {
  if (historyIndex < navHistory.length - 1) {
    navHistory = navHistory.slice(0, historyIndex + 1);
  }
  navHistory.push(uri);
  historyIndex = navHistory.length - 1;
  updateNavButtons();
}

function showContent() {
  welcomeScreen.classList.add("hidden");
  contentFrame.classList.add("visible");
}

function showOfflinePage(message) {
  showContent();
  contentFrame.srcdoc = OFFLINE_PAGE.replace("{{MESSAGE}}", message || "Server unreachable");
}

const OFFLINE_PAGE = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: #0c0c0f;
    color: #e8e8ed;
    font-family: -apple-system, BlinkMacSystemFont, sans-serif;
    display: flex; flex-direction: column; align-items: center;
    justify-content: center; height: 100vh; overflow: hidden;
    user-select: none;
  }
  .msg { color: #9494a8; font-size: 14px; margin-bottom: 8px; }
  .hint { color: #5c5c72; font-size: 12px; margin-bottom: 24px; }
  canvas { border-radius: 8px; image-rendering: pixelated; }
  .score-row { display: flex; gap: 24px; margin-top: 16px; font-family: monospace; font-size: 13px; color: #9494a8; }
  .score-row span { color: #818cf8; }
</style>
</head>
<body>
<div class="msg">{{MESSAGE}}</div>
<div class="hint">Press Space or tap to play</div>
<canvas id="g" width="480" height="200"></canvas>
<div class="score-row">
  <div>SCORE <span id="sc">0</span></div>
  <div>BEST <span id="hi">0</span></div>
</div>
<script>
(function(){
  var c = document.getElementById("g");
  var ctx = c.getContext("2d");
  var W = 480, H = 200;
  var GROUND = H - 30;
  var player = { x: 50, y: GROUND, w: 16, h: 20, vy: 0, grounded: true };
  var walls = [];
  var particles = [];
  var score = 0, best = 0, speed = 3, frame = 0;
  var state = "idle"; // idle, play, dead
  var flashTimer = 0;

  // Colors
  var COL_BG = "#0c0c0f";
  var COL_GROUND = "#1a1a21";
  var COL_GRID = "#161620";
  var COL_PLAYER = "#818cf8";
  var COL_PLAYER_GLOW = "rgba(129,140,248,0.3)";
  var COL_WALL = "#f87171";
  var COL_WALL_GLOW = "rgba(248,113,113,0.2)";
  var COL_PARTICLE = "#c084fc";
  var COL_TEXT = "#e8e8ed";
  var COL_DIM = "#5c5c72";

  function reset() {
    player.y = GROUND; player.vy = 0; player.grounded = true;
    walls = []; particles = []; score = 0; speed = 3; frame = 0;
    state = "play";
  }

  function spawnWall() {
    var h = 20 + Math.random() * 30;
    walls.push({ x: W + 10, y: GROUND - h + player.h, w: 14, h: h, passed: false });
  }

  function jump() {
    if (state === "idle" || state === "dead") { reset(); return; }
    if (player.grounded) {
      player.vy = -8.5;
      player.grounded = false;
    }
  }

  function burst(x, y) {
    for (var i = 0; i < 8; i++) {
      particles.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        life: 20 + Math.random() * 15
      });
    }
  }

  function collides(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function update() {
    if (state !== "play") return;
    frame++;

    // Gravity
    player.vy += 0.5;
    player.y += player.vy;
    if (player.y >= GROUND) {
      player.y = GROUND; player.vy = 0; player.grounded = true;
    }

    // Walls
    if (frame % Math.max(40, 80 - score) === 0) spawnWall();
    for (var i = walls.length - 1; i >= 0; i--) {
      walls[i].x -= speed;
      if (!walls[i].passed && walls[i].x + walls[i].w < player.x) {
        walls[i].passed = true;
        score++;
        speed = 3 + score * 0.08;
        document.getElementById("sc").textContent = score;
      }
      if (walls[i].x + walls[i].w < -10) walls.splice(i, 1);
      else if (collides(player, walls[i])) {
        state = "dead";
        burst(player.x + player.w / 2, player.y + player.h / 2);
        flashTimer = 8;
        if (score > best) { best = score; document.getElementById("hi").textContent = best; }
      }
    }

    // Particles
    for (var j = particles.length - 1; j >= 0; j--) {
      particles[j].x += particles[j].vx;
      particles[j].y += particles[j].vy;
      particles[j].life--;
      if (particles[j].life <= 0) particles.splice(j, 1);
    }
  }

  function draw() {
    // BG
    ctx.fillStyle = COL_BG;
    ctx.fillRect(0, 0, W, H);

    // Grid lines (scrolling)
    ctx.strokeStyle = COL_GRID;
    ctx.lineWidth = 1;
    var off = (state === "play" || state === "dead") ? (frame * speed) % 32 : 0;
    for (var gx = -off; gx < W; gx += 32) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (var gy = 0; gy < H; gy += 32) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // Ground
    ctx.fillStyle = COL_GROUND;
    ctx.fillRect(0, GROUND + player.h, W, H - GROUND);
    ctx.fillStyle = "#818cf8";
    ctx.globalAlpha = 0.15;
    ctx.fillRect(0, GROUND + player.h, W, 1);
    ctx.globalAlpha = 1;

    // Walls (firewalls)
    for (var i = 0; i < walls.length; i++) {
      var w = walls[i];
      ctx.fillStyle = COL_WALL_GLOW;
      ctx.fillRect(w.x - 3, w.y - 3, w.w + 6, w.h + 6);
      ctx.fillStyle = COL_WALL;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      // Stripe pattern
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      for (var s = 0; s < w.h; s += 6) {
        ctx.fillRect(w.x, w.y + s, w.w, 2);
      }
    }

    // Player (packet)
    if (state !== "dead" || flashTimer % 2 === 0) {
      ctx.fillStyle = COL_PLAYER_GLOW;
      ctx.fillRect(player.x - 3, player.y - 3, player.w + 6, player.h + 6);
      ctx.fillStyle = COL_PLAYER;
      ctx.fillRect(player.x, player.y, player.w, player.h);
      // Packet detail
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(player.x + 2, player.y + 3, player.w - 4, 2);
      ctx.fillRect(player.x + 2, player.y + 8, player.w - 4, 2);
      ctx.fillRect(player.x + 2, player.y + 13, 6, 2);
    }

    // Particles
    for (var j = 0; j < particles.length; j++) {
      var p = particles[j];
      ctx.globalAlpha = p.life / 35;
      ctx.fillStyle = COL_PARTICLE;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    ctx.globalAlpha = 1;

    // Flash on death
    if (flashTimer > 0) {
      ctx.fillStyle = "rgba(248,113,113,0.1)";
      ctx.fillRect(0, 0, W, H);
      flashTimer--;
    }

    // Idle / Dead overlay
    if (state === "idle") {
      ctx.fillStyle = COL_PLAYER;
      ctx.font = "bold 16px monospace";
      ctx.textAlign = "center";
      ctx.fillText("PACKET SURFER", W/2, H/2 - 10);
      ctx.fillStyle = COL_DIM;
      ctx.font = "12px monospace";
      ctx.fillText("dodge the firewalls", W/2, H/2 + 10);
    }
    if (state === "dead") {
      ctx.fillStyle = COL_WALL;
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "center";
      ctx.fillText("BLOCKED", W/2, H/2 - 6);
      ctx.fillStyle = COL_DIM;
      ctx.font = "12px monospace";
      ctx.fillText("press space to retry", W/2, H/2 + 14);
    }
  }

  function loop() {
    update(); draw(); requestAnimationFrame(loop);
  }

  document.addEventListener("keydown", function(e) {
    if (e.code === "Space") { e.preventDefault(); jump(); }
  });
  c.addEventListener("click", jump);

  loop();
})();
<\/script>
</body>
</html>`;


// ─── Autocomplete ───

function highlightMatch(text, query) {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    text.slice(0, idx) +
    "<mark>" +
    text.slice(idx, idx + query.length) +
    "</mark>" +
    text.slice(idx + query.length)
  );
}

function showAutocomplete(entries, query) {
  autocompleteList.innerHTML = "";
  acItems = entries;
  acSelectedIndex = -1;

  if (entries.length === 0) {
    hideAutocomplete();
    return;
  }

  entries.forEach(function (entry, i) {
    const li = document.createElement("li");
    const displayUri = formatUri(entry.uri);

    li.innerHTML =
      '<span class="ac-icon"><svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M6 2H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V6" stroke="currentColor" stroke-width="1.2"/><path d="M9 1h6v6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><path d="M15 1L8 8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg></span>' +
      '<span class="ac-uri">' +
      highlightMatch(displayUri, query) +
      "</span>" +
      '<span class="ac-visits">' +
      entry.visitCount +
      (entry.visitCount === 1 ? " visit" : " visits") +
      "</span>";

    li.addEventListener("mousedown", function (e) {
      e.preventDefault(); // prevent blur
      hideAutocomplete();
      urlInput.value = displayUri;
      navigate(entry.uri);
    });

    li.addEventListener("mouseenter", function () {
      acSelectedIndex = i;
      updateAcSelection();
    });

    autocompleteList.appendChild(li);
  });

  autocompleteList.classList.add("visible");
}

function hideAutocomplete() {
  autocompleteList.classList.remove("visible");
  autocompleteList.innerHTML = "";
  acItems = [];
  acSelectedIndex = -1;
}

function updateAcSelection() {
  var items = autocompleteList.querySelectorAll("li");
  items.forEach(function (item, i) {
    item.classList.toggle("selected", i === acSelectedIndex);
  });
}

async function fetchAutocomplete(query) {
  if (!query || query.length < 1) {
    hideAutocomplete();
    return;
  }
  try {
    var results = await window.mcp2web.searchHistory(query);
    if (results && results.length > 0) {
      showAutocomplete(results.slice(0, 8), query);
    } else {
      hideAutocomplete();
    }
  } catch (err) {
    // silently ignore
  }
}

urlInput.addEventListener("input", function () {
  clearTimeout(acDebounceTimer);
  var val = urlInput.value.trim();
  acDebounceTimer = setTimeout(function () {
    fetchAutocomplete(val);
  }, 80);
});

urlInput.addEventListener("keydown", function (e) {
  if (autocompleteList.classList.contains("visible")) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      acSelectedIndex = Math.min(acSelectedIndex + 1, acItems.length - 1);
      updateAcSelection();
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      acSelectedIndex = Math.max(acSelectedIndex - 1, -1);
      updateAcSelection();
      return;
    }
    if (e.key === "Enter" && acSelectedIndex >= 0) {
      e.preventDefault();
      var selected = acItems[acSelectedIndex];
      hideAutocomplete();
      urlInput.value = formatUri(selected.uri);
      navigate(selected.uri);
      return;
    }
    if (e.key === "Escape") {
      hideAutocomplete();
      return;
    }
  }

  if (e.key === "Enter") {
    hideAutocomplete();
    var raw = urlInput.value.trim();
    if (raw) {
      var uri = ensureUri(raw);
      navigate(uri);
    }
  }
});

urlInput.addEventListener("focus", function () {
  setTimeout(function () {
    urlInput.select();
  }, 0);
  // Show recent history on focus if input is empty or has content
  var val = urlInput.value.trim();
  if (val) {
    fetchAutocomplete(val);
  }
});

urlInput.addEventListener("blur", function () {
  // Delay to allow mousedown on autocomplete items
  setTimeout(hideAutocomplete, 150);
});

// Close autocomplete on outside click
document.addEventListener("click", function (e) {
  if (!e.target.closest("#address-bar")) {
    hideAutocomplete();
  }
});

// ─── Connection ───

async function connect() {
  try {
    setStatus("Connecting\u2026");
    connectLabel.textContent = "Connecting\u2026";
    await window.mcp2web.connect();
    connected = true;
    connectLabel.textContent = "Disconnect";
    connectBtn.classList.add("connected");
    setStatus("Connected", "connected");
    await loadResources();
    await loadTools();
  } catch (err) {
    showOfflinePage("Connection failed — " + err.message);
    setStatus("Connection failed: " + err.message, "error");
    connectLabel.textContent = "Retry";
    console.error("Connect error:", err);
  }
}

async function disconnect() {
  try {
    await window.mcp2web.disconnect();
  } catch (err) {
    console.error("Disconnect error:", err);
  }
  connected = false;
  connectLabel.textContent = "Connect";
  connectBtn.classList.remove("connected");
  resourceList.innerHTML = "";
  toolList.innerHTML = "";
  sidebar.classList.remove("sidebar-has-content");
  setStatus("Disconnected");
  statusUri.textContent = "";

  welcomeScreen.classList.remove("hidden");
  contentFrame.classList.remove("visible");
  contentFrame.srcdoc = "";
  navHistory = [];
  historyIndex = -1;
  updateNavButtons();
}

async function loadResources() {
  try {
    const resources = await window.mcp2web.listResources();
    resourceList.innerHTML = "";
    if (resources && resources.length > 0) {
      sidebar.classList.add("sidebar-has-content");
      resources.forEach(function (res) {
        const li = document.createElement("li");
        li.textContent = res.name || res.uri;
        li.title = res.uri;
        li.addEventListener("click", function () {
          navigate(res.uri);
        });
        resourceList.appendChild(li);
      });
    }
  } catch (err) {
    console.error("Failed to load resources:", err);
  }
}

async function loadTools() {
  try {
    const tools = await window.mcp2web.listTools();
    toolList.innerHTML = "";
    if (tools && tools.length > 0) {
      sidebar.classList.add("sidebar-has-content");
      tools.forEach(function (tool) {
        const li = document.createElement("li");
        li.textContent = tool.name;
        li.title = tool.description || tool.name;
        toolList.appendChild(li);
      });
    }
  } catch (err) {
    console.error("Failed to load tools:", err);
  }
}

// ─── Navigation ───

async function navigate(uri, skipHistory) {
  if (!connected) {
    showOfflinePage("Not connected to any server");
    setStatus("Not connected", "error");
    return;
  }
  hideAutocomplete();
  try {
    urlInput.value = formatUri(uri);
    statusUri.textContent = uri;
    setStatus("Loading\u2026");
    contentArea.classList.add("loading");

    const contents = await window.mcp2web.readResource(uri);
    contentArea.classList.remove("loading");

    if (contents && contents.length > 0 && contents[0].text) {
      const html = BRIDGE_SCRIPT + contents[0].text;
      showContent();
      contentFrame.srcdoc = html;
      setStatus("Ready", "connected");
      if (!skipHistory) pushHistory(uri);
    } else {
      showOfflinePage("Empty response from server");
      setStatus("Empty response", "error");
    }

    const items = resourceList.querySelectorAll("li");
    items.forEach(function (item) {
      item.classList.toggle("active", item.title === uri);
    });
  } catch (err) {
    contentArea.classList.remove("loading");
    showOfflinePage(err.message || "Failed to reach server");
    setStatus("Error: " + err.message, "error");
    console.error("Navigate error:", err);
  }
}

async function callTool(name, args) {
  if (!connected) {
    setStatus("Not connected", "error");
    return;
  }
  try {
    setStatus("Calling " + name + "\u2026");
    contentArea.classList.add("loading");
    const result = await window.mcp2web.callTool(name, args);
    contentArea.classList.remove("loading");

    if (result && result.content) {
      for (var i = 0; i < result.content.length; i++) {
        var item = result.content[i];
        if (item.type === "text" && item.text) {
          var html = BRIDGE_SCRIPT + item.text;
          showContent();
          contentFrame.srcdoc = html;
          setStatus("Ready", "connected");
          return;
        }
      }
    }
    setStatus("No displayable content", "error");
  } catch (err) {
    contentArea.classList.remove("loading");
    setStatus("Tool error: " + err.message, "error");
    console.error("Tool call error:", err);
  }
}

// ─── Event Listeners ───

window.addEventListener("message", function (event) {
  if (event.data && event.data.type === "navigate") {
    navigate(event.data.uri);
  } else if (event.data && event.data.type === "tool-call") {
    callTool(event.data.tool, event.data.args);
  }
});

backBtn.addEventListener("click", function () {
  if (historyIndex > 0) {
    historyIndex--;
    updateNavButtons();
    navigate(navHistory[historyIndex], true);
  }
});

forwardBtn.addEventListener("click", function () {
  if (historyIndex < navHistory.length - 1) {
    historyIndex++;
    updateNavButtons();
    navigate(navHistory[historyIndex], true);
  }
});

goBtn.addEventListener("click", function () {
  var raw = urlInput.value.trim();
  if (raw) {
    hideAutocomplete();
    var uri = ensureUri(raw);
    navigate(uri);
  }
});

connectBtn.addEventListener("click", function () {
  if (connected) {
    disconnect();
  } else {
    connect();
  }
});

// Auto-connect on load
connect();
