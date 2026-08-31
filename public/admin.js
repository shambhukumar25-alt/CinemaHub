document.addEventListener("DOMContentLoaded", async () => {
  const loggedIn = await requireLogin();

  if (!loggedIn) {
    return;
  }

  if (!isAdmin()) {
    alert("Admin Access Required!");
    window.location.replace("home.html");
    return;
  }

  await loadAdminData();
});

/* =========================================================
   1. GLOBAL TAB SWITCHING (FIXES REFERENCE ERROR)
========================================================= */
function switchTab(tab, btn) {
  // Clear active classes from all buttons
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
  // Clear active classes from all panels
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));

  // Add active class to selected elements
  if (btn) {
    btn.classList.add("active");
  } else if (window.event && window.event.currentTarget) {
    window.event.currentTarget.classList.add("active");
  } else {
    const defaultBtn = document.querySelector(`[onclick*="'${tab}'"]`);
    if (defaultBtn) defaultBtn.classList.add("active");
  }

  const panel = document.getElementById(`panel-${tab}`) || document.getElementById(tab);
  if (panel) {
    panel.classList.add("active");
  }
}

// Global scope window assignment for HTML onclick attributes
window.switchTab = switchTab;

/* =========================================================
   2. ADMIN DATA LOADING
========================================================= */
async function loadAdminData() {
  const mRes = await callApi("movies", {}, "GET");
  if (mRes && mRes.status === "success" && Array.isArray(mRes.data)) {
    document.getElementById("tbl-movies").innerHTML = mRes.data.map(m => {
      const targetId = m.id || m._id || m.movieId;
      return `
        <tr>
          <td><img src="${m.imageURL || m.bannerImageURL || ''}" loading="lazy" decoding="async" style="width:32px;height:45px;object-fit:cover;border-radius:4px;"></td>
          <td><strong>${m.name || 'Untitled'}</strong></td>
          <td>${m.genre || '-'}</td>
          <td>${m.year || '-'}</td>
          <td><button class="btn btn-sm btn-danger" onclick="delMovie('${targetId}')"><i class="fa-solid fa-trash"></i></button></td>
        </tr>
      `;
    }).join("");
  }

  const sRes = await callApi("series", {}, "GET");
  if (sRes && sRes.status === "success" && Array.isArray(sRes.data)) {
    document.getElementById("tbl-series").innerHTML = sRes.data.map(s => {
      const targetId = s.id || s._id || s.seriesId;
      return `
        <tr>
          <td><img src="${s.imageURL || s.bannerImageURL || ''}" loading="lazy" decoding="async" style="width:32px;height:45px;object-fit:cover;border-radius:4px;"></td>
          <td><strong>${s.name || 'Untitled'}</strong></td>
          <td>${s.genre || '-'}</td>
          <td><button class="btn btn-sm btn-danger" onclick="delSeries('${targetId}')"><i class="fa-solid fa-trash"></i></button></td>
        </tr>
      `;
    }).join("");

    const epSeriesDropdown = document.getElementById("ep-series");
    if (epSeriesDropdown) {
      epSeriesDropdown.innerHTML = `<option value="">-- Select Series --</option>` + sRes.data.map(s => {
        const targetId = s.id || s._id || s.seriesId;
        return `<option value="${targetId}">${s.name}</option>`;
      }).join("");
    }
  }

  fetchUsers();
}

/* =========================================================
   3. ADD ACTIONS
========================================================= */
async function addMovie(e) {
  e.preventDefault();
  const btn = document.getElementById("btn-save-m");
  btn.disabled = true; 
  btn.innerText = "Publishing...";

  const res = await callApi("add_movie", {
    name: document.getElementById("m-name").value,
    imageURL: document.getElementById("m-img").value,
    bannerImageURL: document.getElementById("m-banner").value,
    videoURL: document.getElementById("m-vid").value,
    trailerURL: document.getElementById("m-trailer").value,
    genre: document.getElementById("m-genre").value,
    year: document.getElementById("m-year").value,
    quality: document.getElementById("m-quality").value
  });
  
  btn.disabled = false; 
  btn.innerText = "Publish Movie";

  if (res && res.status === "success") {
    showToast("Movie Added Successfully!", "success");
    e.target.reset();
    loadAdminData();
  } else {
    showToast((res && res.message) || "Failed to add movie", "error");
  }
}

async function addSeries(e) {
  e.preventDefault();
  const res = await callApi("add_series", {
    name: document.getElementById("s-name").value,
    imageURL: document.getElementById("s-img").value,
    bannerImageURL: document.getElementById("s-banner").value,
    genre: document.getElementById("s-genre").value,
    year: document.getElementById("s-year").value
  });
  
  if (res && res.status === "success") {
    showToast("Web Series Added!", "success");
    e.target.reset();
    loadAdminData();
  } else {
    showToast((res && res.message) || "Failed to add series", "error");
  }
}

async function addEpisode(e) {
  e.preventDefault();
  const res = await callApi("add_episode", {
    seriesId: document.getElementById("ep-series").value,
    seasonNumber: document.getElementById("ep-season").value,
    episodeNumber: document.getElementById("ep-num").value,
    name: document.getElementById("ep-title").value,
    videoURL: document.getElementById("ep-vid").value,
    imageURL: document.getElementById("ep-img").value
  });

  if (res && res.status === "success") {
    showToast("Episode & Video URL Saved!", "success");
    e.target.reset();
  } else {
    showToast((res && res.message) || "Failed to add episode", "error");
  }
}

/* =========================================================
   4. DELETE ACTIONS
========================================================= */
async function delMovie(movieId) {
  if (!confirm("Delete this movie?")) return;
  const res = await callApi("delete_movie", { movieId, id: movieId });
  if (res && res.status === "success") {
    showToast("Movie deleted", "success");
    loadAdminData();
  }
}

async function delSeries(seriesId) {
  if (!confirm("Delete series & episodes?")) return;
  const res = await callApi("delete_series", { seriesId, id: seriesId });
  if (res && res.status === "success") {
    showToast("Series deleted", "success");
    loadAdminData();
  }
}

/* =========================================================
   5. USER MANAGEMENT
========================================================= */
async function fetchUsers() {
  const res = await callApi("get_users");
  const tblUsers = document.getElementById("tbl-users");
  
  if (tblUsers && res && res.status === "success" && Array.isArray(res.data)) {
    tblUsers.innerHTML = res.data.map(u => {
      const uId = u.userId || u.id || u._id;
      return `
        <tr>
          <td><strong>${u.name || 'User'}</strong></td>
          <td>${u.email || '-'}</td>
          <td>${u.role || 'user'}</td>
          <td>${u.status || 'active'}</td>
          <td>
            ${String(u.role).toLowerCase() !== 'admin' ? `
              <button class="btn btn-sm ${u.status === 'active' ? 'btn-danger' : 'btn-red'}" onclick="toggleUser('${uId}', '${u.status === 'active' ? 'inactive' : 'active'}')">
                ${u.status === 'active' ? 'Block' : 'Unblock'}
              </button>
            ` : 'Admin'}
          </td>
        </tr>
      `;
    }).join("");
  }
}

async function toggleUser(userId, status) {
  const res = await callApi("update_user_status", { userId, id: userId, status });
  if (res && res.status === "success") {
    showToast("User status updated", "success");
    fetchUsers();
  }
}

// Functions Global Registration
window.addMovie = addMovie;
window.addSeries = addSeries;
window.addEpisode = addEpisode;
window.delMovie = delMovie;
window.delSeries = delSeries;
window.toggleUser = toggleUser;