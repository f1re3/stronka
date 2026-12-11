/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Shared Topbar & Account Popover Controller
   ========================================================= */

(function initSharedUI() {
  const USER_SESSION_KEY = "ai_helper_session_user";

  const signInBtn = document.getElementById("topbar-signin-btn");
  const avatarBtn = document.getElementById("user-avatar-btn");
  const settingsOverlay = document.getElementById("settings-overlay");
  const settingsInitials = document.getElementById("settings-user-initials");
  const settingsName = document.getElementById("settings-user-name");
  const settingsEmail = document.getElementById("settings-user-email");

  function renderAvatar(el, initials, photoURL, altText) {
    if (!el) return;
    if (photoURL) {
      el.innerHTML = "";
      const img = document.createElement("img");
      img.src = photoURL;
      img.alt = altText || initials;
      img.referrerPolicy = "no-referrer";
      img.onerror = () => {
        el.textContent = initials;
      };
      el.appendChild(img);
    } else {
      el.textContent = initials;
    }
  }

  function applyUserProfile(user) {
    const isLoggedIn = Boolean(user);

    if (signInBtn) signInBtn.hidden = isLoggedIn;
    if (avatarBtn) avatarBtn.hidden = !isLoggedIn;

    if (!isLoggedIn) {
      settingsOverlay?.classList.remove("open");
      avatarBtn?.classList.remove("open");
      return;
    }

    const initials = user.initials || "DS";
    const name = user.name || "Developer";
    const email = user.isTest ? `${user.email} (DEV)` : user.email || "";
    const photoURL = user.photoURL || "";

    renderAvatar(avatarBtn, initials, photoURL, name);
    renderAvatar(settingsInitials, initials, photoURL, name);
    if (settingsName) settingsName.textContent = name;
    if (settingsEmail) settingsEmail.textContent = email;
  }

  // Natychmiastowy stan z sessionStorage (bez mignięcia na Ctrl+F5)
  try {
    const cached = JSON.parse(sessionStorage.getItem(USER_SESSION_KEY) || "null");
    applyUserProfile(cached);
  } catch {
    applyUserProfile(null);
  }

  if (window.__AI_HELPER_AUTH_READY__) {
    applyUserProfile(window.__AI_HELPER_USER__);
  }

  window.addEventListener("aihelper:auth", (e) => {
    applyUserProfile(e.detail);
  });

  if (avatarBtn && settingsOverlay) {
    const closeAccountPanel = () => {
      avatarBtn.classList.remove("open");
      settingsOverlay.classList.remove("open");
    };

    avatarBtn.addEventListener("click", () => {
      const isOpen = settingsOverlay.classList.toggle("open");
      avatarBtn.classList.toggle("open", isOpen);
    });

    settingsOverlay.addEventListener("click", (e) => {
      if (e.target === settingsOverlay) closeAccountPanel();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && settingsOverlay.classList.contains("open")) {
        closeAccountPanel();
      }
    });
  }
})();