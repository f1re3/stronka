/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Firebase Configuration
   Wklej tutaj dane z Firebase Console -> Project Settings
   ========================================================= */

export const firebaseConfig = {
    apiKey: "AIzaSyCo8UJbqw8lqcUrdurqxeSJu2_3o_scOcU",
    authDomain: "ai-helper-stronka.firebaseapp.com",
    projectId: "ai-helper-stronka",
    storageBucket: "ai-helper-stronka.firebasestorage.app",
    messagingSenderId: "152641552670",
    appId: "1:152641552670:web:a5997e716657dbabd3c90f"
};

export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    !firebaseConfig.apiKey.startsWith("WKLEJ_") &&
    Boolean(firebaseConfig.authDomain) &&
    !firebaseConfig.authDomain.startsWith("WKLEJ_") &&
    Boolean(firebaseConfig.projectId) &&
    !firebaseConfig.projectId.startsWith("WKLEJ_")
  );
}