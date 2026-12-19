/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — App Maker Studio Engine (Mobile + Desktop)
   5-Tab Cross-Platform Workbench: Visual Canvas, Flow & Screens,
   Backend & Data, Code & Files, Build & Deploy + AI Helper
   ========================================================= */

import { auth } from "./auth.js";

const AM_STORE_KEY = "aiHelperAppMakerStore";
const WORKER_URL = "https://ai-helper-api.sobiech151205.workers.dev";

// =========================================================
// 1. THEME SYNC (Matches script.js behavior)
// =========================================================
const savedLight = (() => {
  try { return localStorage.getItem("lightMode") === "true"; } catch { return false; }
})();
document.documentElement.classList.toggle("light-mode", savedLight);
document.body.classList.toggle("light-mode", savedLight);
const amThemeMeta = document.querySelector('meta[name="theme-color"]');
if (amThemeMeta) amThemeMeta.setAttribute("content", savedLight ? "#f7f7f8" : "#09090b");

const amQuickThemeBtn = document.getElementById("quick-theme-btn");
if (amQuickThemeBtn) {
  amQuickThemeBtn.setAttribute("aria-pressed", String(savedLight));
  amQuickThemeBtn.addEventListener("click", () => {
    const isLight = document.body.classList.toggle("light-mode");
    document.documentElement.classList.toggle("light-mode", isLight);
    amQuickThemeBtn.setAttribute("aria-pressed", String(isLight));
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", isLight ? "#f7f7f8" : "#09090b");
    try { localStorage.setItem("lightMode", String(isLight)); } catch {}
  });
}

// =========================================================
// 2. HELPERS
// =========================================================
function sanitizeAmFilePath(rawPath) {
  const cleaned = String(rawPath || "").trim().replace(/\\/g, "/");
  if (!cleaned || /[\x00-\x1f<>:"|?*]/.test(cleaned)) return null;
  if (/^[a-zA-Z]:/.test(cleaned) || cleaned.startsWith("/")) return null;
  const parts = cleaned.split("/").filter((p) => p && p !== ".");
  if (parts.length === 0 || parts.some((p) => p === "..")) return null;
  return parts.join("/");
}

function isReservedKey(name) {
  return ["__proto__", "constructor", "prototype", "toString", "valueOf", "hasOwnProperty"].includes(String(name || ""));
}

function safeIdentifier(str, fallback = "Screen") {
  const cleaned = String(str || "").replace(/[^a-zA-Z0-9_]/g, "");
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `${fallback}${cleaned}` : cleaned;
}

function safeSqlIdent(str, fallback = "col") {
  const cleaned = String(str || "").replace(/[^a-zA-Z0-9_]/g, "_").replace(/^_+/, "");
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `${fallback}_${cleaned}` : cleaned;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function nowStamp() {
  return new Date().toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function slugify(name) {
  return String(name || "app")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "ai-app";
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("am-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

// =========================================================
// 3. DEFAULT CROSS-PLATFORM PROJECT TEMPLATE
// =========================================================
const COMPONENT_PALETTE = [
  { type: "container", label: "Container", icon: '<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="4 3"/>' },
  { type: "text", label: "Text", icon: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>' },
  { type: "image", label: "Image", icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>' },
  { type: "button", label: "Button", icon: '<rect x="3" y="7" width="18" height="10" rx="3"/><path d="M8 12h8"/>' },
  { type: "card", label: "Card", icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/>' },
  { type: "list", label: "List View", icon: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>' },
  { type: "chart", label: "Chart", icon: '<path d="M18 20V10M12 20V4M6 20v-6"/>' },
  { type: "input", label: "Input Form", icon: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h5"/>' },
  { type: "nav", label: "Adaptive Nav", icon: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M3 16h18"/>' }
];

function createDefaultProjectData(projectName = "FitTrack Studio", targetMode = "cross") {
  const slug = slugify(projectName);
  const targetLabel =
    targetMode === "mobile"
      ? "Mobile Only"
      : targetMode === "desktop"
      ? "Desktop Only"
      : "Mobile + Desktop";

  return {
    name: projectName,
    targetMode,
    targetLabel,
    version: "v1.0.4",
    activeProfile: "release",
    screens: [
      {
        id: "home",
        name: "Home",
        stack: "Main Navigator",
        platforms: ["mobile", "desktop"],
        authGuard: true,
        x: 340,
        y: 230,
        components: [
          { id: "c-greeting", type: "greeting", label: "Hello, Alex", sub: "Synced across Phone & Desktop · 4 workouts this week", platform: "all" },
          { id: "c-chart", type: "chart", label: "Weekly Progress", sub: "Active minutes · Mon–Sun", platform: "all" },
          { id: "c-workouts", type: "workouts", label: "Today's Sessions", sub: "Tap or click any routine to open details", platform: "all" },
          { id: "c-desktop-kpi", type: "card", label: "Desktop Telemetry Panel", sub: "Live local SQLite sync · 12ms latency · ⌘K Quick Jump", platform: "desktop" }
        ]
      },
      {
        id: "activity",
        name: "ActivityTracker",
        stack: "Main Navigator",
        platforms: ["mobile", "desktop"],
        authGuard: true,
        x: 610,
        y: 230,
        components: [
          { id: "c-act-head", type: "text", label: "Activity & Telemetry", sub: "Real-time metrics collected from mobile sensors & desktop logs", platform: "all" },
          { id: "c-act-chart", type: "chart", label: "Calorie Output Trend", sub: "Last 7 days · 2,480 kcal total", platform: "all" },
          { id: "c-act-list", type: "list", label: "Recent Sessions", sub: "Cardio Blast (25m) · Strength Core (40m) · Mobility (15m)", platform: "all" }
        ]
      },
      {
        id: "workout-detail",
        name: "WorkoutDetail",
        stack: "Workout Flow",
        platforms: ["mobile", "desktop"],
        authGuard: true,
        x: 610,
        y: 36,
        components: [
          { id: "c-wd-timer", type: "timer", label: "Cardio Blast", sub: "25 min · Intermediate · 320 kcal", platform: "all" },
          { id: "c-wd-steps", type: "list", label: "Interval Sequence", sub: "Warmup 5m → HIIT Sprints 15m → Cooldown 5m", platform: "all" }
        ]
      },
      {
        id: "analytics",
        name: "Analytics",
        stack: "Main Navigator",
        platforms: ["desktop", "mobile"],
        authGuard: true,
        x: 610,
        y: 440,
        components: [
          { id: "c-an-head", type: "text", label: "Performance Analytics", sub: "Multi-column desktop layout & compact mobile breakdown", platform: "all" },
          { id: "c-an-card", type: "card", label: "Streak Consistency: 94%", sub: "14 active days · +12% vs last month", platform: "all" },
          { id: "c-an-chart", type: "chart", label: "Weekly Volume Distribution", sub: "Strength vs Endurance", platform: "all" }
        ]
      },
      {
        id: "settings",
        name: "Settings",
        stack: "Modals & Windows",
        platforms: ["mobile", "desktop"],
        authGuard: false,
        x: 900,
        y: 230,
        components: [
          { id: "c-set-head", type: "text", label: "App & Sync Preferences", sub: "Offline SQLite storage, notifications & desktop window behavior", platform: "all" },
          { id: "c-set-input", type: "input", label: "Device Display Name", sub: "Alex's Workstation & Phone", platform: "all" },
          { id: "c-set-btn", type: "button", label: "Force Cloud & Local Sync", sub: "Syncs mobile & desktop database immediately", platform: "all" }
        ]
      },
      {
        id: "login",
        name: "Login",
        stack: "Authentication Stack",
        platforms: ["mobile", "desktop"],
        authGuard: false,
        x: 70,
        y: 230,
        components: [
          { id: "c-login-h", type: "text", label: `Sign in to ${projectName}`, sub: "Single account across iOS, Android, Windows & macOS", platform: "all" },
          { id: "c-login-in", type: "input", label: "Work or Personal Email", sub: "you@example.com", platform: "all" },
          { id: "c-login-btn", type: "button", label: "Continue to Workspace", sub: "Authenticates & unlocks local vault", platform: "all" }
        ]
      }
    ],
    edges: [
      { id: "e1", from: "login", to: "home", trigger: "onSuccess", label: "onSuccess · AuthGuard" },
      { id: "e2", from: "home", to: "workout-detail", trigger: "onPress", label: "onPress / onClick" },
      { id: "e3", from: "home", to: "activity", trigger: "onPress", label: "Tab / Sidebar" },
      { id: "e4", from: "home", to: "analytics", trigger: "onPress", label: "Tab / Sidebar" },
      { id: "e5", from: "activity", to: "settings", trigger: "onKeyShortcut", label: "⌘, / Settings" },
      { id: "e6", from: "workout-detail", to: "settings", trigger: "onBack", label: "onComplete / Back" }
    ],
    tables: [
      {
        name: "users",
        columns: [
          { name: "id", type: "INTEGER", details: "PRIMARY KEY, AUTOINCREMENT", pk: true },
          { name: "name", type: "TEXT", details: "NOT NULL" },
          { name: "email", type: "TEXT", details: "UNIQUE, NOT NULL" },
          { name: "plan", type: "TEXT", details: "'free' | 'pro' | 'team'" }
        ],
        relations: ["users.id → sessions.user_id", "users.id → device_sync.user_id"]
      },
      {
        name: "workouts",
        columns: [
          { name: "id", type: "INTEGER", details: "PRIMARY KEY, AUTOINCREMENT", pk: true },
          { name: "title", type: "TEXT", details: "NOT NULL" },
          { name: "duration", type: "INTEGER", details: "minutes" },
          { name: "difficulty", type: "TEXT", details: "'beginner', 'intermediate', 'advanced'" },
          { name: "calories_burn", type: "INTEGER", details: "estimated kcal" },
          { name: "platform_tag", type: "TEXT", details: "'mobile+desktop'" }
        ],
        relations: ["workouts.id → sessions.workout_id"]
      },
      {
        name: "sessions",
        columns: [
          { name: "id", type: "INTEGER", details: "PRIMARY KEY, AUTOINCREMENT", pk: true },
          { name: "user_id", type: "INTEGER", details: "FK → users.id", fk: "users.id" },
          { name: "workout_id", type: "INTEGER", details: "FK → workouts.id", fk: "workouts.id" },
          { name: "completed_at", type: "TEXT", details: "ISO-8601 timestamp" },
          { name: "duration_sec", type: "INTEGER", details: "elapsed seconds" }
        ],
        relations: ["users.id → sessions.user_id", "workouts.id → sessions.workout_id"]
      },
      {
        name: "device_sync",
        columns: [
          { name: "id", type: "INTEGER", details: "PRIMARY KEY, AUTOINCREMENT", pk: true },
          { name: "user_id", type: "INTEGER", details: "FK → users.id", fk: "users.id" },
          { name: "device_type", type: "TEXT", details: "'ios' | 'android' | 'windows' | 'macos'" },
          { name: "last_synced_at", type: "TEXT", details: "UTC ISO timestamp" }
        ],
        relations: ["users.id → device_sync.user_id"]
      }
    ],
    mockDb: {
      workouts: [
        { id: 1, title: "Cardio Blast", duration: 25, difficulty: "intermediate", calories_burn: 320, platform_tag: "mobile+desktop" },
        { id: 2, title: "Strength Training", duration: 40, difficulty: "advanced", calories_burn: 450, platform_tag: "mobile+desktop" },
        { id: 3, title: "Desk Mobility Reset", duration: 12, difficulty: "beginner", calories_burn: 95, platform_tag: "desktop" }
      ],
      sessions: [
        { id: 101, user_id: 1, workout_id: 1, completed_at: "2026-12-19T08:30:00Z", duration_sec: 1500 }
      ],
      users: [
        { id: 1, name: "Alex Mercer", email: "alex@aihelper.dev", plan: "pro" }
      ],
      device_sync: [
        { id: 1, user_id: 1, device_type: "ios", last_synced_at: "2026-12-19T16:40:00Z" },
        { id: 2, user_id: 1, device_type: "windows", last_synced_at: "2026-12-19T16:42:00Z" }
      ]
    },
    endpoints: [
      { method: "GET", path: "/api/workouts", table: "workouts", description: "List all routines" },
      { method: "GET", path: "/api/workouts/1", table: "workouts", description: "Fetch workout detail" },
      { method: "POST", path: "/api/sessions/complete", table: "sessions", description: "Log completed session & sync" },
      { method: "GET", path: "/api/sync/devices", table: "device_sync", description: "Check phone & desktop sync status" },
      { method: "GET", path: "/api/users/stats", table: "users", description: "Fetch aggregated user stats" }
    ],
    builds: {
      android: { status: "success", progress: 100, artifact: `${slug}-v1.0.4.apk`, size: "28.4 MB", sub: "AAB generated · Signed · API 34" },
      ios: { status: "success", progress: 100, artifact: `${projectName.replace(/\s+/g, "")}.ipa`, size: "34.1 MB", sub: "TestFlight Ready · Provisioned · iOS 17+" },
      desktop: { status: "success", progress: 100, artifact: `${projectName.replace(/\s+/g, "")}_1.0.4_x64.exe`, macArtifact: `${projectName.replace(/\s+/g, "")}_1.0.4.dmg`, linuxArtifact: `${slug}_1.0.4.AppImage`, size: "41.2 MB / 38.5 MB", sub: "Tauri 2 Native · Win11 / macOS / Linux" },
      pwa: { status: "live", progress: 100, url: `https://${slug}.aihelper.app`, sub: "SSL Active · Edge CDN · Offline PWA Sync" }
    },
    recentBuilds: [
      { version: "v1.0.4", label: "Production Release (Mobile + Desktop)", status: "Success", time: "16:51" },
      { version: "v1.0.3-beta", label: "Beta Testing (Android + Windows)", status: "Success", time: "Yesterday" },
      { version: "v1.0.2", label: "Hotfix Sync Engine", status: "Success", time: "3 days ago" }
    ],
    credentials: [
      { id: "android-ks", name: "Android KeyStore", configured: true },
      { id: "apple-cert", name: "Apple Certs & Profiles", configured: true },
      { id: "win-sign", name: "Windows Code Signing", configured: true },
      { id: "mac-notary", name: "macOS Notarization", configured: true }
    ],
    files: [
      {
        path: "app.config.json",
        target: "shared",
        content: JSON.stringify({
          name: projectName,
          slug,
          version: "1.0.4",
          targets: {
            mobile: ["ios", "android"],
            desktop: ["windows", "macos", "linux"],
            web: ["pwa"]
          },
          runtime: {
            mobileBridge: "Capacitor / React Native",
            desktopShell: "Tauri 2 Native Window + System Tray",
            database: "Embedded SQLite + Cloud Sync"
          }
        }, null, 2)
      },
      {
        path: "src/shared/App.tsx",
        target: "shared",
        content: `import React from "react";\nimport { PlatformShell } from "./PlatformShell";\nimport { HomeScreen } from "../screens/HomeScreen";\nimport { WorkoutDetailScreen } from "../screens/WorkoutDetailScreen";\n\nexport function App() {\n  return (\n    <PlatformShell\n      mobileNavigation="bottom-tabs"\n      desktopNavigation="collapsible-sidebar"\n      commandPaletteShortcut="Mod+K"\n    >\n      <HomeScreen />\n    </PlatformShell>\n  );\n}\n`
      },
      {
        path: "src/screens/HomeScreen.tsx",
        target: "shared",
        content: `import React from "react";\nimport { usePlatform, useAppState } from "../shared/store";\n\nexport function HomeScreen() {\n  const { isDesktop, isMobile } = usePlatform();\n  const { workouts, openScreen } = useAppState();\n\n  return (\n    <main className={isDesktop ? "desktop-grid-2col" : "mobile-stack"}>\n      <header>\n        <h1>Hello, Alex</h1>\n        <p>Synced across Phone & Desktop</p>\n      </header>\n      <section className="workouts-list">\n        {workouts.map((w) => (\n          <button key={w.id} onClick={() => openScreen("workout-detail", { id: w.id })}>\n            <strong>{w.title}</strong>\n            <span>{w.duration} min · {w.calories_burn} kcal</span>\n          </button>\n        ))}\n      </section>\n    </main>\n  );\n}\n`
      },
      {
        path: "src/mobile/MobileNavigator.tsx",
        target: "mobile",
        content: `// Native iOS & Android Bottom Tab + Gesture Stack Navigator\nexport const MobileNavigatorConfig = {\n  initialRoute: "Home",\n  gestureEnabled: true,\n  transitionSpec: "slide-from-right",\n  safeAreaInsets: true,\n  hapticFeedback: true,\n  tabs: ["Home", "ActivityTracker", "Analytics", "Settings"]\n};\n`
      },
      {
        path: "src/desktop/DesktopShell.tsx",
        target: "desktop",
        content: `// Native Windows / macOS / Linux Window Shell (Tauri / Electron)\nexport const DesktopWindowConfig = {\n  title: ${JSON.stringify(projectName)},\n  minWidth: 1024,\n  minHeight: 680,\n  titleBarStyle: "overlay",\n  systemTray: true,\n  shortcuts: {\n    commandPalette: "CmdOrCtrl+K",\n    syncNow: "CmdOrCtrl+S",\n    openSettings: "CmdOrCtrl+,"\n  }\n};\n`
      },
      {
        path: "src/desktop/tauri.conf.json",
        target: "desktop",
        content: JSON.stringify({
          productName: projectName,
          version: "1.0.4",
          identifier: `dev.aihelper.${slug.replace(/-/g, "")}`,
          app: {
            windows: [{ title: projectName, width: 1280, height: 800, resizable: true }]
          },
          bundle: {
            active: true,
            targets: ["msi", "nsis", "dmg", "appimage"]
          }
        }, null, 2)
      },
      {
        path: "src/backend/schema.sql",
        target: "backend",
        content: `-- Embedded SQLite schema shared by Mobile & Desktop runtimes\nCREATE TABLE IF NOT EXISTS users (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  name TEXT NOT NULL,\n  email TEXT UNIQUE NOT NULL,\n  plan TEXT DEFAULT 'pro'\n);\n\nCREATE TABLE IF NOT EXISTS workouts (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  title TEXT NOT NULL,\n  duration INTEGER,\n  difficulty TEXT,\n  calories_burn INTEGER,\n  platform_tag TEXT DEFAULT 'mobile+desktop'\n);\n\nCREATE TABLE IF NOT EXISTS sessions (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  user_id INTEGER REFERENCES users(id),\n  workout_id INTEGER REFERENCES workouts(id),\n  completed_at TEXT,\n  duration_sec INTEGER\n);\n`
      },
      {
        path: "src/backend/server.ts",
        target: "backend",
        content: `import express from "express";\nimport Database from "better-sqlite3";\n\nconst app = express();\napp.use(express.json());\nconst db = new Database("app-local.db");\n\napp.get("/api/workouts", (_req, res) => {\n  const rows = db.prepare("SELECT * FROM workouts").all();\n  res.json({ success: true, count: rows.length, data: rows });\n});\n\napp.listen(3000, () => {\n  console.log("[Server] Local API listening on port 3000 (Mobile + Desktop)");\n});\n`
      }
    ],
    chat: [
      {
        role: "assistant",
        text: `App Maker studio initialized for **${projectName}** (${targetLabel}). Switch between **Phone**, **Desktop**, or **Both** in Visual Canvas, wire screens in Flow, configure local SQLite tables in Backend, or build native installers in Build & Deploy.`,
        checks: [
          "Configured cross-platform shell (iOS, Android, Windows, macOS)",
          "Loaded interactive screens & responsive adaptive layout",
          "Initialized embedded SQLite schema & local API on port 3000"
        ]
      }
    ]
  };
}

// =========================================================
// 4. STATE & PERSISTENCE (Syncs with Home projects & Cloud)
// =========================================================
let homeProjects = [];
let amStore = {};
let activeProjectName = "";
let project = null;

const uiState = {
  activeTab: "canvas",
  previewPlatform: "mobile", // "mobile" | "desktop" | "split"
  devicePreset: "iphone16",
  phoneLandscape: false,
  canvasTool: "interact", // "interact" | "inspect" | "sketch"
  activeScreenId: "home",
  selectedComponentId: null,
  activeFlowScreenId: "workout-detail",
  activeTriggerFilter: null,
  flowZoom: 0.9,
  flowPlatformFilter: "all",
  activeTableName: "workouts",
  activeEndpointIdx: 0,
  activeApiSubtab: "body",
  lastApiResponse: null,
  serverRunning: true,
  activeFilePath: "src/shared/App.tsx",
  openTabs: ["src/shared/App.tsx", "src/desktop/DesktopShell.tsx", "src/mobile/MobileNavigator.tsx"],
  codeTargetFilter: "all",
  codeSearch: "",
  timerRunning: false,
  timerSeconds: 25 * 60,
  timerInterval: null,
  undoStack: [],
  redoStack: [],
  sketchColor: "#f59e0b",
  sketchStrokes: [],
  attachedFile: null,
  aiBusy: false,
  cloudHydrated: false
};

function loadStore(skipCloudPersist = false) {
  try {
    const parsedHome = JSON.parse(localStorage.getItem("homeProjects") || "[]");
    homeProjects = Array.isArray(parsedHome) ? parsedHome : [];
  } catch {
    homeProjects = [];
  }
  try {
    const parsedAm = JSON.parse(localStorage.getItem(AM_STORE_KEY) || "{}");
    amStore = Object.assign(Object.create(null), parsedAm && typeof parsedAm === "object" ? parsedAm : {});
  } catch {
    amStore = Object.create(null);
  }

  let appProjects = homeProjects.filter((p) => (p.type || "HTML") === "APP" && !isReservedKey(p.name));
  if (appProjects.length === 0) {
    const starter = {
      name: "FitTrack Studio",
      type: "APP",
      status: "in-progress",
      statusLabel: "In Progress",
      edited: "Just now"
    };
    homeProjects.unshift(starter);
    appProjects = [starter];
    try {
      localStorage.setItem("homeProjects", JSON.stringify(homeProjects));
    } catch {}
  }

  const savedActive = localStorage.getItem("activeProject_APP");
  if (savedActive && !isReservedKey(savedActive) && appProjects.some((p) => p.name === savedActive)) {
    activeProjectName = savedActive;
  } else {
    activeProjectName = appProjects[0].name;
    try {
      localStorage.setItem("activeProject_APP", activeProjectName);
    } catch {}
  }

  if (!Object.hasOwn(amStore, activeProjectName) || !amStore[activeProjectName]) {
    amStore[activeProjectName] = createDefaultProjectData(activeProjectName, "cross");
    if (!skipCloudPersist) persistAll();
  }
  project = amStore[activeProjectName];
  if (project.targetMode === "desktop") uiState.previewPlatform = "desktop";
  else if (project.targetMode === "mobile") uiState.previewPlatform = "mobile";
  else uiState.previewPlatform = "mobile";
  syncProjectHeaderControls();
}

function syncProjectHeaderControls() {
  if (!project) return;
  document.querySelectorAll("#am-platform-switch .am-seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.platform === uiState.previewPlatform);
  });
  const dbSel = document.getElementById("am-db-engine");
  if (dbSel) dbSel.value = project.dbEngine || "sqlite";
  const clusterSel = document.getElementById("am-build-cluster");
  if (clusterSel) clusterSel.value = project.buildCluster || "cloud";
  const verSel = document.getElementById("am-build-version");
  if (verSel && project.version) {
    const matchOpt = Array.from(verSel.options).find((o) => o.value === project.version);
    if (matchOpt) verSel.value = project.version;
  }
  const frameLbl = document.getElementById("am-frame-label");
  if (frameLbl) {
    frameLbl.textContent =
      uiState.previewPlatform === "split"
        ? "Dual Sync Frame"
        : uiState.previewPlatform === "desktop"
        ? `${uiState.devicePreset === "win11" ? "Windows 11" : "macOS"} Frame`
        : uiState.phoneLandscape
        ? "Landscape Frame"
        : "Responsive Frame";
  }
}

function persistAll() {
  if (activeProjectName && project && !isReservedKey(activeProjectName)) {
    amStore[activeProjectName] = project;
  }
  try {
    localStorage.setItem(AM_STORE_KEY, JSON.stringify(amStore));
    localStorage.setItem("homeProjects", JSON.stringify(homeProjects));
    if (activeProjectName) localStorage.setItem("activeProject_APP", activeProjectName);
  } catch (err) {
    console.error("[App Maker] localStorage full:", err);
    showToast("Browser storage quota exceeded.");
  }
  const syncPill = document.getElementById("am-sync-pill");
  window.AIHelperCloud?.save({
    homeProjects,
    appMakerStore: { ...amStore },
    activeAppProject: activeProjectName
  })?.then?.((res) => {
    if (syncPill && res && res.ok === false && !res.skipped) {
      syncPill.innerHTML = `<span class="am-dot amber"></span><span>Local Only</span>`;
    } else if (syncPill && res?.ok) {
      syncPill.innerHTML = `<span class="am-dot green"></span><span>Synced · Pro</span>`;
    }
  });
}

function createUndoSnapshot() {
  return JSON.stringify({
    screens: project.screens,
    edges: project.edges
  });
}

function restoreUndoSnapshot(raw) {
  const prevById = new Map(project.screens.map((s) => [s.id, JSON.stringify(s.components || [])]));
  const snap = JSON.parse(raw);
  if (Array.isArray(snap)) {
    project.screens = snap;
  } else if (snap && typeof snap === "object") {
    if (Array.isArray(snap.screens)) project.screens = snap.screens;
    if (Array.isArray(snap.edges)) project.edges = snap.edges;
  }
  project.screens.forEach((s) => {
    const nextCompJson = JSON.stringify(s.components || []);
    if (prevById.get(s.id) !== nextCompJson) {
      syncScreenToCodeFile(s);
    }
  });
  if (!project.screens.some((s) => s.id === uiState.activeScreenId)) {
    uiState.activeScreenId = project.screens[0]?.id || "home";
  }
  if (!project.screens.some((s) => s.id === uiState.activeFlowScreenId)) {
    uiState.activeFlowScreenId = project.screens[0]?.id || "home";
  }
  const activeScr = getActiveScreen();
  if (!activeScr?.components.some((c) => c.id === uiState.selectedComponentId)) {
    uiState.selectedComponentId = null;
    hidePropInspector();
  }
}

function pushUndoSnapshot() {
  uiState.undoStack.push(createUndoSnapshot());
  if (uiState.undoStack.length > 30) uiState.undoStack.shift();
  uiState.redoStack = [];
  updateUndoRedoButtons();
}

function updateUndoRedoButtons() {
  const undoBtn = document.getElementById("am-undo-btn");
  const redoBtn = document.getElementById("am-redo-btn");
  if (undoBtn) undoBtn.disabled = uiState.undoStack.length === 0;
  if (redoBtn) redoBtn.disabled = uiState.redoStack.length === 0;
}

// =========================================================
// 5. LOGGING HELPERS FOR BOTTOM DRAWERS
// =========================================================
const ALLOWED_LOG_VARIANTS = new Set(["", "ok", "warn", "err"]);
function appendLog(containerId, tag, message, variant = "") {
  const el = document.getElementById(containerId);
  if (!el) return;
  const safeVariant = ALLOWED_LOG_VARIANTS.has(variant) ? variant : "";
  const line = document.createElement("div");
  line.className = "am-log-line";
  line.innerHTML = `<span class="am-log-ts">[${nowStamp()}]</span><span class="am-log-tag ${safeVariant}">[${esc(tag)}]</span><span>${esc(message)}</span>`;
  el.appendChild(line);
  while (el.children.length > 60) el.removeChild(el.firstChild);
  el.scrollTop = el.scrollHeight;
}

function getActiveScreen() {
  return project.screens.find((s) => s.id === uiState.activeScreenId) || project.screens[0];
}

// =========================================================
// 6. SUB-BAR & PROJECT SWITCHER
// =========================================================
function renderProjectSwitcher() {
  const nameEl = document.getElementById("am-project-name");
  const stackEl = document.getElementById("am-project-stack");
  const listEl = document.getElementById("am-project-list");
  if (nameEl) nameEl.textContent = project.name;
  if (stackEl) stackEl.textContent = project.targetLabel || "Mobile + Desktop";
  if (!listEl) return;

  const appProjects = homeProjects.filter((p) => (p.type || "HTML") === "APP" && !isReservedKey(p.name));
  listEl.innerHTML = "";
  appProjects.forEach((p) => {
    const stored = Object.hasOwn(amStore, p.name) ? amStore[p.name] : null;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `am-project-item ${p.name === activeProjectName ? "active" : ""}`;
    btn.innerHTML = `
      <span>${esc(p.name)}</span>
      <span class="am-project-item-meta">${esc(stored?.targetLabel || "Mobile + Desktop")}</span>
    `;
    btn.addEventListener("click", () => {
      switchProject(p.name);
      closeAllPopovers();
    });
    listEl.appendChild(btn);
  });
}

function switchProject(name) {
  if (!name || isReservedKey(name)) return;
  stopWorkoutTimer();
  hidePropInspector();
  uiState.selectedComponentId = null;
  uiState.sketchStrokes = [];
  redrawSketchStrokes();
  uiState.lastApiResponse = null;

  activeProjectName = name;
  try {
    localStorage.setItem("activeProject_APP", name);
  } catch {}
  if (!Object.hasOwn(amStore, name) || !amStore[name]) {
    amStore[name] = createDefaultProjectData(name, "cross");
  }
  project = amStore[name];
  uiState.activeScreenId = project.screens[0]?.id || "home";
  uiState.activeFlowScreenId = project.screens[2]?.id || project.screens[0]?.id || "home";
  uiState.activeTableName = project.tables[0]?.name || "workouts";
  uiState.activeEndpointIdx = 0;
  uiState.activeFilePath = project.files[0]?.path || "app.config.json";
  uiState.openTabs = project.files.slice(0, 3).map((f) => f.path);
  uiState.undoStack = [];
  uiState.redoStack = [];
  if (project.targetMode === "desktop") uiState.previewPlatform = "desktop";
  else if (project.targetMode === "mobile") uiState.previewPlatform = "mobile";
  syncProjectHeaderControls();
  if (project.endpoints[0]) {
    syncApiTesterFromEndpoint(project.endpoints[0]);
    if (String(project.endpoints[0].method || "GET").toUpperCase() === "GET") {
      runApiTestRequest();
    } else {
      renderApiResponsePanel();
    }
  }
  persistAll();
  renderAll();
  showToast(`Switched to ${name}`);
}

function closeAllPopovers() {
  document.querySelectorAll(".am-popover.open").forEach((p) => p.classList.remove("open"));
  document.querySelectorAll("[data-popover].open").forEach((b) => b.classList.remove("open"));
}

// =========================================================
// 7. TAB SWITCHING
// =========================================================
const TAB_PLACEHOLDERS = {
  canvas: "Describe mobile & desktop UI changes...",
  flow: "Ask AI to modify navigation stacks or routes...",
  backend: "Describe SQLite tables or REST API endpoints...",
  code: "Ask AI to edit or generate cross-platform code...",
  build: "Ask AI for Android, iOS, Windows, or macOS build tasks..."
};

const TAB_SUGGESTIONS = {
  canvas: ["Add Desktop Quick Stats card", "Create Profile screen", "Switch to Phone + Desktop split"],
  flow: ["Add AuthGuard to Analytics", "Create Onboarding screen in flow", "Auto layout navigation graph"],
  backend: ["Add notifications SQLite table", "Create POST /api/workouts endpoint", "Test GET /api/workouts"],
  code: ["Add Desktop tray shortcut", "Generate offline sync helper", "Export project ZIP"],
  build: ["Build Android + Windows release", "Build Desktop .EXE & .DMG", "Deploy live PWA"]
};

function setActiveTab(tabName) {
  uiState.activeTab = tabName;

  document.querySelectorAll(".am-tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  document.querySelectorAll(".am-ctx-group").forEach((g) => {
    g.classList.toggle("active", g.dataset.ctx === tabName);
  });

  document.querySelectorAll(".am-side-panel").forEach((s) => {
    s.classList.toggle("active", s.dataset.side === tabName);
  });

  document.querySelectorAll(".am-view-panel").forEach((v) => {
    v.classList.toggle("active", v.dataset.view === tabName);
  });

  const aiInput = document.getElementById("am-ai-input");
  if (aiInput) aiInput.placeholder = TAB_PLACEHOLDERS[tabName] || "Ask AI Helper...";
  renderAiSuggestions();

  if (tabName === "flow") {
    requestAnimationFrame(() => renderFlowGraph());
  } else if (tabName === "canvas" && uiState.canvasTool === "sketch") {
    requestAnimationFrame(() => resizeSketchCanvas());
  }
}

// =========================================================
// 8. TAB 1: VISUAL CANVAS (MOBILE + DESKTOP LIVE PREVIEW)
// =========================================================
function renderScreensTree() {
  const tree = document.getElementById("am-screens-tree");
  if (!tree) return;
  tree.innerHTML = "";

  project.screens.forEach((scr) => {
    const isActive = scr.id === uiState.activeScreenId;
    const item = document.createElement("button");
    item.type = "button";
    item.className = `am-tree-item ${isActive ? "active" : ""}`;
    const hasMob = scr.platforms.includes("mobile");
    const hasDesk = scr.platforms.includes("desktop");
    item.innerHTML = `
      <span class="am-tree-left">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="${isActive ? "6 9 12 15 18 9" : "9 18 15 12 9 6"}"/>
        </svg>
        <span class="am-tree-label">${esc(scr.name)}</span>
      </span>
      <span class="am-platform-mini-badges">
        ${hasMob ? '<span class="am-pbadge" title="Mobile">Mob</span>' : ""}
        ${hasDesk ? '<span class="am-pbadge" title="Desktop">Desk</span>' : ""}
      </span>
    `;
    item.addEventListener("click", () => {
      uiState.activeScreenId = scr.id;
      uiState.selectedComponentId = null;
      hidePropInspector();
      renderScreensTree();
      renderCanvasPreview();
      appendLog("am-canvas-events", "App", `Navigated to ${scr.name} | Hot reload completed in ${14 + Math.floor(Math.random() * 18)}ms`, "ok");
    });
    tree.appendChild(item);

    if (isActive && scr.components.length > 0) {
      const childrenWrap = document.createElement("div");
      childrenWrap.className = "am-tree-children";
      scr.components.forEach((comp) => {
        const row = document.createElement("div");
        row.className = `am-tree-child ${comp.id === uiState.selectedComponentId ? "selected" : ""}`;
        row.innerHTML = `
          <span>${esc(comp.label)}</span>
          <span class="am-pbadge">${comp.platform === "all" ? "All" : comp.platform === "mobile" ? "Mob" : "Desk"}</span>
        `;
        row.addEventListener("click", () => {
          uiState.selectedComponentId = comp.id;
          setCanvasTool("inspect");
          openPropInspector(comp);
          renderScreensTree();
          renderCanvasPreview();
        });
        childrenWrap.appendChild(row);
      });
      tree.appendChild(childrenWrap);
    }
  });
}

function renderComponentPalette() {
  const grid = document.getElementById("am-component-palette");
  if (!grid) return;
  grid.innerHTML = "";

  COMPONENT_PALETTE.forEach((item) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "am-comp-tile";
    tile.draggable = true;
    tile.title = `Click or drag to add ${item.label} to active screen`;
    tile.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        ${item.icon}
      </svg>
      <span>${esc(item.label)}</span>
    `;

    tile.addEventListener("dragstart", (e) => {
      e.dataTransfer?.setData("text/plain", item.type);
    });
    tile.addEventListener("click", () => addComponentToActiveScreen(item.type));
    grid.appendChild(tile);
  });
}

function addComponentToActiveScreen(type) {
  const scr = getActiveScreen();
  if (!scr) return;
  pushUndoSnapshot();

  const defaults = {
    container: { label: "Adaptive Section", sub: "Auto-layout flex container (Phone stack / Desktop row)" },
    text: { label: "Section Heading", sub: "Editable cross-platform typography block" },
    image: { label: "Media Banner", sub: "Retina SVG / Responsive asset container" },
    button: { label: "Primary Action", sub: "Triggers native haptic on Mobile & hover on Desktop" },
    card: { label: "Metric Summary Card", sub: "98.4% sync reliability · Updated just now" },
    list: { label: "Sync Queue Items", sub: "Item 1 · Item 2 · Item 3" },
    chart: { label: "Live Usage Chart", sub: "7-day cross-device activity" },
    input: { label: "Quick Entry Field", sub: "Enter value..." },
    nav: { label: "Adaptive Navigation Bar", sub: "Bottom Tabs on Phone · Sidebar on Desktop" }
  };

  const def = defaults[type] || { label: "Component", sub: "Custom UI block" };
  const newComp = {
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    type,
    label: def.label,
    sub: def.sub,
    platform: "all"
  };

  scr.components.push(newComp);
  syncScreenToCodeFile(scr);
  persistAll();
  renderScreensTree();
  renderCanvasPreview();
  appendLog("am-canvas-events", "Canvas", `Added <${type}> "${def.label}" to ${scr.name} (Phone + Desktop)`, "ok");
  showToast(`Added ${def.label} to ${scr.name}`);
}

function renderComponentBlockHtml(comp, targetPlatform) {
  if (comp.platform !== "all" && comp.platform !== targetPlatform) return "";
  const selectedClass = comp.id === uiState.selectedComponentId ? "selected" : "";

  if (comp.type === "greeting") {
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <div class="am-app-header-row">
          <div class="am-app-greeting">
            <div class="am-app-avatar">AM</div>
            <div>
              <h4 class="am-app-h1">${esc(comp.label)}</h4>
              <div class="am-app-sub">${esc(comp.sub)}</div>
            </div>
          </div>
          <span class="am-pbadge">${targetPlatform === "desktop" ? "⌘K" : "Live"}</span>
        </div>
      </div>
    `;
  }

  if (comp.type === "chart") {
    const heights = [38, 64, 46, 86, 56, 72, 92];
    const days = ["M", "T", "W", "T", "F", "S", "S"];
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <div class="am-app-card">
          <div class="am-app-card-row">
            <span class="am-app-card-title">${esc(comp.label)}</span>
            <span class="am-app-card-meta">${esc(comp.sub)}</span>
          </div>
          <div class="am-app-bars">
            ${heights
              .map(
                (h, i) => `
              <div class="am-app-bar-col">
                <div class="am-app-bar ${i === 3 || i === 6 ? "highlight" : ""}" style="height:${h}%"></div>
                <span class="am-app-bar-lbl">${days[i]}</span>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  }

  if (comp.type === "workouts") {
    const workouts = project.mockDb?.workouts || [];
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <div class="am-app-card">
          <div class="am-app-card-row">
            <span class="am-app-card-title">${esc(comp.label)}</span>
            <span class="am-app-card-meta">${workouts.length} routines</span>
          </div>
          <div class="am-app-grid-2">
            ${workouts
              .slice(0, 4)
              .map(
                (w) => `
              <button type="button" class="am-workout-tile" data-nav-screen="workout-detail" data-workout-title="${esc(w.title)}">
                <span class="am-app-card-title">${esc(w.title)}</span>
                <span class="am-app-card-meta">${Number(w.duration) || 0}m · ${Number(w.calories_burn) || 0} kcal</span>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      </div>
    `;
  }

  if (comp.type === "timer") {
    const mins = String(Math.floor(uiState.timerSeconds / 60)).padStart(2, "0");
    const secs = String(uiState.timerSeconds % 60).padStart(2, "0");
    const pct = 1 - uiState.timerSeconds / (25 * 60);
    const dashOffset = (283 * (1 - pct)).toFixed(1);
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <div class="am-app-card">
          <div class="am-app-card-row">
            <span class="am-app-card-title">${esc(comp.label)}</span>
            <span class="am-app-card-meta">${esc(comp.sub)}</span>
          </div>
          <div class="am-ring-wrap">
            <svg class="am-timer-svg" width="108" height="108" viewBox="0 0 108 108">
              <circle cx="54" cy="54" r="45" fill="none" stroke="var(--border-default)" stroke-width="7"/>
              <circle cx="54" cy="54" r="45" fill="none" stroke="var(--btn-primary-bg)" stroke-width="7" stroke-linecap="round"
                stroke-dasharray="283" stroke-dashoffset="${dashOffset}" transform="rotate(-90 54 54)"/>
              <text x="54" y="59" text-anchor="middle" fill="var(--text-primary)" font-family="var(--font-mono)" font-size="18" font-weight="600">${mins}:${secs}</text>
            </svg>
            <div style="display:flex;gap:8px;">
              <button type="button" class="am-app-btn-primary" data-action="toggle-timer">${uiState.timerRunning ? "Pause Session" : "Start Workout"}</button>
              <button type="button" class="am-app-btn-secondary" data-action="reset-timer">Reset</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (comp.type === "button") {
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <button type="button" class="am-app-btn-primary" style="width:100%;" data-action="demo-cta" data-label="${esc(comp.label)}">${esc(comp.label)}</button>
      </div>
    `;
  }

  if (comp.type === "input") {
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <div class="am-app-card">
          <span class="am-app-card-title">${esc(comp.label)}</span>
          <input type="text" class="am-app-input-mock" placeholder="${esc(comp.sub)}" value="">
        </div>
      </div>
    `;
  }

  if (comp.type === "list") {
    const items = String(comp.sub || "Item A · Item B · Item C").split(/·|→/).map((s) => s.trim()).filter(Boolean);
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <div class="am-app-card">
          <span class="am-app-card-title">${esc(comp.label)}</span>
          ${items
            .map(
              (it) => `
            <div class="am-app-card-row" style="padding:6px 8px;background:var(--bg-input);border:1px solid var(--border-subtle);border-radius:6px;">
              <span style="font-size:11.5px;">${esc(it)}</span>
              <span class="am-pbadge">→</span>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `;
  }

  if (comp.type === "text") {
    return `
      <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
        <h4 class="am-app-h1">${esc(comp.label)}</h4>
        <div class="am-app-sub">${esc(comp.sub)}</div>
      </div>
    `;
  }

  return `
    <div class="am-app-block ${selectedClass}" data-comp-id="${esc(comp.id)}">
      <div class="am-app-card">
        <div class="am-app-card-row">
          <span class="am-app-card-title">${esc(comp.label)}</span>
          <span class="am-pbadge">${esc(comp.type)}</span>
        </div>
        <div class="am-app-card-meta">${esc(comp.sub)}</div>
      </div>
    </div>
  `;
}

function buildPhoneFrameHtml(screen) {
  const navScreens = project.screens.filter((s) => ["home", "activity", "analytics", "settings"].includes(s.id)).slice(0, 4);
  const blocksHtml = screen.components.map((c) => renderComponentBlockHtml(c, "mobile")).join("");
  const isAndroid = uiState.devicePreset === "pixel9";

  return `
    <div class="am-phone-frame ${uiState.phoneLandscape ? "landscape" : ""}">
      <div class="am-phone-screen">
        <div class="am-phone-statusbar">
          <span>9:41</span>
          ${isAndroid ? "" : '<span class="am-dynamic-island"></span>'}
          <span style="font-family:var(--font-mono);font-size:10px;">5G · 94%</span>
        </div>
        <div class="am-phone-body">
          ${blocksHtml || '<div class="am-app-sub">Empty mobile screen — click a component on the left to add.</div>'}
        </div>
        <div class="am-phone-tabbar">
          ${navScreens
            .map(
              (s) => `
            <button type="button" class="am-phone-tab ${s.id === screen.id ? "active" : ""}" data-nav-screen="${esc(s.id)}">
              <span>${esc(s.name.replace("Tracker", ""))}</span>
            </button>
          `
            )
            .join("")}
        </div>
      </div>
    </div>
  `;
}

function buildDesktopFrameHtml(screen) {
  const isWin = uiState.devicePreset === "win11";
  const blocksHtml = screen.components.map((c) => renderComponentBlockHtml(c, "desktop")).join("");

  return `
    <div class="am-desktop-frame">
      <div class="am-desktop-titlebar">
        ${
          isWin
            ? `<div class="am-desktop-title"><span>${esc(project.name)}</span><span class="am-kbd">Win11 Native</span></div>
               <div class="am-win-controls"><span>—</span><span>□</span><span>×</span></div>`
            : `<div class="am-win-dots"><span></span><span></span><span></span></div>
               <div class="am-desktop-title"><span>${esc(project.name)} — ${esc(screen.name)}</span><span class="am-kbd">⌘K</span></div>
               <div class="am-win-controls"><span class="am-pbadge">Tauri 2</span></div>`
        }
      </div>
      <div class="am-desktop-shell">
        <div class="am-desktop-sidebar">
          <div class="am-desktop-brand">
            <span>✦</span>
            <span>${esc(project.name)}</span>
          </div>
          ${project.screens
            .map(
              (s) => `
            <button type="button" class="am-desktop-nav-btn ${s.id === screen.id ? "active" : ""}" data-nav-screen="${esc(s.id)}">
              <span>${esc(s.name)}</span>
            </button>
          `
            )
            .join("")}
        </div>
        <div class="am-desktop-main">
          <div class="am-app-grid-responsive">
            ${blocksHtml || '<div class="am-app-sub">Empty desktop view — drag or click a component from the left panel.</div>'}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCanvasPreview() {
  const container = document.getElementById("am-devices-container");
  if (!container) return;
  const screen = getActiveScreen();
  if (!screen) return;

  container.className = `am-devices-container mode-${uiState.previewPlatform} ${uiState.canvasTool === "inspect" ? "am-inspect-mode" : ""}`;

  if (uiState.previewPlatform === "mobile") {
    container.innerHTML = buildPhoneFrameHtml(screen);
  } else if (uiState.previewPlatform === "desktop") {
    container.innerHTML = buildDesktopFrameHtml(screen);
  } else {
    container.innerHTML = buildPhoneFrameHtml(screen) + buildDesktopFrameHtml(screen);
  }

  // Bind interactive controls inside rendered device frames
  container.querySelectorAll("[data-comp-id]").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (uiState.canvasTool !== "inspect") return;
      e.stopPropagation();
      const compId = el.dataset.compId;
      const comp = screen.components.find((c) => c.id === compId);
      if (!comp) return;
      uiState.selectedComponentId = compId;
      openPropInspector(comp);
      renderScreensTree();
      renderCanvasPreview();
    });
  });

  container.querySelectorAll("[data-nav-screen]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (uiState.canvasTool === "inspect") return;
      e.stopPropagation();
      const targetId = btn.dataset.navScreen;
      const target = project.screens.find((s) => s.id === targetId);
      if (!target) return;
      const timerComp = target.components.find((c) => c.type === "timer") || target.components[0];
      if (btn.dataset.workoutTitle && timerComp) {
        timerComp.label = btn.dataset.workoutTitle;
      }
      uiState.activeScreenId = targetId;
      renderScreensTree();
      renderCanvasPreview();
      appendLog("am-canvas-events", "Router", `Navigated to ${target.name} (${uiState.previewPlatform})`, "ok");
    });
  });

  container.querySelectorAll("[data-action='toggle-timer']").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (uiState.canvasTool === "inspect") return;
      e.stopPropagation();
      toggleWorkoutTimer();
    });
  });

  container.querySelectorAll("[data-action='reset-timer']").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (uiState.canvasTool === "inspect") return;
      e.stopPropagation();
      stopWorkoutTimer();
      uiState.timerSeconds = 25 * 60;
      renderCanvasPreview();
      appendLog("am-canvas-events", "State", "Timer reset to 25:00");
    });
  });

  container.querySelectorAll("[data-action='demo-cta']").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      if (uiState.canvasTool === "inspect") return;
      e.stopPropagation();
      if (screen.id === "login") {
        uiState.activeScreenId = "home";
        renderScreensTree();
        renderCanvasPreview();
        appendLog("am-canvas-events", "Auth", "Session authenticated → routed to Home", "ok");
        return;
      }
      appendLog("am-canvas-events", "Event", `Action triggered: "${btn.dataset.label}"`, "ok");
      showToast(`Triggered: ${btn.dataset.label}`);
    });
  });

  renderLiveStateBar();
  if (uiState.canvasTool === "sketch") {
    resizeSketchCanvas();
  }
}

function updateTimerDisplaysInPlace() {
  const mins = String(Math.floor(uiState.timerSeconds / 60)).padStart(2, "0");
  const secs = String(uiState.timerSeconds % 60).padStart(2, "0");
  const pct = 1 - uiState.timerSeconds / (25 * 60);
  const dashOffset = (283 * (1 - pct)).toFixed(1);
  document.querySelectorAll(".am-timer-svg text").forEach((t) => {
    t.textContent = `${mins}:${secs}`;
  });
  document.querySelectorAll(".am-timer-svg circle:nth-of-type(2)").forEach((c) => {
    c.setAttribute("stroke-dashoffset", dashOffset);
  });
}

function toggleWorkoutTimer() {
  if (uiState.timerRunning) {
    stopWorkoutTimer();
    appendLog("am-canvas-events", "State", "Workout timer paused");
    renderCanvasPreview();
  } else {
    uiState.timerRunning = true;
    appendLog("am-canvas-events", "State", "Workout timer started (live tick)", "ok");
    renderCanvasPreview();
    uiState.timerInterval = setInterval(() => {
      if (uiState.timerSeconds > 0) {
        uiState.timerSeconds -= 1;
        if (uiState.activeTab === "canvas") {
          updateTimerDisplaysInPlace();
        }
      } else {
        stopWorkoutTimer();
        renderCanvasPreview();
      }
    }, 1000);
  }
}

function stopWorkoutTimer() {
  uiState.timerRunning = false;
  if (uiState.timerInterval) {
    clearInterval(uiState.timerInterval);
    uiState.timerInterval = null;
  }
}

function renderLiveStateBar() {
  const bar = document.getElementById("am-live-state-bar");
  if (!bar) return;
  const scr = getActiveScreen();
  bar.innerHTML = `
    <span>appState:</span>
    <span class="am-state-chip">activeScreen: '${esc(scr?.name || "Home")}'</span>
    <span class="am-state-chip">platform: '${esc(uiState.previewPlatform)}'</span>
    <span class="am-state-chip">components: ${scr?.components.length || 0}</span>
    <span class="am-state-chip">workouts: ${project.mockDb?.workouts?.length || 0}</span>
    <span class="am-state-chip">timer: ${uiState.timerRunning ? "running" : "idle"}</span>
  `;
}

// Property Inspector
function openPropInspector(comp) {
  const box = document.getElementById("am-prop-inspector");
  if (!box || !comp) return;
  box.hidden = false;
  const title = document.getElementById("am-prop-title");
  const lbl = document.getElementById("am-prop-label");
  const sub = document.getElementById("am-prop-sub");
  const plat = document.getElementById("am-prop-platform");
  if (title) title.textContent = `Edit <${comp.type}>`;
  if (lbl) lbl.value = comp.label || "";
  if (sub) sub.value = comp.sub || "";
  if (plat) plat.value = comp.platform || "all";
}

function hidePropInspector() {
  const box = document.getElementById("am-prop-inspector");
  if (box) box.hidden = true;
}

function setCanvasTool(tool) {
  uiState.canvasTool = tool;
  document.querySelectorAll(".am-canvas-floating-bar [data-tool]").forEach((btn) => {
    const isActive = btn.dataset.tool === tool;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  });

  const sketchCanvas = document.getElementById("am-sketch-canvas");
  const sketchBar = document.getElementById("am-sketch-bar");
  const isSketch = tool === "sketch";
  if (sketchCanvas) sketchCanvas.hidden = !isSketch;
  if (sketchBar) sketchBar.hidden = !isSketch;
  if (isSketch) resizeSketchCanvas();
  if (tool !== "inspect") hidePropInspector();
  renderCanvasPreview();
  syncProjectHeaderControls();
}

// Sketch Canvas (vector-preserved across resizes & tab switches)
function redrawSketchStrokes() {
  const canvas = document.getElementById("am-sketch-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const stroke of uiState.sketchStrokes) {
    if (!stroke.points.length) continue;
    ctx.beginPath();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  }
}

function resizeSketchCanvas() {
  const canvas = document.getElementById("am-sketch-canvas");
  const stage = document.getElementById("am-canvas-stage");
  if (!canvas || !stage) return;
  const prevW = canvas.width;
  const prevH = canvas.height;
  canvas.width = 0;
  canvas.height = 0;
  const nextW = Math.max(stage.clientWidth, stage.scrollWidth);
  const nextH = Math.max(stage.clientHeight, stage.scrollHeight);
  canvas.width = nextW;
  canvas.height = nextH;
  if (nextW > 0 && nextH > 0 && (prevW !== nextW || prevH !== nextH || uiState.sketchStrokes.length > 0)) {
    redrawSketchStrokes();
  }
}

function initSketchDrawing() {
  const canvas = document.getElementById("am-sketch-canvas");
  const stage = document.getElementById("am-canvas-stage");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let drawing = false;
  let activeStroke = null;

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  canvas.addEventListener("pointerdown", (e) => {
    drawing = true;
    canvas.setPointerCapture?.(e.pointerId);
    const p = getPos(e);
    activeStroke = { color: uiState.sketchColor, points: [p] };
    uiState.sketchStrokes.push(activeStroke);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + 0.1, p.y + 0.1);
    ctx.strokeStyle = uiState.sketchColor;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!drawing || !activeStroke) return;
    const p = getPos(e);
    activeStroke.points.push(p);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  });

  const stopDraw = () => {
    drawing = false;
    activeStroke = null;
  };
  window.addEventListener("pointerup", stopDraw);
  canvas.addEventListener("pointercancel", stopDraw);

  if (typeof ResizeObserver !== "undefined" && stage) {
    new ResizeObserver(() => {
      if (uiState.canvasTool === "sketch") resizeSketchCanvas();
    }).observe(stage);
  }

  document.querySelectorAll(".am-swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      document.querySelectorAll(".am-swatch").forEach((s) => s.classList.remove("active"));
      sw.classList.add("active");
      uiState.sketchColor = sw.dataset.color;
    });
  });

  document.getElementById("am-sketch-clear")?.addEventListener("click", () => {
    uiState.sketchStrokes = [];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  });
}

// =========================================================
// 9. TAB 2: FLOW & SCREENS (INTERACTIVE NODE GRAPH)
// =========================================================
const TRIGGERS = ["onPress", "onSuccess", "onTimeout", "onSwipe", "onBack", "onKeyShortcut"];

function renderFlowSidebar() {
  const listEl = document.getElementById("am-nav-stacks-list");
  if (listEl) {
    listEl.innerHTML = "";
    const stacks = {};
    project.screens.forEach((s) => {
      const key = s.stack || "Main Navigator";
      if (!stacks[key]) stacks[key] = [];
      stacks[key].push(s);
    });

    Object.entries(stacks).forEach(([stackName, screens]) => {
      const label = document.createElement("div");
      label.className = "am-stack-group-label";
      label.textContent = stackName;
      listEl.appendChild(label);

      screens.forEach((scr) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `am-tree-item ${scr.id === uiState.activeFlowScreenId ? "active" : ""}`;
        btn.innerHTML = `
          <span class="am-tree-label">${esc(scr.name)}</span>
          ${scr.authGuard ? '<span class="am-pbadge">Auth</span>' : ""}
        `;
        btn.addEventListener("click", () => {
          uiState.activeFlowScreenId = scr.id;
          renderFlowSidebar();
          renderFlowGraph();
          renderRouterInspector();
        });
        listEl.appendChild(btn);
      });
    });
  }

  const trigEl = document.getElementById("am-triggers-list");
  if (trigEl) {
    trigEl.innerHTML = "";
    TRIGGERS.forEach((tr) => {
      const count = project.edges.filter((e) => e.trigger === tr).length;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `am-trigger-btn ${uiState.activeTriggerFilter === tr ? "active" : ""}`;
      btn.innerHTML = `<span>⚡ ${tr}</span><span class="am-pbadge">${count}</span>`;
      btn.addEventListener("click", () => {
        uiState.activeTriggerFilter = uiState.activeTriggerFilter === tr ? null : tr;
        renderFlowSidebar();
        renderFlowGraph();
      });
      trigEl.appendChild(btn);
    });
  }
}

function renderFlowGraph() {
  const world = document.getElementById("am-flow-world");
  const nodesWrap = document.getElementById("am-flow-nodes");
  if (!world || !nodesWrap) return;

  world.style.transform = `scale(${uiState.flowZoom})`;
  const zoomLabel = document.getElementById("am-flow-zoom-val");
  if (zoomLabel) zoomLabel.textContent = `${Math.round(uiState.flowZoom * 100)}%`;

  const visibleScreens = project.screens.filter((s) => {
    if (uiState.flowPlatformFilter === "all") return true;
    return s.platforms.includes(uiState.flowPlatformFilter);
  });

  nodesWrap.innerHTML = "";
  visibleScreens.forEach((scr) => {
    const node = document.createElement("div");
    node.className = `am-flow-node ${scr.id === uiState.activeFlowScreenId ? "selected" : ""}`;
    node.style.left = `${scr.x || 120}px`;
    node.style.top = `${scr.y || 120}px`;
    node.dataset.screenId = scr.id;

    const platLabel = scr.platforms.length === 2 ? "M+D" : esc(String(scr.platforms[0] || "mob").slice(0, 3));
    node.innerHTML = `
      <div class="am-flow-node-head">
        <span class="am-flow-node-name">${esc(scr.name)}</span>
        <span class="am-pbadge">${platLabel}</span>
      </div>
      <div class="am-flow-node-preview">
        <div class="am-wire-bar" style="width:65%"></div>
        <div class="am-wire-card"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
          <div class="am-wire-card" style="height:20px;"></div>
          <div class="am-wire-card" style="height:20px;"></div>
        </div>
      </div>
      <div class="am-flow-node-foot">
        <span>${scr.components.length} blocks</span>
        ${scr.authGuard ? '<span class="am-guard-badge">AuthGuard</span>' : "<span>Public</span>"}
      </div>
    `;

    // Dragging node updates coordinates & redraws SVG bezier edges smoothly
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    node.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      origX = Number(scr.x) || 120;
      origY = Number(scr.y) || 120;
      uiState.activeFlowScreenId = scr.id;
      node.setPointerCapture?.(e.pointerId);
      renderFlowSidebar();
      renderRouterInspector();
      nodesWrap.querySelectorAll(".am-flow-node").forEach((n) => n.classList.toggle("selected", n === node));
    });

    node.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = (e.clientX - startX) / uiState.flowZoom;
      const dy = (e.clientY - startY) / uiState.flowZoom;
      const nextX = Math.max(16, Math.round(origX + dx));
      const nextY = Math.max(16, Math.round(origY + dy));
      if (!moved && (nextX !== origX || nextY !== origY)) {
        pushUndoSnapshot();
        moved = true;
      }
      scr.x = nextX;
      scr.y = nextY;
      node.style.left = `${scr.x}px`;
      node.style.top = `${scr.y}px`;
      updateFlowWorldBounds(visibleScreens);
      renderFlowEdges(visibleScreens);
    });

    const finishDrag = () => {
      if (dragging) {
        dragging = false;
        if (moved) persistAll();
      }
    };
    node.addEventListener("pointerup", finishDrag);
    node.addEventListener("pointercancel", finishDrag);

    node.addEventListener("dblclick", () => {
      uiState.activeScreenId = scr.id;
      setActiveTab("canvas");
      renderScreensTree();
      renderCanvasPreview();
      showToast(`Opened ${scr.name} in Visual Canvas`);
    });

    nodesWrap.appendChild(node);
  });

  updateFlowWorldBounds(visibleScreens);
  renderFlowEdges(visibleScreens);
  renderRouterInspector();
}

function updateFlowWorldBounds(visibleScreens) {
  const world = document.getElementById("am-flow-world");
  if (!world) return;
  let maxX = 1260;
  let maxY = 760;
  visibleScreens.forEach((s) => {
    maxX = Math.max(maxX, (Number(s.x) || 120) + 260);
    maxY = Math.max(maxY, (Number(s.y) || 120) + 240);
  });
  world.style.width = `${maxX}px`;
  world.style.height = `${maxY}px`;
}

function renderFlowEdges(visibleScreens) {
  const svg = document.getElementById("am-flow-edges");
  if (!svg) return;
  const visibleSet = new Set(visibleScreens.map((s) => s.id));

  let defs = `
    <defs>
      <marker id="am-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--border-strong)"/>
      </marker>
      <marker id="am-arrow-hi" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-amber)"/>
      </marker>
    </defs>
  `;

  let paths = "";
  project.edges.forEach((edge) => {
    if (!visibleSet.has(edge.from) || !visibleSet.has(edge.to)) return;
    const src = project.screens.find((s) => s.id === edge.from);
    const dst = project.screens.find((s) => s.id === edge.to);
    if (!src || !dst) return;

    const sx = Number(src.x) || 0;
    const sy = Number(src.y) || 0;
    const dxPos = Number(dst.x) || 0;
    const dyPos = Number(dst.y) || 0;

    let x1, y1, x2, y2, d;
    if (Math.abs(dxPos - sx) < 120) {
      const downward = dyPos >= sy;
      x1 = sx + 81;
      y1 = downward ? sy + 156 : sy;
      x2 = dxPos + 81;
      y2 = downward ? dyPos : dyPos + 156;
      const vBend = Math.max(40, Math.abs(y2 - y1) * 0.45);
      const c1y = downward ? y1 + vBend : y1 - vBend;
      const c2y = downward ? y2 - vBend : y2 + vBend;
      d = `M ${x1} ${y1} C ${x1} ${c1y}, ${x2} ${c2y}, ${x2} ${y2}`;
    } else {
      const forward = dxPos >= sx;
      x1 = forward ? sx + 162 : sx;
      y1 = sy + 78;
      x2 = forward ? dxPos : dxPos + 162;
      y2 = dyPos + 78;
      const bend = Math.max(50, Math.abs(x2 - x1) * 0.45);
      const c1x = forward ? x1 + bend : x1 - bend;
      const c2x = forward ? x2 - bend : x2 + bend;
      d = `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
    }

    const highlighted =
      (uiState.activeTriggerFilter && edge.trigger === uiState.activeTriggerFilter) ||
      edge.from === uiState.activeFlowScreenId ||
      edge.to === uiState.activeFlowScreenId;

    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 - 8;

    paths += `
      <path class="am-flow-edge-path ${highlighted ? "highlighted" : ""}" d="${d}"
        marker-end="url(#${highlighted ? "am-arrow-hi" : "am-arrow"})"/>
      <text class="am-flow-edge-label" x="${mx}" y="${my}" text-anchor="middle">${esc(edge.label)}</text>
    `;
  });

  svg.innerHTML = defs + paths;
}

function renderRouterInspector() {
  const bc = document.getElementById("am-router-breadcrumb");
  const params = document.getElementById("am-router-params");
  const scr = project.screens.find((s) => s.id === uiState.activeFlowScreenId) || project.screens[0];
  if (!scr) return;

  if (bc) {
    bc.textContent = `RootStack → ${scr.stack || "Main"} → ${scr.name}`;
  }
  if (params) {
    params.innerHTML = `
      <span>RouteConfig:</span>
      <span class="am-state-chip">mobile: 'NativeStack · slide-from-right'</span>
      <span class="am-state-chip">desktop: 'MultiPane / WindowRoute'</span>
      <span class="am-state-chip">authGuard: ${scr.authGuard ? "true" : "false"}</span>
    `;
  }
}

function autoLayoutFlow() {
  pushUndoSnapshot();
  const cols = { "Authentication Stack": 0, "Main Navigator": 1, "Workout Flow": 2, "Modals & Windows": 3 };
  const rowCounts = {};
  project.screens.forEach((s) => {
    const col = cols[s.stack] ?? 2;
    rowCounts[col] = rowCounts[col] || 0;
    s.x = 60 + col * 270;
    s.y = 50 + rowCounts[col] * 195;
    rowCounts[col] += 1;
  });
  persistAll();
  renderFlowGraph();
  appendLog("am-flow-logs", "Flow", "Auto-layout applied across Mobile & Desktop navigation stacks", "ok");
}

// =========================================================
// 10. TAB 3: BACKEND & DATA (SCHEMA + LIVE API TESTER)
// =========================================================
function renderBackendView() {
  const tablesList = document.getElementById("am-tables-list");
  if (tablesList) {
    tablesList.innerHTML = "";
    project.tables.forEach((tbl) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `am-table-card ${tbl.name === uiState.activeTableName ? "active" : ""}`;
      btn.innerHTML = `
        <span class="am-table-card-name">
          <span>${esc(tbl.name)}</span>
          <span class="am-pbadge">${tbl.columns.length} cols</span>
        </span>
        <span class="am-table-card-cols">${esc(tbl.columns.map((c) => c.name).join(", "))}</span>
      `;
      btn.addEventListener("click", () => {
        uiState.activeTableName = tbl.name;
        renderBackendView();
      });
      tablesList.appendChild(btn);
    });
  }

  const epList = document.getElementById("am-endpoints-list");
  if (epList) {
    epList.innerHTML = "";
    const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "DELETE"]);
    project.endpoints.forEach((ep, idx) => {
      const safeMethod = ALLOWED_METHODS.has(String(ep.method || "").toUpperCase())
        ? String(ep.method).toUpperCase()
        : "GET";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `am-endpoint-row ${idx === uiState.activeEndpointIdx ? "active" : ""}`;
      btn.innerHTML = `
        <span class="am-method-pill ${safeMethod}">${safeMethod}</span>
        <span class="am-endpoint-path">${esc(ep.path)}</span>
      `;
      btn.addEventListener("click", () => {
        uiState.activeEndpointIdx = idx;
        syncApiTesterFromEndpoint(ep);
        renderBackendView();
        if (safeMethod === "GET") {
          setApiSubtab("body");
          runApiTestRequest();
        } else {
          setApiSubtab("payload");
        }
      });
      epList.appendChild(btn);
    });
  }

  // Render active table schema
  const activeTable = project.tables.find((t) => t.name === uiState.activeTableName) || project.tables[0];
  if (activeTable) {
    const title = document.getElementById("am-schema-title");
    if (title) title.textContent = `Table Schema: ${activeTable.name}`;
    const tbody = document.getElementById("am-schema-tbody");
    if (tbody) {
      tbody.innerHTML = "";
      activeTable.columns.forEach((col, cIdx) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td><span class="am-col-name">${esc(col.name)}</span> ${col.pk ? '<span class="am-pbadge">PK</span>' : ""} ${col.fk ? '<span class="am-pbadge">FK</span>' : ""}</td>
          <td><span class="am-col-type">${esc(col.type)}</span></td>
          <td>${esc(col.details || "")}</td>
          <td style="text-align:right;">
            ${col.pk ? "" : `<button type="button" class="am-mini-icon-btn" data-del-col="${cIdx}" title="Remove column">×</button>`}
          </td>
        `;
        tr.querySelector("[data-del-col]")?.addEventListener("click", () => {
          activeTable.columns.splice(cIdx, 1);
          syncSqlSchemaFile();
          persistAll();
          renderBackendView();
          appendLog("am-backend-logs", "SQLite", `ALTER TABLE ${activeTable.name} DROP COLUMN ${col.name}`, "warn");
        });
        tbody.appendChild(tr);
      });
    }

    const relBar = document.getElementById("am-relations-bar");
    if (relBar) {
      relBar.innerHTML = (activeTable.relations || [])
        .map((r) => `<span class="am-rel-chip">${esc(r)}</span>`)
        .join("");
    }
  }
}

function syncApiTesterFromEndpoint(ep) {
  const methodEl = document.getElementById("am-api-method");
  const urlEl = document.getElementById("am-api-url");
  const titleEl = document.getElementById("am-tester-title");
  const payloadEl = document.getElementById("am-api-payload");

  if (methodEl) methodEl.value = ep.method;
  if (urlEl) urlEl.value = `http://localhost:3000${ep.path}`;
  if (titleEl) titleEl.textContent = `API Endpoint Tester: ${ep.method} ${ep.path}`;
  if (payloadEl) {
    payloadEl.value = JSON.stringify(
      ep.method === "POST"
        ? { user_id: 1, workout_id: 1, duration_sec: 1500, source: "desktop" }
        : {},
      null,
      2
    );
  }
}

function setApiSubtab(subtab) {
  uiState.activeApiSubtab = subtab;
  document.querySelectorAll(".am-subtab").forEach((b) => b.classList.toggle("active", b.dataset.apitab === subtab));
  const resp = document.getElementById("am-api-response");
  const pay = document.getElementById("am-api-payload");
  if (resp && pay) {
    const isPayload = subtab === "payload";
    resp.hidden = isPayload;
    pay.hidden = !isPayload;
  }
  if (subtab !== "payload") {
    renderApiResponsePanel();
  }
}

function renderApiResponsePanel() {
  const statusEl = document.getElementById("am-api-status");
  const outEl = document.getElementById("am-api-response");
  const last = uiState.lastApiResponse;
  if (!last) {
    if (statusEl) {
      statusEl.className = "am-status-chip";
      statusEl.textContent = "Ready";
    }
    if (outEl) {
      outEl.textContent = "// Click \"Send Request\" to execute this endpoint.";
    }
    return;
  }
  if (statusEl) {
    statusEl.className = `am-status-chip ${last.isErr ? "red" : "green"}`;
    statusEl.textContent = last.statusText;
  }
  if (outEl) {
    outEl.textContent =
      uiState.activeApiSubtab === "headers"
        ? last.headersText
        : JSON.stringify(last.payload, null, 2);
  }
}

function runApiTestRequest() {
  const method = document.getElementById("am-api-method")?.value || "GET";
  const url = document.getElementById("am-api-url")?.value || "http://localhost:3000/api/workouts";
  const payEl = document.getElementById("am-api-payload");
  const latency = 7 + Math.floor(Math.random() * 18);

  // Jeśli użytkownik był w zakładce Payload, przełącz widok na Body, żeby od razu zobaczyć odpowiedź
  if (uiState.activeApiSubtab === "payload") {
    setApiSubtab("body");
  }

  const finishResponse = (code, payload, isErr, logPath = url) => {
    const headersText = [
      `HTTP/1.1 ${code}`,
      "Content-Type: application/json; charset=utf-8",
      `X-AIHelper-Runtime: ${project.dbEngine || "SQLite-Local-IPC"}`,
      "X-CrossPlatform-Sync: Mobile+Desktop",
      `X-Response-Time: ${latency}ms`
    ].join("\n");
    uiState.lastApiResponse = {
      code,
      latency,
      statusText: code.startsWith("503") ? "503 Offline" : `${code} · ${latency}ms`,
      payload,
      headersText,
      isErr
    };
    renderApiResponsePanel();
    appendLog("am-backend-logs", "HTTP", `${method} ${logPath} — ${code} (${latency}ms)`, isErr ? "err" : "ok");
  };

  if (!uiState.serverRunning) {
    finishResponse("503 Offline", { success: false, error: "Local backend simulator on port 3000 is stopped." }, true);
    return;
  }

  let parsedBody = {};
  if ((method === "POST" || method === "PUT") && payEl && payEl.value.trim()) {
    try {
      const candidate = JSON.parse(payEl.value);
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        throw new Error("Payload must be a JSON object.");
      }
      parsedBody = candidate;
    } catch (parseErr) {
      finishResponse("400 Bad JSON", { success: false, error: `Invalid JSON payload: ${parseErr.message}` }, true);
      return;
    }
  }

  let pathname = "/api/workouts";
  try {
    pathname = new URL(url).pathname;
  } catch {
    pathname = url;
  }

  const segments = pathname.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  const resource = segments[0] === "api" ? (segments[1] || "workouts") : (segments[0] || "workouts");
  const itemIdRaw = segments[0] === "api" ? segments[2] : segments[1];
  const hasValidNumericId = Boolean(itemIdRaw && /^\d+$/.test(itemIdRaw));
  const itemId = hasValidNumericId ? Number(itemIdRaw) : null;

  if (isReservedKey(resource)) {
    finishResponse("400 Bad Request", { success: false, error: "Invalid resource name." }, true, pathname);
    return;
  }

  if (!project.mockDb || typeof project.mockDb !== "object") project.mockDb = {};
  if (!Object.hasOwn(project.mockDb, resource) || !Array.isArray(project.mockDb[resource])) {
    if (resource === "sync") project.mockDb.device_sync = project.mockDb.device_sync || [];
    else if (project.tables.some((t) => t.name === resource)) project.mockDb[resource] = [];
  }

  let code = "200 OK";
  let payload = { success: true, runtime: `${project.dbEngine || "SQLite Embedded"} (Simulated)`, data: [] };
  let mutated = false;

  if (resource === "sync") {
    payload = { success: true, devices: project.mockDb.device_sync || [] };
  } else if (resource === "users" && itemIdRaw === "stats" && method === "GET") {
    payload = {
      success: true,
      user: project.mockDb.users?.[0] || null,
      totalWorkouts: (project.mockDb.workouts || []).length,
      completedSessions: (project.mockDb.sessions || []).length
    };
  } else if (resource === "sessions" && itemIdRaw === "complete" && method === "POST") {
    const collection = Array.isArray(project.mockDb.sessions) ? project.mockDb.sessions : (project.mockDb.sessions = []);
    code = "201 Created";
    const nextId = collection.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
    const created = {
      user_id: 1,
      workout_id: 1,
      completed_at: new Date().toISOString(),
      duration_sec: 1500,
      ...parsedBody,
      id: nextId
    };
    collection.push(created);
    mutated = true;
    payload = { success: true, created };
  } else if (Object.hasOwn(project.mockDb, resource) && Array.isArray(project.mockDb[resource])) {
    const collection = project.mockDb[resource];
    if (itemIdRaw && !hasValidNumericId) {
      code = "404 Not Found";
      payload = { success: false, error: `Invalid resource identifier "${itemIdRaw}"` };
    } else if (method === "GET") {
      if (itemId !== null) {
        const found = collection.find((r) => Number(r.id) === itemId) || null;
        if (!found) code = "404 Not Found";
        payload = { success: Boolean(found), data: found };
      } else {
        payload = { success: true, count: collection.length, data: collection };
      }
    } else if (method === "POST") {
      code = "201 Created";
      const nextId = collection.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0) + 1;
      const defaults =
        resource === "workouts"
          ? { title: "Quick Core Routine", duration: 15, difficulty: "beginner", calories_burn: 140, platform_tag: "mobile+desktop" }
          : resource === "sessions"
          ? { user_id: 1, workout_id: 1, completed_at: new Date().toISOString(), duration_sec: 1500 }
          : { title: `New ${resource} item`, updated_at: new Date().toISOString() };
      const created = { ...defaults, ...parsedBody, id: nextId };
      collection.push(created);
      mutated = true;
      payload = { success: true, created };
    } else if (method === "PUT") {
      const idx = itemId !== null ? collection.findIndex((r) => Number(r.id) === itemId) : 0;
      if (idx >= 0 && collection[idx]) {
        const preservedId = collection[idx].id;
        collection[idx] = { ...collection[idx], ...parsedBody, id: preservedId };
        mutated = true;
        payload = { success: true, updated: collection[idx] };
      } else {
        code = "404 Not Found";
        payload = { success: false, error: "Record not found" };
      }
    } else if (method === "DELETE") {
      const idx = itemId !== null ? collection.findIndex((r) => Number(r.id) === itemId) : collection.length - 1;
      if (idx >= 0 && collection[idx]) {
        const [removed] = collection.splice(idx, 1);
        mutated = true;
        payload = { success: true, deleted: removed };
      } else {
        code = "404 Not Found";
        payload = { success: false, error: "Record not found" };
      }
    }
  } else {
    payload = { success: true, endpoint: pathname, method, user: project.mockDb.users?.[0] || null, received: parsedBody };
  }

  if (mutated) {
    persistAll();
    renderCanvasPreview();
    renderLiveStateBar();
  }

  const isErr = code.startsWith("4") || code.startsWith("5");
  finishResponse(code, payload, isErr, pathname);
}

function syncSqlSchemaFile() {
  const sqlFile = project.files.find((f) => f.path === "src/backend/schema.sql");
  if (!sqlFile) return;
  sqlFile.content =
    `-- Auto-synced ${project.dbEngine || "Embedded SQLite"} Schema (Mobile + Desktop)\n` +
    project.tables
      .map((t) => {
        const tblName = safeSqlIdent(t.name, "table");
        const cols = t.columns.map((c) => {
          const colName = safeSqlIdent(c.name, "col");
          const colType = safeSqlIdent(c.type, "TEXT");
          const constraint = c.pk
            ? " PRIMARY KEY AUTOINCREMENT"
            : c.details && /\b(NOT NULL|UNIQUE|DEFAULT|REFERENCES)\b/i.test(c.details)
            ? ` /* ${c.details.replace(/\*\//g, "")} */`
            : "";
          return `  ${colName} ${colType}${constraint}`;
        });
        return `CREATE TABLE IF NOT EXISTS ${tblName} (\n${cols.join(",\n")}\n);`;
      })
      .join("\n\n");
}

function syncScreenToCodeFile(scr) {
  const safeScreen = safeIdentifier(scr.name, "Screen");
  const filePath = `src/screens/${safeScreen}Screen.tsx`;
  const existing = project.files.find((f) => f.path === filePath);
  const code = `import React from "react";\nimport { usePlatform } from "../shared/store";\n\n// Screen: ${safeScreen} (${scr.platforms.join(" + ")})\nexport function ${safeScreen}Screen() {\n  const { isDesktop } = usePlatform();\n  return (\n    <section className={isDesktop ? "desktop-grid" : "mobile-stack"}>\n${scr.components
    .map((c) => `      {/* ${safeIdentifier(c.type, "block")} (${safeIdentifier(c.platform, "all")}) */}\n      <div data-block=${JSON.stringify(String(c.type || "block"))}>{${JSON.stringify(String(c.label || ""))}}</div>`)
    .join("\n")}\n    </section>\n  );\n}\n`;
  if (existing) {
    existing.content = code;
  } else {
    project.files.push({ path: filePath, target: "shared", content: code });
  }
}

// =========================================================
// 11. TAB 4: CODE & FILES
// =========================================================
function renderFileTree() {
  const treeEl = document.getElementById("am-file-tree");
  if (!treeEl) return;
  treeEl.innerHTML = "";
  const filtered = project.files.filter((f) => {
    const targetOk = uiState.codeTargetFilter === "all" || f.target === uiState.codeTargetFilter;
    const searchOk = !uiState.codeSearch || f.path.toLowerCase().includes(uiState.codeSearch.toLowerCase());
    return targetOk && searchOk;
  });

  filtered.forEach((file) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `am-tree-item ${file.path === uiState.activeFilePath ? "active" : ""}`;
    btn.innerHTML = `
      <span class="am-tree-label" style="font-family:var(--font-mono);font-size:11.5px;">${esc(file.path)}</span>
      <span class="am-pbadge">${esc(file.target)}</span>
    `;
    btn.addEventListener("click", () => {
      uiState.activeFilePath = file.path;
      if (!uiState.openTabs.includes(file.path)) uiState.openTabs.push(file.path);
      renderCodeView();
    });
    treeEl.appendChild(btn);
  });
}

function renderCodeView() {
  renderFileTree();

  const tabsEl = document.getElementById("am-code-open-tabs");
  if (tabsEl) {
    tabsEl.innerHTML = "";
    uiState.openTabs = uiState.openTabs.filter((p) => project.files.some((f) => f.path === p));
    if (uiState.openTabs.length === 0 && project.files[0]) {
      uiState.openTabs.push(project.files[0].path);
    }
    uiState.openTabs.forEach((path) => {
      const shortName = path.split("/").pop();
      const isSelected = path === uiState.activeFilePath;
      const tab = document.createElement("div");
      tab.className = `am-code-tab ${isSelected ? "active" : ""}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(isSelected));
      tab.setAttribute("tabindex", "0");
      tab.innerHTML = `<span>${esc(shortName)}</span>${uiState.openTabs.length > 1 ? '<button type="button" class="am-code-tab-close" aria-label="Close tab">×</button>' : ""}`;
      const activateTab = () => {
        uiState.activeFilePath = path;
        renderCodeView();
      };
      tab.addEventListener("click", (e) => {
        if (e.target.closest(".am-code-tab-close")) {
          e.stopPropagation();
          uiState.openTabs = uiState.openTabs.filter((p) => p !== path);
          if (uiState.activeFilePath === path) {
            uiState.activeFilePath = uiState.openTabs[0] || project.files[0]?.path || "";
          }
          renderCodeView();
          return;
        }
        activateTab();
      });
      tab.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target.closest(".am-code-tab-close")) return;
          e.preventDefault();
          activateTab();
        }
      });
      tabsEl.appendChild(tab);
    });
  }

  const activeFile = project.files.find((f) => f.path === uiState.activeFilePath) || project.files[0];
  const editor = document.getElementById("am-code-editor");
  const targetBadge = document.getElementById("am-code-file-target");
  if (activeFile && editor) {
    uiState.activeFilePath = activeFile.path;
    editor.value = activeFile.content;
    updateEditorGutter(activeFile.content);
    const gutter = document.getElementById("am-editor-gutter");
    if (gutter) gutter.scrollTop = editor.scrollTop;
  }
  if (activeFile && targetBadge) {
    targetBadge.textContent = `Target: ${activeFile.target.toUpperCase()}`;
  }
}

function updateEditorGutter(content) {
  const gutter = document.getElementById("am-editor-gutter");
  if (!gutter) return;
  const count = Math.max(1, String(content || "").split("\n").length);
  gutter.innerHTML = Array.from({ length: count }, (_, i) => `<div>${i + 1}</div>`).join("");
}

// =========================================================
// 12. TAB 5: BUILD & DEPLOY (PHONE + DESKTOP + PWA)
// =========================================================
const BUILD_PROFILES = [
  { id: "release", name: "Release Profile (v1.0.4)", version: "v1.0.4" },
  { id: "staging", name: "Staging Profile (v1.0.3-beta)", version: "v1.0.3-beta" },
  { id: "debug", name: "Development Debug", version: "dev" }
];

function renderBuildView() {
  const activeProf = BUILD_PROFILES.find((p) => p.id === project.activeProfile) || BUILD_PROFILES[0];
  const profBadge = document.getElementById("am-active-profile-badge");
  if (profBadge) profBadge.textContent = `${activeProf.name.split(" (")[0]} · ${project.version || activeProf.version}`;
  const logTitle = document.getElementById("am-build-log-title");
  if (logTitle) logTitle.textContent = `Cloud Build Terminal Logs — ${project.version || activeProf.version}`;

  const profEl = document.getElementById("am-build-profiles");
  if (profEl) {
    profEl.innerHTML = "";
    BUILD_PROFILES.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `am-tree-item ${project.activeProfile === p.id ? "active" : ""}`;
      btn.textContent = p.name;
      btn.addEventListener("click", () => {
        project.activeProfile = p.id;
        project.version = p.version;
        const badge = document.getElementById("am-active-profile-badge");
        if (badge) badge.textContent = p.name;
        const title = document.getElementById("am-build-log-title");
        if (title) title.textContent = `Cloud Build Terminal Logs — ${p.version}`;
        persistAll();
        renderBuildView();
      });
      profEl.appendChild(btn);
    });
  }

  const histEl = document.getElementById("am-recent-builds");
  if (histEl) {
    histEl.innerHTML = project.recentBuilds
      .map(
        (b) => `
      <div class="am-history-item">
        <span>${esc(b.version)} · ${esc(b.status)}</span>
        <span class="am-history-meta">${esc(b.label)} · ${esc(b.time)}</span>
      </div>
    `
      )
      .join("");
  }

  const credEl = document.getElementById("am-credentials-list");
  if (credEl) {
    credEl.innerHTML = "";
    project.credentials.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "am-cred-item";
      btn.innerHTML = `
        <span>${esc(c.name)}</span>
        <span class="${c.configured ? "am-cred-ok" : "am-cred-pending"}">${c.configured ? "Configured ✓" : "Pending"}</span>
      `;
      btn.addEventListener("click", () => {
        c.configured = !c.configured;
        persistAll();
        renderBuildView();
        showToast(`${c.name}: ${c.configured ? "Configured" : "Pending setup"}`);
      });
      credEl.appendChild(btn);
    });
  }

  const grid = document.getElementById("am-build-cards-grid");
  if (!grid) return;
  const b = project.builds;
  const cards = [
    {
      key: "android",
      title: "Android App (APK / AAB)",
      targetSub: "Mobile · Phone & Tablet",
      icon: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 7h4M12 17h.01"/>',
      statusText: b.android.status === "building" ? `Building... ${b.android.progress}%` : `Build Successful · ${project.version}`,
      statusClass: b.android.status === "building" ? "amber" : "green",
      progress: b.android.progress,
      lines: [`File: ${b.android.artifact} (${b.android.size})`, b.android.sub],
      actions: [
        { label: "Download APK", primary: true, action: () => exportBundleZip("android") },
        { label: "Rebuild", action: () => triggerPlatformBuild("android") },
        { label: "Deploy Play", action: () => showToast("Queued Android AAB upload to Google Play Console") }
      ]
    },
    {
      key: "ios",
      title: "iOS App (IPA / TestFlight)",
      targetSub: "Mobile · iPhone & iPad",
      icon: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 5h4M12 18h.01"/>',
      statusText: b.ios.status === "building" ? `Archiving... ${b.ios.progress}%` : `Build Successful · ${project.version}`,
      statusClass: b.ios.status === "building" ? "amber" : "green",
      progress: b.ios.progress,
      lines: [`File: ${b.ios.artifact} (${b.ios.size})`, b.ios.sub],
      actions: [
        { label: "Download IPA", primary: true, action: () => exportBundleZip("ios") },
        { label: "Rebuild", action: () => triggerPlatformBuild("ios") },
        { label: "TestFlight", action: () => showToast("Submitted signed IPA build to Apple TestFlight") }
      ]
    },
    {
      key: "desktop",
      title: "Desktop App (Windows / macOS / Linux)",
      targetSub: "Computer · Native Tauri / Electron",
      icon: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
      statusText: b.desktop.status === "building" ? `Compiling Native... ${b.desktop.progress}%` : `Build Successful · ${project.version}`,
      statusClass: b.desktop.status === "building" ? "amber" : "green",
      progress: b.desktop.progress,
      lines: [
        `Windows: ${b.desktop.artifact} (41.2 MB)`,
        `macOS: ${b.desktop.macArtifact} (38.5 MB) · Linux: ${b.desktop.linuxArtifact}`
      ],
      actions: [
        { label: "Download .EXE", primary: true, action: () => exportBundleZip("windows") },
        { label: "Download .DMG", action: () => exportBundleZip("macos") },
        { label: "Rebuild Desktop", action: () => triggerPlatformBuild("desktop") }
      ]
    },
    {
      key: "pwa",
      title: "Web App / Progressive Web App",
      targetSub: "Universal · Cloud Sync Edge",
      icon: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
      statusText: b.pwa.status === "building" ? `Deploying Edge... ${b.pwa.progress}%` : "Deployed Live · Production",
      statusClass: b.pwa.status === "building" ? "amber" : "green",
      progress: b.pwa.progress,
      lines: [b.pwa.url, b.pwa.sub],
      actions: [
        { label: "Deploy Update", primary: true, action: () => triggerPlatformBuild("pwa") },
        { label: "Copy Live URL", action: () => copyText(b.pwa.url, "Live PWA URL copied") },
        { label: "Preview", action: () => setActiveTab("canvas") }
      ]
    }
  ];

  grid.innerHTML = "";
  cards.forEach((c) => {
    const card = document.createElement("div");
    card.className = "am-build-card";
    card.innerHTML = `
      <div class="am-build-card-top">
        <div class="am-build-card-brand">
          <div class="am-build-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${c.icon}</svg>
          </div>
          <div>
            <h4 class="am-build-name">${esc(c.title)}</h4>
            <div class="am-build-target-sub">${esc(c.targetSub)}</div>
          </div>
        </div>
        <span class="am-status-chip ${c.statusClass}">${esc(c.statusText)}</span>
      </div>
      <div class="am-build-meta">
        ${c.lines.map((l) => `<div>${esc(l)}</div>`).join("")}
      </div>
      ${
        c.progress < 100
          ? `<div class="am-build-progress"><div class="am-build-progress-fill" style="width:${Math.max(0, Math.min(100, Number(c.progress) || 0))}%"></div></div>`
          : ""
      }
      <div class="am-build-actions"></div>
    `;
    const actWrap = card.querySelector(".am-build-actions");
    c.actions.forEach((a) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `am-tb-btn ${a.primary ? "am-tb-primary" : ""}`;
      btn.textContent = a.label;
      btn.addEventListener("click", a.action);
      actWrap.appendChild(btn);
    });
    grid.appendChild(card);
  });
}

function triggerPlatformBuild(key, projOverride = null) {
  const targetProject = projOverride || project;
  const target = targetProject?.builds?.[key];
  if (!target || target.status === "building") return;

  target.status = "building";
  target.progress = 15;
  renderBuildView();

  const cluster = targetProject.buildCluster || "EU-Central Cloud";
  const labels = {
    android: [`[${cluster}] Gradle assembleRelease`, "Signing APK & AAB with Android KeyStore", `Simulated build ready: ${target.artifact} (source ZIP export)`],
    ios: [`[${cluster}] xcodebuild archive`, "Applying Apple Provisioning Profile", `Simulated build ready: ${target.artifact} (source ZIP export)`],
    desktop: [`[${cluster}] Tauri 2 Rust core compile`, "Bundling Windows x64 .EXE, macOS .DMG & Linux .AppImage", `Simulated desktop bundle ready for ${targetProject.name}`],
    pwa: [`[${cluster}] Vite edge bundle optimize`, "Preparing PWA manifest & assets", `Simulated preview URL: ${target.url}`]
  };

  const steps = labels[key] || ["Initializing", "Compiling", "Finished"];
  appendLog("am-build-logs", key.toUpperCase(), steps[0]);

  setTimeout(() => {
    target.progress = 58;
    if (project === targetProject) renderBuildView();
    appendLog("am-build-logs", key.toUpperCase(), steps[1]);
  }, 550);

  setTimeout(() => {
    target.progress = 100;
    target.status = key === "pwa" ? "live" : "success";
    targetProject.recentBuilds.unshift({
      version: targetProject.version,
      label: `${key.toUpperCase()} Build`,
      status: "Success",
      time: nowStamp().slice(0, 5)
    });
    targetProject.recentBuilds = targetProject.recentBuilds.slice(0, 10);
    if (!isReservedKey(targetProject.name)) {
      amStore[targetProject.name] = targetProject;
    }
    persistAll();
    if (project === targetProject) renderBuildView();
    appendLog("am-build-logs", key.toUpperCase(), steps[2], "ok");
    showToast(`${key.toUpperCase()} build completed`);
  }, 1250);
}

async function exportBundleZip(targetName = "cross-platform") {
  if (typeof window.JSZip === "undefined") {
    showToast("ZIP exporter is loading, please try again in a second.");
    return;
  }
  const zip = new window.JSZip();
  project.files.forEach((f) => {
    const safePath = sanitizeAmFilePath(f.path);
    if (safePath) zip.file(safePath, f.content);
  });
  zip.file(
    "BUILD_MANIFEST.json",
    JSON.stringify(
      {
        project: project.name,
        version: project.version,
        target: targetName,
        platforms: ["ios", "android", "windows", "macos", "linux", "pwa"],
        exportedAt: new Date().toISOString()
      },
      null,
      2
    )
  );
  const blob = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${slugify(project.name)}-${targetName}-${project.version}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  showToast(`Exported ${targetName} bundle (.zip)`);
}

function copyText(text, msg = "Copied to clipboard") {
  if (!navigator.clipboard?.writeText) {
    showToast("Clipboard API unavailable in this browser.");
    return;
  }
  navigator.clipboard
    .writeText(text)
    .then(() => showToast(msg))
    .catch(() => showToast("Failed to copy to clipboard."));
}

// =========================================================
// 13. PERSISTENT AI HELPER CHAT (Live Worker + Local Fallback)
// =========================================================
function renderAiMessages() {
  const wrap = document.getElementById("am-ai-messages");
  if (!wrap) return;
  wrap.innerHTML = "";

  (project.chat || []).forEach((m) => {
    const div = document.createElement("div");
    div.className = `am-msg ${m.role === "user" ? "am-msg-user" : "am-msg-ai"}`;
    const bodyHtml = esc(m.text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
    let checksHtml = "";
    if (Array.isArray(m.checks) && m.checks.length > 0) {
      checksHtml = `<ul class="am-msg-checks">${m.checks
        .map((c) => `<li><span class="am-check">✓</span><span>${esc(c)}</span></li>`)
        .join("")}</ul>`;
    }
    div.innerHTML = `<div>${bodyHtml}</div>${checksHtml}`;
    wrap.appendChild(div);
  });

  wrap.scrollTop = wrap.scrollHeight;
}

function renderAiSuggestions() {
  const el = document.getElementById("am-ai-suggestions");
  if (!el) return;
  const items = TAB_SUGGESTIONS[uiState.activeTab] || [];
  el.innerHTML = "";
  items.forEach((txt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "am-suggest-chip";
    btn.textContent = txt;
    btn.addEventListener("click", () => {
      const inp = document.getElementById("am-ai-input");
      if (inp) inp.value = txt;
      handleAiPromptSend();
    });
    el.appendChild(btn);
  });
}

async function handleAiPromptSend() {
  if (uiState.aiBusy) return;
  const input = document.getElementById("am-ai-input");
  const sendBtn = document.getElementById("am-ai-send-btn");
  const raw = input?.value.trim() || "";
  const attached = uiState.attachedFile;
  if (!raw && !attached) return;

  const targetProject = project;
  const selectedModel = document.getElementById("am-model-select")?.value || "sonnet";

  uiState.aiBusy = true;
  if (sendBtn) sendBtn.disabled = true;
  uiState.attachedFile = null;
  if (attached) {
    const fileInput = document.getElementById("am-ai-file-input");
    const fileLabel = document.getElementById("am-ai-attached-label");
    if (fileInput) fileInput.value = "";
    if (fileLabel) fileLabel.textContent = "";
  }

  try {
    let attachmentText = "";
    if (attached && attached.size <= 100 * 1024 && !attached.type.startsWith("image/")) {
      attachmentText = await attached.text().catch(() => "");
    }

    const displayMsg = raw + (attached ? `\n[Attached: ${attached.name}]` : "");
    const fullPrompt = attachmentText
      ? `${raw || "Analyze the attached file."}\n\nAttached file "${attached.name}":\n${attachmentText.slice(0, 6000)}`
      : raw;

    if (input) input.value = "";
    if (!Array.isArray(targetProject.chat)) targetProject.chat = [];
    targetProject.chat.push({ role: "user", text: displayMsg });
    renderAiMessages();

    // Wywołuj lokalne akcje tylko dla konkretnych poleceń akcji (nie dla załączników ani ogólnych pytań)
    const localAction = attached ? null : tryExecuteLocalStudioAction(raw);
    if (localAction) {
      await new Promise((r) => setTimeout(r, 320));
      targetProject.chat.push({
        role: "assistant",
        text: localAction.reply,
        checks: localAction.checks
      });
      persistAll();
      if (project === targetProject) renderAll();
      return;
    }

    const fbUser = auth?.currentUser;
    if (fbUser) {
      const token = await fbUser.getIdToken();
      const rawHistory = targetProject.chat.slice(-10);
      const apiMessages = [];
      rawHistory.forEach((m, idx) => {
        if (m.role !== "user" && m.role !== "assistant") return;
        const contentText = (idx === rawHistory.length - 1 ? (fullPrompt || displayMsg || "Analyze the attached file.") : m.text || "").trim();
        if (!contentText) return;
        if (apiMessages.length === 0 && m.role !== "user") return;
        if (apiMessages.length > 0 && apiMessages[apiMessages.length - 1].role === m.role) {
          apiMessages[apiMessages.length - 1].content += `\n\n${contentText}`;
        } else {
          apiMessages.push({ role: m.role, content: contentText });
        }
      });
      if (apiMessages.length === 0) {
        apiMessages.push({ role: "user", content: fullPrompt || displayMsg || "Help with this project." });
      }
      const res = await fetch(WORKER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          system: `You are AI Helper inside App Maker (cross-platform Mobile + Desktop studio). Active project: ${targetProject.name} (${targetProject.targetLabel}), active tab: ${uiState.activeTab}, active screen: ${getActiveScreen()?.name}. Respond concisely in the user's language.`,
          messages: apiMessages,
          max_tokens: 1024
        })
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        throw new Error(`AI API returned HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 120)}` : ""}`);
      }
      const data = await res.json();
      const text = (data.content || [])
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      if (text) {
        targetProject.chat.push({
          role: "assistant",
          text,
          checks: [`Context synced: ${targetProject.name} (${uiState.activeTab})`]
        });
        persistAll();
        if (project === targetProject) renderAiMessages();
        return;
      }
    }

    // Tryb lokalny / konto testowe (bez logowania Firebase)
    await new Promise((r) => setTimeout(r, 320));
    targetProject.chat.push({
      role: "assistant",
      text: `Offline / Test mode: sign in with a real account to query the live AI model for **${targetProject.name}**. You can still run quick studio commands like "Switch to Phone + Desktop split", "Create Profile screen", or "Add notifications SQLite table".`,
      checks: [`Model selected: ${selectedModel}`, `Active tab: ${uiState.activeTab}`]
    });
    persistAll();
    if (project === targetProject) renderAiMessages();
  } catch (err) {
    targetProject.chat.push({
      role: "assistant",
      text: `AI request failed: ${err.message}`,
      checks: ["Workspace state preserved"]
    });
    if (project === targetProject) renderAiMessages();
  } finally {
    uiState.aiBusy = false;
    if (sendBtn) sendBtn.disabled = false;
  }
}

function tryExecuteLocalStudioAction(prompt) {
  const lower = prompt.trim().toLowerCase();
  if (!lower || /^(how|why|what|explain|jak|dlaczego|co|czy)\b/i.test(lower) || lower.endsWith("?")) {
    return null;
  }

  if (/\b(switch|enable|open|show|przełącz)\b.*\b(split|phone \+ desktop|both)\b/.test(lower) || lower === "switch to phone + desktop split") {
    setPreviewPlatform("split");
    setActiveTab("canvas");
    return {
      reply: `Switched Visual Canvas to **Side-by-Side (Phone + Desktop)** live sync mode so you can inspect mobile and computer layouts simultaneously.`,
      checks: ["Enabled dual Phone + Desktop viewport", "Synchronized active screen state"]
    };
  }

  if (/^(build|deploy|compile|zbuduj|wdróż)\b/.test(lower)) {
    setActiveTab("build");
    if (lower.includes("pwa")) triggerPlatformBuild("pwa");
    else if (lower.includes("desktop") || lower.includes(".exe")) triggerPlatformBuild("desktop");
    else {
      triggerPlatformBuild("android");
      triggerPlatformBuild("desktop");
    }
    return {
      reply: `Started simulated multi-platform build pipeline for **${project.name} (${project.version})**. Watch output in Build Terminal Logs.`,
      checks: ["Bundled shared Mobile + Desktop code", "Triggered target pipelines", "Streaming logs to Build Terminal"]
    };
  }

  if (/^(add|create|dodaj|utwórz)\b.*\b(table|tabela|sqlite)\b/.test(lower)) {
    const STOP = new Set(["in", "for", "to", "with", "on", "from", "the", "a", "an", "new", "sqlite", "w", "dla", "na", "do"]);
    const beforeMatch = prompt.match(/(?:create|add|dodaj|utwórz)\s+(?:a\s+|new\s+)?([a-zA-Z0-9_]+)\s+(?:sqlite\s+)?(?:table|tabela)/i);
    const afterMatch = prompt.match(/(?:table|tabela)\s+(?:for\s+|called\s+|named\s+)?([a-zA-Z0-9_]+)/i);
    const cand1 = beforeMatch?.[1] && !STOP.has(beforeMatch[1].toLowerCase()) ? beforeMatch[1] : null;
    const cand2 = afterMatch?.[1] && !STOP.has(afterMatch[1].toLowerCase()) ? afterMatch[1] : null;
    const rawTbl = cand1 || cand2 || "notifications";
    const normalizedTbl = safeSqlIdent(rawTbl, "notifications").toLowerCase();
    const tblName = isReservedKey(normalizedTbl) ? "notifications" : normalizedTbl;
    if (!project.tables.some((t) => t.name === tblName)) {
      project.tables.push({
        name: tblName,
        columns: [
          { name: "id", type: "INTEGER", details: "PRIMARY KEY, AUTOINCREMENT", pk: true },
          { name: "user_id", type: "INTEGER", details: "FK → users.id", fk: "users.id" },
          { name: "title", type: "TEXT", details: "NOT NULL" },
          { name: "read_on_desktop", type: "INTEGER", details: "0 | 1" },
          { name: "created_at", type: "TEXT", details: "ISO-8601" }
        ],
        relations: [`users.id → ${tblName}.user_id`]
      });
      project.endpoints.push({ method: "GET", path: `/api/${tblName}`, table: tblName, description: `Fetch ${tblName}` });
      syncSqlSchemaFile();
    }
    uiState.activeTableName = tblName;
    setActiveTab("backend");
    appendLog("am-backend-logs", "SQLite", `Executed: CREATE TABLE IF NOT EXISTS ${tblName}...`, "ok");
    return {
      reply: `Created embedded SQLite table **\`${tblName}\`** with cross-device sync fields and wired a \`GET /api/${tblName}\` endpoint.`,
      checks: [
        `Created SQLite table: ${tblName}`,
        `Added foreign key users.id → ${tblName}.user_id`,
        `Updated src/backend/schema.sql`
      ]
    };
  }

  if (/^(add|create|dodaj|utwórz)\b.*\b(screen|ekran)\b/.test(lower)) {
    const STOP = new Set(["in", "for", "to", "with", "on", "from", "the", "a", "an", "new", "w", "dla", "na", "do"]);
    const beforeMatch = prompt.match(/(?:create|add|dodaj|utwórz)\s+(?:a\s+|new\s+)?([a-zA-Z0-9_-]+)\s+(?:screen|ekran)/i);
    const afterMatch = prompt.match(/(?:screen|ekran)\s+(?:called\s+|named\s+)?([a-zA-Z0-9_-]+)/i);
    const cand1 = beforeMatch?.[1] && !STOP.has(beforeMatch[1].toLowerCase()) ? beforeMatch[1] : null;
    const cand2 = afterMatch?.[1] && !STOP.has(afterMatch[1].toLowerCase()) ? afterMatch[1] : null;
    const rawName = cand1 || cand2 || "Profile";
    const scrName = safeIdentifier(rawName.charAt(0).toUpperCase() + rawName.slice(1), "Profile");
    const id = slugify(scrName);
    if (!project.screens.some((s) => s.id === id)) {
      const fromId = project.screens.some((s) => s.id === uiState.activeScreenId)
        ? uiState.activeScreenId
        : project.screens[0]?.id;
      const newScr = {
        id,
        name: scrName,
        stack: "Main Navigator",
        platforms: ["mobile", "desktop"],
        authGuard: true,
        x: 340 + (project.screens.length % 3) * 240,
        y: 440,
        components: [
          { id: `c-${id}-h`, type: "text", label: scrName, sub: "Adaptive Mobile & Desktop screen generated by AI Helper", platform: "all" },
          { id: `c-${id}-c`, type: "card", label: `${scrName} Overview`, sub: "Synced across Phone and Computer", platform: "all" },
          { id: `c-${id}-b`, type: "button", label: "Save Changes", sub: "Persists to local SQLite", platform: "all" }
        ]
      };
      pushUndoSnapshot();
      project.screens.push(newScr);
      if (fromId) {
        project.edges.push({ id: `e-${Date.now()}`, from: fromId, to: id, trigger: "onPress", label: "onPress / Sidebar" });
      }
      syncScreenToCodeFile(newScr);
    }
    uiState.activeScreenId = id;
    uiState.activeFlowScreenId = id;
    setActiveTab("canvas");
    appendLog("am-canvas-events", "AI", `Created cross-platform screen ${scrName} (Phone + Desktop)`, "ok");
    return {
      reply: `Created **${scrName}** screen for both Phone & Desktop, connected it in Flow & Screens, and generated \`src/screens/${scrName}Screen.tsx\`.`,
      checks: [
        `Created Screen: ${scrName}Screen.tsx`,
        `Connected navigation edge`,
        "Enabled responsive Phone & Desktop layouts"
      ]
    };
  }

  if (/^(add|insert|dodaj)\b.*\b(card|stats|karta)\b/.test(lower)) {
    addComponentToActiveScreen("card");
    setActiveTab("canvas");
    return {
      reply: `Added a **Metric Summary Card** to **${getActiveScreen()?.name}** with responsive Mobile + Desktop sizing.`,
      checks: ["Inserted Card component into active screen", "Synced TSX source file", "Hot reloaded live preview"]
    };
  }

  if (/^(auto\s*layout|reorganize|ułóż)\b/.test(lower)) {
    setActiveTab("flow");
    autoLayoutFlow();
    return {
      reply: "Reorganized all screen nodes in **Flow & Screens** by navigation stack.",
      checks: ["Applied clean multi-stack auto layout"]
    };
  }

  if (/^(export|download|pobierz|eksportuj)\b.*\b(zip|project|bundle)\b/.test(lower)) {
    exportBundleZip("cross-platform");
    return {
      reply: `Generated a downloadable cross-platform project archive for **${project.name}**.`,
      checks: ["Packaged shared, mobile, desktop, and SQLite files into ZIP"]
    };
  }

  return null;
}

// =========================================================
// 14. STUDIO MODALS (New Project, New Screen, New Table, etc.)
// =========================================================
let activeModalCleanup = null;

function openModal({ title, bodyHtml, confirmLabel = "Create", onConfirm }) {
  const overlay = document.getElementById("am-modal-overlay");
  const titleEl = document.getElementById("am-modal-title");
  const bodyEl = document.getElementById("am-modal-body");
  const footEl = document.getElementById("am-modal-footer");
  if (!overlay || !bodyEl || !footEl) return;

  if (activeModalCleanup) {
    activeModalCleanup();
    activeModalCleanup = null;
  }

  if (titleEl) titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  footEl.innerHTML = `
    <button type="button" class="am-tb-btn" id="am-modal-cancel">Cancel</button>
    <button type="button" class="am-btn-primary-sm" id="am-modal-confirm">${esc(confirmLabel)}</button>
  `;

  overlay.inert = false;
  overlay.classList.add("open");
  overlay.setAttribute("aria-hidden", "false");

  const onEsc = (e) => {
    if (e.key === "Escape") close();
  };
  const close = () => {
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
    overlay.inert = true;
    document.removeEventListener("keydown", onEsc);
    activeModalCleanup = null;
  };
  activeModalCleanup = () => document.removeEventListener("keydown", onEsc);

  document.addEventListener("keydown", onEsc);
  footEl.querySelector("#am-modal-cancel")?.addEventListener("click", close);
  const modalCloseBtn = document.getElementById("am-modal-close");
  if (modalCloseBtn) modalCloseBtn.onclick = close;
  overlay.onclick = (e) => {
    if (e.target === overlay) close();
  };
  const confirmAction = () => {
    if (onConfirm(bodyEl) !== false) close();
  };
  footEl.querySelector("#am-modal-confirm")?.addEventListener("click", confirmAction);
  bodyEl.querySelectorAll("input").forEach((inp) => {
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        confirmAction();
      }
    });
  });
  setTimeout(() => bodyEl.querySelector("input, select")?.focus(), 40);
}

function openNewProjectModal() {
  let selectedTarget = "cross";
  openModal({
    title: "Create New App Project",
    confirmLabel: "Create App",
    bodyHtml: `
      <label class="am-field-label">Application Name</label>
      <input type="text" id="am-new-proj-name" class="am-input" placeholder="e.g. PulseNotes Pro">
      <label class="am-field-label">Target Platforms</label>
      <div class="am-target-choice-grid">
        <button type="button" class="am-target-choice active" data-t="cross">
          <strong>Mobile + Desktop</strong>
          <span>iOS, Android, Win, Mac</span>
        </button>
        <button type="button" class="am-target-choice" data-t="mobile">
          <strong>Mobile Only</strong>
          <span>iOS &amp; Android</span>
        </button>
        <button type="button" class="am-target-choice" data-t="desktop">
          <strong>Desktop Only</strong>
          <span>Win, macOS, Linux</span>
        </button>
      </div>
    `,
    onConfirm: (body) => {
      const name = body.querySelector("#am-new-proj-name")?.value.trim() || `App ${homeProjects.length + 1}`;
      if (isReservedKey(name)) {
        showToast("Reserved project name. Choose another name.");
        return false;
      }
      if (homeProjects.some((p) => p.name.toLowerCase() === name.toLowerCase() && p.type === "APP")) {
        showToast(`App project "${name}" already exists.`);
        return false;
      }
      homeProjects.unshift({
        name,
        type: "APP",
        status: "in-progress",
        statusLabel: "In Progress",
        edited: "Just now"
      });
      amStore[name] = createDefaultProjectData(name, selectedTarget);
      switchProject(name);
      if (selectedTarget === "desktop") setPreviewPlatform("desktop");
      else if (selectedTarget === "mobile") setPreviewPlatform("mobile");
      else setPreviewPlatform("split");
      return true;
    }
  });

  document.querySelectorAll(".am-target-choice").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".am-target-choice").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedTarget = btn.dataset.t;
    });
  });
}

function openNewScreenModal() {
  openModal({
    title: "Add New Screen",
    confirmLabel: "Add Screen",
    bodyHtml: `
      <label class="am-field-label">Screen Name</label>
      <input type="text" id="am-new-scr-name" class="am-input" placeholder="e.g. Notifications">
      <label class="am-field-label">Navigation Stack</label>
      <select id="am-new-scr-stack" class="am-select am-select-full">
        <option value="Main Navigator">Main Navigator (Tabs / Sidebar)</option>
        <option value="Workout Flow">Feature Flow</option>
        <option value="Modals & Windows">Modals &amp; Windows</option>
        <option value="Authentication Stack">Authentication Stack</option>
      </select>
      <label class="am-field-label">Platforms</label>
      <select id="am-new-scr-plat" class="am-select am-select-full">
        <option value="both">Phone + Desktop (Adaptive)</option>
        <option value="mobile">Phone Only</option>
        <option value="desktop">Desktop Only</option>
      </select>
    `,
    onConfirm: (body) => {
      const name = body.querySelector("#am-new-scr-name")?.value.trim();
      if (!name) {
        showToast("Enter a screen name.");
        return false;
      }
      const stack = body.querySelector("#am-new-scr-stack")?.value || "Main Navigator";
      const platVal = body.querySelector("#am-new-scr-plat")?.value || "both";
      const platforms = platVal === "both" ? ["mobile", "desktop"] : [platVal];
      const id = slugify(name) + "-" + Date.now().toString(36).slice(-3);

      const newScr = {
        id,
        name,
        stack,
        platforms,
        authGuard: stack !== "Authentication Stack",
        x: 360 + (project.screens.length % 3) * 230,
        y: 430,
        components: [
          { id: `c-${id}-h`, type: "text", label: name, sub: `Adaptive ${platforms.join(" + ")} screen`, platform: "all" },
          { id: `c-${id}-c`, type: "card", label: `${name} Card`, sub: "Ready to customize", platform: "all" }
        ]
      };
      pushUndoSnapshot();
      const fromId = project.screens.some((s) => s.id === uiState.activeScreenId)
        ? uiState.activeScreenId
        : project.screens[0]?.id;
      project.screens.push(newScr);
      if (fromId) {
        project.edges.push({ id: `e-${Date.now()}`, from: fromId, to: id, trigger: "onPress", label: "onPress" });
      }
      syncScreenToCodeFile(newScr);
      uiState.activeScreenId = id;
      uiState.activeFlowScreenId = id;
      persistAll();
      renderAll();
      showToast(`Created screen: ${name}`);
      return true;
    }
  });
}

function setPreviewPlatform(platform) {
  uiState.previewPlatform = platform;
  document.querySelectorAll("#am-platform-switch .am-seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.platform === platform);
  });
  const presetEl = document.getElementById("am-device-preset");
  if (presetEl) {
    if (platform === "desktop" && (presetEl.value === "iphone16" || presetEl.value === "pixel9")) {
      presetEl.value = "macos";
      uiState.devicePreset = "macos";
    } else if (platform === "mobile" && (presetEl.value === "macos" || presetEl.value === "win11")) {
      presetEl.value = "iphone16";
      uiState.devicePreset = "iphone16";
    }
  }
  renderCanvasPreview();
  syncProjectHeaderControls();
}

// =========================================================
// 15. WIRE UP ALL EVENTS & INITIALIZE STUDIO
// =========================================================
function renderAll() {
  renderProjectSwitcher();
  renderScreensTree();
  renderComponentPalette();
  renderCanvasPreview();
  renderFlowSidebar();
  renderFlowGraph();
  renderBackendView();
  renderCodeView();
  renderBuildView();
  renderAiMessages();
  renderAiSuggestions();
  updateUndoRedoButtons();
}

function bindEvents() {
  // Top mode tabs
  document.querySelectorAll(".am-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  // Popover toggles
  document.querySelectorAll("[data-popover]").forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const target = document.getElementById(trigger.dataset.popover);
      if (!target) return;
      const isOpen = target.classList.contains("open");
      closeAllPopovers();
      if (!isOpen) {
        target.classList.add("open");
        trigger.classList.add("open");
      }
    });
  });
  document.querySelectorAll(".am-popover").forEach((pop) => {
    pop.addEventListener("click", (e) => e.stopPropagation());
  });
  document.addEventListener("click", closeAllPopovers);

  // Wire previously unwired toolbar selects (DB Engine, Build Cluster, Build Version, Model)
  document.getElementById("am-db-engine")?.addEventListener("change", (e) => {
    project.dbEngine = e.target.value;
    syncSqlSchemaFile();
    persistAll();
    appendLog("am-backend-logs", "DB", `Switched database engine to ${project.dbEngine}`, "ok");
    showToast(`Database engine: ${project.dbEngine}`);
  });

  document.getElementById("am-build-cluster")?.addEventListener("change", (e) => {
    project.buildCluster = e.target.value;
    persistAll();
    appendLog("am-build-logs", "Cluster", `Target cluster set to ${project.buildCluster}`);
  });

  document.getElementById("am-build-version")?.addEventListener("change", (e) => {
    project.version = e.target.value;
    persistAll();
    renderBuildView();
    showToast(`Release version: ${project.version}`);
  });

  document.getElementById("am-model-select")?.addEventListener("change", (e) => {
    showToast(`AI model: ${e.target.options[e.target.selectedIndex]?.text || e.target.value}`);
  });

  // Project modal trigger
  document.getElementById("am-new-project-trigger")?.addEventListener("click", () => {
    closeAllPopovers();
    openNewProjectModal();
  });

  // Platform switcher (Phone | Desktop | Both)
  document.querySelectorAll("#am-platform-switch .am-seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => setPreviewPlatform(btn.dataset.platform));
  });

  document.getElementById("am-device-preset")?.addEventListener("change", (e) => {
    uiState.devicePreset = e.target.value;
    if (uiState.devicePreset === "macos" || uiState.devicePreset === "win11") {
      if (uiState.previewPlatform === "mobile") setPreviewPlatform("desktop");
    } else if (uiState.previewPlatform === "desktop") {
      setPreviewPlatform("mobile");
    }
    renderCanvasPreview();
    syncProjectHeaderControls();
  });

  // Canvas floating tools
  document.querySelectorAll(".am-canvas-floating-bar [data-tool]").forEach((btn) => {
    btn.addEventListener("click", () => setCanvasTool(btn.dataset.tool));
  });

  document.getElementById("am-rotate-btn")?.addEventListener("click", () => {
    if (uiState.previewPlatform === "desktop") {
      uiState.devicePreset = uiState.devicePreset === "macos" ? "win11" : "macos";
      const sel = document.getElementById("am-device-preset");
      if (sel) sel.value = uiState.devicePreset;
      showToast(`Switched desktop chrome to ${uiState.devicePreset === "win11" ? "Windows 11" : "macOS"}`);
    } else {
      uiState.phoneLandscape = !uiState.phoneLandscape;
    }
    renderCanvasPreview();
    syncProjectHeaderControls();
  });

  // Drag & Drop onto canvas stage (validated against COMPONENT_PALETTE)
  const stage = document.getElementById("am-canvas-stage");
  if (stage) {
    let dragDepth = 0;
    stage.addEventListener("dragenter", (e) => {
      e.preventDefault();
      dragDepth++;
      stage.classList.add("drag-over");
    });
    stage.addEventListener("dragover", (e) => {
      e.preventDefault();
    });
    stage.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) stage.classList.remove("drag-over");
    });
    stage.addEventListener("drop", (e) => {
      e.preventDefault();
      dragDepth = 0;
      stage.classList.remove("drag-over");
      const type = e.dataTransfer?.getData("text/plain");
      if (type && COMPONENT_PALETTE.some((c) => c.type === type)) {
        addComponentToActiveScreen(type);
      }
    });
  }

  // Undo / Redo / Export + Keyboard Shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+S, Escape)
  const performUndo = () => {
    if (!uiState.undoStack.length) return;
    uiState.redoStack.push(createUndoSnapshot());
    restoreUndoSnapshot(uiState.undoStack.pop());
    persistAll();
    renderAll();
  };

  const performRedo = () => {
    if (!uiState.redoStack.length) return;
    uiState.undoStack.push(createUndoSnapshot());
    restoreUndoSnapshot(uiState.redoStack.pop());
    persistAll();
    renderAll();
  };

  document.getElementById("am-undo-btn")?.addEventListener("click", performUndo);
  document.getElementById("am-redo-btn")?.addEventListener("click", performRedo);

  document.addEventListener("keydown", (e) => {
    const tag = e.target?.tagName?.toLowerCase();
    const inEditable = tag === "input" || tag === "textarea" || tag === "select";

    if (e.key === "Escape") {
      closeAllPopovers();
      hidePropInspector();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && uiState.activeTab === "code") {
      e.preventDefault();
      document.getElementById("am-save-code-btn")?.click();
      return;
    }

    if (!inEditable && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) performRedo();
      else performUndo();
    } else if (!inEditable && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      performRedo();
    }
  });

  document.getElementById("am-export-btn")?.addEventListener("click", () => exportBundleZip("cross-platform"));
  document.getElementById("am-code-export-btn")?.addEventListener("click", () => exportBundleZip("source"));
  document.getElementById("am-add-screen-btn")?.addEventListener("click", openNewScreenModal);
  document.getElementById("am-flow-add-screen-btn")?.addEventListener("click", openNewScreenModal);
  document.getElementById("am-refresh-canvas-btn")?.addEventListener("click", () => {
    renderCanvasPreview();
    appendLog("am-canvas-events", "HMR", "Hot reloaded Phone & Desktop frames in 16ms", "ok");
  });

  // Property Inspector actions
  document.getElementById("am-prop-close")?.addEventListener("click", hidePropInspector);
  document.getElementById("am-prop-apply")?.addEventListener("click", () => {
    const scr = getActiveScreen();
    const comp = scr?.components.find((c) => c.id === uiState.selectedComponentId);
    if (!comp) return;
    pushUndoSnapshot();
    comp.label = document.getElementById("am-prop-label").value.trim() || comp.label;
    comp.sub = document.getElementById("am-prop-sub").value.trim();
    comp.platform = document.getElementById("am-prop-platform").value;
    syncScreenToCodeFile(scr);
    persistAll();
    renderScreensTree();
    renderCanvasPreview();
    showToast("Component updated");
  });

  document.getElementById("am-prop-delete")?.addEventListener("click", () => {
    const scr = getActiveScreen();
    if (!scr || !uiState.selectedComponentId) return;
    pushUndoSnapshot();
    scr.components = scr.components.filter((c) => c.id !== uiState.selectedComponentId);
    uiState.selectedComponentId = null;
    hidePropInspector();
    syncScreenToCodeFile(scr);
    persistAll();
    renderScreensTree();
    renderCanvasPreview();
    showToast("Component removed");
  });

  // Flow controls
  document.getElementById("am-flow-platform-filter")?.addEventListener("change", (e) => {
    uiState.flowPlatformFilter = e.target.value;
    renderFlowGraph();
  });
  document.getElementById("am-flow-autolayout")?.addEventListener("click", autoLayoutFlow);
  document.getElementById("am-flow-zoom-in")?.addEventListener("click", () => {
    uiState.flowZoom = Math.min(1.3, +(uiState.flowZoom + 0.1).toFixed(2));
    renderFlowGraph();
  });
  document.getElementById("am-flow-zoom-out")?.addEventListener("click", () => {
    uiState.flowZoom = Math.max(0.5, +(uiState.flowZoom - 0.1).toFixed(2));
    renderFlowGraph();
  });
  document.getElementById("am-flow-fit-btn")?.addEventListener("click", () => {
    const vp = document.getElementById("am-flow-viewport");
    const visibleScreens = project.screens.filter((s) =>
      uiState.flowPlatformFilter === "all" ? true : s.platforms.includes(uiState.flowPlatformFilter)
    );
    if (!vp || !visibleScreens.length) {
      uiState.flowZoom = 0.85;
      renderFlowGraph();
      return;
    }
    let maxX = 0;
    let maxY = 0;
    visibleScreens.forEach((s) => {
      maxX = Math.max(maxX, (Number(s.x) || 120) + 200);
      maxY = Math.max(maxY, (Number(s.y) || 120) + 180);
    });
    const zoomX = (vp.clientWidth - 40) / Math.max(maxX, 400);
    const zoomY = (vp.clientHeight - 40) / Math.max(maxY, 300);
    uiState.flowZoom = Math.max(0.5, Math.min(1.15, +Math.min(zoomX, zoomY).toFixed(2)));
    renderFlowGraph();
    vp.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  });
  document.getElementById("am-flow-link-btn")?.addEventListener("click", () => {
    const opts = project.screens.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");
    openModal({
      title: "Connect Navigation Flow",
      confirmLabel: "Connect",
      bodyHtml: `
        <label class="am-field-label">From Screen</label>
        <select id="am-edge-from" class="am-select am-select-full">${opts}</select>
        <label class="am-field-label">To Screen</label>
        <select id="am-edge-to" class="am-select am-select-full">${opts}</select>
        <label class="am-field-label">Trigger</label>
        <select id="am-edge-trig" class="am-select am-select-full">
          ${TRIGGERS.map((t) => `<option value="${t}">${t}</option>`).join("")}
        </select>
      `,
      onConfirm: (body) => {
        const from = body.querySelector("#am-edge-from").value;
        const to = body.querySelector("#am-edge-to").value;
        const trigger = body.querySelector("#am-edge-trig").value;
        if (from === to) {
          showToast("Choose two different screens.");
          return false;
        }
        if (project.edges.some((e) => e.from === from && e.to === to && e.trigger === trigger)) {
          showToast("That navigation edge already exists.");
          return false;
        }
        pushUndoSnapshot();
        project.edges.push({ id: `e-${Date.now()}`, from, to, trigger, label: trigger });
        persistAll();
        renderFlowSidebar();
        renderFlowGraph();
        showToast("Connected screens in flow");
        return true;
      }
    });
  });

  // Backend & Data controls
  document.getElementById("am-server-toggle-btn")?.addEventListener("click", () => {
    uiState.serverRunning = !uiState.serverRunning;
    const dot = document.getElementById("am-server-dot");
    const lbl = document.getElementById("am-server-label");
    if (dot) dot.className = `am-dot ${uiState.serverRunning ? "green" : "red"}`;
    if (lbl) lbl.textContent = uiState.serverRunning ? "Port 3000 · Live" : "Server Offline";
    appendLog("am-backend-logs", "Server", uiState.serverRunning ? "Started embedded local API on port 3000" : "Stopped local backend server", uiState.serverRunning ? "ok" : "warn");
  });

  document.getElementById("am-api-send-btn")?.addEventListener("click", runApiTestRequest);
  document.querySelectorAll(".am-subtab").forEach((t) => {
    t.addEventListener("click", () => {
      setApiSubtab(t.dataset.apitab);
    });
  });

  const openNewTableModal = () => {
    openModal({
      title: "Create Database Table",
      confirmLabel: "Create Table",
      bodyHtml: `
        <label class="am-field-label">Table Name (snake_case)</label>
        <input type="text" id="am-new-tbl-name" class="am-input am-mono-input" placeholder="e.g. meal_logs">
      `,
      onConfirm: (body) => {
        const rawInput = body.querySelector("#am-new-tbl-name")?.value.trim();
        if (!rawInput) {
          showToast("Enter a table name.");
          return false;
        }
        const name = safeSqlIdent(slugify(rawInput).replace(/-/g, "_"), "table");
        if (!name || isReservedKey(name) || project.tables.some((t) => t.name === name)) {
          showToast(isReservedKey(name) ? "Reserved table name." : `Table "${name}" already exists.`);
          return false;
        }
        project.tables.push({
          name,
          columns: [
            { name: "id", type: "INTEGER", details: "PRIMARY KEY, AUTOINCREMENT", pk: true },
            { name: "title", type: "TEXT", details: "NOT NULL" },
            { name: "updated_at", type: "TEXT", details: "ISO-8601 sync timestamp" }
          ],
          relations: []
        });
        uiState.activeTableName = name;
        syncSqlSchemaFile();
        persistAll();
        renderBackendView();
        appendLog("am-backend-logs", "SQLite", `Executed: CREATE TABLE ${name} (id INTEGER PRIMARY KEY...)`, "ok");
        return true;
      }
    });
  };
  document.getElementById("am-add-table-btn")?.addEventListener("click", openNewTableModal);
  document.getElementById("am-new-table-full-btn")?.addEventListener("click", openNewTableModal);

  document.getElementById("am-add-col-btn")?.addEventListener("click", () => {
    const tbl = project.tables.find((t) => t.name === uiState.activeTableName);
    if (!tbl) return;
    openModal({
      title: `Add Column to ${tbl.name}`,
      confirmLabel: "Add Column",
      bodyHtml: `
        <label class="am-field-label">Column Name</label>
        <input type="text" id="am-col-name-in" class="am-input am-mono-input" placeholder="e.g. synced_at">
        <label class="am-field-label">Type</label>
        <select id="am-col-type-in" class="am-select am-select-full">
          <option value="TEXT">TEXT</option>
          <option value="INTEGER">INTEGER</option>
          <option value="REAL">REAL</option>
          <option value="BOOLEAN">BOOLEAN</option>
        </select>
        <label class="am-field-label">Details / Constraints</label>
        <input type="text" id="am-col-det-in" class="am-input" placeholder="e.g. NOT NULL">
      `,
      onConfirm: (body) => {
        const name = body.querySelector("#am-col-name-in")?.value.trim();
        if (!name) {
          showToast("Enter a column name.");
          return false;
        }
        tbl.columns.push({
          name,
          type: body.querySelector("#am-col-type-in").value,
          details: body.querySelector("#am-col-det-in")?.value.trim() || ""
        });
        syncSqlSchemaFile();
        persistAll();
        renderBackendView();
        appendLog("am-backend-logs", "SQLite", `ALTER TABLE ${tbl.name} ADD COLUMN ${name}`, "ok");
        return true;
      }
    });
  });

  document.getElementById("am-new-endpoint-btn")?.addEventListener("click", () => {
    openModal({
      title: "Add REST / IPC Endpoint",
      confirmLabel: "Add Endpoint",
      bodyHtml: `
        <label class="am-field-label">HTTP Method</label>
        <select id="am-ep-method-in" class="am-select am-select-full">
          <option value="GET">GET</option>
          <option value="POST">POST</option>
          <option value="PUT">PUT</option>
          <option value="DELETE">DELETE</option>
        </select>
        <label class="am-field-label">Route Path</label>
        <input type="text" id="am-ep-path-in" class="am-input am-mono-input" value="/api/custom">
      `,
      onConfirm: (body) => {
        const method = body.querySelector("#am-ep-method-in").value;
        const rawPath = body.querySelector("#am-ep-path-in")?.value.trim() || "/api/custom";
        const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
        project.endpoints.push({ method, path, table: uiState.activeTableName, description: "Custom route" });
        uiState.activeEndpointIdx = project.endpoints.length - 1;
        persistAll();
        renderBackendView();
        syncApiTesterFromEndpoint(project.endpoints[uiState.activeEndpointIdx]);
        return true;
      }
    });
  });

  // Code & Files controls
  const codeEditor = document.getElementById("am-code-editor");
  if (codeEditor) {
    codeEditor.addEventListener("input", () => {
      const f = project.files.find((x) => x.path === uiState.activeFilePath);
      if (f) f.content = codeEditor.value;
      updateEditorGutter(codeEditor.value);
    });
    codeEditor.addEventListener("scroll", () => {
      const gutter = document.getElementById("am-editor-gutter");
      if (gutter) gutter.scrollTop = codeEditor.scrollTop;
    });
  }

  document.getElementById("am-save-code-btn")?.addEventListener("click", () => {
    persistAll();
    showToast(`Saved ${uiState.activeFilePath}`);
    appendLog("am-code-diagnostics", "TypeCheck", `0 errors · ${uiState.activeFilePath} verified for Mobile + Desktop`, "ok");
  });
  document.getElementById("am-copy-code-btn")?.addEventListener("click", () => {
    copyText(codeEditor?.value || "", "File code copied");
  });
  document.getElementById("am-code-target-filter")?.addEventListener("change", (e) => {
    uiState.codeTargetFilter = e.target.value;
    renderFileTree();
  });
  document.getElementById("am-file-search")?.addEventListener("input", (e) => {
    uiState.codeSearch = e.target.value;
    renderFileTree();
  });

  const openNewFileModal = () => {
    openModal({
      title: "Create Project File",
      confirmLabel: "Create File",
      bodyHtml: `
        <label class="am-field-label">File Path</label>
        <input type="text" id="am-new-file-path" class="am-input am-mono-input" placeholder="e.g. src/desktop/menuBar.ts">
        <label class="am-field-label">Target Platform</label>
        <select id="am-new-file-target" class="am-select am-select-full">
          <option value="shared">Shared (Phone + Desktop)</option>
          <option value="mobile">Mobile (iOS / Android)</option>
          <option value="desktop">Desktop (Win / Mac / Linux)</option>
          <option value="backend">Backend &amp; SQLite</option>
        </select>
      `,
      onConfirm: (body) => {
        const path = sanitizeAmFilePath(body.querySelector("#am-new-file-path")?.value);
        const target = body.querySelector("#am-new-file-target").value;
        if (!path) {
          showToast("Invalid file path (avoid .. or leading /).");
          return false;
        }
        if (project.files.some((f) => f.path === path)) {
          showToast(`File "${path}" already exists.`);
          return false;
        }
        project.files.push({ path, target, content: `// ${path} (${target})\nexport {};\n` });
        uiState.activeFilePath = path;
        uiState.openTabs.push(path);
        persistAll();
        renderCodeView();
        showToast(`Created ${path}`);
        return true;
      }
    });
  };
  document.getElementById("am-new-file-btn")?.addEventListener("click", openNewFileModal);
  document.getElementById("am-tree-new-file-btn")?.addEventListener("click", openNewFileModal);

  // Build & Deploy controls
  document.getElementById("am-build-all-btn")?.addEventListener("click", () => {
    const targetProject = project;
    ["android", "ios", "desktop", "pwa"].forEach((k, idx) => {
      setTimeout(() => triggerPlatformBuild(k, targetProject), idx * 250);
    });
  });
  document.getElementById("am-copy-build-logs")?.addEventListener("click", () => {
    const txt = document.getElementById("am-build-logs")?.innerText || "";
    copyText(txt, "Build logs copied");
  });

  // Bottom drawers collapse/expand + clear
  document.querySelectorAll(".am-drawer-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const drawer = document.getElementById(btn.dataset.drawer);
      drawer?.classList.toggle("collapsed");
    });
  });
  document.getElementById("am-clear-events-btn")?.addEventListener("click", () => {
    const el = document.getElementById("am-canvas-events");
    if (el) el.innerHTML = "";
  });
  document.getElementById("am-clear-backend-logs")?.addEventListener("click", () => {
    const el = document.getElementById("am-backend-logs");
    if (el) el.innerHTML = "";
  });

  // Persistent AI panel toggle & send
  const workbench = document.getElementById("am-workbench");
  const toggleAiBtn = document.getElementById("am-toggle-ai-btn");
  const toggleAiPanel = () => {
    const collapsed = workbench.classList.toggle("ai-collapsed");
    toggleAiBtn?.classList.toggle("active", !collapsed);
  };
  toggleAiBtn?.addEventListener("click", toggleAiPanel);
  document.getElementById("am-close-ai-btn")?.addEventListener("click", toggleAiPanel);

  document.getElementById("am-ai-send-btn")?.addEventListener("click", handleAiPromptSend);
  document.getElementById("am-ai-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleAiPromptSend();
    }
  });
  document.getElementById("am-ai-file-input")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0] || null;
    uiState.attachedFile = f;
    const lbl = document.getElementById("am-ai-attached-label");
    if (lbl) lbl.textContent = f ? f.name : "";
  });

  // Cloud sync listener (replace amStore cleanly + restore activeAppProject + reset uiState)
  const applyCloudSync = (cloud) => {
    if (!cloud || typeof cloud !== "object") return;
    uiState.cloudHydrated = true;
    stopWorkoutTimer();
    uiState.selectedComponentId = null;
    uiState.sketchStrokes = [];
    redrawSketchStrokes();
    uiState.lastApiResponse = null;

    if (Array.isArray(cloud.homeProjects)) {
      homeProjects = cloud.homeProjects;
      try {
        localStorage.setItem("homeProjects", JSON.stringify(homeProjects));
      } catch {}
    } else if (cloud.isFresh) {
      homeProjects = [];
      try {
        localStorage.removeItem("homeProjects");
      } catch {}
    }

    if (cloud.appMakerStore && typeof cloud.appMakerStore === "object") {
      amStore = Object.assign(Object.create(null), cloud.appMakerStore);
      try {
        localStorage.setItem(AM_STORE_KEY, JSON.stringify(amStore));
      } catch {}
    } else {
      amStore = Object.create(null);
      try {
        localStorage.removeItem(AM_STORE_KEY);
      } catch {}
    }

    if (cloud.activeAppProject && !isReservedKey(cloud.activeAppProject)) {
      try {
        localStorage.setItem("activeProject_APP", cloud.activeAppProject);
      } catch {}
    } else if (cloud.isFresh || !cloud.appMakerStore) {
      try {
        localStorage.removeItem("activeProject_APP");
      } catch {}
    }

    loadStore(true);
    uiState.activeScreenId = project.screens[0]?.id || "home";
    uiState.activeFlowScreenId = project.screens[2]?.id || project.screens[0]?.id || "home";
    uiState.activeTableName = project.tables[0]?.name || "workouts";
    uiState.activeEndpointIdx = 0;
    uiState.activeFilePath = project.files[0]?.path || "app.config.json";
    uiState.openTabs = project.files.slice(0, 3).map((f) => f.path);
    uiState.undoStack = [];
    uiState.redoStack = [];
    hidePropInspector();
    if (project.endpoints[0]) {
      syncApiTesterFromEndpoint(project.endpoints[0]);
      if (String(project.endpoints[0].method || "GET").toUpperCase() === "GET") {
        runApiTestRequest();
      } else {
        renderApiResponsePanel();
      }
    }
    renderAll();
  };

  window.addEventListener("aihelper:cloud-sync", (e) => applyCloudSync(e.detail));
  if (window.AIHelperCloud?.getLastSync?.()) {
    applyCloudSync(window.AIHelperCloud.getLastSync());
  }
}

// =========================================================
// 16. BOOTSTRAP
// =========================================================
loadStore(true);
bindEvents();
initSketchDrawing();
renderAll();
if (project.endpoints[0]) {
  syncApiTesterFromEndpoint(project.endpoints[0]);
  if (String(project.endpoints[0].method || "GET").toUpperCase() === "GET") {
    runApiTestRequest();
  } else {
    renderApiResponsePanel();
  }
}

// Initial studio logs
appendLog("am-canvas-events", "App", `Loaded ${project.name} (${project.targetLabel}) | Hot reload ready`, "ok");
appendLog("am-flow-logs", "Router", "Navigation graph synchronized: Mobile Native Stack + Desktop Sidebar");
appendLog("am-backend-logs", "Server", "Express/SQLite embedded runtime listening on port 3000 (Mobile + Desktop IPC)", "ok");
appendLog("am-code-diagnostics", "TypeCheck", "0 errors · Targets verified: iOS 17+, Android 13+, Windows 11, macOS 14+, Linux", "ok");
appendLog("am-build-logs", "Build Engine", `Initialized multi-platform pipeline for ${project.name} ${project.version}`);
appendLog("am-build-logs", "Android", `Gradle assembleRelease complete: ${project.builds.android.artifact} — Signed`, "ok");
appendLog("am-build-logs", "iOS", `xcodebuild archive complete: ${project.builds.ios.artifact} — Provisioned`, "ok");
appendLog("am-build-logs", "Desktop", `Tauri 2 compiled Windows x64 .EXE, macOS .DMG & Linux .AppImage`, "ok");
appendLog("am-build-logs", "Deploy", `PWA deployed to Edge CDN: ${project.builds.pwa.url}`, "ok");
