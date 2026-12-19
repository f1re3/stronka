/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Shared Topbar & Account Popover Controller
   ========================================================= */

(function initSharedUI() {
  const USER_SESSION_KEY = "ai_helper_session_user";

  const signInBtn = document.getElementById("topbar-signin-btn");
  const avatarBtn = document.getElementById("user-avatar-btn");
  const settingsOverlay = document.getElementById("settings-overlay");
  const settingsModal = document.getElementById("settings-modal");
  const settingsInitials = document.getElementById("settings-user-initials");
  const settingsName = document.getElementById("settings-user-name");
  const settingsEmail = document.getElementById("settings-user-email");

  function isSafeHttpUrl(url) {
    return typeof url === "string" && /^https?:\/\//i.test(url.trim());
  }

  function isValidUserShape(obj) {
    return Boolean(obj && typeof obj === "object" && typeof obj.uid === "string" && obj.uid.length > 0);
  }

  function renderAvatar(el, initials, photoURL, altText) {
    if (!el) return;
    if (isSafeHttpUrl(photoURL)) {
      el.innerHTML = "";
      const img = document.createElement("img");
      img.src = photoURL.trim();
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

  function setAccountModalOpen(isOpen) {
    if (!settingsOverlay) return;
    settingsOverlay.classList.toggle("open", isOpen);
    settingsOverlay.setAttribute("aria-hidden", String(!isOpen));
    settingsOverlay.inert = !isOpen;
    avatarBtn?.classList.toggle("open", isOpen);
    avatarBtn?.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) {
      const firstFocusable = settingsModal?.querySelector("button, [href], input, [tabindex]:not([tabindex='-1'])");
      setTimeout(() => firstFocusable?.focus(), 30);
    }
  }

  // Dodaj przycisk zamknięcia × w modalu konta jeśli nie istnieje
  if (settingsModal && !settingsModal.querySelector(".settings-close-btn")) {
    const heading = settingsModal.querySelector("h2");
    if (heading && !heading.id) heading.id = "settings-modal-title";
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "settings-close-btn";
    closeBtn.setAttribute("aria-label", "Close account dialog");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => {
      setAccountModalOpen(false);
      avatarBtn?.focus();
    });
    settingsModal.prepend(closeBtn);
  }

  if (settingsOverlay) {
    settingsOverlay.setAttribute("role", "dialog");
    settingsOverlay.setAttribute("aria-modal", "true");
    settingsOverlay.setAttribute("aria-labelledby", "settings-modal-title");
    settingsOverlay.setAttribute("aria-hidden", "true");
    settingsOverlay.inert = true;
  }

  // Focus trap w otwartym modalu konta
  settingsOverlay?.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || !settingsOverlay.classList.contains("open") || !settingsModal) return;
    const focusables = Array.from(
      settingsModal.querySelectorAll("button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex='-1'])")
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Globalny feedback przy błędzie synchronizacji z chmurą lub walidacji
  window.addEventListener("aihelper:cloud-error", (e) => {
    const detail = e.detail || {};
    const msg =
      detail.op === "save"
        ? "Cloud sync failed — changes saved locally only."
        : detail.op === "load"
        ? "Could not load cloud workspace — showing local cache."
        : detail.message || "Could not load cloud workspace — showing local cache.";
    if (window.AIHelperWorkspace?.showToast) {
      window.AIHelperWorkspace.showToast(msg);
      return;
    }
    let toast = document.getElementById("shared-cloud-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "shared-cloud-toast";
      toast.setAttribute("role", "status");
      toast.style.cssText =
        "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);padding:9px 14px;background:var(--bg-surface);border:1px solid var(--accent-amber-border);border-radius:8px;color:var(--text-primary);font-size:12.5px;z-index:999;box-shadow:var(--shadow-popover);";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      toast.hidden = true;
    }, 3500);
  });

  function applyUserProfile(user) {
    const isLoggedIn = isValidUserShape(user);

    if (signInBtn) signInBtn.hidden = isLoggedIn;
    if (avatarBtn) avatarBtn.hidden = !isLoggedIn;

    if (!isLoggedIn) {
      setAccountModalOpen(false);
      if (avatarBtn) avatarBtn.textContent = "--";
      if (settingsInitials) settingsInitials.textContent = "--";
      if (settingsName) settingsName.textContent = "Not signed in";
      if (settingsEmail) settingsEmail.textContent = "";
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
    applyUserProfile(isValidUserShape(cached) ? cached : null);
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
    avatarBtn.setAttribute("aria-haspopup", "dialog");
    avatarBtn.setAttribute("aria-expanded", "false");

    avatarBtn.addEventListener("click", () => {
      const next = !settingsOverlay.classList.contains("open");
      setAccountModalOpen(next);
    });

    settingsOverlay.addEventListener("click", (e) => {
      if (e.target === settingsOverlay) {
        setAccountModalOpen(false);
        avatarBtn.focus();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && settingsOverlay.classList.contains("open")) {
        setAccountModalOpen(false);
        avatarBtn.focus();
      }
    });
  }
})();
