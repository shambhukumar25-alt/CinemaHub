let moviesList = [];
let seriesList = [];
let heroItem = null;

// Current filter/search state — background cache-updates re-apply this,
// instead of blindly re-rendering the unfiltered list
const viewState = { genre: "all", query: "" };

document.addEventListener("DOMContentLoaded", async () => {
  const loggedIn = await requireLogin();

  if (!loggedIn) {
    return;
  }

  setupNavbar();
  renderUserPill();
  await loadContent();
  setupCacheUpdateListener();
});

// Auto-hiding navbar + DOUBLE CLICK FOR ADMIN LOGIN
function setupNavbar() {
  let lastY = window.scrollY;
  const nav = document.getElementById("navbar");

  window.addEventListener("scroll", () => {
    if (window.scrollY > lastY && window.scrollY > 100) {
      nav.classList.add("navbar-hidden");
    } else {
      nav.classList.remove("navbar-hidden");
    }
    lastY = window.scrollY;
  });

  // 👑 NAVBAR DOUBLE CLICK -> OPENS ADMIN LOGIN!
  nav.addEventListener("dblclick", (e) => {
    e.preventDefault();
    if (isAdmin()) {
      window.location.href = "admin.html";
    } else {
      document.getElementById("admin-login-modal").classList.add("open");
    }
  });
}

function renderUserPill() {
  const u = getUser();
  if (u) {
    document.getElementById("user-initial").innerText = (u.name || "U").charAt(0).toUpperCase();
    document.getElementById("user-display").innerText = u.name || "User";
    document.getElementById("menu-name").innerText = u.name || "User";
    document.getElementById("menu-email").innerText = u.email || "";

    if (isAdmin()) {
      document.getElementById("admin-badge").style.display = "inline-block";
      document.getElementById("menu-admin-btn").style.display = "flex";
    }
  }
}

function toggleProfileMenu(e) {
  e.stopPropagation();
  document.getElementById("profile-dropdown").classList.toggle("open");
}
document.addEventListener("click", () => {
  const d = document.getElementById("profile-dropdown");
  if (d) d.classList.remove("open");
});

// Pehli load — cache turant milta hai to UI turant bharti hai, background refresh silently ho jata hai.
// (SWR logic config.js ke callApi ke andar hai, yahan kuch alag se karne ki zaroorat nahi)
async function loadContent() {
  const mRes = await callApi("movies", {}, "GET");
  if (mRes.status === "success" && mRes.data) {
    moviesList = mRes.data;
    applyCurrentView();
  }

  const sRes = await callApi("series", {}, "GET");
  if (sRes.status === "success" && sRes.data) {
    seriesList = sRes.data;
    applyCurrentView({ skipMovies: true });
  }
}

// Background me nayi/badli hui movies/series aayein to yahan pakdo aur
// existing filter/search state ke saath dobara render karo — koi page reload nahi
function setupCacheUpdateListener() {
  window.addEventListener("cinemahub:cache-update", (e) => {
    const { action, data } = e.detail || {};
    if (!data || data.status !== "success") return;

    if (action === "movies") {
      moviesList = data.data || [];
      applyCurrentView({ skipSeries: true });
    } else if (action === "series") {
      seriesList = data.data || [];
      applyCurrentView({ skipMovies: true });
    }
  });
}

// Filter/search state ko current data par dobara apply karta hai.
// diffRenderGrid ke wajah se sirf naye/badle hue cards hi DOM me touch hote hain.
function applyCurrentView(opts = {}) {
  const g = viewState.genre;
  const q = viewState.query.trim().toLowerCase();

  if (!opts.skipMovies) {
    let list = moviesList;
    if (g !== "all") list = list.filter(m => (m.genre || "").toLowerCase().includes(g.toLowerCase()));
    if (q) list = list.filter(m => (m.name || "").toLowerCase().includes(q) || (m.genre || "").toLowerCase().includes(q));
    renderMovies(list);
    if (!q && g === "all") setupHero(moviesList);
  }

  if (!opts.skipSeries) {
    let list = seriesList;
    if (g !== "all") list = list.filter(s => (s.genre || "").toLowerCase().includes(g.toLowerCase()));
    if (q) list = list.filter(s => (s.name || "").toLowerCase().includes(q) || (s.genre || "").toLowerCase().includes(q));
    renderSeries(list);
  }
}

function setupHero(list) {
  const next = list.find(m => m.featured) || list[0];
  if (!next) return;

  // Same item, same data -> skip re-render entirely (no image flash/reload)
  const nextHash = JSON.stringify(next);
  if (heroItem && heroItem.__hash === nextHash) return;
  next.__hash = nextHash;
  heroItem = next;

  const targetId = heroItem.id || heroItem._id || heroItem.movieId;

  document.getElementById("hero-bg").style.backgroundImage = `url('${heroItem.bannerImageURL || heroItem.imageURL}')`;
  document.getElementById("hero-title").innerText = heroItem.name || "";
  document.getElementById("hero-genre").innerText = heroItem.genre || "Action • Thriller";
  document.getElementById("hero-desc").innerText = heroItem.description || "Stream this blockbuster now.";
  document.getElementById("hero-quality").innerText = heroItem.quality || "4K UHD";
  document.getElementById("hero-year").innerText = heroItem.year || "2024";

  document.getElementById("hero-play-btn").onclick = () => {
    window.location.href = `watch.html?id=${targetId}&type=movie`;
  };
  document.getElementById("hero-trailer-btn").onclick = () => {
    if (heroItem.trailerURL || heroItem.trailer_url || heroItem.trailer) {
      window.location.href = `watch.html?id=${targetId}&type=movie&trailer=1`;
    } else {
      showToast("Trailer not available", "info");
    }
  };
}

/* =========================================================
   SMART DIFF RENDER
   Poore grid ko har baar innerHTML se replace karne ke bajaye:
   - unchanged card -> DOM node as-is reuse (koi image reload/flicker nahi)
   - changed card -> sirf wahi node rebuild
   - naya card -> add; hataya gaya card -> remove
========================================================= */
function _hashItem(obj) {
  const str = JSON.stringify(obj);
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return String(h);
}

function diffRenderGrid(gridEl, list, keyField, cardHtmlFn, emptyText) {
  if (!list.length) {
    gridEl.innerHTML = `<p style="color:#9ca3af;">${emptyText}</p>`;
    return;
  }

  const existingNodes = new Map();
  Array.from(gridEl.children).forEach(child => {
    if (child.dataset && child.dataset.key) existingNodes.set(child.dataset.key, child);
  });

  const frag = document.createDocumentFragment();

  list.forEach(item => {
    const key = String(item[keyField] || item.id || item._id || item.movieId || item.seriesId);
    const hash = _hashItem(item);
    let node = existingNodes.get(key);

    if (node && node.dataset.hash === hash) {
      frag.appendChild(node); // unchanged -> reuse, no re-render
      return;
    }

    const wrap = document.createElement("div");
    wrap.innerHTML = cardHtmlFn(item);
    node = wrap.firstElementChild;
    node.dataset.key = key;
    node.dataset.hash = hash;
    frag.appendChild(node);
  });

  gridEl.innerHTML = "";
  gridEl.appendChild(frag);
}

function renderMovies(list) {
  const grid = document.getElementById("movies-grid");
  diffRenderGrid(grid, list, "id", (m) => {
    const mId = m.id || m._id || m.movieId;
    return `
      <div class="media-card" onclick="window.location.href='watch.html?id=${mId}&type=movie'">
        <div class="card-img"><img src="${m.imageURL || m.bannerImageURL || ''}" alt="${m.name || ''}" loading="lazy" decoding="async"></div>
        <div class="card-body">
          <h4 class="card-title">${m.name || ''}</h4>
          <div class="card-sub"><span>${m.year || ''}</span><span style="color:#06b6d4;">${m.quality || 'HD'}</span></div>
        </div>
      </div>
    `;
  }, "No movies available.");
}

function renderSeries(list) {
  const grid = document.getElementById("series-grid");
  diffRenderGrid(grid, list, "id", (s) => {
    const sId = s.id || s._id || s.seriesId;
    return `
      <div class="media-card" onclick="window.location.href='watch.html?id=${sId}&type=series'">
        <div class="card-img"><img src="${s.imageURL || s.bannerImageURL || ''}" alt="${s.name || ''}" loading="lazy" decoding="async"></div>
        <div class="card-body">
          <h4 class="card-title">${s.name || ''}</h4>
          <div class="card-sub"><span>${s.genre || 'Series'}</span><span style="color:#f59e0b;">${s.year || ''}</span></div>
        </div>
      </div>
    `;
  }, "No web series available.");
}

function handleSearch(q) {
  viewState.query = q || "";
  applyCurrentView();
}

function filterGenre(g, btn) {
  document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
  btn.classList.add("active");
  viewState.genre = g;
  applyCurrentView();
}

function goToAdmin() {
  window.location.href = "admin.html";
}

function closeAdminLogin() {
  document.getElementById("admin-login-modal").classList.remove("open");
}

async function handleAdminLogin(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-adm-login");
  btn.disabled = true; 
  btn.innerText = "Authenticating Admin...";

  const email = document.getElementById("adm-login-email").value;
  const password = document.getElementById("adm-login-pass").value;

  const res = await callApi("login", { email, password });
  btn.disabled = false; 
  btn.innerText = "Unlock Admin Console";

  if (res.status === "success" && String(res.user.role).toLowerCase() === "admin") {
    setSession(res.token, res.user);
    showToast("Admin Authenticated! Redirecting...", "success");
    setTimeout(() => { window.location.href = "admin.html"; }, 800);
  } else {
    showToast("Access Denied: Account is not an Admin!", "error");
  }
}

// CHANGE PASSWORD FUNCTIONS
function openChangePassModal() {
  const d = document.getElementById("profile-dropdown");
  if (d) d.classList.remove("open");
  document.getElementById("change-pass-modal").classList.add("open");
}

function closeChangePassModal() {
  document.getElementById("change-pass-modal").classList.remove("open");
}

async function handleChangePassword(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-cp-submit");
  btn.disabled = true; 
  btn.innerText = "Updating password...";

  const oldPassword = document.getElementById("cp-current-pass").value;
  const newPassword = document.getElementById("cp-new-pass").value;

  if (newPassword.length < 6) {
    showToast("New password must be at least 6 characters", "error");
    btn.disabled = false; 
    btn.innerText = "Update Password";
    return;
  }

  const res = await callApi("change_password", { oldPassword, newPassword });
  btn.disabled = false; 
  btn.innerText = "Update Password";

  if (res.status === "success") {
    showToast("Password changed successfully! Please login again.", "success");
    closeChangePassModal();
    clearSession();
    setTimeout(() => { window.location.href = "index.html"; }, 1200);
  } else {
    showToast(res.message || "Current password is incorrect!", "error");
  }
}

function logout() {
  clearSession();
  clearApiCache();
  showToast("Logged out", "info");
  setTimeout(() => { window.location.href = "index.html"; }, 500);
}

window.toggleProfileMenu = toggleProfileMenu;
window.goToAdmin = goToAdmin;
window.closeAdminLogin = closeAdminLogin;
window.handleAdminLogin = handleAdminLogin;
window.openChangePassModal = openChangePassModal;
window.closeChangePassModal = closeChangePassModal;
window.handleChangePassword = handleChangePassword;
window.logout = logout;
window.handleSearch = handleSearch;
window.filterGenre = filterGenre;
window.toggleProfileMenu = toggleProfileMenu;
