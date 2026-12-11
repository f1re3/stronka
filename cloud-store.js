/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Cloud Workspace Sync (Firestore + Test Isolation)
   ========================================================= */

import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { db } from "./auth.js";

const TEST_WORKSPACE_KEY = "ai_helper_test_workspace";

let currentUser = null;
let loadedUid = null;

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
  } catch {}
}

async function loadWorkspaceForUser(user) {
  if (!user || loadedUid === user.uid) return;
  loadedUid = user.uid;

  if (user.isTest || !db) {
    const testData = readTestWorkspace();
    window.dispatchEvent(
      new CustomEvent("aihelper:cloud-sync", {
        detail: testData ? testData : { isFresh: true }
      })
    );
    return;
  }

  try {
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      window.dispatchEvent(new CustomEvent("aihelper:cloud-sync", { detail: snap.data() }));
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
      window.dispatchEvent(new CustomEvent("aihelper:cloud-sync", { detail: { isFresh: true } }));
    }
  } catch (err) {
    console.error("[AI Helper Cloud] Load error:", err);
  }
}

window.AIHelperCloud = {
  async save(partialData) {
    if (!currentUser) return;

    if (currentUser.isTest || !db) {
      writeTestWorkspace(partialData);
      return;
    }

    try {
      const userRef = doc(db, "users", currentUser.uid);
      await setDoc(
        userRef,
        {
          ...partialData,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
    } catch (err) {
      console.error("[AI Helper Cloud] Save error:", err);
    }
  }
};

window.addEventListener("aihelper:auth", (e) => {
  currentUser = e.detail;
  if (currentUser) {
    loadWorkspaceForUser(currentUser);
  } else {
    loadedUid = null;
  }
});

if (window.__AI_HELPER_USER__) {
  currentUser = window.__AI_HELPER_USER__;
  loadWorkspaceForUser(currentUser);
}