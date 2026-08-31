/*******************************************************
 * CINEMAHUB WATCH PLAYER (watch.js)
 * Modern Universal Video Player with:
 * - HTML5 / MP4 / WebM Native Playback
 * - HLS (.m3u8) Adaptive Streaming with Quality Levels
 * - YouTube Iframe API Player with Quality & Captions
 * - Vimeo SDK Player with Quality & Subtitles
 * - Auto-Next Episode & Countdown Overlay
 * - Skip Intro Detection & Button
 * - Watch Progress Save & Resume via callApi()
 * - Full Season & Episode Drawer Navigation
 * - Custom Controls, Speed, Quality, CC, Fullscreen, PiP
 * - Full Keyboard Shortcuts
 *******************************************************/

(function () {
  "use strict";

  /* =========================================================
     1. AUTHENTICATION & URL PARAMETERS
  ========================================================= */

  // Auth Guard
  if (typeof getToken === "function" && !getToken()) {
    window.location.href = "index.html";
    return;
  }

  const urlParams = new URLSearchParams(window.location.search);
  let contentId = urlParams.get("id") || "";
  let contentType = (urlParams.get("type") || "movie").toLowerCase();
  const isTrailer = urlParams.get("trailer") === "1";

  if (!contentId) {
    window.location.href = "home.html";
    return;
  }

  /* =========================================================
     2. DOM ELEMENTS REFERENCES
  ========================================================= */

  // Player Containers
  const playerContainer = document.getElementById("player-container");
  const videoStage = document.getElementById("video-stage") || document.querySelector(".video-stage");
  const nativePlayer = document.getElementById("native-player");
  const iframePlayer = document.getElementById("iframe-player");
  const vimeoContainer = document.getElementById("vimeo-container");

  // Loading & Error States
  const loadingEl = document.getElementById("player-loading");
  const loadingTextEl = document.getElementById("loading-text");
  const errorBox = document.getElementById("player-error");
  const errorMessageEl = document.getElementById("player-error-message");
  const retryBtn = document.getElementById("retry-btn");

  // Overlays & Interactive Prompts
  const centerPlayBtn = document.getElementById("center-play");
  const skipIntroBtn = document.getElementById("skip-intro-btn");
  const nextEpisodeOverlay = document.getElementById("next-episode-overlay");
  const nextOverlayTitle = document.getElementById("next-overlay-title");
  const cancelNextBtn = document.getElementById("cancel-next-btn");
  const playNextOverlayBtn = document.getElementById("play-next-overlay-btn");

  // Controls Elements
  const controlsBar = document.getElementById("player-controls");
  const progressContainer = document.getElementById("progress-container");
  const progressBuffer = document.getElementById("progress-buffer");
  const progressPlayed = document.getElementById("progress-played");
  const seekBar = document.getElementById("seek-bar");
  const playPauseBtn = document.getElementById("play-pause-btn");
  const back10Btn = document.getElementById("back10-btn");
  const forward10Btn = document.getElementById("forward10-btn");
  const muteBtn = document.getElementById("mute-btn");
  const volumeSlider = document.getElementById("volume-slider");
  const timeDisplay = document.getElementById("time-display");

  // Navigation & Dropdown Menus
  const prevEpisodeBtn = document.getElementById("prev-episode-btn");
  const nextEpisodeBtn = document.getElementById("next-episode-btn");
  const speedBtn = document.getElementById("speed-btn");
  const speedLabel = document.getElementById("speed-label");
  const speedMenu = document.getElementById("speed-menu");
  const qualityBtn = document.getElementById("quality-btn");
  const qualityLabel = document.getElementById("quality-label");
  const qualityMenu = document.getElementById("quality-menu");
  const ccBtn = document.getElementById("cc-btn");
  const ccMenu = document.getElementById("cc-menu");
  const pipBtn = document.getElementById("pip-btn");
  const topPipBtn = document.getElementById("top-pip-btn");
  const headerPipBtn = document.getElementById("header-pip-btn");
  const fullscreenBtn = document.getElementById("fullscreen-btn");
  const headerFullscreenBtn = document.getElementById("header-fullscreen-btn");

  // Resume Banner
  const resumeBox = document.getElementById("resume-box");
  const resumeTimeEl = document.getElementById("resume-time");
  const resumeBtn = document.getElementById("resume-btn");
  const restartBtn = document.getElementById("restart-btn");

  // Header & Meta Data Elements
  const backBtn = document.getElementById("back-btn");
  const watchTitleHeader = document.getElementById("watch-title-header");
  const playerTypeLabel = document.getElementById("player-type-label");
  const playerContentTitle = document.getElementById("player-content-title");
  const nowPlayingTitle = document.getElementById("now-playing-title");
  const contentTypeLabel = document.getElementById("content-type-label");
  const streamTitle = document.getElementById("stream-title");
  const streamQuality = document.getElementById("stream-quality");
  const streamYear = document.getElementById("stream-year");
  const streamDuration = document.getElementById("stream-duration");
  const streamLanguage = document.getElementById("stream-language");
  const streamDesc = document.getElementById("stream-desc");
  const streamType = document.getElementById("stream-type");
  const nextEpisodeBox = document.getElementById("next-episode-box");
  const nextEpisodeTitle = document.getElementById("next-episode-title");
  const playNextBtn = document.getElementById("play-next-btn");

  // Episodes Drawer
  const episodesDrawer = document.getElementById("episodes-drawer");
  const seriesNameSmall = document.getElementById("series-name-small");
  const episodeCount = document.getElementById("episode-count");
  const seasonSelector = document.getElementById("season-selector");
  const episodesScroll = document.getElementById("episodes-scroll");

  /* =========================================================
     3. PLAYER STATE VARIABLES
  ========================================================= */

  let hlsInstance = null;
  let ytPlayer = null;
  let vimeoPlayer = null;
  let dmPlayer = null;
  let ytProgressInterval = null;

  let currentPlayerType = null; // 'html5' | 'hls' | 'youtube' | 'vimeo'
  let currentVideoUrl = "";
  let currentItemData = null;
  let currentSeriesData = null;

  let currentDuration = 0;
  let introStart = 0;
  let introEnd = 0;
  let currentSubtitles = [];

  let seriesEpisodes = [];
  let currentEpisodeIndex = -1;
  let selectedSeason = "all";
  let autoNextEnabled = true;
  let autoNextTimer = null;
  let saveProgressTimer = null;
  let controlsHideTimer = null;

  let retryCallback = null;

  /* =========================================================
     4. UTILITY & HELPER FUNCTIONS
  ========================================================= */

  function safeNumber(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function get(obj, keys, fallback = "") {
    if (!obj) return fallback;
    for (const key of keys) {
      if (obj[key] !== undefined && obj[key] !== null && obj[key] !== "") {
        return obj[key];
      }
    }
    return fallback;
  }

  function timeLabel(seconds) {
    seconds = Math.max(0, Math.floor(safeNumber(seconds)));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function toast(message, type = "info") {
    if (typeof showToast === "function") {
      showToast(message, type);
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatTitle(item) {
    return get(
      item,
      ["name", "Name", "title", "Title", "movieName", "MovieName", "seriesName", "SeriesName", "episodeName", "EpisodeName"],
      "Untitled"
    );
  }

  function showLoading(text = "Loading video...") {
    if (loadingTextEl) loadingTextEl.textContent = text;
    if (loadingEl) loadingEl.classList.remove("hidden");
  }

  function hideLoading() {
    if (loadingEl) loadingEl.classList.add("hidden");
  }

  function showError(msg) {
    hideLoading();
    if (errorMessageEl) errorMessageEl.textContent = msg;
    if (errorBox) errorBox.classList.add("show");
  }

  function hideError() {
    if (errorBox) errorBox.classList.remove("show");
  }

  /* =========================================================
     5. VIDEO TYPE INFERENCE & URL PARSERS
  ========================================================= */
  function inferVideoType(url) {
    const u = String(url || "").trim().toLowerCase();

    if (u.includes("youtube.com") || u.includes("youtu.be")) {
      return "youtube";
    }

    if (u.includes("dailymotion.com") || u.includes("dai.ly")) {
      return "dailymotion";
    }

    if (u.includes("vimeo.com")) {
      return "vimeo";
    }

    if (u.includes(".m3u8")) {
      return "hls";
    }

    if (u.includes(".webm")) {
      return "webm";
    }

    if (u.includes(".mp4")) {
      return "mp4";
    }

    return "html5";
  }


  function getYouTubeId(url) {
    const value = String(url || "").trim();
    const patterns = [
      /youtube\.com\/watch\?v=([^&#]+)/i,
      /youtu\.be\/([^&#?]+)/i,
      /youtube\.com\/embed\/([^&#?]+)/i,
      /youtube\.com\/shorts\/([^&#?]+)/i
    ];
    for (const regex of patterns) {
      const match = value.match(regex);
      if (match && match[1]) return match[1];
    }
    return "";
  }

  function getDailymotionId(url) {
    const value = String(url || "").trim();

    const patterns = [
      /dailymotion\.com\/video\/([^_/?&#]+)/i,
      /dai\.ly\/([^_/?&#]+)/i
    ];

    for (const regex of patterns) {
      const match = value.match(regex);

      if (match && match[1]) {
        return match[1];
      }
    }

    // Agar database mein direct Dailymotion ID stored ho
    if (/^[a-zA-Z0-9]+$/.test(value)) {
      return value;
    }

    return "";
  }


  function getVimeoId(url) {
    const value = String(url || "").trim();
    const match = value.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    return match ? match[1] : "";
  }

  /* =========================================================
     6. GENERIC PLAYER GETTERS & ACTIONS
  ========================================================= */

  function getCurrentTime() {
    if (currentPlayerType === "html5" || currentPlayerType === "hls") {
      return nativePlayer ? safeNumber(nativePlayer.currentTime) : 0;
    }
    if (currentPlayerType === "youtube" && ytPlayer) {
      try {
        return safeNumber(ytPlayer.getCurrentTime());
      } catch (_) {
        return 0;
      }
    }
    if (currentPlayerType === "vimeo" && vimeoPlayer) {
      return safeNumber(vimeoPlayer._currentTime || 0);
    }
    if (currentPlayerType === "dailymotion" && dmPlayer) {
      return safeNumber(dmPlayer.currentTime || 0);
    }
    return 0;
  }

  async function getDuration() {
    if (currentPlayerType === "html5" || currentPlayerType === "hls") {
      return nativePlayer && Number.isFinite(nativePlayer.duration) && nativePlayer.duration > 0
        ? nativePlayer.duration
        : currentDuration;
    }
    if (currentPlayerType === "youtube" && ytPlayer) {
      try {
        const d = safeNumber(ytPlayer.getDuration());
        return d > 0 ? d : currentDuration;
      } catch (_) {
        return currentDuration;
      }
    }
    if (currentPlayerType === "vimeo" && vimeoPlayer) {
      try {
        const d = safeNumber(await vimeoPlayer.getDuration());
        return d > 0 ? d : currentDuration;
      } catch (_) {
        return currentDuration;
      }
    }
    if (currentPlayerType === "dailymotion" && dmPlayer) {
      const d = safeNumber(dmPlayer.duration);
      return d > 0 ? d : currentDuration;
    }
    return currentDuration;
  }

  function seekTo(seconds) {
    seconds = Math.max(0, safeNumber(seconds));
    if (currentDuration > 0) {
      seconds = Math.min(seconds, currentDuration);
    }

    if (currentPlayerType === "html5" || currentPlayerType === "hls") {
      if (nativePlayer) nativePlayer.currentTime = seconds;
      updateTimeUI();
      return;
    }

    if (currentPlayerType === "youtube" && ytPlayer) {
      try {
        ytPlayer.seekTo(seconds, true);
        updateTimeUI();
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "vimeo" && vimeoPlayer) {
      try {
        vimeoPlayer.setCurrentTime(seconds);
        vimeoPlayer._currentTime = seconds;
        updateTimeUI();
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "dailymotion" && dmPlayer) {
      try {
        dmPlayer.seek(seconds);
        updateTimeUI();
      } catch (_) { }
    }
  }

  async function togglePlay() {
    if (currentPlayerType === "html5" || currentPlayerType === "hls") {
      if (!nativePlayer) return;
      if (nativePlayer.paused) {
        try {
          await nativePlayer.play();
          updatePlayUI(true);
        } catch (_) { }
      } else {
        nativePlayer.pause();
        updatePlayUI(false);
      }
      return;
    }

    if (currentPlayerType === "youtube" && ytPlayer) {
      try {
        const state = ytPlayer.getPlayerState();
        if (state === (window.YT?.PlayerState?.PLAYING || 1)) {
          ytPlayer.pauseVideo();
          updatePlayUI(false);
        } else {
          ytPlayer.playVideo();
          updatePlayUI(true);
        }
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "vimeo" && vimeoPlayer) {
      try {
        const paused = await vimeoPlayer.getPaused();
        if (paused) {
          await vimeoPlayer.play();
          updatePlayUI(true);
        } else {
          await vimeoPlayer.pause();
          updatePlayUI(false);
        }
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "dailymotion" && dmPlayer) {
      try {
        if (dmPlayer._isPaused) {
          dmPlayer.play();
          updatePlayUI(true);
        } else {
          dmPlayer.pause();
          updatePlayUI(false);
        }
      } catch (_) { }
    }
  }

  async function toggleMute() {
    if (currentPlayerType === "html5" || currentPlayerType === "hls") {
      if (!nativePlayer) return;
      nativePlayer.muted = !nativePlayer.muted;
      updateVolumeUI(nativePlayer.muted ? 0 : nativePlayer.volume, nativePlayer.muted);
      return;
    }

    if (currentPlayerType === "youtube" && ytPlayer) {
      try {
        if (ytPlayer.isMuted()) {
          ytPlayer.unMute();
          updateVolumeUI(volumeSlider ? Number(volumeSlider.value) : 1, false);
        } else {
          ytPlayer.mute();
          updateVolumeUI(0, true);
        }
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "vimeo" && vimeoPlayer) {
      try {
        const vol = await vimeoPlayer.getVolume();
        if (vol > 0) {
          await vimeoPlayer.setVolume(0);
          updateVolumeUI(0, true);
        } else {
          await vimeoPlayer.setVolume(1);
          updateVolumeUI(1, false);
        }
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "dailymotion" && dmPlayer) {
      try {
        dmPlayer._isMuted = !dmPlayer._isMuted;
        if (dmPlayer._isMuted) {
          dmPlayer.setVolume(0);
          updateVolumeUI(0, true);
        } else {
          const currentVol = volumeSlider ? Number(volumeSlider.value) : 1;
          dmPlayer.setVolume(currentVol * 100);
          updateVolumeUI(currentVol, false);
        }
      } catch (_) { }
    }
  }

  function setVolume(vol) {
    vol = Math.max(0, Math.min(1, safeNumber(vol, 1)));
    if (volumeSlider) volumeSlider.value = vol;

    if (currentPlayerType === "html5" || currentPlayerType === "hls") {
      if (nativePlayer) {
        nativePlayer.volume = vol;
        nativePlayer.muted = vol === 0;
        updateVolumeUI(vol, nativePlayer.muted);
      }
      return;
    }

    if (currentPlayerType === "youtube" && ytPlayer) {
      try {
        if (vol === 0) {
          ytPlayer.mute();
        } else {
          ytPlayer.unMute();
          ytPlayer.setVolume(vol * 100);
        }
        updateVolumeUI(vol, vol === 0);
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "vimeo" && vimeoPlayer) {
      try {
        vimeoPlayer.setVolume(vol);
        updateVolumeUI(vol, vol === 0);
      } catch (_) { }
      return;
    }

    if (currentPlayerType === "dailymotion" && dmPlayer) {
      try {
        dmPlayer._isMuted = (vol === 0);
        dmPlayer.setVolume(vol * 100);
        updateVolumeUI(vol, vol === 0);
      } catch (_) { }
    }
  }

  function toggleFullscreen() {
    const target = videoStage || playerContainer || document.documentElement;
    if (!document.fullscreenElement) {
      if (target.requestFullscreen) {
        target.requestFullscreen().catch(() => { });
      } else if (target.webkitRequestFullscreen) {
        target.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => { });
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
  }

  async function togglePiP() {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (nativePlayer && nativePlayer.requestPictureInPicture) {
        await nativePlayer.requestPictureInPicture();
      }
    } catch (_) { }
  }

  /* =========================================================
     7. UI STATE & CONTROLS UPDATERS
  ========================================================= */

  function updatePlayUI(isPlaying) {
    if (playPauseBtn) {
      playPauseBtn.innerHTML = isPlaying
        ? '<i class="fa-solid fa-pause"></i>'
        : '<i class="fa-solid fa-play"></i>';
      playPauseBtn.title = isPlaying ? "Pause" : "Play";
    }

    if (centerPlayBtn) {
      if (isPlaying) {
        centerPlayBtn.classList.add("hide");
      } else {
        centerPlayBtn.classList.remove("hide");
      }
    }
  }

  function updateVolumeUI(volume, isMuted) {
    if (!muteBtn) return;
    if (isMuted || volume === 0) {
      muteBtn.innerHTML = '<i class="fa-solid fa-volume-xmark"></i>';
      muteBtn.title = "Unmute";
    } else if (volume < 0.5) {
      muteBtn.innerHTML = '<i class="fa-solid fa-volume-low"></i>';
      muteBtn.title = "Mute";
    } else {
      muteBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
      muteBtn.title = "Mute";
    }
  }

  function updateTimeUI() {
    const cur = getCurrentTime();
    const dur = currentDuration || 0;

    if (timeDisplay) {
      timeDisplay.textContent = `${timeLabel(cur)} / ${timeLabel(dur)}`;
    }

    if (dur > 0) {
      const pct = (cur / dur) * 100;
      if (seekBar) seekBar.value = pct;
      if (progressPlayed) progressPlayed.style.width = `${pct}%`;

      if (nativePlayer && nativePlayer.buffered && nativePlayer.buffered.length > 0) {
        try {
          const bufEnd = nativePlayer.buffered.end(nativePlayer.buffered.length - 1);
          if (progressBuffer) progressBuffer.style.width = `${(bufEnd / dur) * 100}%`;
        } catch (_) { }
      }
    }

    checkSkipIntro(cur);
  }

  function showControlsTemporarily() {
    if (!videoStage) return;
    videoStage.classList.add("controls-visible");
    clearTimeout(controlsHideTimer);
    controlsHideTimer = setTimeout(() => {
      videoStage.classList.remove("controls-visible");
    }, 3500);
  }

  /* =========================================================
     8. SKIP INTRO DATA & ACTIONS
  ========================================================= */

  function readIntroData(item) {
    introStart = safeNumber(
      get(item, ["IntroStart", "introStart", "SkipIntroStart", "skipIntroStart", "IntroFrom"], 0)
    );
    introEnd = safeNumber(
      get(item, ["IntroEnd", "introEnd", "SkipIntroEnd", "skipIntroEnd", "IntroTo"], 0)
    );

    if (skipIntroBtn) {
      skipIntroBtn.classList.remove("show");
    }
  }

  function checkSkipIntro(current) {
    if (!skipIntroBtn) return;
    if (introEnd > introStart && current >= introStart && current < introEnd) {
      skipIntroBtn.classList.add("show");
    } else {
      skipIntroBtn.classList.remove("show");
    }
  }

  function handleSkipIntro() {
    if (introEnd <= introStart) {
      toast("Skip Intro data not available.", "info");
      return;
    }
    seekTo(introEnd);
    toast("Intro skipped.", "info");
    if (skipIntroBtn) skipIntroBtn.classList.remove("show");
  }

  /* =========================================================
     9. PROGRESS API (SAVE & RESUME)
  ========================================================= */

  async function saveProgress() {
    if (!contentId) return;
    const cur = getCurrentTime();
    if (cur <= 0) return;
    const dur = await getDuration();

    try {
      if (typeof callApi === "function") {
        await callApi(
          "saveProgress",
          {
            contentId: String(contentId),
            contentType: String(contentType),
            currentTime: Math.floor(cur),
            duration: Math.floor(dur)
          },
          "POST"
        );
      }
    } catch (_) { }
  }

  function scheduleSaveProgress() {
    clearTimeout(saveProgressTimer);
    saveProgressTimer = setTimeout(saveProgress, 3000);
  }

  async function loadProgress() {
    if (!contentId) return;
    try {
      if (typeof callApi !== "function") return;
      const res = await callApi(
        "getProgress",
        {
          contentId: String(contentId),
          contentType: String(contentType)
        },
        "GET"
      );

      if (!res || res.status === "error") return;

      let item = null;
      if (Array.isArray(res.data)) item = res.data[0];
      else if (Array.isArray(res.items)) item = res.items[0];
      else if (res.data) item = res.data;

      if (!item) return;

      const resumeTime = safeNumber(get(item, ["currentTime", "CurrentTime", "progress", "Progress"], 0));
      if (resumeTime <= 5) return;

      const dur = await getDuration();
      if (dur > 0 && resumeTime >= dur - 15) return; // Almost finished

      // Show resume box if present
      if (resumeBox && resumeTimeEl) {
        resumeTimeEl.textContent = timeLabel(resumeTime);
        resumeBox.classList.add("show");

        if (resumeBtn) {
          resumeBtn.onclick = () => {
            seekTo(resumeTime);
            resumeBox.classList.remove("show");
            toast(`Resumed from ${timeLabel(resumeTime)}`, "info");
          };
        }

        if (restartBtn) {
          restartBtn.onclick = () => {
            seekTo(0);
            resumeBox.classList.remove("show");
          };
        }

        // Auto hide resume banner after 10s
        setTimeout(() => {
          if (resumeBox) resumeBox.classList.remove("show");
        }, 10000);
      } else {
        seekTo(resumeTime);
        toast(`Resumed from ${timeLabel(resumeTime)}`, "info");
      }
    } catch (_) { }
  }

  /* =========================================================
     10. QUALITY & SUBTITLE CONTROLS
  ========================================================= */

  function setupSpeedMenu() {
    if (!speedMenu) return;
    const buttons = speedMenu.querySelectorAll("button");
    buttons.forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const speed = parseFloat(btn.getAttribute("data-speed") || "1");

        if (nativePlayer) nativePlayer.playbackRate = speed;
        if (ytPlayer && ytPlayer.setPlaybackRate) {
          try { ytPlayer.setPlaybackRate(speed); } catch (_) { }
        }
        if (vimeoPlayer && vimeoPlayer.setPlaybackRate) {
          try { vimeoPlayer.setPlaybackRate(speed); } catch (_) { }
        }
        if (dmPlayer && dmPlayer.setPlaybackRate) {
          try { dmPlayer.setPlaybackRate(speed); } catch (_) { }
        }

        if (speedLabel) speedLabel.textContent = `${speed}x`;
        buttons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        speedMenu.classList.remove("open");
      };
    });
  }

  function setupHlsQuality() {
    if (!qualityMenu || !hlsInstance) return;
    qualityMenu.innerHTML = "";

    const autoBtn = document.createElement("button");
    autoBtn.type = "button";
    autoBtn.setAttribute("data-quality", "auto");
    autoBtn.textContent = "Auto";
    autoBtn.className = hlsInstance.currentLevel === -1 ? "active" : "";
    autoBtn.onclick = (e) => {
      e.stopPropagation();
      hlsInstance.currentLevel = -1;
      if (qualityLabel) qualityLabel.textContent = "AUTO";
      updateActiveQualityMenu(autoBtn);
    };
    qualityMenu.appendChild(autoBtn);

    const levels = hlsInstance.levels || [];
    levels
      .map((level, idx) => ({ level, index: idx }))
      .sort((a, b) => safeNumber(b.level.height) - safeNumber(a.level.height))
      .forEach(({ level, index }) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("data-quality", String(index));
        const height = safeNumber(level.height);
        btn.textContent = height ? `${height}p` : `Level ${index + 1}`;
        btn.className = hlsInstance.currentLevel === index ? "active" : "";

        btn.onclick = (e) => {
          e.stopPropagation();
          hlsInstance.currentLevel = index;
          if (qualityLabel) qualityLabel.textContent = height ? `${height}P` : `${index + 1}`;
          updateActiveQualityMenu(btn);
        };
        qualityMenu.appendChild(btn);
      });
  }

  function setupYouTubeQuality() {
    if (!qualityMenu || !ytPlayer) return;
    qualityMenu.innerHTML = "";

    const qualities = [
      ["default", "Auto"],
      ["hd1080", "1080p"],
      ["hd720", "720p"],
      ["large", "480p"],
      ["medium", "360p"],
      ["small", "240p"]
    ];

    qualities.forEach(([val, label]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-quality", val);
      btn.textContent = label;
      btn.className = val === "default" ? "active" : "";

      btn.onclick = (e) => {
        e.stopPropagation();
        try {
          ytPlayer.setPlaybackQuality(val);
        } catch (_) { }
        if (qualityLabel) qualityLabel.textContent = label.toUpperCase();
        updateActiveQualityMenu(btn);
      };
      qualityMenu.appendChild(btn);
    });
  }

  async function setupVimeoQuality() {
    if (!qualityMenu || !vimeoPlayer) return;
    try {
      const qualities = await vimeoPlayer.getQualities();
      qualityMenu.innerHTML = "";

      const autoBtn = document.createElement("button");
      autoBtn.type = "button";
      autoBtn.textContent = "Auto";
      autoBtn.className = "active";
      autoBtn.onclick = async (e) => {
        e.stopPropagation();
        try { await vimeoPlayer.setQuality("auto"); } catch (_) { }
        if (qualityLabel) qualityLabel.textContent = "AUTO";
        updateActiveQualityMenu(autoBtn);
      };
      qualityMenu.appendChild(autoBtn);

      (qualities || []).forEach(q => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = q.label || q.id;
        btn.onclick = async (e) => {
          e.stopPropagation();
          try { await vimeoPlayer.setQuality(q.id); } catch (_) { }
          if (qualityLabel) qualityLabel.textContent = String(q.label || q.id).toUpperCase();
          updateActiveQualityMenu(btn);
        };
        qualityMenu.appendChild(btn);
      });
    } catch (_) { }
  }

  function updateActiveQualityMenu(activeBtn) {
    if (!qualityMenu) return;
    qualityMenu.querySelectorAll("button").forEach(b => b.classList.remove("active"));
    activeBtn.classList.add("active");
    qualityMenu.classList.remove("open");
  }

  function setupNativeSubtitles() {
    if (!ccMenu || !nativePlayer) return;
    ccMenu.innerHTML = "";

    // Clear old tracks from DOM
    const oldTracks = nativePlayer.querySelectorAll("track");
    oldTracks.forEach(t => t.remove());

    const offBtn = document.createElement("button");
    offBtn.type = "button";
    offBtn.textContent = "Off";
    offBtn.className = "active";
    offBtn.onclick = (e) => {
      e.stopPropagation();
      if (nativePlayer.textTracks) {
        for (let i = 0; i < nativePlayer.textTracks.length; i++) {
          nativePlayer.textTracks[i].mode = "disabled";
        }
      }
      updateActiveCcMenu(offBtn);
    };
    ccMenu.appendChild(offBtn);

    if (!currentSubtitles || !currentSubtitles.length) return;

    currentSubtitles.forEach((sub, idx) => {
      const url = get(sub, ["url", "URL", "SubtitleURL", "subtitleUrl", "src"]);
      if (!url) return;

      const track = document.createElement("track");
      track.kind = "subtitles";
      track.src = url;
      track.label = get(sub, ["label", "Label", "languageName", "LanguageName"], `Track ${idx + 1}`);
      track.srclang = get(sub, ["language", "Language", "lang", "Lang"], "en");
      track.default = Boolean(get(sub, ["default", "Default"], false));
      nativePlayer.appendChild(track);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = track.label;
      btn.onclick = (e) => {
        e.stopPropagation();
        if (nativePlayer.textTracks) {
          for (let i = 0; i < nativePlayer.textTracks.length; i++) {
            nativePlayer.textTracks[i].mode = i === idx ? "showing" : "disabled";
          }
        }
        updateActiveCcMenu(btn);
      };
      ccMenu.appendChild(btn);
    });
  }

  function setupYouTubeSubtitles() {
    if (!ccMenu) return;
    ccMenu.innerHTML = "";

    const offBtn = document.createElement("button");
    offBtn.type = "button";
    offBtn.textContent = "Off";
    offBtn.className = "active";
    offBtn.onclick = (e) => {
      e.stopPropagation();
      try { if (ytPlayer) ytPlayer.unloadModule("captions"); } catch (_) { }
      updateActiveCcMenu(offBtn);
    };
    ccMenu.appendChild(offBtn);

    const autoBtn = document.createElement("button");
    autoBtn.type = "button";
    autoBtn.textContent = "YouTube CC";
    autoBtn.onclick = (e) => {
      e.stopPropagation();
      try { if (ytPlayer) ytPlayer.loadModule("captions"); } catch (_) { }
      updateActiveCcMenu(autoBtn);
    };
    ccMenu.appendChild(autoBtn);
  }

  async function setupVimeoSubtitles() {
    if (!ccMenu || !vimeoPlayer) return;
    try {
      const tracks = await vimeoPlayer.getTextTracks();
      ccMenu.innerHTML = "";

      const offBtn = document.createElement("button");
      offBtn.type = "button";
      offBtn.textContent = "Off";
      offBtn.className = "active";
      offBtn.onclick = async (e) => {
        e.stopPropagation();
        try { await vimeoPlayer.disableTextTrack(); } catch (_) { }
        updateActiveCcMenu(offBtn);
      };
      ccMenu.appendChild(offBtn);

      (tracks || []).forEach((t, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = t.label || t.language || `Track ${idx + 1}`;
        btn.onclick = async (e) => {
          e.stopPropagation();
          try { await vimeoPlayer.enableTextTrack(t.language, t.kind); } catch (_) { }
          updateActiveCcMenu(btn);
        };
        ccMenu.appendChild(btn);
      });
    } catch (_) { }
  }

  function updateActiveCcMenu(activeBtn) {
    if (!ccMenu) return;
    ccMenu.querySelectorAll("button").forEach(b => b.classList.remove("active"));
    activeBtn.classList.add("active");
    ccMenu.classList.remove("open");
  }

  /* =========================================================
     11. PLAYER MOUNTING (HTML5, HLS, YOUTUBE, VIMEO)
  ========================================================= */

  function cleanupPlayer() {
    clearTimeout(saveProgressTimer);
    clearTimeout(autoNextTimer);
    if (ytProgressInterval) {
      clearInterval(ytProgressInterval);
      ytProgressInterval = null;
    }

    if (hlsInstance) {
      try { hlsInstance.destroy(); } catch (_) { }
      hlsInstance = null;
    }

    if (ytPlayer) {
      try { ytPlayer.destroy(); } catch (_) { }
      ytPlayer = null;
    }

    if (vimeoPlayer) {
      try { vimeoPlayer.unload(); } catch (_) { }
      vimeoPlayer = null;
    }

    if (dmPlayer) {
      try {
        // DM API doesn't have a strict destroy method exposed easily,
        // but removing its iframe or setting it to null handles cleanup.
      } catch (_) { }
      dmPlayer = null;
    }

    if (nativePlayer) {
      nativePlayer.pause();
      nativePlayer.removeAttribute("src");
      nativePlayer.load();
      nativePlayer.style.display = "none";
    }

    if (iframePlayer) {
      iframePlayer.src = "about:blank";
      iframePlayer.style.display = "none";
    }

    if (vimeoContainer) {
      vimeoContainer.innerHTML = "";
      vimeoContainer.style.display = "none";
    }

    currentPlayerType = null;
    currentDuration = 0;
  }

  function mountHtml5(videoUrl) {
    currentPlayerType = "html5";
    hideError();

    if (!nativePlayer) return;
    nativePlayer.style.display = "block";
    nativePlayer.src = videoUrl;

    setupNativeSubtitles();
    nativePlayer.play().catch(() => { });
    setTimeout(loadProgress, 600);
  }

  function mountHls(videoUrl) {
    currentPlayerType = "hls";
    hideError();

    if (!nativePlayer) return;
    nativePlayer.style.display = "block";

    if (window.Hls && window.Hls.isSupported()) {
      hlsInstance = new window.Hls({
        enableWorker: true,
        capLevelToPlayerSize: true,
        startLevel: -1
      });

      hlsInstance.loadSource(videoUrl);
      hlsInstance.attachMedia(nativePlayer);

      hlsInstance.on(window.Hls.Events.MANIFEST_PARSED, () => {
        hideLoading();
        setupHlsQuality();
        nativePlayer.play().catch(() => { });
      });

      hlsInstance.on(window.Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
          hlsInstance.startLoad();
        } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
          hlsInstance.recoverMediaError();
        } else {
          showError("Unable to play this HLS video stream.");
        }
      });
    } else if (nativePlayer.canPlayType("application/vnd.apple.mpegurl")) {
      nativePlayer.src = videoUrl;
      nativePlayer.play().catch(() => { });
    } else {
      showError("HLS stream is not supported in this browser.");
      return;
    }

    setupNativeSubtitles();
    setTimeout(loadProgress, 600);
  }

  function ensureYouTubeApi(callback) {
    if (window.YT && window.YT.Player) {
      callback();
      return;
    }

    if (!document.getElementById("yt-api-script")) {
      const tag = document.createElement("script");
      tag.id = "yt-api-script";
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    }

    const checkInterval = setInterval(() => {
      if (window.YT && window.YT.Player) {
        clearInterval(checkInterval);
        callback();
      }
    }, 100);
  }

  function mountYouTube(videoUrl) {
    currentPlayerType = "youtube";
    hideError();

    const videoId = getYouTubeId(videoUrl);
    if (!videoId) {
      showError("Invalid YouTube URL.");
      return;
    }

    if (vimeoContainer) {
      vimeoContainer.style.display = "block";
      vimeoContainer.innerHTML = '<div id="yt-player-target" style="width:100%;height:100%;"></div>';
    }

    ensureYouTubeApi(() => {
      ytPlayer = new window.YT.Player("yt-player-target", {
        videoId,
        playerVars: {
          autoplay: 1,
          rel: 0,
          playsinline: 1,
          controls: 0,
          modestbranding: 1,
          cc_load_policy: 1,
          iv_load_policy: 3
        },
        events: {
          onReady: (event) => {
            hideLoading();
            event.target.playVideo();
            setupYouTubeQuality();
            setupYouTubeSubtitles();
            setTimeout(loadProgress, 600);
          },
          onStateChange: (event) => {
            const state = event.data;
            if (state === window.YT.PlayerState.PLAYING) {
              updatePlayUI(true);
              hideLoading();
              scheduleSaveProgress();
            } else if (state === window.YT.PlayerState.PAUSED) {
              updatePlayUI(false);
              saveProgress();
            } else if (state === window.YT.PlayerState.ENDED) {
              updatePlayUI(false);
              handleEnded();
            }
          },
          onError: () => {
            showError("Unable to play this YouTube video.");
          }
        }
      });
    });

    if (ytProgressInterval) clearInterval(ytProgressInterval);
    ytProgressInterval = setInterval(() => {
      if (currentPlayerType === "youtube" && ytPlayer) {
        try {
          currentDuration = safeNumber(ytPlayer.getDuration(), currentDuration);
          updateTimeUI();
          scheduleSaveProgress();
        } catch (_) { }
      }
    }, 1000);
  }



  function ensureDailymotionApi(callback) {
    if (window.dailymotion && window.dailymotion.createPlayer) {
      callback();
      return;
    }
    if (!document.getElementById("dm-api-script")) {
      const tag = document.createElement("script");
      tag.id = "dm-api-script";
      tag.src = "https://geo.dailymotion.com/libs/player.js";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
    }
    const checkInterval = setInterval(() => {
      if (window.dailymotion && window.dailymotion.createPlayer) {
        clearInterval(checkInterval);
        callback();
      }
    }, 100);
  }

  function mountDailymotion(videoUrl) {
    currentPlayerType = "dailymotion";
    hideError();

    const videoId = getDailymotionId(videoUrl);
    if (!videoId) {
      showError("Invalid Dailymotion URL.");
      return;
    }

    if (!vimeoContainer) {
      showError("Dailymotion player container not found.");
      return;
    }

    vimeoContainer.style.display = "block";
    vimeoContainer.innerHTML = '<div id="dm-player-target" style="width:100%;height:100%;"></div>';

    ensureDailymotionApi(() => {
      window.dailymotion.createPlayer("dm-player-target", {
        video: videoId,
        params: {
          controls: 0,
          chromeless: 1,
          mute: false
        }
      }).then((player) => {
        dmPlayer = player;
        dmPlayer.currentTime = 0;
        dmPlayer.duration = 0;
        dmPlayer._isPaused = false;

        hideLoading();
        setTimeout(() => {
          const startVol = volumeSlider ? Number(volumeSlider.value) : 1;
          dmPlayer._isMuted = (startVol === 0);
          dmPlayer.setVolume(startVol * 100);
          dmPlayer.play();
          loadProgress();
        }, 600);

        dmPlayer.on(window.dailymotion.events.VIDEO_PLAY, () => {
          dmPlayer._isPaused = false;
          updatePlayUI(true);
          hideLoading();
          scheduleSaveProgress();
        });

        dmPlayer.on(window.dailymotion.events.VIDEO_PAUSE, () => {
          dmPlayer._isPaused = true;
          updatePlayUI(false);
          saveProgress();
        });

        dmPlayer.on(window.dailymotion.events.VIDEO_TIMEUPDATE, (state) => {
          if (state && state.videoTime !== undefined) {
            dmPlayer.currentTime = state.videoTime;
          }
          updateTimeUI();
          scheduleSaveProgress();
        });

        dmPlayer.on(window.dailymotion.events.VIDEO_DURATIONCHANGE, (state) => {
          if (state && state.videoDuration !== undefined) {
            currentDuration = safeNumber(state.videoDuration, currentDuration);
            dmPlayer.duration = state.videoDuration;
          }
        });

        dmPlayer.on(window.dailymotion.events.VIDEO_END, () => {
          updatePlayUI(false);
          handleEnded();
        });

        dmPlayer.on(window.dailymotion.events.PLAYER_ERROR, () => {
          showError("Unable to play this Dailymotion video.");
        });
      }).catch((err) => {
        showError("Unable to initialize Dailymotion player.");
      });
    });

    if (playerTypeLabel) {
      playerTypeLabel.textContent = "DAILYMOTION";
    }

    if (streamType) {
      streamType.textContent = "Dailymotion";
    }
  }


  function mountVimeo(videoUrl) {
    currentPlayerType = "vimeo";
    hideError();

    const vimeoId = getVimeoId(videoUrl);
    if (!vimeoId) {
      showError("Invalid Vimeo URL.");
      return;
    }

    if (vimeoContainer) {
      vimeoContainer.style.display = "block";
      vimeoContainer.innerHTML = `
        <iframe
          id="vimeo-iframe"
          src="https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}?autoplay=1&playsinline=1"
          style="width:100%;height:100%;border:0;"
          allow="autoplay; fullscreen; picture-in-picture"
          allowfullscreen>
        </iframe>
      `;
    }

    function initVimeo() {
      if (typeof Vimeo === "undefined" || !Vimeo.Player) {
        setTimeout(initVimeo, 100);
        return;
      }

      const iframe = document.getElementById("vimeo-iframe");
      if (!iframe) return;

      vimeoPlayer = new Vimeo.Player(iframe);

      vimeoPlayer.on("loaded", async () => {
        hideLoading();
        await setupVimeoQuality();
        await setupVimeoSubtitles();
        setTimeout(loadProgress, 600);
      });

      vimeoPlayer.on("play", () => {
        updatePlayUI(true);
        hideLoading();
        scheduleSaveProgress();
      });

      vimeoPlayer.on("pause", () => {
        updatePlayUI(false);
        saveProgress();
      });

      vimeoPlayer.on("timeupdate", (data) => {
        currentDuration = safeNumber(data.duration, currentDuration);
        if (vimeoPlayer) vimeoPlayer._currentTime = data.seconds;
        updateTimeUI();
        scheduleSaveProgress();
      });

      vimeoPlayer.on("ended", () => {
        updatePlayUI(false);
        handleEnded();
      });

      vimeoPlayer.on("error", () => {
        showError("Unable to play this Vimeo video.");
      });
    }

    initVimeo();
  }

  function mountProviderPlayer(videoUrl, item = null) {
    cleanupPlayer();

    currentVideoUrl = videoUrl;
    currentItemData = item;

    showLoading("Buffering video...");
    readIntroData(item);

    const type = inferVideoType(videoUrl);

  

    retryCallback = () => {
      mountProviderPlayer(videoUrl, item);
    };

    if (type === "youtube") {
      mountYouTube(videoUrl);

    } else if (type === "dailymotion") {
      mountDailymotion(videoUrl);

    } else if (type === "vimeo") {
      mountVimeo(videoUrl);

    } else if (type === "hls") {
      mountHls(videoUrl);

    } else if (type === "mp4" || type === "webm" || type === "html5") {
      mountHtml5(videoUrl);

    } else {
      showError("Unsupported video format.");
    }
  }


  /* =========================================================
     12. EPISODE SWITCHING & AUTO NEXT LOGIC
  ========================================================= */

  function updateEpisodeNavButtons() {
    const hasEpisodes = seriesEpisodes && seriesEpisodes.length > 0;
    const isFirst = currentEpisodeIndex <= 0;
    const isLast = currentEpisodeIndex >= seriesEpisodes.length - 1;

    if (prevEpisodeBtn) {
      prevEpisodeBtn.disabled = !hasEpisodes || isFirst;
      prevEpisodeBtn.style.opacity = prevEpisodeBtn.disabled ? "0.3" : "1";
    }

    if (nextEpisodeBtn) {
      nextEpisodeBtn.disabled = !hasEpisodes || isLast;
      nextEpisodeBtn.style.opacity = nextEpisodeBtn.disabled ? "0.3" : "1";
    }

    // Update bottom next episode card
    if (nextEpisodeBox) {
      if (hasEpisodes && !isLast) {
        const nextEp = seriesEpisodes[currentEpisodeIndex + 1];
        if (nextEpisodeTitle) {
          nextEpisodeTitle.textContent = formatTitle(nextEp);
        }
        nextEpisodeBox.style.display = "flex";
      } else {
        nextEpisodeBox.style.display = "none";
      }
    }
  }

  async function playEpisode(index) {
    if (!seriesEpisodes[index]) return;

    await saveProgress();
    currentEpisodeIndex = index;
    const episode = seriesEpisodes[index];

    const epId = get(episode, ["episodeId", "EpisodeID", "id", "ID"]);
    const videoUrl = get(episode, ["videoURL", "VideoURL", "videoUrl", "url", "URL"]);

    if (!videoUrl) {
      showError("Episode video URL not found.");
      return;
    }

    if (epId) contentId = String(epId);
    contentType = "episode";
    currentItemData = episode;

    const epName = formatTitle(episode);
    const seasonNum = get(episode, ["season", "Season"], 1);
    const epNum = get(episode, ["episode", "Episode"], index + 1);
    const fullTitle = `S${seasonNum}:E${epNum} - ${epName}`;

    if (watchTitleHeader) watchTitleHeader.textContent = fullTitle;
    if (playerContentTitle) playerContentTitle.textContent = fullTitle;
    if (streamTitle) streamTitle.textContent = epName;
    if (nowPlayingTitle) nowPlayingTitle.textContent = fullTitle;
    if (streamQuality) streamQuality.textContent = get(episode, ["quality", "Quality"], "HD");
    if (streamDuration) streamDuration.textContent = get(episode, ["duration", "Duration"], "--");
    if (streamLanguage) streamLanguage.textContent = get(episode, ["language", "Language"], "--");
    if (playerTypeLabel) playerTypeLabel.textContent = "EPISODE";
    if (contentTypeLabel) contentTypeLabel.textContent = "EPISODE";

    currentSubtitles = get(episode, ["subtitles", "Subtitles", "subtitleTracks", "SubtitleTracks"], []);

    renderEpisodesList();
    updateEpisodeNavButtons();
    mountProviderPlayer(videoUrl, episode);

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function nextEpisode() {
    if (currentEpisodeIndex < seriesEpisodes.length - 1) {
      playEpisode(currentEpisodeIndex + 1);
    } else {
      toast("This is the last episode.", "info");
    }
  }

  function previousEpisode() {
    if (currentEpisodeIndex > 0) {
      playEpisode(currentEpisodeIndex - 1);
    } else {
      toast("This is the first episode.", "info");
    }
  }

  function handleEnded() {
    saveProgress();

    if (
      autoNextEnabled &&
      seriesEpisodes.length &&
      currentEpisodeIndex >= 0 &&
      currentEpisodeIndex < seriesEpisodes.length - 1
    ) {
      const nextEp = seriesEpisodes[currentEpisodeIndex + 1];

      if (nextEpisodeOverlay) {
        if (nextOverlayTitle) nextOverlayTitle.textContent = formatTitle(nextEp);
        nextEpisodeOverlay.classList.add("show");

        let countdown = 8;
        if (playNextOverlayBtn) {
          playNextOverlayBtn.innerHTML = `<i class="fa-solid fa-play"></i> Play (${countdown}s)`;
        }

        const cdInterval = setInterval(() => {
          countdown--;
          if (countdown > 0 && playNextOverlayBtn) {
            playNextOverlayBtn.innerHTML = `<i class="fa-solid fa-play"></i> Play (${countdown}s)`;
          } else {
            clearInterval(cdInterval);
          }
        }, 1000);

        autoNextTimer = setTimeout(() => {
          clearInterval(cdInterval);
          nextEpisodeOverlay.classList.remove("show");
          nextEpisode();
        }, 8000);

        if (cancelNextBtn) {
          cancelNextBtn.onclick = () => {
            clearTimeout(autoNextTimer);
            clearInterval(cdInterval);
            nextEpisodeOverlay.classList.remove("show");
          };
        }

        if (playNextOverlayBtn) {
          playNextOverlayBtn.onclick = () => {
            clearTimeout(autoNextTimer);
            clearInterval(cdInterval);
            nextEpisodeOverlay.classList.remove("show");
            nextEpisode();
          };
        }
      } else {
        toast("Playing next episode in 2 seconds...", "info");
        setTimeout(nextEpisode, 2000);
      }
    }
  }

  /* =========================================================
     13. EPISODE DRAWER & SEASONS RENDERING
  ========================================================= */

  function renderSeasonTabs() {
    if (!seasonSelector) return;
    const seasons = new Set();
    seriesEpisodes.forEach(ep => {
      const s = get(ep, ["season", "Season"], 1);
      seasons.add(Number(s) || 1);
    });

    if (seasons.size <= 1) {
      seasonSelector.innerHTML = "";
      return;
    }

    const sortedSeasons = Array.from(seasons).sort((a, b) => a - b);
    seasonSelector.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.textContent = "All Seasons";
    allBtn.className = selectedSeason === "all" ? "active" : "";
    allBtn.onclick = () => {
      selectedSeason = "all";
      renderSeasonTabs();
      renderEpisodesList();
    };
    seasonSelector.appendChild(allBtn);

    sortedSeasons.forEach(s => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `Season ${s}`;
      btn.className = selectedSeason === s ? "active" : "";
      btn.onclick = () => {
        selectedSeason = s;
        renderSeasonTabs();
        renderEpisodesList();
      };
      seasonSelector.appendChild(btn);
    });
  }

  function renderEpisodesList() {
    if (!episodesScroll) return;

    if (episodeCount) {
      episodeCount.textContent = `${seriesEpisodes.length}`;
    }

    if (seriesNameSmall && currentSeriesData) {
      seriesNameSmall.textContent = formatTitle(currentSeriesData);
    }

    episodesScroll.innerHTML = "";

    const filteredEpisodes = seriesEpisodes.filter(ep => {
      if (selectedSeason === "all") return true;
      const s = get(ep, ["season", "Season"], 1);
      return Number(s) === Number(selectedSeason);
    });

    if (!filteredEpisodes.length) {
      episodesScroll.innerHTML = '<p style="color:#888;padding:12px;font-size:12px;">No episodes found.</p>';
      return;
    }

    filteredEpisodes.forEach(ep => {
      const realIndex = seriesEpisodes.indexOf(ep);
      const card = document.createElement("div");
      card.className = "ep-card";
      if (realIndex === currentEpisodeIndex) {
        card.classList.add("active");
      }

      const imgUrl = get(
        ep,
        ["imageURL", "imageUrl", "ImageURL", "thumbnail", "Thumbnail"],
        get(currentSeriesData, ["imageURL", "imageUrl", "ImageURL"], "")
      );
      const name = formatTitle(ep);
      const season = get(ep, ["season", "Season"], 1);
      const epNum = get(ep, ["episode", "Episode"], realIndex + 1);
      const duration = get(ep, ["duration", "Duration"], "");

      card.innerHTML = `
        ${imgUrl ? `<img src="${escapeHtml(imgUrl)}" class="ep-thumb" alt="${escapeHtml(name)}">` : '<div class="ep-thumb"></div>'}
        <div class="ep-info">
          <strong>S${season}:E${epNum} - ${escapeHtml(name)}</strong>
          <span>${escapeHtml(String(duration))}</span>
        </div>
      `;

      card.onclick = () => playEpisode(realIndex);
      episodesScroll.appendChild(card);
    });

    if (episodesDrawer) {
      episodesDrawer.style.display = "flex";
      episodesDrawer.classList.add("show");
    }
  }

  /* =========================================================
     14. DATA FETCHING (MOVIE, SERIES, EPISODE)
  ========================================================= */

  async function loadMovie() {
    showLoading("Loading movie data...");

    const res = await callApi("movies", {}, "GET");
    if (!res || res.status !== "success" || !Array.isArray(res.data)) {
      throw new Error(res?.message || "Unable to load movies list from server.");
    }

    const movie = res.data.find(
      m => String(get(m, ["movieId", "MovieID", "id", "ID"])) === String(contentId)
    );

    if (!movie) {
      throw new Error("Movie not found.");
    }

    currentItemData = movie;
    const title = formatTitle(movie);

    if (watchTitleHeader) watchTitleHeader.textContent = title;
    if (playerContentTitle) playerContentTitle.textContent = title;
    if (streamTitle) streamTitle.textContent = title;
    if (nowPlayingTitle) nowPlayingTitle.textContent = isTrailer ? "Trailer" : "Now Playing";
    if (playerTypeLabel) playerTypeLabel.textContent = isTrailer ? "TRAILER" : "MOVIE";
    if (contentTypeLabel) contentTypeLabel.textContent = isTrailer ? "TRAILER" : "MOVIE";
    if (streamType) streamType.textContent = "Movie";

    if (streamDesc) streamDesc.textContent = get(movie, ["description", "Description"], "No description provided.");
    if (streamQuality) streamQuality.textContent = get(movie, ["quality", "Quality"], "HD");
    if (streamYear) streamYear.textContent = get(movie, ["year", "Year"], "--");
    if (streamDuration) streamDuration.textContent = get(movie, ["duration", "Duration"], "--");
    if (streamLanguage) streamLanguage.textContent = get(movie, ["language", "Language"], "--");

    currentSubtitles = get(movie, ["subtitles", "Subtitles", "subtitleTracks", "SubtitleTracks"], []);

    const videoUrl = isTrailer
      ? get(movie, ["trailerURL", "TrailerURL", "trailerUrl"], "")
      : get(movie, ["videoURL", "VideoURL", "videoUrl", "url", "URL"], "");

    if (!videoUrl) {
      throw new Error(isTrailer ? "Trailer video URL is missing." : "Movie video URL is missing.");
    }

    mountProviderPlayer(videoUrl, movie);
  }

  async function loadSeries() {
    showLoading("Loading web series...");

    const sRes = await callApi("series", {}, "GET");
    if (!sRes || sRes.status !== "success" || !Array.isArray(sRes.data)) {
      throw new Error(sRes?.message || "Unable to load series list.");
    }

    const series = sRes.data.find(
      s => String(get(s, ["seriesId", "SeriesID", "id", "ID"])) === String(contentId)
    );

    if (!series) {
      throw new Error("Web series not found.");
    }

    currentSeriesData = series;
    const seriesTitle = formatTitle(series);

    if (watchTitleHeader) watchTitleHeader.textContent = seriesTitle;
    if (streamTitle) streamTitle.textContent = seriesTitle;
    if (playerTypeLabel) playerTypeLabel.textContent = "SERIES";
    if (contentTypeLabel) contentTypeLabel.textContent = "SERIES";
    if (streamType) streamType.textContent = "Web Series";

    if (streamDesc) streamDesc.textContent = get(series, ["description", "Description"], "");
    if (streamYear) streamYear.textContent = get(series, ["year", "Year"], "--");

    // Fetch episodes for this series
    const epRes = await callApi("episodes", { seriesId: contentId }, "GET");
    if (!epRes || epRes.status !== "success" || !Array.isArray(epRes.data)) {
      throw new Error(epRes?.message || "Unable to load episodes.");
    }

    seriesEpisodes = epRes.data.filter(
      ep => String(get(ep, ["status", "Status"], "published")).toLowerCase() !== "draft"
    );

    if (!seriesEpisodes.length) {
      throw new Error("No episodes available for this series.");
    }

    renderSeasonTabs();
    renderEpisodesList();
    await playEpisode(0);
  }

  async function loadSingleEpisode() {
    showLoading("Loading episode...");

    const epRes = await callApi("episodes", {}, "GET");
    if (!epRes || epRes.status !== "success" || !Array.isArray(epRes.data)) {
      throw new Error(epRes?.message || "Unable to load episodes list.");
    }

    seriesEpisodes = epRes.data.filter(
      ep => String(get(ep, ["status", "Status"], "published")).toLowerCase() !== "draft"
    );

    currentEpisodeIndex = seriesEpisodes.findIndex(
      ep => String(get(ep, ["episodeId", "EpisodeID", "id", "ID"])) === String(contentId)
    );

    if (currentEpisodeIndex < 0) {
      throw new Error("Episode not found.");
    }

    const currentEp = seriesEpisodes[currentEpisodeIndex];
    const seriesId = get(currentEp, ["seriesId", "SeriesID"], "");

    if (seriesId) {
      try {
        const sRes = await callApi("series", {}, "GET");
        if (sRes && sRes.status === "success" && Array.isArray(sRes.data)) {
          currentSeriesData = sRes.data.find(
            s => String(get(s, ["seriesId", "SeriesID", "id", "ID"])) === String(seriesId)
          );
        }
      } catch (_) { }
    }

    renderSeasonTabs();
    renderEpisodesList();
    await playEpisode(currentEpisodeIndex);
  }

  async function initPlayer() {
    hideError();
    try {
      if (contentType === "movie") {
        await loadMovie();
      } else if (contentType === "series") {
        await loadSeries();
      } else if (contentType === "episode") {
        await loadSingleEpisode();
      } else {
        throw new Error("Unsupported content type.");
      }
    } catch (err) {
      console.error("CinemaHub Player Error:", err);
      showError(err.message || "Failed to load media.");
    }
  }

  /* =========================================================
     15. CONTROLS EVENT LISTENERS SETUP
  ========================================================= */

  function attachControlsEvents() {
    // Stage user-activity watcher for auto-hiding controls
    if (videoStage) {
      videoStage.addEventListener("mousemove", showControlsTemporarily);
      videoStage.addEventListener("click", (e) => {
        // Toggle play if stage clicked directly (not controls/menus)
        if (
          e.target === videoStage ||
          e.target === nativePlayer ||
          e.target.id === "video-stage"
        ) {
          togglePlay();
        }
      });
    }

    // Center Play Button
    if (centerPlayBtn) {
      centerPlayBtn.onclick = togglePlay;
    }

    // Play/Pause Button
    if (playPauseBtn) {
      playPauseBtn.onclick = togglePlay;
    }

    // Skip Back / Forward 10s
    if (back10Btn) {
      back10Btn.onclick = () => seekTo(getCurrentTime() - 10);
    }
    if (forward10Btn) {
      forward10Btn.onclick = () => seekTo(getCurrentTime() + 10);
    }

    // Mute Button
    if (muteBtn) {
      muteBtn.onclick = toggleMute;
    }

    // Volume Slider
    if (volumeSlider) {
      volumeSlider.oninput = function () {
        setVolume(this.value);
      };
    }

    // Seek Bar
    if (seekBar) {
      seekBar.oninput = function () {
        if (currentDuration > 0) {
          const target = (Number(this.value) / 100) * currentDuration;
          seekTo(target);
        }
      };
    }

    // Skip Intro Button
    if (skipIntroBtn) {
      skipIntroBtn.onclick = handleSkipIntro;
    }

    // Prev / Next Episode Buttons
    if (prevEpisodeBtn) {
      prevEpisodeBtn.onclick = previousEpisode;
    }
    if (nextEpisodeBtn) {
      nextEpisodeBtn.onclick = nextEpisode;
    }
    if (playNextBtn) {
      playNextBtn.onclick = nextEpisode;
    }

    // Fullscreen Buttons
    if (fullscreenBtn) fullscreenBtn.onclick = toggleFullscreen;
    if (headerFullscreenBtn) headerFullscreenBtn.onclick = toggleFullscreen;

    // PiP Buttons
    if (pipBtn) pipBtn.onclick = togglePiP;
    if (topPipBtn) topPipBtn.onclick = togglePiP;
    if (headerPipBtn) headerPipBtn.onclick = togglePiP;

    // Menus Toggle
    if (speedBtn && speedMenu) {
      speedBtn.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(speedMenu);
        speedMenu.classList.toggle("open");
      };
    }

    if (qualityBtn && qualityMenu) {
      qualityBtn.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(qualityMenu);
        qualityMenu.classList.toggle("open");
      };
    }

    if (ccBtn && ccMenu) {
      ccBtn.onclick = (e) => {
        e.stopPropagation();
        closeAllMenus(ccMenu);
        ccMenu.classList.toggle("open");
      };
    }

    // Close menus on outside click
    document.addEventListener("click", () => {
      closeAllMenus();
    });

    function closeAllMenus(except = null) {
      if (speedMenu && speedMenu !== except) speedMenu.classList.remove("open");
      if (qualityMenu && qualityMenu !== except) qualityMenu.classList.remove("open");
      if (ccMenu && ccMenu !== except) ccMenu.classList.remove("open");
    }

    // Retry Button
    if (retryBtn) {
      retryBtn.onclick = () => {
        hideError();
        if (typeof retryCallback === "function") {
          retryCallback();
        } else {
          initPlayer();
        }
      };
    }

    // Back Button
    if (backBtn) {
      backBtn.onclick = () => {
        if (document.referrer && document.referrer.includes(window.location.hostname)) {
          history.back();
        } else {
          window.location.href = "home.html";
        }
      };
    }

    // Native Video Events
    if (nativePlayer) {
      nativePlayer.addEventListener("loadedmetadata", async () => {
        currentDuration = safeNumber(nativePlayer.duration, 0);
        hideLoading();
        updateTimeUI();
      });

      nativePlayer.addEventListener("timeupdate", () => {
        updateTimeUI();
        scheduleSaveProgress();
      });

      nativePlayer.addEventListener("play", () => {
        updatePlayUI(true);
        hideLoading();
      });

      nativePlayer.addEventListener("pause", () => {
        updatePlayUI(false);
        saveProgress();
      });

      nativePlayer.addEventListener("ended", handleEnded);

      nativePlayer.addEventListener("error", () => {
        if (currentVideoUrl) {
          showError("Unable to play native video format.");
        }
      });
    }

    setupSpeedMenu();
  }

  /* =========================================================
     16. KEYBOARD SHORTCUTS
  ========================================================= */

  document.addEventListener("keydown", (e) => {
    const active = document.activeElement;
    if (active && ["INPUT", "SELECT", "TEXTAREA"].includes(active.tagName)) {
      return;
    }

    const key = e.key.toLowerCase();

    if (key === " " || key === "k") {
      e.preventDefault();
      togglePlay();
    } else if (key === "j" || e.key === "ArrowLeft") {
      e.preventDefault();
      seekTo(getCurrentTime() - 10);
    } else if (key === "l" || e.key === "ArrowRight") {
      e.preventDefault();
      seekTo(getCurrentTime() + 10);
    } else if (key === "m") {
      e.preventDefault();
      toggleMute();
    } else if (key === "f") {
      e.preventDefault();
      toggleFullscreen();
    } else if (key === "n" && seriesEpisodes.length > 0) {
      e.preventDefault();
      nextEpisode();
    } else if (key === "p" && seriesEpisodes.length > 0) {
      e.preventDefault();
      previousEpisode();
    } else if (e.key === "Escape" && document.fullscreenElement) {
      document.exitFullscreen().catch(() => { });
    }
  });

  /* =========================================================
     17. LIFECYCLE PROGRESS PERSISTENCE
  ========================================================= */

  window.addEventListener("beforeunload", saveProgress);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      saveProgress();
    }
  });

  /* =========================================================
     18. INITIALIZE APPLICATION
  ========================================================= */

  attachControlsEvents();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPlayer);
  } else {
    initPlayer();
  }
})();
