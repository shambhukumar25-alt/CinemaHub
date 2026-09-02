/*******************************************************
 * CINEMAHUB CONFIG & API LAYER (Universal Multi-Platform)
 *******************************************************/

// 1. Vite / Bundler Environment Variable Check
// const ENV_URL = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_URL) 
//   ? import.meta.env.VITE_API_URL 
//   : null;

// // 2. Direct Fallback URL (kisi bhi hosting platform par bina server ke chalne ke liye)

// // Final API Endpoint Selection
// const API_URL = ENV_URL || FALLBACK_URL;
// Builder build ke waqt iski jagah "/api/proxy" likh dega
const API_URL = import.meta.env.VITE_API_URL || "/api/proxy";

// Global access ke liye (taki callApi ise use kare)
window.API_URL = API_URL;
const b = API_URL; 


function getToken() {
  return localStorage.getItem("cinemahub_token");
}

function getUser() {
  const u = localStorage.getItem("cinemahub_user");
  return u ? JSON.parse(u) : null;
}

function setSession(token, user) {
  localStorage.setItem("cinemahub_token", token);
  localStorage.setItem("cinemahub_user", JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem("cinemahub_token");
  localStorage.removeItem("cinemahub_user");
}

function isAdmin() {
  const u = getUser();
  return u && String(u.role || "").toLowerCase() === "admin";
}

/*******************************************************
 * CACHE LAYER (IndexedDB + LocalStorage)
 *******************************************************/
const CACHE_PREFIX = "cinemahub_cache_";
const DEFAULT_CACHE_TTL = 5 * 60 * 1000;
const MIN_REVALIDATE_GAP = 15 * 1000;

const IDB_ACTIONS = new Set(["movies", "series"]);
const CACHEABLE_ACTIONS = IDB_ACTIONS;

const CACHE_INVALIDATION_MAP = {
  add_movie: ["movies"],
  delete_movie: ["movies"],
  add_series: ["series"],
  delete_series: ["series"]
};

const pendingRequests = new Map();
const revalidateInFlight = new Set();

function _cacheKey(action, payload) {
  return `${CACHE_PREFIX}${action}_${JSON.stringify(payload || {})}`;
}

/* ---------- IndexedDB Wrapper ---------- */
const IDB_NAME = "cinemahub_idb";
const IDB_VERSION = 1;
const IDB_STORE = "kv";
let _idbPromise = null;

function _openIdb() {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  if (_idbPromise) return _idbPromise;
  _idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
  return _idbPromise;
}

async function _idbGet(key) {
  const db = await _openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

async function _idbSet(key, entry) {
  const db = await _openIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({ key, ...entry });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
}

async function _idbDeletePrefix(prefix) {
  const db = await _openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      const req = store.openCursor();
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          if (String(cursor.key).startsWith(prefix)) cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => resolve();
    } catch (e) {
      resolve();
    }
  });
}

async function _idbClearAll() {
  const db = await _openIdb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).clear();
  } catch (e) {
    // ignore
  }
}

/* ---------- Cache Read/Write ---------- */
async function _readCache(action, key) {
  if (IDB_ACTIONS.has(action)) {
    return await _idbGet(key);
  }
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

async function _writeCache(action, key, data, ttl) {
  const entry = { data, ts: Date.now(), ttl };
  if (IDB_ACTIONS.has(action)) {
    await _idbSet(key, entry);
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify({ key, ...entry }));
  } catch (e) {
    console.warn("Cache write skipped:", e.message);
  }
}

async function _invalidateCache(action) {
  if (IDB_ACTIONS.has(action)) {
    await _idbDeletePrefix(`${CACHE_PREFIX}${action}_`);
    return;
  }
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith(`${CACHE_PREFIX}${action}_`))
      .forEach(k => localStorage.removeItem(k));
  } catch (e) {
    // ignore
  }
}

function clearApiCache() {
  _idbClearAll();
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith(CACHE_PREFIX))
      .forEach(k => localStorage.removeItem(k));
  } catch (e) {
    // ignore
  }
}

function _hashPayload(obj) {
  const str = JSON.stringify(obj);
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return String(h);
}

/*******************************************************
 * UNIVERSAL REQUEST HANDLER
 *******************************************************/
async function _requestApi(action, payload, method) {
  const bodyData = JSON.stringify({ action, token: getToken(), ...payload });

  try {
    let res;
    if (method === "GET") {
      const q = new URLSearchParams({ action, ...payload }).toString();
      res = await fetch(`${API_URL}?${q}`, { method: "GET", redirect: "follow" });
    } else {
      // Direct Apps Script POST requests require text/plain to prevent CORS preflight issues
      res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: bodyData,
        redirect: "follow"
      });
    }

    const text = await res.text();

    if (text.trim().startsWith("<!DOCTYPE") || text.trim().startsWith("<html")) {
      console.error("HTML Response:", text);
      throw new Error("API Route ne JSON ki jagah HTML response diya hai.");
    }

    return JSON.parse(text);
  } catch (err) {
    console.error("Fetch Error Detail:", err);
    throw err;
  }
}

async function _revalidateInBackground(action, payload, key, ttl, dedupeKey, onUpdate) {
  if (revalidateInFlight.has(dedupeKey)) return;
  revalidateInFlight.add(dedupeKey);

  try {
    const fresh = await _requestApi(action, payload, "GET");
    if (fresh && fresh.status === "success") {
      const existing = await _readCache(action, key);
      const changed = !existing || _hashPayload(existing.data) !== _hashPayload(fresh);

      await _writeCache(action, key, fresh, ttl);

      if (changed) {
        if (typeof onUpdate === "function") onUpdate(fresh);
        window.dispatchEvent(new CustomEvent("cinemahub:cache-update", {
          detail: { action, payload, data: fresh }
        }));
      }
    }
  } catch (e) {
    console.warn("Background refresh failed for", action, e.message);
  } finally {
    revalidateInFlight.delete(dedupeKey);
  }
}

async function callApi(action, payload = {}, method = "POST", options = {}) {
  const ttl = options.ttl || DEFAULT_CACHE_TTL;
  const isCacheable = method === "GET" && CACHEABLE_ACTIONS.has(action);
  const key = _cacheKey(action, payload);

  if (isCacheable && !options.forceRefresh) {
    const cached = await _readCache(action, key);
    if (cached) {
      const dedupeKey = `GET_${action}_${JSON.stringify(payload)}`;
      if (Date.now() - cached.ts >= MIN_REVALIDATE_GAP) {
        _revalidateInBackground(action, payload, key, ttl, dedupeKey, options.onUpdate);
      }
      return cached.data;
    }
  }

  const dedupeKey = `${method}_${action}_${JSON.stringify(payload)}`;
  if (pendingRequests.has(dedupeKey)) {
    return pendingRequests.get(dedupeKey);
  }

  const requestPromise = (async () => {
    try {
      const result = await _requestApi(action, payload, method);

      if (isCacheable && result && result.status === "success") {
        await _writeCache(action, key, result, ttl);
      }

      if (result && result.status === "success" && CACHE_INVALIDATION_MAP[action]) {
        CACHE_INVALIDATION_MAP[action].forEach(a => _invalidateCache(a));
      }

      return result;
    } catch (err) {
      console.error("API Error:", err);

      if (isCacheable) {
        const stale = await _readCache(action, key);
        if (stale && stale.data) {
          return stale.data;
        }
      }

      return { status: "error", message: err.message };
    } finally {
      pendingRequests.delete(dedupeKey);
    }
  })();

  pendingRequests.set(dedupeKey, requestPromise);
  return requestPromise;
}

// Toast Notifications
function showToast(msg, type = "info") {
  let box = document.getElementById("toast-box");
  if (!box) {
    box = document.createElement("div");
    box.id = "toast-box";
    box.style.cssText = "position:fixed;bottom:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;";
    document.body.appendChild(box);
  }
  const t = document.createElement("div");
  t.style.cssText = `background:#1a1d29;color:#fff;padding:12px 18px;border-radius:6px;border-left:4px solid ${type === 'success' ? '#10b981' : '#e50914'};box-shadow:0 10px 25px rgba(0,0,0,0.8);font-size:0.9rem;font-family:sans-serif;`;
  t.innerText = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

/*******************************************************
 * HELPERS & AUTHENTICATION
 *******************************************************/
async function registerAccount(name, email, phone, password) {
  const result = await callApi("register", { name, email, phone, password });
  if (result.status === "success" && result.otpRequired) {
    showToast(result.message, "success");
  } else if (result.status === "error") {
    showToast(result.message, "error");
  }
  return result;
}

async function verifyOtp(email, otp) {
  const result = await callApi("verify_otp", { email, otp });
  if (result.status === "success") {
    setSession(result.token, result.user);
    showToast(result.message, "success");
  } else {
    showToast(result.message, "error");
  }
  return result;
}

async function resendOtp(email) {
  const result = await callApi("resend_otp", { email });
  showToast(result.message, result.status === "success" ? "success" : "error");
  return result;
}

async function requireLogin() {
  const token = getToken();
  if (!token) {
    saveCurrentPageAndRedirect();
    return false;
  }
  const result = await callApi("get_user");
  if (!result || result.status !== "success" || !result.user) {
    clearSession();
    saveCurrentPageAndRedirect();
    return false;
  }
  localStorage.setItem("cinemahub_user", JSON.stringify(result.user));
  return true;
}

function saveCurrentPageAndRedirect() {
  const currentPage = window.location.pathname + window.location.search + window.location.hash;
  if (currentPage && !currentPage.toLowerCase().includes("index.html")) {
    sessionStorage.setItem("cinemahub_return_url", currentPage);
  }
  window.location.replace("index.html");
}

(function () {
  const path = window.location.pathname.toLowerCase();
  if (path.includes("index.html") || path === "/" || path === "") {
    return;
  }
  document.addEventListener("DOMContentLoaded", async function () {
    try {
      await requireLogin();
    } catch (error) {
      console.error("Login protection error:", error);
      clearSession();
      saveCurrentPageAndRedirect();
    }
  });
})();

// Global Bindings
window.API_URL = API_URL;
window.getToken = getToken;
window.getUser = getUser;
window.setSession = setSession;
window.clearSession = clearSession;
window.isAdmin = isAdmin;
window.callApi = callApi;
window.clearApiCache = clearApiCache;
window.showToast = showToast;
window.registerAccount = registerAccount;
window.verifyOtp = verifyOtp;
window.resendOtp = resendOtp;
window.requireLogin = requireLogin;
window.saveCurrentPageAndRedirect = saveCurrentPageAndRedirect;



// Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js")
      .catch((error) => {
        console.error("Service Worker registration failed:", error);
      });
  });
}
