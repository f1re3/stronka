/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Cloud Workspace Sync (Firestore + Test Isolation)
   ========================================================= */

import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { db } from "./auth.js";

const TEST_WORKSPACE_KEY = "ai_helper_test_workspace";

let currentUser = null;
let loadedUid = null;
let lastSyncPayload = null;
let syncReady = false;
let saveQueue = Promise.resolve();

function sanitizeHomeProjects(list) {
  if (!Array.isArray(list)) return undefined;
  const ALLOWED_TYPES = new Set(["HTML", "APP"]);
  const ALLOWED_STATUS = new Set(["ready", "in-progress"]);
  return list
    .filter((p) => p && typeof p === "object" && typeof p.name === "string" && p.name.trim())
    .map((p) => ({
      name: String(p.name).trim().slice(0, 60),
      type: ALLOWED_TYPES.has(p.type) ? p.type : "HTML",
      status: ALLOWED_STATUS.has(p.status) ? p.status : "in-progress",
      statusLabel: typeof p.statusLabel === "string" ? p.statusLabel.slice(0, 40) : "In Progress",
      edited: typeof p.edited === "string" ? p.edited.slice(0, 40) : "Just now"
    }));
}

function sanitizeCloudPayload(raw) {
  if (!raw || typeof raw !== "object") return { isFresh: true };
  const clean = { ...raw };
  if (Array.isArray(raw.homeProjects)) {
    clean.homeProjects = sanitizeHomeProjects(raw.homeProjects);
  }
  return clean;
}

function readTestWorkspace() {
  try {
    return JSON.parse(sessionStorage.getItem(TEST_WORKSPACE_KEY) || "null");
  } catch {
    return null;
  }
}

function writeTestWorkspace(partial) {
  const existing = readTestWorkspace() || {};
  const merged = { ...existing, ...partial, updatedAt: new Date().toISOString() };
  try {
    sessionStorage.setItem(TEST_WORKSPACE_KEY, JSON.stringify(merged));
    return { ok: true };
  } catch (err) {
    console.error("[AI Helper Cloud] Test workspace storage full:", err);
    return { ok: false, error: err };
  }
}

function publishCloudSync(payload) {
  const sanitized = sanitizeCloudPayload(payload);
  lastSyncPayload = sanitized;
  syncReady = true;
  window.__AI_HELPER_CLOUD_DATA__ = sanitized;
  window.__AI_HELPER_CLOUD_READY__ = true;
  window.dispatchEvent(new CustomEvent("aihelper:cloud-sync", { detail: sanitized }));
}

async function loadWorkspaceForUser(user) {
  if (!user || loadedUid === user.uid) return;
  loadedUid = user.uid;
  syncReady = false;

  if (user.isTest || !db) {
    const testData = readTestWorkspace();
    publishCloudSync(testData ? testData : { isFresh: true });
    return;
  }

  try {
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    // Użytkownik mógł się wylogować w trakcie żądania sieciowego
    if (!currentUser || currentUser.uid !== user.uid) return;

    if (snap.exists()) {
      publishCloudSync(snap.data());
    } else {
      await setDoc(
        userRef,
        {
          profile: {
            name: user.name,
            email: user.email,
            plan: "starter",
            createdAt: new Date().toISOString()
          }
        },
        { merge: true }
      );
      if (!currentUser || currentUser.uid !== user.uid) return;
      publishCloudSync({ isFresh: true });
    }
  } catch (err) {
    loadedUid = null; // Odblokuj ponowną próbę przy błędach sieciowych
    console.error("[AI Helper Cloud] Load error:", err);
    window.dispatchEvent(new CustomEvent("aihelper:cloud-error", { detail: { op: "load", error: err } }));
  }
}

window.AIHelperCloud = {
  isReady() {
    return syncReady;
  },

  getLastSync() {
    return lastSyncPayload;
  },

  async save(partialData) {
    if (!currentUser || !partialData || typeof partialData !== "object") {
      return { ok: false, skipped: true };
    }

    const uidAtCall = currentUser.uid;
    const isTestAtCall = Boolean(currentUser.isTest || !db);

    if (isTestAtCall) {
      const res = writeTestWorkspace(partialData);
      if (res.ok && lastSyncPayload) {
        lastSyncPayload = { ...lastSyncPayload, ...partialData, isFresh: false };
        window.__AI_HELPER_CLOUD_DATA__ = lastSyncPayload;
      }
      return res;
    }

    // Serializuj zapisy i użyj mergeFields, aby nadpisanie map (projectsStore/appMakerStore) usuwało skasowane projekty
    const runSave = async () => {
      if (!currentUser || currentUser.uid !== uidAtCall) {
        return { ok: false, skipped: true };
      }

      const payload = {
        ...partialData,
        updatedAt: new Date().toISOString()
      };

      try {
        const userRef = doc(db, "users", uidAtCall);
        await setDoc(userRef, payload, { mergeFields: Object.keys(payload) });
        if (currentUser && currentUser.uid === uidAtCall && lastSyncPayload) {
          lastSyncPayload = { ...lastSyncPayload, ...partialData, isFresh: false };
          window.__AI_HELPER_CLOUD_DATA__ = lastSyncPayload;
        }
        return { ok: true };
      } catch (err) {
        console.error("[AI Helper Cloud] Save error:", err);
        window.dispatchEvent(
          new CustomEvent("aihelper:cloud-error", {
            detail: { op: "save", error: err, message: err?.message || "Cloud save failed" }
          })
        );
        return { ok: false, error: err };
      }
    };

    const next = saveQueue.then(runSave, runSave);
    saveQueue = next.catch(() => {});
    return next;
  }
};

window.addEventListener("aihelper:auth", (e) => {
  currentUser = e.detail;
  if (currentUser) {
    loadWorkspaceForUser(currentUser);
  } else {
    loadedUid = null;
    lastSyncPayload = null;
    syncReady = false;
    window.__AI_HELPER_CLOUD_DATA__ = null;
    window.__AI_HELPER_CLOUD_READY__ = false;
  }
});

if (window.__AI_HELPER_USER__) {
  currentUser = window.__AI_HELPER_USER__;
  loadWorkspaceForUser(currentUser);
}
