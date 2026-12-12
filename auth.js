/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Auth Gate & Session Controller (auth.js)
   - Home (index.html) jest publiczny dla gości
   - WSM.html i AM.html wymagają zalogowania
   - Sesja przeżywa Ctrl+F5 i czyści się po zamknięciu karty/przeglądarki
   ========================================================= */

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  initializeAuth,
  browserSessionPersistence,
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
// DEV ONLY: przełącznik konta testowego (przed wydaniem zmień na false i usuń blok z login.html)
// =========================================================
const ENABLE_TEST_LOGIN = true;

const TEST_SESSION_KEY = "ai_helper_test_session";
const TEST_WORKSPACE_KEY = "ai_helper_test_workspace";
const USER_SESSION_KEY = "ai_helper_session_user";

const ALLOWED_REDIRECTS = new Set(["index.html", "WSM.html", "AM.html"]);
const pathPart = window.location.pathname.split("/").pop();
const currentPage = pathPart && pathPart.includes(".") ? pathPart : "index.html";
const isLoginPage = currentPage.toLowerCase() === "login.html";
const isPublicPage = currentPage.toLowerCase() === "index.html";

export let firebaseApp = null;
export let auth = null;
export let db = null;

if (isFirebaseConfigured()) {
  firebaseApp = initializeApp(firebaseConfig);
  auth = initializeAuth(firebaseApp, {
    persistence: browserSessionPersistence,
    popupRedirectResolver: browserPopupRedirectResolver
  });
  db = getFirestore(firebaseApp);
}

function getSafeRedirectTarget() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("redirect") || "index.html";
  return ALLOWED_REDIRECTS.has(raw) ? `./${raw}` : "./index.html";
}

function redirectToLogin(explicitTarget = "") {
  const target = ALLOWED_REDIRECTS.has(explicitTarget || currentPage)
    ? explicitTarget || currentPage
    : "index.html";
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
  // Google i GitHub są już zweryfikowane; konto Email/Hasło wymaga kliknięcia linku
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

function emitAuthState(profile) {
  window.__AI_HELPER_USER__ = profile;
  window.__AI_HELPER_AUTH_READY__ = true;

  try {
    if (profile) {
      sessionStorage.setItem(USER_SESSION_KEY, JSON.stringify(profile));
    } else {
      sessionStorage.removeItem(USER_SESSION_KEY);
    }
  } catch {}

  document.body.classList.remove("auth-checking");
  window.dispatchEvent(new CustomEvent("aihelper:auth", { detail: profile }));
}

function mapFirebaseError(error) {
  const code = error?.code || "";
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
      return "Enable this sign-in method in Firebase Console first.";
    case "auth/unauthorized-domain":
      return "Add this domain to Firebase Authorized Domains.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection.";
    default:
      return error?.message || "Authentication failed. Please try again.";
  }
}

export async function signOutUser() {
  sessionStorage.removeItem(TEST_SESSION_KEY);
  sessionStorage.removeItem(TEST_WORKSPACE_KEY);
  sessionStorage.removeItem(USER_SESSION_KEY);

  // Wyczyść lokalny cache projektów, żeby nie mieszał się między kontami
  localStorage.removeItem("homeProjects");
  localStorage.removeItem("aiHelperProjectsStore");
  localStorage.removeItem("projectName");
  localStorage.removeItem("activeProject_HTML");
  localStorage.removeItem("activeProject_APP");
  sessionStorage.removeItem("ai_helper_gh_tokens");

  window.__AI_HELPER_USER__ = null;

  if (auth && auth.currentUser) {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("[AI Helper Auth] Sign out error:", err);
    }
  }

  window.location.replace("./index.html");
}

window.aiHelperSignOut = signOutUser;

// Podpięcie przycisku wylogowania w menu konta
const signOutBtn = document.getElementById("Back-Btn");
if (signOutBtn) {
  signOutBtn.addEventListener("click", () => {
    signOutUser();
  });
}

// Na publicznym Home przechwytuj linki do chronionych podstron dla gościa (szybszy redirect bez mignięcia)
if (isPublicPage) {
  document.addEventListener("click", (e) => {
    if (window.__AI_HELPER_USER__) return;
    const link = e.target.closest("a[href]");
    if (!link) return;

    const href = link.getAttribute("href") || "";
    if (href.includes("WSM.html")) {
      e.preventDefault();
      window.location.href = "./login.html?redirect=WSM.html";
    } else if (href.includes("AM.html")) {
      e.preventDefault();
      window.location.href = "./login.html?redirect=AM.html";
    }
  });
}

// =========================================================
// 1. SPRAWDZENIE AKTYWNEJ SESJI TESTOWEJ (działa nawet bez Firebase)
// =========================================================

const isTestSessionActive =
  ENABLE_TEST_LOGIN && sessionStorage.getItem(TEST_SESSION_KEY) === "true";

if (isTestSessionActive) {
  if (isLoginPage) {
    window.location.replace(getSafeRedirectTarget());
  } else {
    emitAuthState(createTestProfile());
  }
}

// =========================================================
// 2. LOGIKA STRONY LOGOWANIA (login.html)
// =========================================================

if (isLoginPage && !isTestSessionActive) {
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

  if (!ENABLE_TEST_LOGIN && testWrap) {
    testWrap.remove();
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
    [nameInput, emailInput, passwordInput, resetEmailInput].forEach((inp) =>
      inp?.classList.remove("is-invalid")
    );
  }

  function setBusy(busy, label) {
    isBusy = busy;
    if (submitBtn) {
      submitBtn.disabled = busy;
      if (busy && label) submitBtn.textContent = label;
      else if (!busy) {
        submitBtn.innerHTML =
          view === "signup"
            ? 'Create Account <span aria-hidden="true">&rarr;</span>'
            : 'Sign In <span aria-hidden="true">&rarr;</span>';
      }
    }
    if (resetSubmitBtn) {
      resetSubmitBtn.disabled = busy;
      if (busy && label) resetSubmitBtn.textContent = label;
      else if (!busy) resetSubmitBtn.innerHTML = 'Send Reset Link <span aria-hidden="true">&rarr;</span>';
    }
    oauthBtns.forEach((b) => (b.disabled = busy));
    if (testBtn) testBtn.disabled = busy;
  }

  function setView(nextView) {
    view = nextView;
    clearFeedback(feedbackEl);
    clearFeedback(resetFeedbackEl);
    clearInvalid();

    if (view === "reset") {
      form.classList.add("hidden");
      extrasEl.classList.add("hidden");
      resetForm.classList.remove("hidden");
      titleEl.textContent = "Reset Password";
      subtitleEl.textContent = "Enter your email and we'll send you a link to reset your password.";
      if (emailInput.value.trim() && !resetEmailInput.value.trim()) {
        resetEmailInput.value = emailInput.value.trim();
      }
      resetEmailInput.focus();
      return;
    }

    resetForm.classList.add("hidden");
    form.classList.remove("hidden");
    extrasEl.classList.remove("hidden");

    if (view === "signup") {
      titleEl.textContent = "Create your account";
      subtitleEl.textContent = "Set up your workspace to start building with cloud sync.";
      nameFieldWrap.classList.remove("hidden");
      strengthWrap.classList.remove("hidden");
      submitBtn.innerHTML = 'Create Account <span aria-hidden="true">&rarr;</span>';
      switchPromptEl.textContent = "Already have an account?";
      switchBtn.textContent = "Sign in";
      forgotBtn.style.visibility = "hidden";
      passwordInput.autocomplete = "new-password";
    } else {
      titleEl.textContent = "Log In to AI Helper";
      subtitleEl.textContent = "Welcome back! Enter your details to access your workspace.";
      nameFieldWrap.classList.add("hidden");
      strengthWrap.classList.add("hidden");
      submitBtn.innerHTML = 'Sign In <span aria-hidden="true">&rarr;</span>';
      switchPromptEl.textContent = "Don't have an account?";
      switchBtn.textContent = "Sign up";
      forgotBtn.style.visibility = "visible";
      passwordInput.autocomplete = "current-password";
    }
  }

  // Podgląd hasła (ikona oka)
  if (togglePwdBtn && passwordInput) {
    togglePwdBtn.addEventListener("click", () => {
      const hidden = passwordInput.type === "password";
      passwordInput.type = hidden ? "text" : "password";
      togglePwdBtn.setAttribute("aria-label", hidden ? "Hide password" : "Show password");
    });
  }

  // Pasek siły hasła przy Sign Up
  if (passwordInput && strengthBars && strengthLabel) {
    passwordInput.addEventListener("input", () => {
      const val = passwordInput.value;
      let score = 0;
      if (val.length >= 6) score++;
      if (val.length >= 10) score++;
      if (/[A-Z]/.test(val) && /[0-9]/.test(val)) score++;
      if (/[^A-Za-z0-9]/.test(val)) score++;

      strengthBars.dataset.score = String(val.length ? Math.max(score, 1) : 0);
      const labels = ["Min. 6 characters", "Weak", "Fair", "Good", "Strong"];
      strengthLabel.textContent = labels[val.length ? Math.max(score, 1) : 0];
    });
  }

  switchBtn.addEventListener("click", () => {
    if (isBusy) return;
    setView(view === "login" ? "signup" : "login");
  });

  forgotBtn.addEventListener("click", () => {
    if (isBusy) return;
    setView("reset");
  });

  resetBackBtn.addEventListener("click", () => {
    if (isBusy) return;
    setView("login");
  });

  // DEV ONLY: wejście na konto testowe
  if (ENABLE_TEST_LOGIN && testBtn) {
    testBtn.addEventListener("click", () => {
      if (isBusy) return;
      sessionStorage.setItem(TEST_SESSION_KEY, "true");
      sessionStorage.setItem(USER_SESSION_KEY, JSON.stringify(createTestProfile()));
      window.location.replace(getSafeRedirectTarget());
    });
  }

  // Przekieruj od razu tylko jeśli użytkownik jest zalogowany I zweryfikowany
  if (auth) {
    onAuthStateChanged(auth, (user) => {
      if (user && isUserVerified(user)) {
        window.location.replace(getSafeRedirectTarget());
      }
    });
  }

  // Formularz Email + Hasło
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;
    clearFeedback(feedbackEl);
    clearInvalid();

    if (!auth) {
      showFeedback(
        feedbackEl,
        "Firebase is not configured yet. Add keys in firebase-config.js or use Test Account.",
        "error"
      );
      return;
    }

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (view === "signup" && name.length < 2) {
      nameInput.classList.add("is-invalid");
      showFeedback(feedbackEl, "Enter your full name to create an account.", "error");
      nameInput.focus();
      return;
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      emailInput.classList.add("is-invalid");
      showFeedback(feedbackEl, "Please enter a valid email address.", "error");
      emailInput.focus();
      return;
    }

    if (!password || password.length < 6) {
      passwordInput.classList.add("is-invalid");
      showFeedback(feedbackEl, "Password must be at least 6 characters.", "error");
      passwordInput.focus();
      return;
    }

    setBusy(true, view === "signup" ? "Creating account..." : "Signing in...");
    try {
      if (view === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name) await updateProfile(cred.user, { displayName: name });
        await sendEmailVerification(cred.user);
        await signOut(auth);

        setView("login");
        emailInput.value = email;
        passwordInput.value = "";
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
        await sendEmailVerification(cred.user).catch(() => {});
        await signOut(auth);
        showFeedback(
          feedbackEl,
          "Email not verified yet. We sent a verification link to your inbox (check spam).",
          "error"
        );
        setBusy(false);
        return;
      }

      window.location.replace(getSafeRedirectTarget());
    } catch (err) {
      showFeedback(feedbackEl, mapFirebaseError(err), "error");
      setBusy(false);
    }
  });

  // Formularz Reset Password
  resetForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;
    clearFeedback(resetFeedbackEl);
    clearInvalid();

    if (!auth) {
      showFeedback(resetFeedbackEl, "Firebase is not configured yet (firebase-config.js).", "error");
      return;
    }

    const email = resetEmailInput.value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      resetEmailInput.classList.add("is-invalid");
      showFeedback(resetFeedbackEl, "Please enter a valid email address.", "error");
      resetEmailInput.focus();
      return;
    }

    setBusy(true, "Sending link...");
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
          "Firebase is not configured yet. Add keys in firebase-config.js or use Test Account.",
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

      setBusy(true, `Connecting to ${providerName === "github" ? "GitHub" : "Google"}...`);
      try {
        await signInWithPopup(auth, provider);
        window.location.replace(getSafeRedirectTarget());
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

if (!isLoginPage && !isTestSessionActive) {
  if (!auth) {
    if (isPublicPage) {
      emitAuthState(null);
    } else {
      redirectToLogin();
    }
  } else {
    onAuthStateChanged(auth, (user) => {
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