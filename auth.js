/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Auth Gate & Session Controller (auth.js)
   - Home (index.html) jest publiczny dla gości
   - WSM.html i AM.html wymagają zalogowania
   - Sesja przeżywa Ctrl+F5 i czyści się po zamknięciu karty/przeglądarki
   ========================================================= */

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  initializeAuth,
  getAuth,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  GoogleAuthProvider,
  GithubAuthProvider,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// =========================================================
// DEV ONLY: konto testowe dozwolone wyłącznie na localhost
// =========================================================
const IS_LOCAL_DEV = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const ENABLE_TEST_LOGIN = IS_LOCAL_DEV;

const TEST_SESSION_KEY = "ai_helper_test_session";
const TEST_WORKSPACE_KEY = "ai_helper_test_workspace";
const USER_SESSION_KEY = "ai_helper_session_user";
const LAST_UID_KEY = "ai_helper_last_uid";

const WORKSPACE_LOCAL_KEYS = [
  "homeProjects",
  "aiHelperProjectsStore",
  "aiHelperAppMakerStore",
  "projectName",
  "activeProject_HTML",
  "activeProject_APP",
  "aihelper_active_project"
];

const ROUTE_MAP = {
  "": "index.html",
  index: "index.html",
  wsm: "WSM.html",
  am: "AM.html",
  login: "login.html"
};

const ALLOWED_REDIRECT_MAP = {
  "": "index.html",
  index: "index.html",
  wsm: "WSM.html",
  am: "AM.html"
};

function safeSessionGet(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key, val) {
  try {
    sessionStorage.setItem(key, val);
  } catch {}
}

function safeSessionRemove(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {}
}

function safeLocalGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch {}
}

function safeLocalRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

export function clearLocalWorkspaceCache() {
  WORKSPACE_LOCAL_KEYS.forEach((key) => safeLocalRemove(key));
  safeLocalRemove(LAST_UID_KEY);
  safeSessionRemove("ai_helper_gh_tokens");
}

function normalizeRouteKey(rawPath) {
  const cleaned = String(rawPath || "")
    .split("?")[0]
    .split("#")[0]
    .replace(/\/+$/, "");
  const seg = cleaned.split("/").pop() || "";
  return seg.replace(/\.html?$/i, "").toLowerCase();
}

const currentRouteKey = normalizeRouteKey(window.location.pathname);
const currentPage = ROUTE_MAP[currentRouteKey] || "index.html";
const isLoginPage = currentPage === "login.html";
const isPublicPage = currentPage === "index.html";

export let firebaseApp = null;
export let auth = null;
export let db = null;

if (isFirebaseConfigured()) {
  try {
    firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
    try {
      auth = initializeAuth(firebaseApp, {
        persistence: browserSessionPersistence,
        popupRedirectResolver: browserPopupRedirectResolver
      });
    } catch (persistErr) {
      if (persistErr?.code === "auth/already-initialized") {
        auth = getAuth(firebaseApp);
      } else {
        console.warn("[AI Helper Auth] Session persistence unavailable, falling back to memory:", persistErr);
        try {
          auth = initializeAuth(firebaseApp, {
            persistence: inMemoryPersistence,
            popupRedirectResolver: browserPopupRedirectResolver
          });
        } catch {
          auth = getAuth(firebaseApp);
        }
      }
    }
    db = getFirestore(firebaseApp);
  } catch (initErr) {
    console.error("[AI Helper Auth] Firebase initialization failed:", initErr);
    firebaseApp = null;
    auth = null;
    db = null;
  }
}

function getSafeRedirectTarget() {
  const params = new URLSearchParams(window.location.search);
  const key = normalizeRouteKey(params.get("redirect") || "index.html");
  const canonical = ALLOWED_REDIRECT_MAP[key] || "index.html";
  return `./${canonical}`;
}

function redirectToLogin(explicitTarget = "") {
  const key = normalizeRouteKey(explicitTarget || currentPage);
  const target = ALLOWED_REDIRECT_MAP[key] || "index.html";
  const query = target !== "index.html" ? `?redirect=${encodeURIComponent(target)}` : "";
  window.location.replace(`./login.html${query}`);
}

function computeInitials(name, email) {
  const source = (name || "").trim();
  if (source) {
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return source.slice(0, 2).toUpperCase();
  }
  return ((email || "DS").split("@")[0]).slice(0, 2).toUpperCase();
}

function isUserVerified(user) {
  if (!user) return false;
  const usesPassword = user.providerData?.some((p) => p.providerId === "password");
  return !usesPassword || user.emailVerified;
}

function createTestProfile() {
  return {
    uid: "dev-test-user",
    name: "Test Account",
    email: "test@aihelper.dev",
    photoURL: "",
    provider: "test",
    initials: "TA",
    isTest: true
  };
}

function syncWorkspaceOwner(profile) {
  const lastUid = safeLocalGet(LAST_UID_KEY);
  if (!profile) {
    if (lastUid) {
      clearLocalWorkspaceCache();
    }
    return;
  }
  if (lastUid && lastUid !== profile.uid) {
    clearLocalWorkspaceCache();
  }
  safeLocalSet(LAST_UID_KEY, profile.uid);
}

function emitAuthState(profile) {
  syncWorkspaceOwner(profile);

  window.__AI_HELPER_USER__ = profile;
  window.__AI_HELPER_AUTH_READY__ = true;

  if (profile) {
    safeSessionSet(USER_SESSION_KEY, JSON.stringify(profile));
  } else {
    safeSessionRemove(USER_SESSION_KEY);
  }

  document.body?.classList.remove("auth-checking");
  window.dispatchEvent(new CustomEvent("aihelper:auth", { detail: profile }));
}

function mapFirebaseError(error) {
  const code = error?.code || "";
  if (code) console.error("[AI Helper Auth]", code, error?.message || "");
  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Invalid email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in.";
    case "auth/weak-password":
      return "Password must be at least 6 characters long.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Allow popups and try again.";
    case "auth/account-exists-with-different-credential":
      return "This email is already linked to a different sign-in provider.";
    case "auth/operation-not-allowed":
    case "auth/unauthorized-domain":
      return "This sign-in method is currently unavailable.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";
    default:
      return "Authentication failed. Please try again.";
  }
}

let isSigningOut = false;

export async function signOutUser() {
  isSigningOut = true;
  safeSessionRemove(TEST_SESSION_KEY);
  safeSessionRemove(TEST_WORKSPACE_KEY);
  safeSessionRemove(USER_SESSION_KEY);
  clearLocalWorkspaceCache();

  window.__AI_HELPER_USER__ = null;

  if (auth) {
    try {
      await auth.authStateReady?.().catch(() => {});
      await signOut(auth);
    } catch (err) {
      console.error("[AI Helper Auth] Sign out error:", err);
    }
  }

  window.location.replace("./index.html");
}

window.aiHelperSignOut = signOutUser;

const alreadyBootstrapped = Boolean(window.__AI_HELPER_AUTH_BOOTSTRAPPED__);
window.__AI_HELPER_AUTH_BOOTSTRAPPED__ = true;

// Podpięcie przycisku wylogowania w menu konta
const signOutBtn = document.getElementById("Back-Btn");
if (signOutBtn && !alreadyBootstrapped) {
  signOutBtn.addEventListener("click", () => {
    signOutUser();
  });
}

// Na publicznym Home przechwytuj linki do chronionych podstron dla gościa (szybszy redirect bez mignięcia)
if (isPublicPage && !alreadyBootstrapped) {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      return;
    }
    if (window.__AI_HELPER_USER__) return;
    if (!window.__AI_HELPER_AUTH_READY__ && safeSessionGet(USER_SESSION_KEY)) return;

    const link = e.target.closest("a[href]");
    if (!link) return;
    if (link.origin && link.origin !== window.location.origin) return;

    const href = link.getAttribute("href") || "";
    const targetKey = normalizeRouteKey(href);
    if (targetKey === "wsm") {
      e.preventDefault();
      window.location.href = "./login.html?redirect=WSM.html";
    } else if (targetKey === "am") {
      e.preventDefault();
      window.location.href = "./login.html?redirect=AM.html";
    }
  });
}

// =========================================================
// 1. SPRAWDZENIE AKTYWNEJ SESJI TESTOWEJ (tylko localhost)
// =========================================================

const isTestSessionActive =
  ENABLE_TEST_LOGIN && safeSessionGet(TEST_SESSION_KEY) === "true";

if (!alreadyBootstrapped && isTestSessionActive) {
  if (isLoginPage) {
    window.location.replace(getSafeRedirectTarget());
  } else {
    emitAuthState(createTestProfile());
  }
}

// =========================================================
// 2. LOGIKA STRONY LOGOWANIA (login.html)
// =========================================================

if (!alreadyBootstrapped && isLoginPage && !isTestSessionActive) {
  const form = document.getElementById("welcomeAuthForm");
  const resetForm = document.getElementById("welcomeResetForm");
  const extrasEl = document.getElementById("welcomeAuthExtras");
  const titleEl = document.getElementById("welcomeTitle");
  const subtitleEl = document.getElementById("welcomeSubtitle");
  const nameFieldWrap = document.getElementById("welcomeNameField");
  const nameInput = document.getElementById("welcomeName");
  const emailInput = document.getElementById("welcomeEmail");
  const passwordInput = document.getElementById("welcomePassword");
  const togglePwdBtn = document.getElementById("togglePasswordBtn");
  const strengthWrap = document.getElementById("passwordStrengthWrap");
  const strengthBars = document.getElementById("strengthBars");
  const strengthLabel = document.getElementById("strengthLabel");
  const submitBtn = document.getElementById("welcomeSubmitBtn");
  const switchPromptEl = document.getElementById("welcomeSwitchPrompt");
  const switchBtn = document.getElementById("welcomeSwitchBtn");
  const forgotBtn = document.getElementById("welcomeForgotBtn");
  const feedbackEl = document.getElementById("welcomeFeedback");
  const resetEmailInput = document.getElementById("resetEmail");
  const resetFeedbackEl = document.getElementById("resetFeedback");
  const resetSubmitBtn = document.getElementById("resetSubmitBtn");
  const resetBackBtn = document.getElementById("resetBackBtn");
  const oauthBtns = document.querySelectorAll("[data-oauth-provider]");
  const testWrap = document.getElementById("welcomeTestWrap");
  const testBtn = document.getElementById("welcomeTestBtn");

  let view = "login"; // 'login' | 'signup' | 'reset'
  let isBusy = false;
  let isRedirecting = false;

  if (ENABLE_TEST_LOGIN && testWrap) {
    testWrap.hidden = false;
  } else if (testWrap) {
    testWrap.remove();
  }

  function safeRedirectNow() {
    if (isRedirecting) return;
    isRedirecting = true;
    window.location.replace(getSafeRedirectTarget());
  }

  function showFeedback(el, message, type = "error") {
    if (!el) return;
    el.textContent = message;
    el.className = `welcome-feedback is-visible is-${type}`;
  }

  function clearFeedback(el) {
    if (!el) return;
    el.textContent = "";
    el.className = "welcome-feedback";
  }

  function clearInvalid() {
    [nameInput, emailInput, passwordInput, resetEmailInput].forEach((inp) => {
      inp?.classList.remove("is-invalid");
      inp?.removeAttribute("aria-invalid");
    });
  }

  function markInvalid(inp) {
    if (!inp) return;
    inp.classList.add("is-invalid");
    inp.setAttribute("aria-invalid", "true");
    inp.focus();
  }

  function resetPasswordStrength() {
    if (strengthBars) strengthBars.dataset.score = "0";
    if (strengthLabel) strengthLabel.textContent = "Min. 6 characters";
  }

  function restoreButtonLabels() {
    if (submitBtn) {
      submitBtn.innerHTML =
        view === "signup"
          ? 'Create Account <span aria-hidden="true">&rarr;</span>'
          : 'Sign In <span aria-hidden="true">&rarr;</span>';
    }
    if (resetSubmitBtn) {
      resetSubmitBtn.innerHTML = 'Send Reset Link <span aria-hidden="true">&rarr;</span>';
    }
    oauthBtns.forEach((b) => {
      const span = b.querySelector("span");
      const prov = b.getAttribute("data-oauth-provider");
      if (span) span.textContent = prov === "github" ? "GitHub" : "Google";
    });
  }

  function setBusy(busy, label, activeBtn = null) {
    isBusy = busy;
    if (submitBtn) submitBtn.disabled = busy;
    if (resetSubmitBtn) resetSubmitBtn.disabled = busy;
    oauthBtns.forEach((b) => (b.disabled = busy));
    if (testBtn) testBtn.disabled = busy;

    if (busy && label) {
      const target = activeBtn || (view === "reset" ? resetSubmitBtn : submitBtn);
      if (target) {
        const span = target.matches("[data-oauth-provider]") ? target.querySelector("span") : null;
        if (span) span.textContent = label;
        else target.textContent = label;
      }
    } else if (!busy) {
      restoreButtonLabels();
    }
  }

  function setView(nextView) {
    view = nextView;
    clearFeedback(feedbackEl);
    clearFeedback(resetFeedbackEl);
    clearInvalid();
    resetPasswordStrength();

    if (view === "reset") {
      form?.classList.add("hidden");
      extrasEl?.classList.add("hidden");
      resetForm?.classList.remove("hidden");
      if (titleEl) titleEl.textContent = "Reset Password";
      if (subtitleEl) {
        subtitleEl.textContent = "Enter your email and we'll send you a link to reset your password.";
      }
      if (emailInput?.value.trim() && resetEmailInput && !resetEmailInput.value.trim()) {
        resetEmailInput.value = emailInput.value.trim();
      }
      resetEmailInput?.focus();
      return;
    }

    resetForm?.classList.add("hidden");
    form?.classList.remove("hidden");
    extrasEl?.classList.remove("hidden");

    if (view === "signup") {
      if (titleEl) titleEl.textContent = "Create your account";
      if (subtitleEl) subtitleEl.textContent = "Set up your workspace to start building with cloud sync.";
      nameFieldWrap?.classList.remove("hidden");
      strengthWrap?.classList.remove("hidden");
      if (submitBtn) submitBtn.innerHTML = 'Create Account <span aria-hidden="true">&rarr;</span>';
      if (switchPromptEl) switchPromptEl.textContent = "Already have an account?";
      if (switchBtn) switchBtn.textContent = "Sign in";
      if (forgotBtn) forgotBtn.style.visibility = "hidden";
      if (passwordInput) passwordInput.autocomplete = "new-password";
    } else {
      if (titleEl) titleEl.textContent = "Log In to AI Helper";
      if (subtitleEl) subtitleEl.textContent = "Welcome back! Enter your details to access your workspace.";
      nameFieldWrap?.classList.add("hidden");
      strengthWrap?.classList.add("hidden");
      if (submitBtn) submitBtn.innerHTML = 'Sign In <span aria-hidden="true">&rarr;</span>';
      if (switchPromptEl) switchPromptEl.textContent = "Don't have an account?";
      if (switchBtn) switchBtn.textContent = "Sign up";
      if (forgotBtn) forgotBtn.style.visibility = "visible";
      if (passwordInput) passwordInput.autocomplete = "current-password";
    }
  }

  // Czyść czerwoną ramkę błędu w trakcie wpisywania
  [nameInput, emailInput, passwordInput, resetEmailInput].forEach((inp) => {
    inp?.addEventListener("input", () => {
      inp.classList.remove("is-invalid");
      inp.removeAttribute("aria-invalid");
    });
  });

  // Podgląd hasła (ikona oka + eye-off + aria-pressed)
  const EYE_OPEN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const EYE_OFF_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>`;

  if (togglePwdBtn && passwordInput) {
    togglePwdBtn.setAttribute("aria-pressed", "false");
    togglePwdBtn.addEventListener("click", () => {
      const reveal = passwordInput.type === "password";
      passwordInput.type = reveal ? "text" : "password";
      const label = reveal ? "Hide password" : "Show password";
      togglePwdBtn.setAttribute("aria-label", label);
      togglePwdBtn.setAttribute("title", label);
      togglePwdBtn.setAttribute("aria-pressed", String(reveal));
      togglePwdBtn.innerHTML = reveal ? EYE_OFF_SVG : EYE_OPEN_SVG;
    });
  }

  // Pasek siły hasła przy Sign Up (hasła < 6 znaków zawsze blokowane na score 1)
  if (passwordInput && strengthBars && strengthLabel) {
    passwordInput.addEventListener("input", () => {
      const val = passwordInput.value;
      if (!val.length) {
        resetPasswordStrength();
        return;
      }
      if (val.length < 6) {
        strengthBars.dataset.score = "1";
        strengthLabel.textContent = "Too short — min. 6 chars";
        return;
      }

      let score = 1;
      if (val.length >= 10) score++;
      if (/[A-Z]/.test(val) && /[0-9]/.test(val)) score++;
      if (/[^A-Za-z0-9]/.test(val)) score++;

      strengthBars.dataset.score = String(score);
      const labels = ["Min. 6 characters", "Weak", "Fair", "Good", "Strong"];
      strengthLabel.textContent = labels[score];
    });
  }

  switchBtn?.addEventListener("click", () => {
    if (isBusy) return;
    setView(view === "login" ? "signup" : "login");
  });

  forgotBtn?.addEventListener("click", () => {
    if (isBusy) return;
    setView("reset");
  });

  resetBackBtn?.addEventListener("click", () => {
    if (isBusy) return;
    setView("login");
  });

  // DEV ONLY: wejście na konto testowe (wyłącznie localhost)
  if (ENABLE_TEST_LOGIN && testBtn) {
    testBtn.addEventListener("click", () => {
      if (isBusy) return;
      safeSessionSet(TEST_SESSION_KEY, "true");
      safeSessionSet(USER_SESSION_KEY, JSON.stringify(createTestProfile()));
      safeRedirectNow();
    });
  }

  // Przekieruj od razu tylko jeśli użytkownik jest zalogowany I zweryfikowany
  if (auth) {
    onAuthStateChanged(auth, (user) => {
      if (user && isUserVerified(user)) {
        safeRedirectNow();
      }
    });
  }

  // Formularz Email + Hasło
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;
    clearFeedback(feedbackEl);
    clearInvalid();

    if (!auth) {
      showFeedback(
        feedbackEl,
        "Authentication service is currently unavailable. Please try again later.",
        "error"
      );
      return;
    }

    const name = nameInput?.value.trim() || "";
    const email = emailInput?.value.trim() || "";
    const password = passwordInput?.value || "";

    if (view === "signup" && name.length < 2) {
      markInvalid(nameInput);
      showFeedback(feedbackEl, "Enter your full name to create an account.", "error");
      return;
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      markInvalid(emailInput);
      showFeedback(feedbackEl, "Please enter a valid email address.", "error");
      return;
    }

    if (!password || password.length < 6) {
      markInvalid(passwordInput);
      showFeedback(feedbackEl, "Password must be at least 6 characters.", "error");
      return;
    }

    setBusy(true, view === "signup" ? "Creating account..." : "Signing in...", submitBtn);
    try {
      if (view === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        try {
          if (name) await updateProfile(cred.user, { displayName: name });
          await sendEmailVerification(cred.user);
        } finally {
          await signOut(auth).catch(() => {});
        }

        setView("login");
        if (emailInput) emailInput.value = email;
        if (passwordInput) passwordInput.value = "";
        resetPasswordStrength();
        showFeedback(
          feedbackEl,
          `Verification link sent to ${email}. Click it in your inbox (check spam) before signing in.`,
          "info"
        );
        setBusy(false);
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, email, password);
      if (!isUserVerified(cred.user)) {
        const VERIF_COOLDOWN_KEY = "ai_helper_last_verif_sent";
        const lastSent = Number(safeSessionGet(VERIF_COOLDOWN_KEY) || "0");
        const canResend = Date.now() - lastSent > 60000;
        let resent = false;
        if (canResend) {
          try {
            await sendEmailVerification(cred.user);
            safeSessionSet(VERIF_COOLDOWN_KEY, String(Date.now()));
            resent = true;
          } catch {}
        }
        await signOut(auth).catch(() => {});
        showFeedback(
          feedbackEl,
          resent
            ? "Email not verified yet. We sent a fresh verification link to your inbox (check spam)."
            : "Email not verified yet. Please check your inbox (and spam folder) — you can request another link in 1 minute.",
          "error"
        );
        setBusy(false);
        return;
      }

      safeRedirectNow();
    } catch (err) {
      showFeedback(feedbackEl, mapFirebaseError(err), "error");
      setBusy(false);
    }
  });

  // Formularz Reset Password
  resetForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;
    clearFeedback(resetFeedbackEl);
    clearInvalid();

    if (!auth) {
      showFeedback(resetFeedbackEl, "Authentication service is currently unavailable.", "error");
      return;
    }

    const email = resetEmailInput?.value.trim() || "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      markInvalid(resetEmailInput);
      showFeedback(resetFeedbackEl, "Please enter a valid email address.", "error");
      resetEmailInput?.focus();
      return;
    }

    setBusy(true, "Sending link...", resetSubmitBtn);
    try {
      await sendPasswordResetEmail(auth, email);
      showFeedback(
        resetFeedbackEl,
        `Reset link sent to ${email}. Check your inbox (and spam folder).`,
        "info"
      );
    } catch (err) {
      showFeedback(resetFeedbackEl, mapFirebaseError(err), "error");
    } finally {
      setBusy(false);
    }
  });

  // OAuth (Google / GitHub)
  oauthBtns.forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (isBusy) return;
      clearFeedback(feedbackEl);

      if (!auth) {
        showFeedback(
          feedbackEl,
          "Authentication service is currently unavailable.",
          "error"
        );
        return;
      }

      const providerName = btn.getAttribute("data-oauth-provider");
      const provider =
        providerName === "github" ? new GithubAuthProvider() : new GoogleAuthProvider();
      if (providerName === "google") {
        provider.setCustomParameters({ prompt: "select_account" });
      }

      setBusy(true, "Connecting...", btn);
      try {
        await signInWithPopup(auth, provider);
        safeRedirectNow();
      } catch (err) {
        if (
          err?.code !== "auth/popup-closed-by-user" &&
          err?.code !== "auth/cancelled-popup-request"
        ) {
          showFeedback(feedbackEl, mapFirebaseError(err), "error");
        }
        setBusy(false);
      }
    });
  });
}

// =========================================================
// 3. OBSŁUGA STANU NA STRONACH APLIKACJI (Home = public, WSM/AM = chronione)
// =========================================================

if (!alreadyBootstrapped && !isLoginPage && !isTestSessionActive) {
  if (!auth) {
    if (isPublicPage) {
      emitAuthState(null);
    } else {
      redirectToLogin();
    }
  } else {
    onAuthStateChanged(auth, (user) => {
      if (isSigningOut) return;
      if (!user || !isUserVerified(user)) {
        if (isPublicPage) {
          emitAuthState(null);
        } else {
          redirectToLogin();
        }
        return;
      }

      const displayName =
        user.displayName || (user.email ? user.email.split("@")[0] : "Developer");

      emitAuthState({
        uid: user.uid,
        name: displayName,
        email: user.email || "",
        photoURL: user.photoURL || "",
        provider: user.providerData?.[0]?.providerId || "password",
        initials: computeInitials(displayName, user.email),
        isTest: false
      });
    });
  }
}
