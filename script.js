/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
const welcome = document.getElementById("welcome");
const enterBtn = document.getElementById("enter");
const backBtn = document.getElementById("Back-Btn");
const cursor = document.getElementById("cursor");
const toggleBtns = document.querySelectorAll(".toggle-cursor");
const settingsBtn = document.getElementById("settings-btn");
const settingsOverlay = document.getElementById("settings-overlay");
const toggleTheme = document.getElementById("toggle-theme");

let hideTimeout;

function triggerPop(element) {
    if (!element) return;
    element.classList.remove("pop");
    void element.offsetWidth;
    element.classList.add("pop");
}

// ==========================================
// 1. WCZYTYWANIE ZAPISANYCH USTAWIEŃ NA STARCIE
// ==========================================

// Wczytaj stan kursora
const savedCursor = localStorage.getItem("normalCursor") === "true";
document.body.classList.toggle("normal-cursor", savedCursor);
toggleBtns.forEach((btn) => (btn.checked = savedCursor));

// Wczytaj tryb jasny/ciemny
const savedTheme = localStorage.getItem("lightMode") === "true";
document.body.classList.toggle("light-mode", savedTheme);
if (toggleTheme) toggleTheme.checked = savedTheme;

// Sprawdź, czy użytkownik już przeszedł przez #welcome w tej sesji
if (welcome) {
    if (sessionStorage.getItem("enteredSite") === "true") {
        welcome.style.transition = "none";
        welcome.classList.add("hide");
        document.body.style.overflow = "auto";

        setTimeout(() => {
            welcome.style.transition = "";
        }, 50);
    }
} else {
    document.body.style.overflow = "auto";
}

// ==========================================
// 2. OBSŁUGA WELCOME / ENTER / GO BACK
// ==========================================

if (enterBtn && welcome) {
    enterBtn.onclick = () => {
        triggerPop(enterBtn);
        welcome.classList.add("hide");
        cursor.classList.remove("hover");
        sessionStorage.setItem("enteredSite", "true");

        hideTimeout = setTimeout(() => {
            document.body.style.overflow = "auto";
        }, 800);
    };
}

if (backBtn) {
    backBtn.onclick = () => {
        triggerPop(backBtn);
        clearTimeout(hideTimeout);
        sessionStorage.removeItem("enteredSite");

        if (settingsBtn && settingsOverlay) {
            settingsBtn.classList.remove("open");
            settingsOverlay.classList.remove("open");
        }

        if (welcome) {
            document.body.style.overflow = "hidden";
            welcome.classList.remove("hide");
            cursor.classList.remove("hover");
        } else {
            window.location.href = "index.html";
        }
    };
}

// ==========================================
// 3. ZAPISYWANIE ZMIAN W USTAWIENIACH
// ==========================================

toggleBtns.forEach((btn) => {
    btn.addEventListener("change", () => {
        const isNormal = btn.checked;
        document.body.classList.toggle("normal-cursor", isNormal);
        localStorage.setItem("normalCursor", isNormal);

        toggleBtns.forEach((otherBtn) => {
            otherBtn.checked = isNormal;
        });

        triggerPop(btn.closest(".switch"));
    });
});

if (toggleTheme) {
    toggleTheme.addEventListener("change", () => {
        const isLight = toggleTheme.checked;
        document.body.classList.toggle("light-mode", isLight);
        localStorage.setItem("lightMode", isLight);
        triggerPop(toggleTheme.closest(".switch"));
    });
}

if (settingsBtn && settingsOverlay) {
    settingsBtn.addEventListener("click", () => {
        settingsBtn.classList.toggle("open");
        settingsOverlay.classList.toggle("open");
    });

    settingsOverlay.addEventListener("click", (e) => {
        if (e.target === settingsOverlay) {
            settingsBtn.classList.remove("open");
            settingsOverlay.classList.remove("open");
        }
    });
}

// ==========================================
// 4. KURSOR
// ==========================================

let lastX = 0;
let lastY = 0;

document.addEventListener("mousemove", (e) => {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;

    const speed = Math.min(Math.sqrt(dx * dx + dy * dy), 40);
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;

    const stretch = 1 + speed / 25;
    const squash = 1 - speed / 80;

    cursor.style.left = e.clientX + "px";
    cursor.style.top = e.clientY + "px";

    cursor.style.transform =
        `translate(-50%,-50%)
         rotate(${angle}deg)
         scale(${stretch},${squash})`;

    lastX = e.clientX;
    lastY = e.clientY;
});

document.addEventListener("mouseleave", () => {
    cursor.style.transform = "translate(-50%,-50%) scale(1)";
});

document.addEventListener("mouseover", (e) => {
    if (e.target.closest(interactive)) {
        cursor.classList.add("hover");
    }
});

document.addEventListener("mouseout", (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest(interactive)) {
        cursor.classList.remove("hover");
    }
});

// ==========================================
// 5. WORKSPACE (ZAKŁADKI, CZAT, KOPIOWANIE)
// ==========================================

const tabBtns = document.querySelectorAll(".tab-btn");
const tabPanels = document.querySelectorAll(".tab-panel");

tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
        const target = btn.dataset.tab;

        tabBtns.forEach((b) => b.classList.remove("active"));
        tabPanels.forEach((p) => p.classList.remove("active"));

        btn.classList.add("active");
        const activePanel = document.getElementById(`tab-${target}`);
        if (activePanel) activePanel.classList.add("active");
        if (target === "visual") {
            setTimeout(ensureCanvasSize, 50);
        }
    });
});

// Auto-wysokość pola tekstowego w zakładce Code
const autoGrowInputs = document.querySelectorAll(".auto-grow");
autoGrowInputs.forEach((textarea) => {
    textarea.addEventListener("input", () => {
        textarea.style.height = "auto";
        textarea.style.height = textarea.scrollHeight + "px";
    });
});

// Przechowywanie wybranych plików/zdjęć osobno dla Code i Visual
const pendingFiles = { code: null, visual: null };

document.querySelectorAll(".file-input").forEach((input) => {
    input.addEventListener("change", () => {
        const file = input.files[0] || null;
        const panel = input.closest("#tab-visual") ? "visual" : "code";
        pendingFiles[panel] = file;

        const container = input.closest(".chat-actions") || input.closest(".visual-actions");
        const label = container?.querySelector(".attached-name");
        if (label) label.textContent = file ? file.name : "";
    });
});

// Wysyłanie wiadomości, plików, zdjęć i rysunku z Visual do wspólnego czatu
document.querySelectorAll(".send-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
        const inputEl = document.getElementById(btn.dataset.input);
        const messagesEl = document.getElementById(btn.dataset.target || "code-messages");
        const panel = btn.dataset.input === "visual-input" ? "visual" : "code";

        const text = inputEl ? inputEl.value.trim() : "";
        const attachedFile = pendingFiles[panel];
        const includeSketch = panel === "visual" && hasDrawing;

        if (!text && !attachedFile && !includeSketch) return;

        if (messagesEl) {
            const msg = document.createElement("div");
            msg.className = "msg msg-user";

            // 1. Zrzut całej strony + rysunku z Visual
            if (includeSketch) {
                const sketchUrl = await captureVisualWithDrawing();
                if (sketchUrl) {
                    const wrap = document.createElement("div");
                    wrap.className = "msg-sketch-wrap";
                    wrap.innerHTML = `<span class="msg-sketch-tag">Visual Sketch</span>`;
                    const img = document.createElement("img");
                    img.className = "msg-img";
                    img.src = sketchUrl;
                    img.alt = "Podgląd strony z rysunkiem";
                    wrap.appendChild(img);
                    msg.appendChild(wrap);
                }
                clearPreviewDrawing();
            }

            // 2. Wysłane zdjęcie lub plik
            if (attachedFile) {
                if (attachedFile.type.startsWith("image/")) {
                    const img = document.createElement("img");
                    img.className = "msg-img";
                    img.src = URL.createObjectURL(attachedFile);
                    img.alt = attachedFile.name;
                    msg.appendChild(img);
                } else {
                    const sizeKB = (attachedFile.size / 1024).toFixed(1) + " KB";
                    const chip = document.createElement("div");
                    chip.className = "msg-file-chip";
                    chip.textContent = `📎 ${attachedFile.name} (${sizeKB})`;
                    msg.appendChild(chip);
                }
            }

            // 3. Tekst prompta (jeśli wpisany)
            if (text) {
                const textEl = document.createElement("div");
                textEl.textContent = text;
                msg.appendChild(textEl);
            }

            messagesEl.appendChild(msg);
            messagesEl.scrollTop = messagesEl.scrollHeight;
        }

        // Wyczyść pole tekstowe i załączniki po wysłaniu
        if (inputEl) {
            inputEl.value = "";
            if (inputEl.classList.contains("auto-grow")) {
                inputEl.style.height = "auto";
            }
        }

        pendingFiles[panel] = null;
        const scope = panel === "visual"
            ? document.querySelector("#tab-visual")
            : document.querySelector("#tab-code");
        scope?.querySelectorAll(".file-input").forEach((inp) => (inp.value = ""));
        const label = scope?.querySelector(".attached-name");
        if (label) label.textContent = "";
    });
});

// Wysyłanie wiadomości klawiszem Enter (Shift + Enter robi nową linię)
document.querySelectorAll(".send-btn").forEach((btn) => {
    const inputEl = document.getElementById(btn.dataset.input);
    if (!inputEl) return;

    inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            btn.click();
        }
    });
});

// Kopiowanie kodu
const copyCodeBtn = document.getElementById("copy-code-btn");
const aiCodeText = document.getElementById("ai-code-text");

if (copyCodeBtn && aiCodeText) {
    copyCodeBtn.addEventListener("click", () => {
        navigator.clipboard.writeText(aiCodeText.textContent);
        copyCodeBtn.textContent = "Copied!";
        setTimeout(() => {
            copyCodeBtn.textContent = "Copy";
        }, 1500);
    });
}

// ==========================================
// 6. PLIKI PROJEKTU (SORTOWANIE + STATUSY + CODE/FILES)
// ==========================================

const projectFiles = [
    {
        name: "index.html",
        lang: "html",
        badge: "HTML",
        status: "ready",
        content: `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>AI Generated Page</title>
    <link rel="stylesheet" href="style.css">
    <link rel="stylesheet" href="animations.css">
    <script src="script.js" defer></script>
</head>
<body>
    <button id="ai-btn" class="ai-btn">Click me</button>
</body>
</html>`
    },
    {
        name: "style.css",
        lang: "css",
        badge: "CSS",
        status: "in-progress",
        content: `/* Główne style strony */
body {
    margin: 0;
    min-height: 100vh;
    display: flex;
    justify-content: center;
    align-items: center;
    background: #14141a;
}

.ai-btn {
    padding: 12px 28px;
    background: #744dff;
    color: whitesmoke;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 12px;
    font-size: 16px;
}`
    },
    {
        name: "animations.css",
        lang: "css",
        badge: "CSS",
        status: "in-progress",
        content: `/* Animacje i efekty hover */
.ai-btn {
    transition: transform 0.25s ease, box-shadow 0.25s ease;
}

.ai-btn:hover {
    transform: translateY(-3px) scale(1.04);
    box-shadow: 0 0 20px rgba(116, 77, 255, 0.65);
}

.ai-btn:active {
    transform: scale(0.96);
}`
    },
    {
        name: "script.js",
        lang: "js",
        badge: "JS",
        status: "draft",
        content: `// Interakcja przycisku
const btn = document.getElementById("ai-btn");

btn.addEventListener("click", () => {
    console.log("AI Helper działa!");
    btn.textContent = "Clicked!";
});`
    },
    {
        name: "config.json",
        lang: "json",
        badge: "JSON",
        status: "ready",
        content: `{
    "projectName": "AI Helper Demo",
    "version": "1.0.0",
    "theme": {
        "primary": "#744dff",
        "background": "#14141a",
        "darkMode": true
    }
}`
    }
];

function highlightCode(code, lang) {
    const LT = "&" + "lt;";
    const GT = "&" + "gt;";
    const AMP = "&" + "amp;";

    const escaped = code
        .replace(/&/g, AMP)
        .replace(/</g, LT)
        .replace(/>/g, GT);

    if (lang === "html") {
        const htmlRegex = new RegExp(
            `(${LT}!--[\\s\\S]*?--${GT})|(${LT}\\/?[a-zA-Z0-9!-]+)|(\\/?${GT})|([a-zA-Z-]+)(=)(".*?")`,
            "g"
        );
        return escaped.replace(htmlRegex, (m, com, tag, close, attr, eq, str) => {
            if (com) return `<span class="tok-com">${com}</span>`;
            if (tag) return `<span class="tok-tag">${tag}</span>`;
            if (close) return `<span class="tok-tag">${close}</span>`;
            if (attr) return `<span class="tok-attr">${attr}</span>${eq}<span class="tok-str">${str}</span>`;
            return m;
        });
    }

    if (lang === "css") {
        return escaped.replace(
            /(\/\*[\s\S]*?\*\/)|([.#]?[a-zA-Z0-9_-]+(?::[a-zA-Z-]+)?)(\s*\{)|([a-z-]+)(\s*:\s*)([^;{}]+)(;)/g,
            (m, com, sel, brace, prop, colon, val, semi) => {
                if (com) return `<span class="tok-com">${com}</span>`;
                if (sel) return `<span class="tok-sel">${sel}</span>${brace}`;
                if (prop) return `<span class="tok-prop">${prop}</span>${colon}<span class="tok-val">${val}</span>${semi}`;
                return m;
            }
        );
    }

    if (lang === "js") {
        return escaped.replace(
            /(\/\/.*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"])*"|'(?:\\.|[^'])*')|\b(const|let|var|function|return|if|else|for|while|true|false|null)\b|\b([a-zA-Z_$][\w$]*)(?=\s*\()|\b(\d+(?:\.\d+)?)\b/g,
            (m, com, str, kw, fn, num) => {
                if (com) return `<span class="tok-com">${com}</span>`;
                if (str) return `<span class="tok-str">${str}</span>`;
                if (kw) return `<span class="tok-kw">${kw}</span>`;
                if (fn) return `<span class="tok-fn">${fn}</span>`;
                if (num) return `<span class="tok-num">${num}</span>`;
                return m;
            }
        );
    }

    if (lang === "json") {
        return escaped.replace(
            /("(?:\\.|[^"])*")(\s*:)|("(?:\\.|[^"])*")|\b(true|false|null)\b|\b(\d+(?:\.\d+)?)\b/g,
            (m, key, colon, str, bool, num) => {
                if (key) return `<span class="tok-prop">${key}</span>${colon}`;
                if (str) return `<span class="tok-str">${str}</span>`;
                if (bool) return `<span class="tok-kw">${bool}</span>`;
                if (num) return `<span class="tok-num">${num}</span>`;
                return m;
            }
        );
    }

    return escaped;
}

const codeTabsContainer = document.getElementById("code-tabs");
const fileListContainer = document.getElementById("file-list");
const filesCountEl = document.getElementById("files-count");

let currentSort = { key: "name", dir: 1 }; // dir: 1 rosnąco, -1 malejąco
const statusOrder = { "ready": 1, "in-progress": 2, "draft": 3 };

const fileSearchInput = document.getElementById("file-search-input");
const clearFileSearchBtn = document.getElementById("clear-file-search");
let fileSearchQuery = "";

function getSortedFiles() {
    const q = fileSearchQuery.trim().toLowerCase();
    const filtered = q
        ? projectFiles.filter(
              (f) =>
                  f.name.toLowerCase().includes(q) ||
                  f.lang.toLowerCase().includes(q) ||
                  f.badge.toLowerCase().includes(q)
          )
        : [...projectFiles];

    return filtered.sort((a, b) => {
        let cmp = 0;
        if (currentSort.key === "name") {
            cmp = a.name.localeCompare(b.name);
        } else if (currentSort.key === "type") {
            cmp = a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name);
        } else if (currentSort.key === "size") {
            cmp = new Blob([a.content]).size - new Blob([b.content]).size;
        } else if (currentSort.key === "status") {
            cmp = (statusOrder[a.status] || 9) - (statusOrder[b.status] || 9);
        }
        return cmp * currentSort.dir;
    });
}

function openCodeFile(fileName) {
    const file = projectFiles.find((f) => f.name === fileName);
    if (!file || !aiCodeText) return;

    aiCodeText.innerHTML = highlightCode(file.content, file.lang);

    document.querySelectorAll(".code-tab").forEach((tab) => {
        tab.classList.toggle("active", tab.dataset.file === fileName);
    });
}

function downloadSingleFile(filename, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

function renderWorkspaceFiles() {
    if (codeTabsContainer) {
        codeTabsContainer.innerHTML = "";
        projectFiles.forEach((file, index) => {
            const btn = document.createElement("button");
            btn.className = "code-tab" + (index === 0 ? " active" : "");
            btn.dataset.file = file.name;
            btn.textContent = file.name;
            btn.addEventListener("click", () => openCodeFile(file.name));
            codeTabsContainer.appendChild(btn);
        });
    }

    const visibleFiles = getSortedFiles();

    if (fileListContainer) {
        fileListContainer.innerHTML = "";

        if (visibleFiles.length === 0) {
            const empty = document.createElement("div");
            empty.className = "files-empty";
            empty.textContent = `Brak plików pasujących do "${fileSearchQuery.trim()}"`;
            fileListContainer.appendChild(empty);
        } else {
            visibleFiles.forEach((file) => {
                const sizeKB = (new Blob([file.content]).size / 1024).toFixed(1) + " KB";
                const row = document.createElement("div");
                row.className = "file-row";
                row.innerHTML = `
                    <div class="file-type">
                        <span class="file-badge ${file.lang}">${file.badge}</span>
                    </div>
                    <span class="file-name" title="${file.name}">${file.name}</span>
                    <span class="file-size">${sizeKB}</span>
                    <div class="file-status">
                        <select class="status-select status-${file.status}" aria-label="Status pliku">
                            <option value="ready" ${file.status === "ready" ? "selected" : ""}>Ready</option>
                            <option value="in-progress" ${file.status === "in-progress" ? "selected" : ""}>In Progress</option>
                            <option value="draft" ${file.status === "draft" ? "selected" : ""}>Draft</option>
                        </select>
                    </div>
                    <div class="file-btns">
                        <button class="file-action-btn view-file-btn">View</button>
                        <button class="file-action-btn primary download-file-btn">Download</button>
                    </div>
                `;

                const statusSelect = row.querySelector(".status-select");
                statusSelect.addEventListener("change", () => {
                    file.status = statusSelect.value;
                    statusSelect.className = `status-select status-${file.status}`;
                    if (currentSort.key === "status") renderWorkspaceFiles();
                });

                row.querySelector(".view-file-btn").addEventListener("click", () => {
                    document.querySelector('.tab-btn[data-tab="code"]')?.click();
                    openCodeFile(file.name);
                });

                row.querySelector(".download-file-btn").addEventListener("click", () => {
                    downloadSingleFile(file.name, file.content);
                });

                fileListContainer.appendChild(row);
            });
        }
    }

    if (filesCountEl) {
        filesCountEl.textContent = fileSearchQuery.trim()
            ? `${visibleFiles.length} / ${projectFiles.length} plików`
            : `${projectFiles.length} plików`;
    }

    if (projectFiles.length > 0 && !aiCodeText?.innerHTML.trim()) {
        openCodeFile(projectFiles[0].name);
    }
}

if (fileSearchInput) {
    fileSearchInput.addEventListener("input", () => {
        fileSearchQuery = fileSearchInput.value;
        if (clearFileSearchBtn) clearFileSearchBtn.hidden = !fileSearchQuery;
        renderWorkspaceFiles();
    });
}

if (clearFileSearchBtn && fileSearchInput) {
    clearFileSearchBtn.addEventListener("click", () => {
        fileSearchInput.value = "";
        fileSearchQuery = "";
        clearFileSearchBtn.hidden = true;
        fileSearchInput.focus();
        renderWorkspaceFiles();
    });
}

document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        const key = btn.dataset.sort;
        if (currentSort.key === key) {
            currentSort.dir *= -1;
        } else {
            currentSort = { key, dir: 1 };
        }

        document.querySelectorAll(".sort-btn").forEach((b) => {
            const isActive = b.dataset.sort === currentSort.key;
            b.classList.toggle("active", isActive);
            const arrow = b.querySelector(".sort-arrow");
            if (arrow) arrow.textContent = isActive ? (currentSort.dir === 1 ? "↑" : "↓") : "";
        });

        renderWorkspaceFiles();
    });
});

renderWorkspaceFiles();

if (codeTabsContainer) {
    // Przewijanie kółkiem myszki
    codeTabsContainer.addEventListener("wheel", (e) => {
        if (codeTabsContainer.scrollWidth > codeTabsContainer.clientWidth) {
            e.preventDefault();
            codeTabsContainer.scrollLeft += e.deltaY;
        }
    }, { passive: false });

    // Przewijanie przez przytrzymanie i przeciągnięcie
    let isDown = false;
    let startX = 0;
    let scrollLeft = 0;

    codeTabsContainer.addEventListener("mousedown", (e) => {
        isDown = true;
        startX = e.pageX - codeTabsContainer.offsetLeft;
        scrollLeft = codeTabsContainer.scrollLeft;
    });

    window.addEventListener("mouseup", () => {
        isDown = false;
    });

    codeTabsContainer.addEventListener("mousemove", (e) => {
        if (!isDown) return;
        const x = e.pageX - codeTabsContainer.offsetLeft;
        const walk = (x - startX) * 1.5;
        codeTabsContainer.scrollLeft = scrollLeft - walk;
    });
}

// ==========================================
// 7. ZMIANA NAZWY PROJEKTU + POBIERANIE FOLDERU (.ZIP)
// ==========================================

const projectNameEl = document.getElementById("project-name");
const projectNameInput = document.getElementById("project-name-input");
const renameProjectBtn = document.getElementById("rename-project-btn");
const downloadAllBtn = document.getElementById("download-all-btn");

const savedProjectName = localStorage.getItem("projectName");
if (savedProjectName && projectNameEl && projectNameInput) {
    projectNameEl.textContent = savedProjectName;
    projectNameInput.value = savedProjectName;
}

function startRename() {
    if (!projectNameEl || !projectNameInput) return;
    projectNameInput.value = projectNameEl.textContent.trim();
    projectNameEl.hidden = true;
    projectNameInput.hidden = false;
    projectNameInput.focus();
    projectNameInput.select();
}

function saveRename() {
    if (!projectNameEl || !projectNameInput) return;
    const newName = projectNameInput.value.trim() || "Project Files";
    projectNameEl.textContent = newName;
    localStorage.setItem("projectName", newName);
    projectNameInput.hidden = true;
    projectNameEl.hidden = false;
}

if (renameProjectBtn && projectNameInput) {
    renameProjectBtn.addEventListener("click", startRename);
    projectNameInput.addEventListener("blur", saveRename);
    projectNameInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") saveRename();
        if (e.key === "Escape") {
            projectNameInput.hidden = true;
            projectNameEl.hidden = false;
        }
    });
}

if (downloadAllBtn) {
    downloadAllBtn.addEventListener("click", async () => {
        if (typeof JSZip === "undefined") {
            alert("Nie załadowano biblioteki JSZip.");
            return;
        }

        const rawName = projectNameEl?.textContent.trim() || "Project_Files";
        const folderName = rawName.replace(/[<>:"/\\|?*]+/g, "_");

        const zip = new JSZip();
        const folder = zip.folder(folderName);

        projectFiles.forEach((file) => {
            folder.file(file.name, file.content);
        });

        const blob = await zip.generateAsync({ type: "blob" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${folderName}.zip`;
        a.click();
        URL.revokeObjectURL(url);
    });
}

// ==========================================
// 8. LIVE PREVIEW + RYSOWANIE PO STRONIE W VISUAL (+ CTRL+Z)
// ==========================================

const liveFrame = document.getElementById("live-frame");
const drawToggleBtn = document.getElementById("draw-toggle-btn");
const drawTools = document.getElementById("draw-tools");
const drawColorInput = document.getElementById("draw-color");
const clearDrawBtn = document.getElementById("clear-draw-btn");
const colorDots = document.querySelectorAll(".color-dot");

let isDrawMode = false;
let currentDrawColor = "#a855f7";
let hasDrawing = false;
let drawHistory = [];

function getIframeCanvas() {
    return liveFrame?.contentDocument?.getElementById("ai-draw-canvas") || null;
}

function updateDrawPointerEvents() {
    const canvas = getIframeCanvas();
    if (!canvas) return;
    canvas.style.pointerEvents = isDrawMode ? "auto" : "none";
    canvas.style.cursor = isDrawMode ? "crosshair" : "default";
}

function ensureCanvasSize() {
    const doc = liveFrame?.contentDocument;
    const canvas = getIframeCanvas();
    if (!doc || !doc.body || !canvas) return;

    const targetW = Math.max(doc.documentElement.scrollWidth, doc.body.scrollWidth, liveFrame.clientWidth);
    const targetH = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, liveFrame.clientHeight);
    if (targetW === 0 || targetH === 0) return;

    if (canvas.width !== targetW || canvas.height !== targetH) {
        let backup = null;
        if (canvas.width > 0 && canvas.height > 0 && hasDrawing) {
            backup = document.createElement("canvas");
            backup.width = canvas.width;
            backup.height = canvas.height;
            backup.getContext("2d").drawImage(canvas, 0, 0);
        }

        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = targetW + "px";
        canvas.style.height = targetH + "px";

        if (backup) {
            canvas.getContext("2d").drawImage(backup, 0, 0);
        }
    }
}

function undoLastStroke() {
    const canvas = getIframeCanvas();
    if (!canvas || drawHistory.length === 0) return;

    const ctx = canvas.getContext("2d");
    const prevState = drawHistory.pop();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (prevState) {
        ctx.putImageData(prevState, 0, 0);
    }
    hasDrawing = drawHistory.length > 0;
}

function handleUndoShortcut(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        const tag = e.target?.tagName?.toLowerCase();
        if (tag === "textarea" || tag === "input") return;

        const visualActive = document.getElementById("tab-visual")?.classList.contains("active");
        if (visualActive && drawHistory.length > 0) {
            e.preventDefault();
            undoLastStroke();
        }
    }
}

document.addEventListener("keydown", handleUndoShortcut);

function initPreviewDrawing() {
    const doc = liveFrame?.contentDocument;
    if (!doc || !doc.body) return;

    if (!doc.body.style.position) doc.body.style.position = "relative";
    if (!doc.body.style.minHeight) doc.body.style.minHeight = "100vh";

    let canvas = doc.getElementById("ai-draw-canvas");
    if (canvas) canvas.remove();

    canvas = doc.createElement("canvas");
    canvas.id = "ai-draw-canvas";
    canvas.style.position = "absolute";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.zIndex = "999999";
    canvas.style.pointerEvents = isDrawMode ? "auto" : "none";
    canvas.style.cursor = isDrawMode ? "crosshair" : "default";

    doc.body.appendChild(canvas);
    ensureCanvasSize();
    drawHistory = [];

    doc.addEventListener("keydown", handleUndoShortcut);

    const ctx = canvas.getContext("2d");
    let painting = false;

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    canvas.addEventListener("mousedown", (e) => {
        if (!isDrawMode) return;
        ensureCanvasSize();

        if (canvas.width > 0 && canvas.height > 0) {
            drawHistory.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
            if (drawHistory.length > 30) drawHistory.shift();
        }

        painting = true;
        hasDrawing = true;
        const { x, y } = getPos(e);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.strokeStyle = currentDrawColor;
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
    });

    canvas.addEventListener("mousemove", (e) => {
        if (!painting || !isDrawMode) return;
        const { x, y } = getPos(e);
        ctx.lineTo(x, y);
        ctx.stroke();
    });

    const stopPaint = () => {
        painting = false;
    };

    canvas.addEventListener("mouseup", stopPaint);
    canvas.addEventListener("mouseleave", stopPaint);
}

function clearPreviewDrawing() {
    const canvas = getIframeCanvas();
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawHistory = [];
    hasDrawing = false;
}

async function captureVisualWithDrawing() {
    const doc = liveFrame?.contentDocument;
    const drawCanvas = getIframeCanvas();
    if (!doc || !doc.body) return null;

    if (typeof html2canvas !== "undefined") {
        try {
            const snap = await html2canvas(doc.body, {
                backgroundColor: "#14141a",
                useCORS: true,
                logging: false,
                windowWidth: liveFrame.clientWidth,
                windowHeight: liveFrame.clientHeight
            });
            return snap.toDataURL("image/png");
        } catch (err) {
            console.warn("html2canvas fallback:", err);
        }
    }

    return drawCanvas ? drawCanvas.toDataURL("image/png") : null;
}

function renderLivePreview() {
    if (!liveFrame) return;

    const htmlFile = projectFiles.find((f) => f.lang === "html")?.content || "";
    const cssFiles = projectFiles
        .filter((f) => f.lang === "css")
        .map((f) => f.content)
        .join("\n");
    const jsFiles = projectFiles
        .filter((f) => f.lang === "js")
        .map((f) => f.content)
        .join("\n");

    const bodyMatch = htmlFile.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const bodyContent = bodyMatch ? bodyMatch[1] : htmlFile;

    hasDrawing = false;
    drawHistory = [];

    liveFrame.srcdoc =
        `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <style>${cssFiles}</style>
</head>
<body>
    ${bodyContent}
    <script>${jsFiles}<` + `/script>
</body>
</html>`;
}

if (liveFrame) {
    liveFrame.addEventListener("load", initPreviewDrawing);
}

if (drawToggleBtn) {
    drawToggleBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();

        isDrawMode = !isDrawMode;
        drawToggleBtn.classList.toggle("active", isDrawMode);
        drawTools?.classList.toggle("open", isDrawMode);

        if (!getIframeCanvas()) {
            initPreviewDrawing();
        }
        ensureCanvasSize();
        updateDrawPointerEvents();
    });
}

colorDots.forEach((dot) => {
    dot.addEventListener("click", () => {
        currentDrawColor = dot.dataset.color;
        if (drawColorInput) drawColorInput.value = currentDrawColor;
        colorDots.forEach((d) => d.classList.remove("active"));
        dot.classList.add("active");
    });
});

if (drawColorInput) {
    drawColorInput.addEventListener("input", () => {
        currentDrawColor = drawColorInput.value;
        colorDots.forEach((d) => d.classList.remove("active"));
    });
}

if (clearDrawBtn) {
    clearDrawBtn.addEventListener("click", clearPreviewDrawing);
}

renderLivePreview();

const refreshPreviewBtn = document.getElementById("refresh-preview-btn");

if (refreshPreviewBtn) {
    refreshPreviewBtn.addEventListener("click", () => {
        refreshPreviewBtn.classList.remove("spinning");
        void refreshPreviewBtn.offsetWidth;
        refreshPreviewBtn.classList.add("spinning");

        renderLivePreview();
    });
}

// ==========================================
// 9. PRZEŁĄCZANIE MOTYWU ZE SŁONECZKA W HEADERZE
// ==========================================

const quickThemeBtn = document.getElementById("quick-theme-btn");

if (quickThemeBtn) {
    quickThemeBtn.addEventListener("click", () => {
        const isLight = document.body.classList.toggle("light-mode");
        localStorage.setItem("lightMode", isLight);
    });
}

const interactive = "button, a, .switch, label, textarea, input, select";