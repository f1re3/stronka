/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function safeLocalSet(key, value) {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch (err) {
        console.error("[AI Helper Storage] Write failed:", key, err);
        window.AIHelperWorkspace?.showToast?.("Browser storage quota exceeded. Remove large assets to save.");
        return false;
    }
}

function sanitizeRelativePath(rawPath) {
    const cleaned = String(rawPath || "").trim().replace(/\\/g, "/");
    if (!cleaned || /[\x00-\x1f<>:"|?*]/.test(cleaned)) return null;
    if (/^[a-zA-Z]:/.test(cleaned) || cleaned.startsWith("/")) return null;
    const parts = cleaned.split("/").filter((p) => p && p !== ".");
    if (parts.length === 0 || parts.some((p) => p === "..")) return null;
    return parts.join("/");
}

function escapeClosingTag(str, tagName) {
    return String(str || "").replace(new RegExp(`</(${tagName})`, "gi"), "<\\/$1");
}

function updateThemeColorMeta(isLight) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isLight ? "#f7f7f8" : "#09090b");
}

function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    bytes.forEach((b) => {
        binary += String.fromCharCode(b);
    });
    return btoa(binary);
}

// ==========================================
// 1. WCZYTYWANIE ZAPISANYCH USTAWIEŃ NA STARCIE
// ==========================================

const savedTheme = (() => {
    try {
        return localStorage.getItem("lightMode") === "true";
    } catch {
        return false;
    }
})();
document.documentElement.classList.toggle("light-mode", savedTheme);
document.body.classList.toggle("light-mode", savedTheme);
updateThemeColorMeta(savedTheme);
// ==========================================
// 4. WORKSPACE (ZAKŁADKI, CZAT, KOPIOWANIE)
// ==========================================

const tabBtns = document.querySelectorAll(".tab-btn");
const tabPanels = document.querySelectorAll(".tab-panel");

tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
        const target = btn.dataset.tab;

        tabBtns.forEach((b) => {
            b.classList.remove("active");
            b.setAttribute("aria-selected", "false");
        });
        tabPanels.forEach((p) => p.classList.remove("active"));

        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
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

// Wysyłanie wiadomości, plików, zdjęć i rysunku z Visual do wspólnego czatu + AI Agent
let isSendingPrompt = false;
const activeChatBlobUrls = new Set();

function revokeChatBlobUrls() {
    activeChatBlobUrls.forEach((url) => {
        try { URL.revokeObjectURL(url); } catch {}
    });
    activeChatBlobUrls.clear();
}
window.addEventListener("beforeunload", revokeChatBlobUrls);

document.querySelectorAll(".send-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
        if (isSendingPrompt || window.AIHelperAgent?.isBusy()) return;

        const inputEl = document.getElementById(btn.dataset.input);
        const messagesEl = document.getElementById(btn.dataset.target || "code-messages");
        const panel = btn.dataset.input === "visual-input" ? "visual" : "code";

        const text = inputEl ? inputEl.value.trim() : "";
        const attachedFile = pendingFiles[panel];
        const includeSketch = panel === "visual" && hasDrawing;

        if (!text && !attachedFile && !includeSketch) return;

        const activeProject = window.AIHelperWorkspace?.getActiveProjectName?.();
        if (!activeProject) {
            window.AIHelperWorkspace?.showToast?.("Create or select a website project first.");
            return;
        }

        isSendingPrompt = true;
        document.querySelectorAll(".send-btn").forEach((b) => (b.disabled = true));

        try {
            let capturedSketchUrl = null;

            if (messagesEl) {
                const msg = document.createElement("div");
                msg.className = "msg msg-user";

                // 1. Zrzut szkicu z Visual
                if (includeSketch) {
                    capturedSketchUrl = await captureVisualWithDrawing();
                    if (capturedSketchUrl) {
                        const wrap = document.createElement("div");
                        wrap.className = "msg-sketch-wrap";
                        const tag = document.createElement("span");
                        tag.className = "msg-sketch-tag";
                        tag.textContent = "Visual Sketch";
                        wrap.appendChild(tag);
                        const img = document.createElement("img");
                        img.className = "msg-img";
                        img.src = capturedSketchUrl;
                        img.alt = "Page preview with sketch";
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
                        const objUrl = URL.createObjectURL(attachedFile);
                        activeChatBlobUrls.add(objUrl);
                        img.src = objUrl;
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

            const isRealAuth = Boolean(window.__AI_HELPER_USER__ && !window.__AI_HELPER_USER__.isTest);
            let savedAssetName = null;

            if (isRealAuth) {
                const fileLabel = attachedFile
                    ? `📎 ${attachedFile.name} (${(attachedFile.size / 1024).toFixed(1)} KB)`
                    : null;
                window.AIHelperWorkspace?.appendChatEntry({
                    role: "user",
                    text,
                    fileLabel: attachedFile && !attachedFile.type.startsWith("image/") ? fileLabel : null,
                    hasImage: Boolean(attachedFile && attachedFile.type.startsWith("image/")),
                    hasSketch: Boolean(capturedSketchUrl)
                });

                if (attachedFile && (attachedFile.type.startsWith("image/") || /\.svg$/i.test(attachedFile.name))) {
                    savedAssetName = await window.AIHelperWorkspace?.saveImageAsset?.(attachedFile);
                }
            }

            // Uruchom pętlę agenta AI
            if (window.AIHelperAgent) {
                await window.AIHelperAgent.sendMessage({
                    text,
                    sketchDataUrl: capturedSketchUrl,
                    attachedFile,
                    savedAssetName,
                    messagesEl,
                    fromPanel: panel
                });
            }
        } finally {
            isSendingPrompt = false;
            const hasProject = Boolean(window.AIHelperWorkspace?.getActiveProjectName?.());
            if (!window.AIHelperAgent?.isBusy() && hasProject) {
                document.querySelectorAll(".send-btn").forEach((b) => (b.disabled = false));
            }
        }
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

// Kopiowanie kodu (z surowej treści pliku, bez kopiowania podpisów podglądu mediów)
const copyCodeBtn = document.getElementById("copy-code-btn");
const aiCodeText = document.getElementById("ai-code-text");
let activeCodeFileName = null;

if (copyCodeBtn && aiCodeText) {
    copyCodeBtn.addEventListener("click", async () => {
        const activeFile = projectFiles.find((f) => f.name === activeCodeFileName) || projectFiles[0];
        if (!activeFile || isDataUri(activeFile.content)) {
            window.AIHelperWorkspace?.showToast?.("No text code selected to copy.");
            return;
        }
        try {
            await navigator.clipboard.writeText(activeFile.content);
            copyCodeBtn.textContent = "Copied!";
            setTimeout(() => {
                copyCodeBtn.textContent = "Copy";
            }, 1500);
        } catch {
            window.AIHelperWorkspace?.showToast?.("Clipboard access denied.");
        }
    });
}

// ==========================================
// LIGHTBOX — POWIĘKSZANIE ZDJĘĆ W CZACIE
// ==========================================
(function initChatImageLightbox() {
    // Uruchamiaj tylko na stronach z panelem czatu (np. WSM.html)
    if (!document.querySelector(".chat-messages")) return;

    let lightbox = null;
    let lightboxImg = null;
    let closeBtn = null;

    const ensureLightbox = () => {
        if (lightbox) return lightbox;
        lightbox = document.getElementById("chat-img-lightbox");
        if (!lightbox) {
            lightbox = document.createElement("div");
            lightbox.id = "chat-img-lightbox";
            lightbox.className = "img-lightbox";
            lightbox.hidden = true;
            lightbox.innerHTML = `
                <button type="button" class="img-lightbox-close" aria-label="Close preview">×</button>
                <img alt="Image preview">
            `;
            document.body.appendChild(lightbox);
        }
        lightboxImg = lightbox.querySelector("img");
        closeBtn = lightbox.querySelector(".img-lightbox-close");

        lightbox.addEventListener("click", (e) => {
            if (e.target === lightbox || e.target === closeBtn) {
                closeLightbox();
            }
        });
        return lightbox;
    };

    const openLightbox = (src, alt = "Image preview") => {
        if (!src) return;
        ensureLightbox();
        lightboxImg.src = src;
        lightboxImg.alt = alt;
        lightbox.hidden = false;
        requestAnimationFrame(() => {
            lightbox.classList.add("is-open");
        });
    };

    const closeLightbox = () => {
        if (!lightbox) return;
        lightbox.classList.remove("is-open");
        setTimeout(() => {
            if (lightbox && !lightbox.classList.contains("is-open")) {
                lightbox.hidden = true;
                lightboxImg?.removeAttribute("src");
            }
        }, 180);
    };

    // Kliknięcie dowolnego zdjęcia .msg-img w czacie
    document.addEventListener("click", (e) => {
        const img = e.target.closest(".chat-messages .msg-img");
        if (img && img.src) {
            openLightbox(img.src, img.alt);
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && lightbox?.classList.contains("is-open")) {
            closeLightbox();
        }
    });
})();

// ==========================================
// 5. PLIKI PROJEKTU (SORTOWANIE + STATUSY + CODE/FILES)
// ==========================================

const projectFiles = [];

function isDataUri(content) {
    return typeof content === "string" && /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[a-z0-9=.+-]+)*;base64,[A-Za-z0-9+/=\s]+$/i.test(content);
}

function isImageDataUri(content) {
    return isDataUri(content) && /^data:image\/(png|jpeg|jpg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon);/i.test(content);
}

function getFileExtension(filename) {
    const base = String(filename || "").split("/").pop().toLowerCase();
    if (!base) return "";
    if (base === ".env" || base.startsWith(".env.")) return "env";
    if (base.startsWith(".") && base.indexOf(".", 1) === -1) return base.slice(1);
    const dot = base.lastIndexOf(".");
    return dot > 0 ? base.slice(dot + 1) : "";
}

const WEB_FILE_MAP = {
    // Markup i szablony
    html: { lang: "html", badge: "HTML", kind: "text" },
    htm: { lang: "html", badge: "HTML", kind: "text" },
    xml: { lang: "html", badge: "XML", kind: "text" },
    svg: { lang: "svg", badge: "SVG", kind: "svg" },
    ejs: { lang: "html", badge: "EJS", kind: "text" },
    hbs: { lang: "html", badge: "HBS", kind: "text" },
    pug: { lang: "html", badge: "PUG", kind: "text" },
    astro: { lang: "html", badge: "ASTRO", kind: "text" },

    // Style
    css: { lang: "css", badge: "CSS", kind: "text" },
    scss: { lang: "scss", badge: "SCSS", kind: "text" },
    sass: { lang: "scss", badge: "SASS", kind: "text" },
    less: { lang: "scss", badge: "LESS", kind: "text" },

    // JS / TS / Frameworki
    js: { lang: "js", badge: "JS", kind: "text" },
    mjs: { lang: "js", badge: "MJS", kind: "text" },
    cjs: { lang: "js", badge: "CJS", kind: "text" },
    jsx: { lang: "react", badge: "JSX", kind: "text" },
    ts: { lang: "ts", badge: "TS", kind: "text" },
    tsx: { lang: "react", badge: "TSX", kind: "text" },
    vue: { lang: "vue", badge: "VUE", kind: "text" },
    svelte: { lang: "svelte", badge: "SVELTE", kind: "text" },

    // Backend i bazy
    php: { lang: "php", badge: "PHP", kind: "text" },
    py: { lang: "py", badge: "PY", kind: "text" },
    sql: { lang: "sql", badge: "SQL", kind: "text" },
    graphql: { lang: "json", badge: "GQL", kind: "text" },
    gql: { lang: "json", badge: "GQL", kind: "text" },

    // Dane, dokumentacja i konfiguracja
    json: { lang: "json", badge: "JSON", kind: "text" },
    webmanifest: { lang: "json", badge: "MANIFEST", kind: "text" },
    map: { lang: "json", badge: "MAP", kind: "text" },
    md: { lang: "md", badge: "MD", kind: "text" },
    mdx: { lang: "md", badge: "MDX", kind: "text" },
    yaml: { lang: "cfg", badge: "YAML", kind: "text" },
    yml: { lang: "cfg", badge: "YML", kind: "text" },
    toml: { lang: "cfg", badge: "TOML", kind: "text" },
    ini: { lang: "cfg", badge: "INI", kind: "text" },
    env: { lang: "cfg", badge: "ENV", kind: "text" },
    htaccess: { lang: "cfg", badge: "HTACCESS", kind: "text" },
    gitignore: { lang: "cfg", badge: "GIT", kind: "text" },
    conf: { lang: "cfg", badge: "CONF", kind: "text" },
    txt: { lang: "txt", badge: "TXT", kind: "text" },
    csv: { lang: "txt", badge: "CSV", kind: "text" },

    // Zdjęcia i ikony
    png: { lang: "img", badge: "PNG", kind: "image" },
    jpg: { lang: "img", badge: "JPG", kind: "image" },
    jpeg: { lang: "img", badge: "JPG", kind: "image" },
    webp: { lang: "img", badge: "WEBP", kind: "image" },
    gif: { lang: "img", badge: "GIF", kind: "image" },
    ico: { lang: "img", badge: "ICO", kind: "image" },
    avif: { lang: "img", badge: "AVIF", kind: "image" },
    bmp: { lang: "img", badge: "BMP", kind: "image" },

    // Fonty
    woff: { lang: "font", badge: "WOFF", kind: "binary" },
    woff2: { lang: "font", badge: "WOFF2", kind: "binary" },
    ttf: { lang: "font", badge: "TTF", kind: "binary" },
    otf: { lang: "font", badge: "OTF", kind: "binary" },
    eot: { lang: "font", badge: "EOT", kind: "binary" },

    // Media i dokumenty
    mp3: { lang: "media", badge: "MP3", kind: "binary" },
    wav: { lang: "media", badge: "WAV", kind: "binary" },
    ogg: { lang: "media", badge: "OGG", kind: "binary" },
    mp4: { lang: "media", badge: "MP4", kind: "binary" },
    webm: { lang: "media", badge: "WEBM", kind: "binary" },
    pdf: { lang: "media", badge: "PDF", kind: "binary" }
};

function inferFileMeta(filename) {
    const ext = getFileExtension(filename);
    if (ext && WEB_FILE_MAP[ext]) {
        return { ...WEB_FILE_MAP[ext] };
    }
    return {
        lang: "txt",
        badge: ext ? ext.toUpperCase().slice(0, 6) : "FILE",
        kind: "text"
    };
}

function createBlankProjectFiles(projectName = "New Project") {
    const safeTitle = escapeHtml(projectName);
    return [
        {
            name: "index.html",
            lang: "html",
            badge: "HTML",
            status: "draft",
            content: `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${safeTitle}</title>
</head>
<body>
    
</body>
</html>`
        }
    ];
}

function wrapMultilineToken(text, cls) {
    return text.split("\n").map((line) => `<span class="${cls}">${line}</span>`).join("\n");
}

function highlightCode(code, lang) {
    const LT = "&" + "lt;";
    const GT = "&" + "gt;";
    const AMP = "&" + "amp;";

    const escaped = code
        .replace(/&/g, AMP)
        .replace(/</g, LT)
        .replace(/>/g, GT);

    if (lang === "html" || lang === "svg" || lang === "vue" || lang === "svelte") {
        const htmlRegex = new RegExp(
            `(${LT}!--[\\s\\S]*?--${GT})|(${LT}\\/?[a-zA-Z0-9!-]+)|(\\/?${GT})|([a-zA-Z-]+)(=)(".*?")`,
            "g"
        );
        return escaped.replace(htmlRegex, (m, com, tag, close, attr, eq, str) => {
            if (com) return wrapMultilineToken(com, "tok-com");
            if (tag) return `<span class="tok-tag">${tag}</span>`;
            if (close) return `<span class="tok-tag">${close}</span>`;
            if (attr) return `<span class="tok-attr">${attr}</span>${eq}<span class="tok-str">${str}</span>`;
            return m;
        });
    }

    if (lang === "css" || lang === "scss") {
        return escaped.replace(
            /(\/\*[\s\S]*?\*\/)|([.#]?[a-zA-Z0-9_-]+(?::[a-zA-Z-]+)?)(\s*\{)|([a-z-]+)(\s*:\s*)([^;{}]+)(;)/g,
            (m, com, sel, brace, prop, colon, val, semi) => {
                if (com) return wrapMultilineToken(com, "tok-com");
                if (sel) return `<span class="tok-sel">${sel}</span>${brace}`;
                if (prop) return `<span class="tok-prop">${prop}</span>${colon}${wrapMultilineToken(val, "tok-val")}${semi}`;
                return m;
            }
        );
    }

    if (lang === "js" || lang === "ts" || lang === "react") {
        return escaped.replace(
            /(\/\/.*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\n])*"|'(?:\\.|[^'\n])*')|\b(const|let|var|function|return|if|else|for|while|true|false|null)\b|\b([a-zA-Z_$][\w$]*)(?=\s*\()|\b(\d+(?:\.\d+)?)\b/g,
            (m, com, str, kw, fn, num) => {
                if (com) return wrapMultilineToken(com, "tok-com");
                if (str) return wrapMultilineToken(str, "tok-str");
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
const fileFilterToggleBtn = document.getElementById("file-filter-toggle-btn");
const filesFilterBar = document.getElementById("files-filter-bar");
const filterCountBadge = document.getElementById("filter-count-badge");
const typeFilterPillsContainer = document.getElementById("type-filter-pills");
const statusFilterPillsContainer = document.getElementById("status-filter-pills");
const resetFiltersBtn = document.getElementById("reset-filters-btn");
const filesFilterSummary = document.getElementById("files-filter-summary");
const filterSummaryText = document.getElementById("filter-summary-text");
const summaryResetBtn = document.getElementById("summary-reset-btn");

let fileSearchQuery = "";
const selectedTypes = new Set();
const selectedStatuses = new Set();

const statusDisplayNames = {
    "ready": "Ready",
    "in-progress": "In Progress",
    "draft": "Draft"
};

function renderTypeFilterPills() {
    if (!typeFilterPillsContainer) return;

    const availableBadges = Array.from(
        new Set(projectFiles.map((f) => (f.badge || f.lang || "FILE").toUpperCase()))
    );

    // Usuń z zaznaczenia typy, których nie ma w nowo otwartym projekcie
    Array.from(selectedTypes).forEach((t) => {
        if (!availableBadges.includes(t)) selectedTypes.delete(t);
    });

    typeFilterPillsContainer.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "filter-pill" + (selectedTypes.size === 0 ? " active" : "");
    allBtn.textContent = "All";
    allBtn.addEventListener("click", () => {
        selectedTypes.clear();
        renderWorkspaceFiles();
    });
    typeFilterPillsContainer.appendChild(allBtn);

    availableBadges.forEach((badge) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "filter-pill" + (selectedTypes.has(badge) ? " active" : "");
        btn.textContent = badge;
        btn.addEventListener("click", () => {
            if (selectedTypes.has(badge)) {
                selectedTypes.delete(badge);
            } else {
                selectedTypes.add(badge);
            }
            renderWorkspaceFiles();
        });
        typeFilterPillsContainer.appendChild(btn);
    });
}

function updateFilterUI(visibleCount) {
    const activeFilterCount = selectedTypes.size + selectedStatuses.size;

    if (filterCountBadge) {
        filterCountBadge.textContent = String(activeFilterCount);
        filterCountBadge.hidden = activeFilterCount === 0;
    }

    if (fileFilterToggleBtn) {
        fileFilterToggleBtn.classList.toggle("has-filters", activeFilterCount > 0);
    }

    if (resetFiltersBtn) {
        resetFiltersBtn.disabled = activeFilterCount === 0 && !fileSearchQuery.trim();
    }

    if (statusFilterPillsContainer) {
        statusFilterPillsContainer.querySelectorAll(".filter-pill").forEach((pill) => {
            const val = pill.dataset.status;
            if (val === "all") {
                pill.classList.toggle("active", selectedStatuses.size === 0);
            } else {
                pill.classList.toggle("active", selectedStatuses.has(val));
            }
        });
    }

    if (filesFilterSummary && filterSummaryText) {
        const hasAny = activeFilterCount > 0 || Boolean(fileSearchQuery.trim());
        filesFilterSummary.hidden = false;
        if (summaryResetBtn) summaryResetBtn.hidden = !hasAny;

        if (hasAny) {
            const tags = [
                ...Array.from(selectedTypes),
                ...Array.from(selectedStatuses).map((s) => statusDisplayNames[s] || s)
            ];
            if (fileSearchQuery.trim()) tags.push(`"${fileSearchQuery.trim()}"`);
            filterSummaryText.textContent = `Showing ${visibleCount} of ${projectFiles.length} files • Filter active (${tags.join(", ")})`;
        } else {
            filterSummaryText.textContent = `Showing ${visibleCount} of ${projectFiles.length} files`;
        }
    }
}

function resetAllFileFilters() {
    selectedTypes.clear();
    selectedStatuses.clear();
    fileSearchQuery = "";
    if (fileSearchInput) fileSearchInput.value = "";
    if (clearFileSearchBtn) clearFileSearchBtn.hidden = true;
    renderWorkspaceFiles();
}

function getSortedFiles() {
    const q = fileSearchQuery.trim().toLowerCase();

    const filtered = projectFiles.filter((f) => {
        const badgeKey = (f.badge || f.lang || "FILE").toUpperCase();
        const matchesType = selectedTypes.size === 0 || selectedTypes.has(badgeKey);
        const matchesStatus = selectedStatuses.size === 0 || selectedStatuses.has(f.status);
        const matchesSearch =
            !q ||
            f.name.toLowerCase().includes(q) ||
            f.lang.toLowerCase().includes(q) ||
            badgeKey.toLowerCase().includes(q);

        return matchesType && matchesStatus && matchesSearch;
    });

    return filtered.sort((a, b) => {
        let cmp = 0;
        if (currentSort.key === "name") {
            cmp = a.name.localeCompare(b.name);
        } else if (currentSort.key === "type") {
            cmp = a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name);
        } else if (currentSort.key === "size") {
            cmp = getProjectFileBytes(a) - getProjectFileBytes(b);
        } else if (currentSort.key === "status") {
            cmp = (statusOrder[a.status] || 9) - (statusOrder[b.status] || 9);
        }
        return cmp * currentSort.dir;
    });
}

function getProjectFileBytes(file) {
    if (isDataUri(file.content)) {
        const b64 = file.content.split(",")[1] || "";
        return Math.round((b64.length * 3) / 4);
    }
    return new Blob([file.content]).size;
}

function confirmDeleteFile(fileName, onConfirm) {
    let overlay = document.getElementById("delete-file-overlay");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "delete-file-overlay";
        overlay.className = "delete-modal-overlay";
        overlay.setAttribute("aria-hidden", "true");
        overlay.innerHTML = `
            <div class="delete-modal" role="dialog" aria-modal="true" aria-labelledby="delete-file-modal-title">
                <h3 id="delete-file-modal-title">Delete File?</h3>
                <p>Are you sure you want to delete <strong id="delete-file-modal-name"></strong> from this project?</p>
                <div class="delete-modal-actions">
                    <button type="button" id="delete-file-cancel-btn" class="delete-cancel-btn">Cancel</button>
                    <button type="button" id="delete-file-confirm-btn" class="delete-confirm-btn">Delete</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
    }

    const nameEl = overlay.querySelector("#delete-file-modal-name");
    const cancelBtn = overlay.querySelector("#delete-file-cancel-btn");
    const confirmBtn = overlay.querySelector("#delete-file-confirm-btn");

    if (nameEl) nameEl.textContent = fileName;
    overlay.inert = false;
    overlay.setAttribute("aria-hidden", "false");
    overlay.classList.add("open");

    const onEsc = (e) => {
        if (e.key === "Escape") close();
    };
    const close = () => {
        overlay.classList.remove("open");
        overlay.setAttribute("aria-hidden", "true");
        overlay.inert = true;
        document.removeEventListener("keydown", onEsc);
    };

    document.addEventListener("keydown", onEsc);
    cancelBtn.onclick = close;
    overlay.onclick = (e) => {
        if (e.target === overlay) close();
    };
    confirmBtn.onclick = () => {
        close();
        onConfirm();
    };
    cancelBtn?.focus();
}

function openCodeFile(fileName) {
    const file = projectFiles.find((f) => f.name === fileName);
    if (!file || !aiCodeText) return;

    activeCodeFileName = file.name;

    if (isImageDataUri(file.content)) {
        aiCodeText.innerHTML = "";
        const wrap = document.createElement("div");
        wrap.className = "code-image-preview";
        const img = document.createElement("img");
        img.src = file.content;
        img.alt = file.name;
        const caption = document.createElement("span");
        caption.textContent = file.name;
        wrap.append(img, caption);
        aiCodeText.appendChild(wrap);
    } else if (isDataUri(file.content)) {
        aiCodeText.innerHTML = "";
        const sizeKB = (getProjectFileBytes(file) / 1024).toFixed(1) + " KB";
        const wrap = document.createElement("div");
        wrap.className = "code-binary-preview";

        const badge = document.createElement("span");
        badge.className = `file-badge ${String(file.lang || "txt").replace(/[^a-z0-9_-]/gi, "")}`;
        badge.textContent = file.badge || "FILE";

        const title = document.createElement("strong");
        title.textContent = file.name;

        const meta = document.createElement("span");
        meta.className = "binary-meta";
        meta.textContent = `Binary asset • ${sizeKB}`;

        wrap.append(badge, title, meta);

        if (file.content.startsWith("data:audio/")) {
            const audio = document.createElement("audio");
            audio.controls = true;
            audio.src = file.content;
            wrap.appendChild(audio);
        } else if (file.content.startsWith("data:video/")) {
            const video = document.createElement("video");
            video.controls = true;
            video.src = file.content;
            video.style.cssText = "max-width:100%;max-height:360px;border-radius:8px;";
            wrap.appendChild(video);
        }
        aiCodeText.appendChild(wrap);
    } else {
        const highlighted = highlightCode(file.content, file.lang);
        aiCodeText.innerHTML = highlighted
            .split("\n")
            .map((line) => `<span class="code-line">${line || " "}</span>`)
            .join("\n");
    }

    document.querySelectorAll(".code-tab").forEach((tab) => {
        tab.classList.toggle("active", tab.dataset.file === fileName);
    });
}

function downloadSingleFile(filename, content) {
    const downloadName = String(filename || "file").split("/").pop();
    if (isDataUri(content)) {
        const a = document.createElement("a");
        a.href = content;
        a.download = downloadName;
        a.click();
        return;
    }
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderWorkspaceFiles() {
    renderTypeFilterPills();

    if (codeTabsContainer) {
        codeTabsContainer.innerHTML = "";
        const validActive = projectFiles.some((f) => f.name === activeCodeFileName)
            ? activeCodeFileName
            : (projectFiles[0]?.name || null);
        projectFiles.forEach((file) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "code-tab" + (file.name === validActive ? " active" : "");
            btn.dataset.file = file.name;
            btn.textContent = file.name;
            btn.addEventListener("click", () => openCodeFile(file.name));
            codeTabsContainer.appendChild(btn);
        });
    }

    const visibleFiles = getSortedFiles();
    updateFilterUI(visibleFiles.length);

    if (fileListContainer) {
        fileListContainer.innerHTML = "";

        if (visibleFiles.length === 0) {
            const empty = document.createElement("div");
            empty.className = "files-empty";
            empty.textContent =
                projectFiles.length === 0
                    ? "No files in this project yet."
                    : "No files match the selected filters.";
            fileListContainer.appendChild(empty);
        } else {
            const ALLOWED_FILE_STATUS = new Set(["ready", "in-progress", "draft"]);
            visibleFiles.forEach((file) => {
                const safeStatus = ALLOWED_FILE_STATUS.has(file.status) ? file.status : "draft";
                const safeLang = String(file.lang || "txt").replace(/[^a-z0-9_-]/gi, "");
                const sizeKB = (getProjectFileBytes(file) / 1024).toFixed(1) + " KB";
                const safeName = escapeHtml(file.name);
                const row = document.createElement("div");
                row.className = "file-row";
                row.innerHTML = `
                    <div class="file-type">
                        <span class="file-badge ${safeLang}">${escapeHtml(file.badge)}</span>
                    </div>
                    <span class="file-name" title="${safeName}">${safeName}</span>
                    <span class="file-size">${sizeKB}</span>
                    <div class="file-status">
                        <select class="status-select status-${safeStatus}" aria-label="File status">
                            <option value="ready" ${safeStatus === "ready" ? "selected" : ""}>Ready</option>
                            <option value="in-progress" ${safeStatus === "in-progress" ? "selected" : ""}>In Progress</option>
                            <option value="draft" ${safeStatus === "draft" ? "selected" : ""}>Draft</option>
                        </select>
                    </div>
                    <div class="file-btns">
                        <button type="button" class="file-action-btn view-file-btn">View</button>
                        <button type="button" class="file-action-btn primary download-file-btn">Download</button>
                        <button type="button" class="file-action-btn danger delete-file-btn" title="Delete file" aria-label="Delete ${safeName}">Delete</button>
                    </div>
                `;

                const statusSelect = row.querySelector(".status-select");
                statusSelect.addEventListener("change", () => {
                    const nextStatus = ALLOWED_FILE_STATUS.has(statusSelect.value) ? statusSelect.value : "draft";
                    file.status = nextStatus;
                    statusSelect.className = `status-select status-${nextStatus}`;
                    window.AIHelperWorkspace?.syncFiles?.();
                    if (currentSort.key === "status" || selectedStatuses.size > 0) {
                        renderWorkspaceFiles();
                    }
                });

                row.querySelector(".view-file-btn").addEventListener("click", () => {
                    document.querySelector('.tab-btn[data-tab="code"]')?.click();
                    openCodeFile(file.name);
                });

                row.querySelector(".download-file-btn").addEventListener("click", () => {
                    downloadSingleFile(file.name, file.content);
                });

                row.querySelector(".delete-file-btn").addEventListener("click", () => {
                    if (window.AIHelperAgent?.isBusy()) {
                        window.AIHelperWorkspace?.showToast?.("Wait for AI Agent to finish before deleting files.");
                        return;
                    }
                    confirmDeleteFile(file.name, () => {
                        if (window.AIHelperAgent?.isBusy()) {
                            window.AIHelperWorkspace?.showToast?.("Wait for AI Agent to finish before deleting files.");
                            return;
                        }
                        const res = window.AIHelperWorkspace?.deleteFile(file.name);
                        if (res?.ok) {
                            window.AIHelperWorkspace?.showToast?.(`Deleted file: ${file.name}`);
                        }
                    });
                });

                fileListContainer.appendChild(row);
            });
        }
    }

    if (filesCountEl) {
        const isFiltered = selectedTypes.size > 0 || selectedStatuses.size > 0 || Boolean(fileSearchQuery.trim());
        filesCountEl.textContent = isFiltered
            ? `${visibleFiles.length} / ${projectFiles.length} files`
            : `${projectFiles.length} ${projectFiles.length === 1 ? "file" : "files"}`;
    }

    if (projectFiles.length > 0 && !aiCodeText?.innerHTML.trim()) {
        openCodeFile(projectFiles[0].name);
    }
}

if (fileFilterToggleBtn && filesFilterBar) {
    fileFilterToggleBtn.addEventListener("click", () => {
        const isOpen = filesFilterBar.classList.toggle("open");
        fileFilterToggleBtn.classList.toggle("open", isOpen);
        fileFilterToggleBtn.setAttribute("aria-expanded", String(isOpen));
    });
}

if (statusFilterPillsContainer) {
    statusFilterPillsContainer.querySelectorAll(".filter-pill").forEach((pill) => {
        pill.addEventListener("click", () => {
            const val = pill.dataset.status;
            if (val === "all") {
                selectedStatuses.clear();
            } else if (selectedStatuses.has(val)) {
                selectedStatuses.delete(val);
            } else {
                selectedStatuses.add(val);
            }
            renderWorkspaceFiles();
        });
    });
}

if (resetFiltersBtn) resetFiltersBtn.addEventListener("click", resetAllFileFilters);
if (summaryResetBtn) summaryResetBtn.addEventListener("click", resetAllFileFilters);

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
// 6. ZMIANA NAZWY PROJEKTU + POBIERANIE FOLDERU (.ZIP)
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

let renameCancelled = false;
let renameCommitted = false;

function startRename() {
    if (window.AIHelperAgent?.isBusy()) {
        window.AIHelperWorkspace?.showToast?.("Wait for AI Agent to finish before renaming.");
        return;
    }
    if (!getActiveProjectForType("HTML")) return;
    if (!projectNameEl || !projectNameInput) return;
    renameCancelled = false;
    renameCommitted = false;
    projectNameInput.value = projectNameEl.textContent.trim();
    projectNameEl.hidden = true;
    projectNameInput.hidden = false;
    projectNameInput.focus();
    projectNameInput.select();
}

function saveRename() {
    if (!projectNameEl || !projectNameInput) return;
    if (renameCancelled || renameCommitted) return;
    renameCommitted = true;

    const newName = projectNameInput.value.trim();
    projectNameInput.hidden = true;
    projectNameEl.hidden = false;

    if (!newName) return;
    const renamed = window.AIHelperWorkspace?.renameActiveProject?.(newName);
    if (!renamed) {
        projectNameEl.textContent = getActiveProjectForType("HTML") || "No project";
    }
}

if (renameProjectBtn && projectNameInput) {
    renameProjectBtn.addEventListener("click", startRename);
    projectNameInput.addEventListener("blur", saveRename);
    projectNameInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            saveRename();
        } else if (e.key === "Escape") {
            e.preventDefault();
            renameCancelled = true;
            projectNameInput.hidden = true;
            projectNameEl.hidden = false;
        }
    });
}

if (downloadAllBtn) {
    downloadAllBtn.addEventListener("click", async () => {
        if (projectFiles.length === 0) {
            window.AIHelperWorkspace?.showToast?.("No files in this project to download.");
            return;
        }
        if (typeof JSZip === "undefined") {
            window.AIHelperWorkspace?.showToast?.("Failed to load JSZip library. Check your connection.");
            return;
        }

        const rawName = projectNameEl?.textContent.trim() || "Project_Files";
        const folderName = rawName.replace(/[<>:"/\\|?*]+/g, "_");

        const zip = new JSZip();
        const folder = zip.folder(folderName);

        projectFiles.forEach((file) => {
            const safePath = sanitizeRelativePath(file.name);
            if (!safePath) return;
            if (isDataUri(file.content)) {
                const base64 = file.content.split(",")[1] || "";
                folder.file(safePath, base64, { base64: true });
            } else {
                folder.file(safePath, file.content);
            }
        });

        const blob = await zip.generateAsync({ type: "blob" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${folderName}.zip`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
}

// ==========================================
// 7. LIVE PREVIEW + RYSOWANIE PO STRONIE W VISUAL (+ GUMKA, ROZMIAR, CTRL+Z)
// ==========================================

const liveFrame = document.getElementById("live-frame");
const drawToggleBtn = document.getElementById("draw-toggle-btn");
const drawTools = document.getElementById("draw-tools");
const drawColorInput = document.getElementById("draw-color");
const drawSizeInput = document.getElementById("draw-size");
const drawSizeVal = document.getElementById("draw-size-val");
const drawSizePreview = document.getElementById("draw-size-preview");
const eraserToggleBtn = document.getElementById("eraser-toggle-btn");
const clearDrawBtn = document.getElementById("clear-draw-btn");
const colorDots = document.querySelectorAll(".color-dot");

let isDrawMode = false;
let isEraserMode = false;
let currentDrawColor = "#a855f7";
let penSize = 4;
let eraserSize = 16;
let hasDrawing = false;
let drawHistory = [];

function getIframeCanvas() {
    return document.getElementById("wsm-draw-overlay") || null;
}

function getActiveStrokeSize() {
    return isEraserMode ? eraserSize : penSize;
}

function buildEraserCursor(size) {
    const d = Math.min(Math.max(size, 8), 48);
    const half = Math.round((d + 2) / 2);
    const r = d / 2;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${d + 2}" height="${d + 2}" viewBox="0 0 ${d + 2} ${d + 2}"><circle cx="${r + 1}" cy="${r + 1}" r="${r}" fill="rgba(255,255,255,0.16)" stroke="#ffffff" stroke-width="1.5"/><circle cx="${r + 1}" cy="${r + 1}" r="${Math.max(r - 1.2, 1)}" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${half} ${half}, cell`;
}

function updateBrushSizeUI() {
    const size = getActiveStrokeSize();
    if (drawSizeInput) drawSizeInput.value = size;
    if (drawSizeVal) drawSizeVal.textContent = `${size}px`;
    if (drawSizePreview) {
        const clampedDot = Math.min(Math.max(Math.round(size * 0.45), 4), 14);
        drawSizePreview.style.setProperty("--dot-size", `${clampedDot}px`);
        drawSizePreview.style.setProperty("--dot-color", isEraserMode ? "#f43f5e" : currentDrawColor);
    }
}

function updateDrawPointerEvents() {
    const canvas = getIframeCanvas();
    if (!canvas) return;
    canvas.style.pointerEvents = isDrawMode ? "auto" : "none";
    if (!isDrawMode) {
        canvas.style.cursor = "default";
    } else if (isEraserMode) {
        canvas.style.cursor = buildEraserCursor(eraserSize);
    } else {
        canvas.style.cursor = "crosshair";
    }
}

function setEraserMode(active) {
    isEraserMode = active;
    eraserToggleBtn?.classList.toggle("active", isEraserMode);
    updateBrushSizeUI();
    updateDrawPointerEvents();
}

function changeActiveBrushSize(delta) {
    const min = Number(drawSizeInput?.min) || 2;
    const max = Number(drawSizeInput?.max) || 32;
    const next = Math.min(max, Math.max(min, getActiveStrokeSize() + delta));

    if (isEraserMode) {
        eraserSize = next;
    } else {
        penSize = next;
    }
    updateBrushSizeUI();
    updateDrawPointerEvents();
}

function handleCtrlWheelBrushSize(e) {
    if (!e.ctrlKey || !isDrawMode || e.deltaY === 0) return;
    const visualActive = document.getElementById("tab-visual")?.classList.contains("active");
    if (!visualActive) return;

    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    changeActiveBrushSize(delta);
}

if (liveFrame) {
    document.addEventListener("wheel", handleCtrlWheelBrushSize, { passive: false });
}

function redrawVectorStrokes() {
    const canvas = getIframeCanvas();
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const stroke of drawHistory) {
        if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) continue;
        ctx.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
        ctx.strokeStyle = stroke.tool === "eraser" ? "rgba(0, 0, 0, 1)" : stroke.color;
        ctx.lineWidth = stroke.size;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        const first = stroke.points[0];
        ctx.moveTo(first.x, first.y);
        if (stroke.points.length === 1) {
            ctx.lineTo(first.x + 0.1, first.y + 0.1);
        } else {
            for (let i = 1; i < stroke.points.length; i++) {
                ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
            }
        }
        ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
}

function ensureCanvasSize() {
    const canvas = getIframeCanvas();
    if (!liveFrame || !canvas) return;

    const targetW = liveFrame.clientWidth;
    const targetH = liveFrame.clientHeight;
    if (targetW === 0 || targetH === 0) return;

    if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        redrawVectorStrokes();
    }
}

function undoLastStroke() {
    if (drawHistory.length === 0) return;
    drawHistory.pop();
    redrawVectorStrokes();
    hasDrawing = drawHistory.some((s) => s.tool !== "eraser");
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

if (liveFrame) {
    document.addEventListener("keydown", handleUndoShortcut);
}

let drawOverlayInitialized = false;

function initPreviewDrawing() {
    const canvas = getIframeCanvas();
    if (!canvas) return;

    ensureCanvasSize();
    updateDrawPointerEvents();

    if (drawOverlayInitialized) return;
    drawOverlayInitialized = true;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let painting = false;
    let activeStroke = null;

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    canvas.addEventListener("pointerdown", (e) => {
        if (!isDrawMode) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (isEraserMode && !hasDrawing) return;

        ensureCanvasSize();
        canvas.setPointerCapture?.(e.pointerId);

        painting = true;
        if (!isEraserMode) hasDrawing = true;

        const pt = getPos(e);
        activeStroke = {
            tool: isEraserMode ? "eraser" : "pen",
            color: currentDrawColor,
            size: getActiveStrokeSize(),
            points: [pt]
        };
        drawHistory.push(activeStroke);
        if (drawHistory.length > 100) drawHistory.shift();

        ctx.globalCompositeOperation = isEraserMode ? "destination-out" : "source-over";
        ctx.strokeStyle = isEraserMode ? "rgba(0, 0, 0, 1)" : currentDrawColor;
        ctx.lineWidth = activeStroke.size;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
        ctx.stroke();
    });

    canvas.addEventListener("pointermove", (e) => {
        if (!painting || !isDrawMode || !activeStroke) return;
        const pt = getPos(e);
        activeStroke.points.push(pt);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
    });

    const stopPaint = () => {
        painting = false;
        activeStroke = null;
        ctx.globalCompositeOperation = "source-over";
    };

    canvas.addEventListener("pointerup", stopPaint);
    canvas.addEventListener("pointercancel", stopPaint);
    canvas.addEventListener("pointerleave", stopPaint);

    if (typeof ResizeObserver !== "undefined" && liveFrame) {
        new ResizeObserver(() => ensureCanvasSize()).observe(liveFrame);
    }
}

function clearPreviewDrawing() {
    drawHistory = [];
    hasDrawing = false;
    redrawVectorStrokes();
}

async function captureVisualWithDrawing() {
    const drawCanvas = getIframeCanvas();
    if (!drawCanvas || !hasDrawing) return null;
    try {
        return drawCanvas.toDataURL("image/png");
    } catch {
        return null;
    }
}

let previewRuntimeErrors = [];
let currentPreviewHtmlName = "index.html";

if (liveFrame) {
    window.addEventListener("message", (e) => {
        if (!liveFrame.contentWindow || e.source !== liveFrame.contentWindow) return;

        if (e.data?.type === "aihelper:preview-error" && e.data.message) {
            if (previewRuntimeErrors.length < 20) {
                previewRuntimeErrors.push(String(e.data.message));
            }
        } else if (e.data?.type === "aihelper:preview-navigate" && e.data.page) {
            const target = projectFiles.find(
                (f) => f.lang === "html" && f.name.toLowerCase() === String(e.data.page).toLowerCase()
            );
            if (target && target.name !== currentPreviewHtmlName) {
                renderLivePreview(target.name);
            }
        }
    });
}

function buildAssetDataUriMap() {
    const map = new Map();
    projectFiles.forEach((f) => {
        const key = f.name.trim().replace(/^(\.\/|\/)+/, "").toLowerCase();
        const baseName = key.split("/").pop();
        let uri = null;

        if (isDataUri(f.content)) {
            uri = f.content;
        } else if (f.name.toLowerCase().endsWith(".svg")) {
            uri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(f.content).replace(/'/g, "%27");
        }

        if (uri) {
            map.set(key, uri);
            if (baseName && !map.has(baseName)) {
                map.set(baseName, uri);
            }
        }
    });
    return map;
}

function resolveProjectAsset(rawPath, assetMap) {
    if (!rawPath) return null;
    const trimmed = rawPath.trim();
    if (/^(https?:|data:|blob:|\/\/|#)/i.test(trimmed)) return null;
    let normalized = trimmed.split("?")[0].split("#")[0];
    try {
        normalized = decodeURIComponent(normalized);
    } catch {}
    const parts = normalized.replace(/\\/g, "/").split("/");
    const resolved = [];
    for (const part of parts) {
        if (!part || part === ".") continue;
        if (part === "..") resolved.pop();
        else resolved.push(part);
    }
    const key = resolved.join("/").toLowerCase();
    const baseName = resolved[resolved.length - 1]?.toLowerCase() || "";
    return assetMap.get(key) || (baseName ? assetMap.get(baseName) : null) || null;
}

function extractDocumentParts(htmlFile) {
    const htmlOpenMatch = htmlFile.match(/<html([^>]*)>/i);
    const htmlAttrs = htmlOpenMatch ? htmlOpenMatch[1] : ' lang="en"';
    const headMatch = htmlFile.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
    let headExtras = "";
    if (headMatch) {
        // Zachowaj zewnętrzne linki (Google Fonts, CDN) oraz inline <style>, usuń lokalne pliki już zinline'owane
        headExtras = headMatch[1]
            .replace(/<script\b[^>]*src\s*=\s*["'](?!https?:|\/\/)[^"']+["'][^>]*>[\s\S]*?<\/script>/gi, "")
            .replace(/<link\b[^>]*href\s*=\s*["'](?!https?:|\/\/|data:)[^"']+["'][^>]*>/gi, "")
            .replace(/<meta\b[^>]*charset[^>]*>/gi, "");
    }
    const bodyOpenMatch = htmlFile.match(/<body([^>]*)>/i);
    const bodyAttrs = bodyOpenMatch ? bodyOpenMatch[1] : "";
    const bodyMatch = htmlFile.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    let rawBody = bodyMatch
        ? bodyMatch[1]
        : htmlFile.replace(/<!DOCTYPE[^>]*>/i, "").replace(/<head[^>]*>[\s\S]*?<\/head>/i, "").replace(/<\/?(?:html|body)[^>]*>/gi, "");
    // Usuń lokalne <script src="script.js"> żeby nie powodowały błędów 404 (skrypty są zinline'owane poniżej)
    rawBody = rawBody.replace(/<script\b[^>]*src\s*=\s*["'](?!https?:|\/\/)[^"']+["'][^>]*>[\s\S]*?<\/script>/gi, "");
    return { htmlAttrs, headExtras, bodyAttrs, rawBody };
}

function inlineProjectAssets(html, css) {
    const assetMap = buildAssetDataUriMap();
    if (assetMap.size === 0) return { html, css };

    const patchedHtml = html
        .replace(/\b(src|href|poster)\s*=\s*(["'])([^"']+)\2/gi, (match, attr, quote, path) => {
            const uri = resolveProjectAsset(path, assetMap);
            return uri ? `${attr}=${quote}${uri}${quote}` : match;
        })
        .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, quote, path) => {
            const uri = resolveProjectAsset(path, assetMap);
            return uri ? `url(${quote}${uri}${quote})` : match;
        });

    const patchedCss = css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, quote, path) => {
        const uri = resolveProjectAsset(path, assetMap);
        return uri ? `url(${quote}${uri}${quote})` : match;
    });

    return { html: patchedHtml, css: patchedCss };
}

function renderLivePreview(targetHtmlName = null) {
    if (!liveFrame) return;

    const requested = typeof targetHtmlName === "string" ? targetHtmlName : null;
    const htmlFileObj = requested
        ? projectFiles.find((f) => f.name.toLowerCase() === requested.toLowerCase())
        : (projectFiles.find((f) => f.name.toLowerCase() === "index.html") || projectFiles.find((f) => f.lang === "html"));

    currentPreviewHtmlName = htmlFileObj?.name || "index.html";
    const htmlFile = htmlFileObj?.content || "";
    const cssFiles = projectFiles
        .filter((f) => f.lang === "css")
        .map((f) => f.content)
        .join("\n");
    const jsFiles = projectFiles
        .filter((f) => f.lang === "js")
        .map((f) => f.content)
        .join("\n");

    const { htmlAttrs, headExtras, bodyAttrs, rawBody } = extractDocumentParts(htmlFile);
    const { html: inlinedHead } = inlineProjectAssets(headExtras, "");
    const { html: bodyContent, css: inlinedCss } = inlineProjectAssets(rawBody, cssFiles);
    const safeCss = escapeClosingTag(inlinedCss, "style");
    const safeJs = escapeClosingTag(jsFiles, "script");

    hasDrawing = false;
    drawHistory = [];
    redrawVectorStrokes();
    previewRuntimeErrors = [];

    const previewGuardScript = String.raw`
        (function() {
            // Bezpieczny in-memory shim dla localStorage/sessionStorage w sandboxowanym iframe (opaque origin)
            function ensureMemoryStorage(prop) {
                try {
                    var s = window[prop];
                    s.setItem("__ai_probe__", "1");
                    s.removeItem("__ai_probe__");
                } catch (e) {
                    var mem = Object.create(null);
                    var shim = {
                        getItem: function(k) { return Object.prototype.hasOwnProperty.call(mem, String(k)) ? mem[String(k)] : null; },
                        setItem: function(k, v) { mem[String(k)] = String(v); },
                        removeItem: function(k) { delete mem[String(k)]; },
                        clear: function() { mem = Object.create(null); },
                        key: function(i) { return Object.keys(mem)[i] || null; },
                        get length() { return Object.keys(mem).length; }
                    };
                    try { Object.defineProperty(window, prop, { value: shim, configurable: true }); } catch (err) {}
                }
            }
            ensureMemoryStorage("localStorage");
            ensureMemoryStorage("sessionStorage");

            function report(msg) {
                try { window.parent.postMessage({ type: "aihelper:preview-error", message: String(msg) }, "*"); } catch (e) {}
            }
            window.addEventListener("error", function(ev) {
                report((ev.message || "Runtime error") + (ev.lineno ? " (line " + ev.lineno + ")" : ""));
            });
            window.addEventListener("unhandledrejection", function(ev) {
                report("Unhandled Promise rejection: " + (ev.reason && ev.reason.message ? ev.reason.message : ev.reason));
            });
            const origErr = console.error;
            console.error = function() {
                report("console.error: " + Array.from(arguments).join(" "));
                return origErr.apply(console, arguments);
            };

            // Blokuje ładowanie WSM.html wewnątrz podglądu po kliknięciu w logo lub linki
            document.addEventListener("click", function(e) {
                const link = e.target?.closest?.("a[href]");
                if (!link) return;

                const raw = (link.getAttribute("href") || "").trim();
                if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(raw)) return;

                if (!raw || raw === "#" || raw === "/" || raw === "./") {
                    e.preventDefault();
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    return;
                }

                if (raw.charAt(0) === "#") {
                    e.preventDefault();
                    let id = raw.slice(1);
                    try { id = decodeURIComponent(id); } catch (err) {}
                    const target = document.getElementById(id) || document.getElementsByName(id)[0];
                    if (target) target.scrollIntoView({ behavior: "smooth" });
                    return;
                }

                if (/^(https?:)?\/\//i.test(raw)) {
                    e.preventDefault();
                    window.open(raw, "_blank", "noopener,noreferrer");
                    return;
                }

                e.preventDefault();
                const pathPart = raw.split("?")[0].split("#")[0];
                const hashPart = raw.includes("#") ? raw.split("#")[1] : "";
                const clean = pathPart.replace(/^(\.\/|\/)+/, "");

                if (!clean || clean.toLowerCase() === "index.html") {
                    if (hashPart) {
                        let id = hashPart;
                        try { id = decodeURIComponent(id); } catch (err) {}
                        const target = document.getElementById(id) || document.getElementsByName(id)[0];
                        if (target) { target.scrollIntoView({ behavior: "smooth" }); return; }
                    }
                    window.scrollTo({ top: 0, behavior: "smooth" });
                }

                try {
                    window.parent.postMessage({ type: "aihelper:preview-navigate", page: clean || "index.html" }, "*");
                } catch (err) {}
            }, true);

            // Blokuje przeładowywanie podglądu przy wysłaniu lokalnego formularza
            document.addEventListener("submit", function(e) {
                const action = (e.target?.getAttribute?.("action") || "").trim();
                if (!action || action === "#" || !/^https?:/i.test(action)) {
                    e.preventDefault();
                }
            }, true);
        })();
    `;

    liveFrame.srcdoc =
        `<!DOCTYPE html>
<html${htmlAttrs}>
<head>
    <meta charset="UTF-8">
    <script>${previewGuardScript}<` + `/script>
    ${inlinedHead}
    <style>${safeCss}</style>
</head>
<body${bodyAttrs}>
    ${bodyContent}
    <script>${safeJs}<` + `/script>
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

        if (!drawOverlayInitialized) {
            initPreviewDrawing();
        }
        ensureCanvasSize();
        updateBrushSizeUI();
        updateDrawPointerEvents();
    });
}

if (eraserToggleBtn) {
    eraserToggleBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        setEraserMode(!isEraserMode);
    });
}

if (drawSizeInput) {
    drawSizeInput.addEventListener("input", () => {
        const val = Number(drawSizeInput.value) || 4;
        if (isEraserMode) {
            eraserSize = val;
        } else {
            penSize = val;
        }
        updateBrushSizeUI();
        updateDrawPointerEvents();
    });
}

const brushSizeWrap = document.querySelector(".brush-size-wrap");

if (brushSizeWrap) {
    brushSizeWrap.addEventListener("wheel", (e) => {
        if (e.deltaY === 0) return;
        e.preventDefault();
        e.stopPropagation();
        const delta = e.deltaY < 0 ? 1 : -1;
        changeActiveBrushSize(delta);
    }, { passive: false });
}

colorDots.forEach((dot) => {
    dot.addEventListener("click", () => {
        currentDrawColor = dot.dataset.color;
        if (drawColorInput) drawColorInput.value = currentDrawColor;
        colorDots.forEach((d) => d.classList.remove("active"));
        dot.classList.add("active");
        setEraserMode(false);
    });
});

if (drawColorInput) {
    drawColorInput.addEventListener("input", () => {
        currentDrawColor = drawColorInput.value;
        colorDots.forEach((d) => d.classList.remove("active"));
        setEraserMode(false);
    });
}

if (clearDrawBtn) {
    clearDrawBtn.addEventListener("click", clearPreviewDrawing);
}

updateBrushSizeUI();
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
// 8. PRZEŁĄCZANIE MOTYWU ZE SŁONECZKA W HEADERZE
// ==========================================

const quickThemeBtn = document.getElementById("quick-theme-btn");

if (quickThemeBtn) {
    quickThemeBtn.setAttribute("aria-pressed", String(savedTheme));
    quickThemeBtn.addEventListener("click", () => {
        const isLight = document.body.classList.toggle("light-mode");
        document.documentElement.classList.toggle("light-mode", isLight);
        quickThemeBtn.setAttribute("aria-pressed", String(isLight));
        updateThemeColorMeta(isLight);
        safeLocalSet("lightMode", String(isLight));
    });
}

// ==========================================
// 9. STRONA HOME (LISTA PROJEKTÓW + NOWY PROJEKT)
// ==========================================

const homeProjectsGrid = document.getElementById("home-projects-grid");
const newProjectBtn = document.getElementById("new-project-btn");
const newProjectOverlay = document.getElementById("new-project-overlay");
const newProjectInput = document.getElementById("new-project-name");
const cancelProjectBtn = document.getElementById("cancel-project-btn");
const confirmProjectBtn = document.getElementById("confirm-project-btn");
const typeChoices = document.querySelectorAll(".type-choice");
const upgradeProBtn = document.getElementById("upgrade-pro-btn");

let homeProjects = (() => {
    try {
        const parsed = JSON.parse(localStorage.getItem("homeProjects") || "null");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
})();
let selectedNewType = "HTML";

function getProjectNamesByType(type) {
    return homeProjects
        .filter((p) => (p.type || "HTML") === type)
        .map((p) => p.name);
}

function getActiveProjectForType(type) {
    const allowed = getProjectNamesByType(type);
    if (allowed.length === 0) return null;

    const typed = localStorage.getItem(`activeProject_${type}`);
    if (typed && allowed.includes(typed)) return typed;

    const generic = localStorage.getItem("projectName");
    if (generic && allowed.includes(generic)) return generic;

    return allowed[0];
}

function setActiveProjectForType(type, name) {
    if (name) {
        localStorage.setItem(`activeProject_${type}`, name);
        localStorage.setItem("projectName", name);
    } else {
        localStorage.removeItem(`activeProject_${type}`);
    }
}

// Wspólne API dla Website Makera ("HTML") i przyszłego App Makera ("APP")
window.AIHelperProjects = {
    getByType: (type) => homeProjects.filter((p) => (p.type || "HTML") === type),
    getNamesByType: getProjectNamesByType,
    getActiveForType: getActiveProjectForType,
    setActiveForType: setActiveProjectForType
};

const trashIconSvg = `
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 6h18"/>
        <path d="M8 6V4h8v2"/>
        <path d="M19 6l-1 14H6L5 6"/>
    </svg>
`;

function confirmDeleteProject(projName, onConfirm) {
    let overlay = document.getElementById("delete-project-overlay");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "delete-project-overlay";
        overlay.className = "delete-modal-overlay";
        overlay.innerHTML = `
            <div class="delete-modal">
                <h3>Delete Project?</h3>
                <p>Are you sure you want to delete <strong id="delete-modal-name"></strong>? All saved files and checkpoints for this project will be permanently removed.</p>
                <div class="delete-modal-actions">
                    <button type="button" id="delete-cancel-btn" class="delete-cancel-btn">Cancel</button>
                    <button type="button" id="delete-confirm-btn" class="delete-confirm-btn">Delete</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);
    }

    const nameEl = overlay.querySelector("#delete-modal-name");
    const cancelBtn = overlay.querySelector("#delete-cancel-btn");
    const confirmBtn = overlay.querySelector("#delete-confirm-btn");

    if (nameEl) nameEl.textContent = projName;
    overlay.inert = false;
    overlay.setAttribute("aria-hidden", "false");
    overlay.classList.add("open");

    const onEsc = (e) => {
        if (e.key === "Escape") close();
    };
    const close = () => {
        overlay.classList.remove("open");
        overlay.setAttribute("aria-hidden", "true");
        overlay.inert = true;
        document.removeEventListener("keydown", onEsc);
    };

    document.addEventListener("keydown", onEsc);
    cancelBtn.onclick = close;
    overlay.onclick = (e) => {
        if (e.target === overlay) close();
    };
    confirmBtn.onclick = () => {
        close();
        onConfirm();
    };
    cancelBtn?.focus();
}

function isUserSignedIn() {
    if (typeof window.__AI_HELPER_USER__ !== "undefined") {
        return Boolean(window.__AI_HELPER_USER__);
    }
    try {
        return Boolean(sessionStorage.getItem("ai_helper_session_user"));
    } catch {
        return false;
    }
}

function persistHomeProjects() {
    safeLocalSet("homeProjects", JSON.stringify(homeProjects));
    return window.AIHelperCloud?.save({
        homeProjects,
        activeProjectName: localStorage.getItem("projectName") || ""
    });
}

function clearProjectSessionGhToken(name) {
    if (!name) return;
    try {
        const tokens = JSON.parse(sessionStorage.getItem("ai_helper_gh_tokens") || "{}");
        if (Object.hasOwn(tokens, name)) {
            delete tokens[name];
            sessionStorage.setItem("ai_helper_gh_tokens", JSON.stringify(tokens));
        }
    } catch {}
}

function removeProjectFromStorage(name, targetType = null) {
    const matchFn = (p) =>
        p.name === name && (!targetType || (p.type || "HTML") === targetType);
    const removed = homeProjects.find(matchFn);
    homeProjects = homeProjects.filter((p) => !matchFn(p));
    safeLocalSet("homeProjects", JSON.stringify(homeProjects));

    const type = targetType || removed?.type || "HTML";
    let updatedStore = null;
    if (type === "HTML") {
        clearProjectSessionGhToken(name);
        try {
            const store = JSON.parse(localStorage.getItem("aiHelperProjectsStore") || "{}");
            if (Object.hasOwn(store, name)) {
                delete store[name];
                safeLocalSet("aiHelperProjectsStore", JSON.stringify(store));
            }
            updatedStore = store;
        } catch {}
    }

    if (localStorage.getItem(`activeProject_${type}`) === name) {
        const nextOfType = getProjectNamesByType(type)[0] || null;
        setActiveProjectForType(type, nextOfType);
    }

    if (localStorage.getItem("projectName") === name) {
        if (homeProjects.length > 0) {
            safeLocalSet("projectName", homeProjects[0].name);
        } else {
            localStorage.removeItem("projectName");
        }
    }

    window.AIHelperCloud?.save({
        homeProjects,
        ...(updatedStore ? { projectsStore: updatedStore } : {}),
        activeProjectName: localStorage.getItem("projectName") || ""
    });
}

function renderHomeProjects() {
    if (!homeProjectsGrid) return;

    const countEl = document.getElementById("home-projects-count");
    homeProjectsGrid.innerHTML = "";

    // Widok dla gościa na publicznym Home
    if (!isUserSignedIn()) {
        if (countEl) countEl.textContent = "Sign in to access";
        homeProjectsGrid.innerHTML = `
            <div class="guest-projects-card">
                <div class="guest-projects-text">
                    <h4>Sign in to view your workspace projects</h4>
                    <p>Create, edit, and sync your Website Maker and App Maker projects across devices.</p>
                </div>
                <a href="./login.html" class="btn-primary-solid">Sign In →</a>
            </div>
        `;
        return;
    }

    if (countEl) {
        countEl.textContent = `${homeProjects.length} ${homeProjects.length === 1 ? "project" : "projects"}`;
    }

    if (homeProjects.length === 0) {
        homeProjectsGrid.innerHTML = `
            <div class="home-projects-empty">
                <p>No projects yet. Create your first website or app to get started.</p>
                <button type="button" id="empty-create-project-btn" class="btn-primary-solid">
                    <span>+</span>
                    <span>Create New Project</span>
                </button>
            </div>
        `;
        homeProjectsGrid.querySelector("#empty-create-project-btn")?.addEventListener("click", () => {
            newProjectBtn?.click();
        });
        return;
    }

    const ALLOWED_PROJ_STATUS = new Set(["ready", "in-progress"]);
    homeProjects.forEach((proj) => {
        const projType = proj.type === "APP" ? "APP" : "HTML";
        const targetUrl = projType === "APP" ? "./AM.html" : "./WSM.html";
        const safeName = escapeHtml(proj.name);
        const safeStatus = ALLOWED_PROJ_STATUS.has(proj.status) ? proj.status : "in-progress";
        const safeStatusLabel = escapeHtml(proj.statusLabel || "In Progress");
        const safeEdited = escapeHtml(proj.edited || "Just now");
        const card = document.createElement("div");
        card.className = "project-card";
        card.innerHTML = `
            <div class="project-card-top">
                <span class="project-card-title" title="${safeName}">${safeName}</span>
                <span class="proj-badge ${projType.toLowerCase()}">${projType}</span>
            </div>
            <div class="project-card-bottom">
                <div class="project-meta">
                    <span class="proj-status ${safeStatus}">${safeStatusLabel}</span>
                    <span class="proj-edited">${safeEdited}</span>
                </div>
                <div class="project-card-actions">
                    <button type="button" class="delete-proj-btn" title="Delete project" aria-label="Delete project ${safeName}">${trashIconSvg}</button>
                    <a href="${targetUrl}" class="open-proj-btn">Open</a>
                </div>
            </div>
        `;

        card.querySelector(".open-proj-btn").addEventListener("click", () => {
            setActiveProjectForType(projType, proj.name);
        });

        card.querySelector(".delete-proj-btn").addEventListener("click", () => {
            confirmDeleteProject(proj.name, () => {
                removeProjectFromStorage(proj.name, projType);
                renderHomeProjects();
            });
        });

        homeProjectsGrid.appendChild(card);
    });
}

const isHomeView = Boolean(homeProjectsGrid);
if (isHomeView) {
    renderHomeProjects();

    window.addEventListener("aihelper:auth", () => {
        renderHomeProjects();
    });

    window.addEventListener("aihelper:cloud-sync", (e) => {
        const cloud = e.detail || {};
        if (Array.isArray(cloud.homeProjects)) {
            homeProjects = cloud.homeProjects;
            safeLocalSet("homeProjects", JSON.stringify(homeProjects));
        } else if (cloud.isFresh) {
            homeProjects = [];
            safeLocalSet("homeProjects", "[]");
        }
        if (cloud.activeProjectName) {
            safeLocalSet("projectName", cloud.activeProjectName);
        }
        renderHomeProjects();
    });
}

if (newProjectOverlay) {
    newProjectOverlay.setAttribute("aria-hidden", "true");
    newProjectOverlay.inert = true;
}

const closeNewProjectModal = () => {
    if (!newProjectOverlay) return;
    newProjectOverlay.classList.remove("open");
    newProjectOverlay.setAttribute("aria-hidden", "true");
    newProjectOverlay.inert = true;
};

if (newProjectBtn && newProjectOverlay) {
    newProjectBtn.addEventListener("click", () => {
        if (!isUserSignedIn()) {
            window.location.href = "./login.html";
            return;
        }
        newProjectOverlay.inert = false;
        newProjectOverlay.setAttribute("aria-hidden", "false");
        newProjectOverlay.classList.add("open");
        if (newProjectInput) {
            newProjectInput.value = "";
            setTimeout(() => newProjectInput.focus(), 50);
        }
    });

    cancelProjectBtn?.addEventListener("click", closeNewProjectModal);

    newProjectOverlay.addEventListener("click", (e) => {
        if (e.target === newProjectOverlay) closeNewProjectModal();
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && newProjectOverlay.classList.contains("open")) {
            closeNewProjectModal();
            newProjectBtn.focus();
        }
    });

    newProjectInput?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            confirmProjectBtn?.click();
        }
    });
}

typeChoices.forEach((btn) => {
    btn.addEventListener("click", () => {
        selectedNewType = btn.dataset.type;
        typeChoices.forEach((b) => {
            const isActive = b === btn;
            b.classList.toggle("active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
        });
    });
});

const RESERVED_PROJECT_KEYS = new Set(["__proto__", "constructor", "prototype", "toString", "valueOf"]);

let isCreatingHomeProject = false;
if (confirmProjectBtn) {
    confirmProjectBtn.addEventListener("click", async () => {
        if (isCreatingHomeProject) return;
        const name = newProjectInput?.value.trim() || "Untitled Project";
        if (RESERVED_PROJECT_KEYS.has(name)) {
            window.dispatchEvent(new CustomEvent("aihelper:cloud-error", { detail: { message: "This project name is reserved. Choose another name." } }));
            return;
        }
        isCreatingHomeProject = true;
        confirmProjectBtn.disabled = true;
        try {
            if (!homeProjects.some((p) => p.name.toLowerCase() === name.toLowerCase() && (p.type || "HTML") === selectedNewType)) {
                homeProjects.unshift({
                    name,
                    type: selectedNewType,
                    status: "in-progress",
                    statusLabel: "In Progress",
                    edited: "Just now"
                });
            }
            setActiveProjectForType(selectedNewType, name);
            await persistHomeProjects();
            window.location.href = selectedNewType === "APP" ? "./AM.html" : "./WSM.html";
        } finally {
            isCreatingHomeProject = false;
            confirmProjectBtn.disabled = false;
        }
    });
}

if (upgradeProBtn) {
    const defaultProLabel = upgradeProBtn.textContent;
    let proResetTimer = null;
    upgradeProBtn.addEventListener("click", () => {
        if (!isUserSignedIn()) {
            window.location.href = "./login.html";
            return;
        }
        clearTimeout(proResetTimer);
        upgradeProBtn.textContent = "PRO Preview Unlocked ✦";
        proResetTimer = setTimeout(() => {
            upgradeProBtn.textContent = defaultProLabel;
        }, 2000);
    });
}

// ==========================================
// 10. GÓRNY PASEK WSM: PROJEKTY, IMPORT FOLDERU, GITHUB, LOCALHOST
// ==========================================

const workspaceTopbar = document.querySelector(".workspace-topbar");

if (workspaceTopbar) {
    const popoverTriggers = workspaceTopbar.querySelectorAll("[data-popover]");
    const allPopovers = workspaceTopbar.querySelectorAll(".ws-popover");
    const toastEl = document.getElementById("workspace-toast");
    let toastTimer;

    function showWorkspaceToast(message) {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
    }

    function closeAllPopovers() {
        allPopovers.forEach((p) => p.classList.remove("open"));
        popoverTriggers.forEach((b) => b.classList.remove("open"));
    }

    popoverTriggers.forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const targetId = btn.dataset.popover;
            const targetPopover = document.getElementById(targetId);
            if (!targetPopover) return;

            const wasOpen = targetPopover.classList.contains("open");
            closeAllPopovers();
            if (!wasOpen) {
                targetPopover.classList.add("open");
                btn.classList.add("open");
            }
        });
    });

    allPopovers.forEach((pop) => {
        pop.addEventListener("click", (e) => e.stopPropagation());
        pop.querySelector(".popover-close-btn")?.addEventListener("click", closeAllPopovers);
    });

    document.addEventListener("click", closeAllPopovers);
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeAllPopovers();
    });

    // --- STAN PROJEKTÓW W LOCALSTORAGE ---
    const STORAGE_KEY = "aiHelperProjectsStore";

    function loadProjectsStore() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        } catch {
            return {};
        }
    }

    let projectsStore = loadProjectsStore();

    function saveProjectsStore() {
        safeLocalSet(STORAGE_KEY, JSON.stringify(projectsStore));
        window.AIHelperCloud?.save({
            projectsStore,
            homeProjects,
            activeProjectName: getActiveProjectName() || ""
        });
    }

    const WORKSPACE_TYPE = "HTML";

    function getActiveProjectName() {
        return getActiveProjectForType(WORKSPACE_TYPE);
    }

    function ensureProjectData(name) {
        if (!name || RESERVED_PROJECT_KEYS.has(name)) return null;
        if (!Object.hasOwn(projectsStore, name)) {
            const starterFiles = createBlankProjectFiles(name);
            projectsStore[name] = {
                files: starterFiles,
                github: null,
                checkpoints: [
                    {
                        id: "cp-init",
                        message: "v1.0 - Initial index.html",
                        time: "Initial",
                        files: JSON.parse(JSON.stringify(starterFiles))
                    }
                ],
                autoSync: false
            };
            saveProjectsStore();
        }
        return projectsStore[name];
    }

    function syncCurrentProjectFilesToStore() {
        const name = getActiveProjectName();
        if (!name) return;
        const data = ensureProjectData(name);
        data.files = JSON.parse(JSON.stringify(projectFiles));
        saveProjectsStore();
    }

    function applyProjectToWorkspace(name) {
        const topbarLabel = document.getElementById("topbar-project-name");

        if (!name) {
            setActiveProjectForType(WORKSPACE_TYPE, null);
            projectFiles.length = 0;

            if (topbarLabel) topbarLabel.textContent = "No project";
            if (projectNameEl) projectNameEl.textContent = "No project";
            if (projectNameInput) projectNameInput.value = "";

            renderWorkspaceFiles();
            activeCodeFileName = null;
            if (aiCodeText) aiCodeText.innerHTML = "";
            if (liveFrame) {
                const isLight = document.body.classList.contains("light-mode");
                const bg = isLight ? "#f7f7f8" : "#111114";
                const fg = isLight ? "#52525b" : "#71717a";
                liveFrame.srcdoc = `<!DOCTYPE html><html lang="en"><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:${bg};color:${fg};font-family:Inter,system-ui,sans-serif;font-size:14px;">Create a website project to start building.</body></html>`;
            }

            renderProjectDropdownList();
            renderGithubPopover();
            updateChatProjectGuard(null);
            renderProjectChat(null);
            window.AIHelperAgent?.resetHistory?.();
            return;
        }

        setActiveProjectForType(WORKSPACE_TYPE, name);
        const data = ensureProjectData(name);

        projectFiles.length = 0;
        data.files.forEach((f) => projectFiles.push({ ...f }));

        if (topbarLabel) topbarLabel.textContent = name;
        if (projectNameEl) projectNameEl.textContent = name;
        if (projectNameInput) projectNameInput.value = name;

        renderWorkspaceFiles();
        if (projectFiles.length > 0) {
            openCodeFile(projectFiles[0].name);
        } else if (aiCodeText) {
            aiCodeText.innerHTML = "";
        }
        renderLivePreview();

        renderProjectDropdownList();
        renderGithubPopover();
        updateChatProjectGuard(name);

        renderProjectChat(name);
        window.AIHelperAgent?.syncHistoryFromWorkspace?.();
    }

    function updateChatProjectGuard(activeName) {
        const codeMessages = document.getElementById("code-messages");
        const inputs = [
            document.getElementById("code-input"),
            document.getElementById("visual-input")
        ].filter(Boolean);
        const sendBtns = document.querySelectorAll(".send-btn");

        const existingNotice = codeMessages?.querySelector(".msg-no-project");

        if (!activeName) {
            inputs.forEach((inp) => {
                inp.disabled = true;
                inp.placeholder = "Create or select a project first to start chatting...";
            });
            sendBtns.forEach((btn) => (btn.disabled = true));

            if (codeMessages && !existingNotice) {
                const notice = document.createElement("div");
                notice.className = "msg msg-no-project";
                notice.innerHTML = `<strong>No project selected.</strong> Create a new project in the top-left menu before sending prompts so your files have somewhere to save.`;
                codeMessages.prepend(notice);
            }
        } else {
            inputs.forEach((inp) => {
                inp.disabled = false;
                inp.placeholder = inp.id === "visual-input"
                    ? "Describe changes to the page..."
                    : "Ask AI Helper or describe changes...";
            });
            if (!window.AIHelperAgent?.isBusy()) {
                sendBtns.forEach((btn) => (btn.disabled = false));
            }
            if (existingNotice) existingNotice.remove();
        }
    }

    // --- 1. LISTA PROJEKTÓW (LEWY DROPDOWN) ---
    const topbarProjectList = document.getElementById("topbar-project-list");
    const topbarNewProjectBtn = document.getElementById("topbar-new-project-btn");
    const wsmNewOverlay = document.getElementById("wsm-new-project-overlay");
    const wsmNewInput = document.getElementById("wsm-new-project-input");
    const wsmCancelBtn = document.getElementById("wsm-cancel-project-btn");
    const wsmConfirmBtn = document.getElementById("wsm-confirm-project-btn");

    function getAllProjectNames() {
        return getProjectNamesByType(WORKSPACE_TYPE);
    }

    function renderProjectDropdownList() {
        if (!topbarProjectList) return;
        const activeName = getActiveProjectName();
        topbarProjectList.innerHTML = "";

        getAllProjectNames().forEach((name) => {
            const row = document.createElement("div");
            row.className = "topbar-project-row";

            const selectBtn = document.createElement("button");
            selectBtn.type = "button";
            selectBtn.className = "topbar-project-item" + (name === activeName ? " active" : "");
            selectBtn.innerHTML = `<span>${escapeHtml(name)}</span>${name === activeName ? '<span class="proj-check">✓</span>' : ""}`;
            selectBtn.addEventListener("click", () => {
                if (window.AIHelperAgent?.isBusy()) {
                    showWorkspaceToast("Wait for AI Agent to finish before switching projects.");
                    return;
                }
                syncCurrentProjectFilesToStore();
                applyProjectToWorkspace(name);
                closeAllPopovers();
                showWorkspaceToast(`Switched to project: ${name}`);
            });

            const deleteBtn = document.createElement("button");
            deleteBtn.type = "button";
            deleteBtn.className = "topbar-proj-delete";
            deleteBtn.title = "Delete project";
            deleteBtn.setAttribute("aria-label", `Delete ${name}`);
            deleteBtn.innerHTML = trashIconSvg;
            deleteBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (window.AIHelperAgent?.isBusy()) {
                    showWorkspaceToast("Wait for AI Agent to finish before deleting a project.");
                    return;
                }
                confirmDeleteProject(name, () => {
                    const wasActive = name === getActiveProjectName();
                    delete projectsStore[name];
                    removeProjectFromStorage(name, WORKSPACE_TYPE);
                    saveProjectsStore();

                    if (wasActive) {
                        const nextName = getAllProjectNames()[0] || null;
                        applyProjectToWorkspace(nextName);
                    } else {
                        renderProjectDropdownList();
                    }

                    showWorkspaceToast(`Deleted project: ${name}`);
                });
            });

            row.appendChild(selectBtn);
            row.appendChild(deleteBtn);
            topbarProjectList.appendChild(row);
        });
    }

    if (wsmNewOverlay) {
        wsmNewOverlay.setAttribute("aria-hidden", "true");
        wsmNewOverlay.inert = true;
    }

    const closeWsmNewModal = () => {
        if (!wsmNewOverlay) return;
        wsmNewOverlay.classList.remove("open");
        wsmNewOverlay.setAttribute("aria-hidden", "true");
        wsmNewOverlay.inert = true;
    };

    if (topbarNewProjectBtn && wsmNewOverlay) {
        topbarNewProjectBtn.addEventListener("click", () => {
            if (window.AIHelperAgent?.isBusy()) {
                showWorkspaceToast("Wait for AI Agent to finish before creating a new project.");
                return;
            }
            closeAllPopovers();
            wsmNewOverlay.inert = false;
            wsmNewOverlay.setAttribute("aria-hidden", "false");
            wsmNewOverlay.classList.add("open");
            if (wsmNewInput) {
                wsmNewInput.value = "";
                setTimeout(() => wsmNewInput.focus(), 50);
            }
        });

        wsmCancelBtn?.addEventListener("click", closeWsmNewModal);
        wsmNewOverlay.addEventListener("click", (e) => {
            if (e.target === wsmNewOverlay) closeWsmNewModal();
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && wsmNewOverlay.classList.contains("open")) {
                closeWsmNewModal();
            }
        });

        const createWsmProject = () => {
            if (window.AIHelperAgent?.isBusy()) {
                showWorkspaceToast("Wait for AI Agent to finish before creating a project.");
                return;
            }
            const newName = wsmNewInput?.value.trim();
            if (!newName) return;

            if (RESERVED_PROJECT_KEYS.has(newName)) {
                showWorkspaceToast("This project name is reserved. Choose another name.");
                return;
            }

            if (homeProjects.some((p) => p.name.toLowerCase() === newName.toLowerCase() && (p.type || "HTML") === "HTML")) {
                showWorkspaceToast(`A website project named "${newName}" already exists.`);
                return;
            }

            syncCurrentProjectFilesToStore();

            homeProjects.unshift({
                name: newName,
                type: "HTML",
                status: "in-progress",
                statusLabel: "In Progress",
                edited: "Just now"
            });
            safeLocalSet("homeProjects", JSON.stringify(homeProjects));

            const starterFiles = createBlankProjectFiles(newName);
            projectsStore[newName] = {
                files: starterFiles,
                github: null,
                checkpoints: [
                    {
                        id: "cp-init",
                        message: "v1.0 - Initial index.html",
                        time: "Initial",
                        files: JSON.parse(JSON.stringify(starterFiles))
                    }
                ],
                autoSync: false
            };
            saveProjectsStore();

            closeWsmNewModal();
            applyProjectToWorkspace(newName);
            showWorkspaceToast(`Created project: ${newName}`);
        };

        wsmConfirmBtn?.addEventListener("click", createWsmProject);
        wsmNewInput?.addEventListener("keydown", (e) => {
            if (e.key === "Enter") createWsmProject();
            if (e.key === "Escape") closeWsmNewModal();
        });
    }

    function renameActiveProject(nextName) {
        if (window.AIHelperAgent?.isBusy()) {
            showWorkspaceToast("Wait for AI Agent to finish before renaming.");
            return false;
        }
        const oldName = getActiveProjectName();
        const trimmed = String(nextName || "").trim();
        if (!oldName || !trimmed || trimmed === oldName) return false;

        if (RESERVED_PROJECT_KEYS.has(trimmed)) {
            showWorkspaceToast("This project name is reserved.");
            return false;
        }
        if (homeProjects.some((p) => p.name !== oldName && p.name.toLowerCase() === trimmed.toLowerCase() && (p.type || "HTML") === WORKSPACE_TYPE)) {
            showWorkspaceToast(`Project "${trimmed}" already exists.`);
            return false;
        }

        syncCurrentProjectFilesToStore();
        const data = projectsStore[oldName];
        if (data) {
            projectsStore[trimmed] = data;
            delete projectsStore[oldName];
        }

        const entry = homeProjects.find((p) => p.name === oldName && (p.type || "HTML") === WORKSPACE_TYPE);
        if (entry) {
            entry.name = trimmed;
            entry.edited = "Just now";
        }
        safeLocalSet("homeProjects", JSON.stringify(homeProjects));

        // Przenieś ewentualny token GitHub z sessionStorage pod nową nazwę
        const existingTok = getSessionGhToken(oldName);
        if (existingTok) {
            setSessionGhToken(trimmed, existingTok);
            setSessionGhToken(oldName, "");
        }

        setActiveProjectForType(WORKSPACE_TYPE, trimmed);
        saveProjectsStore();

        const topbarLabel = document.getElementById("topbar-project-name");
        if (topbarLabel) topbarLabel.textContent = trimmed;
        if (projectNameEl) projectNameEl.textContent = trimmed;
        if (projectNameInput) projectNameInput.value = trimmed;

        renderProjectDropdownList();
        showWorkspaceToast(`Renamed project to: ${trimmed}`);
        return true;
    }

    // --- 2. IMPORT FOLDERU Z KOMPUTERA ---
    const importModeCards = document.querySelectorAll(".import-mode-card");
    const chooseFolderBtn = document.getElementById("choose-folder-btn");
    const importFolderInput = document.getElementById("import-folder-input");
    let importMode = "merge"; // "merge" lub "replace"

    importModeCards.forEach((card) => {
        card.addEventListener("click", () => {
            importMode = card.dataset.mode;
            importModeCards.forEach((c) => c.classList.remove("active"));
            card.classList.add("active");
        });
    });

    if (chooseFolderBtn && importFolderInput) {
        chooseFolderBtn.addEventListener("click", () => {
            importFolderInput.value = "";
            importFolderInput.click();
        });

        const readBinaryAsDataUrl = (file) =>
            new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ""));
                reader.onerror = () => reject(new Error("Could not read file."));
                reader.readAsDataURL(file);
            });

        importFolderInput.addEventListener("change", async () => {
            if (window.AIHelperAgent?.isBusy()) {
                showWorkspaceToast("Wait for AI Agent to finish before importing files.");
                return;
            }
            if (!getActiveProjectName()) {
                showWorkspaceToast("Create a project first before importing files.");
                return;
            }

            const files = Array.from(importFolderInput.files || []);
            if (files.length === 0) return;

            const imported = [];
            let skippedTooLarge = 0;

            for (const file of files) {
                const rawRel = (file.webkitRelativePath || file.name).replace(/\\/g, "/");
                if (rawRel.includes("node_modules/") || rawRel.includes(".git/")) continue;

                const ext = getFileExtension(file.name);
                const meta = WEB_FILE_MAP[ext];
                if (!meta) continue;

                // Zachowaj podfoldery (np. "assets/logo.png"), usuwając tylko nazwę głównego folderu
                const parts = rawRel.split("/");
                const cleanPath = sanitizeRelativePath(parts.length > 1 ? parts.slice(1).join("/") : file.name);
                if (!cleanPath) continue;

                let content = null;
                try {
                    if (meta.kind === "image") {
                        if (file.size > 5 * 1024 * 1024) {
                            skippedTooLarge++;
                            continue;
                        }
                        content = await fileToOptimizedAsset(file);
                        if (!content) {
                            skippedTooLarge++;
                            continue;
                        }
                    } else if (meta.kind === "binary") {
                        // Ochrona limitu 1 MB w Firestore dla fontów/mediów
                        if (file.size > 350 * 1024) {
                            skippedTooLarge++;
                            continue;
                        }
                        content = await readBinaryAsDataUrl(file);
                    } else {
                        if (file.size > 500 * 1024) {
                            skippedTooLarge++;
                            continue;
                        }
                        content = await file.text();
                    }
                } catch (err) {
                    console.warn("[AI Helper Import] Skipped unreadable file:", cleanPath, err);
                    continue;
                }

                imported.push({
                    name: cleanPath,
                    lang: meta.lang,
                    badge: meta.badge,
                    status: "ready",
                    content
                });
            }

            if (imported.length === 0) {
                showWorkspaceToast(
                    skippedTooLarge > 0
                        ? "Files skipped (too large for cloud sync)."
                        : "No supported web files found in this folder."
                );
                return;
            }

            if (importMode === "replace") {
                projectFiles.length = 0;
                imported.forEach((f) => projectFiles.push(f));
            } else {
                imported.forEach((newFile) => {
                    const idx = projectFiles.findIndex(
                        (f) => f.name.toLowerCase() === newFile.name.toLowerCase()
                    );
                    if (idx !== -1) {
                        projectFiles[idx] = newFile;
                    } else {
                        projectFiles.push(newFile);
                    }
                });
            }

            syncCurrentProjectFilesToStore();
            renderWorkspaceFiles();
            if (projectFiles.length > 0) openCodeFile(projectFiles[0].name);
            renderLivePreview();
            closeAllPopovers();

            const modeLabel = importMode === "replace" ? "Loaded" : "Added";
            const extra = skippedTooLarge > 0 ? ` (${skippedTooLarge} skipped: too large)` : "";
            showWorkspaceToast(
                `${modeLabel} ${imported.length} ${imported.length === 1 ? "file" : "files"} from folder${extra}.`
            );
        });
    }

    // --- 3. GITHUB REPOSITORY + CHECKPOINTY (PUSH / PULL) ---
    const ghStatusDot = document.getElementById("github-status-dot");
    const ghConnectView = document.getElementById("gh-connect-view");
    const ghConnectedView = document.getElementById("gh-connected-view");
    const ghRepoInput = document.getElementById("gh-repo-input");
    const ghBranchInput = document.getElementById("gh-branch-input");
    const ghTokenInput = document.getElementById("gh-token-input");
    const ghConnectBtn = document.getElementById("gh-connect-btn");
    const ghDisconnectBtn = document.getElementById("gh-disconnect-btn");
    const ghRepoLabel = document.getElementById("gh-repo-label");
    const ghCheckpointsList = document.getElementById("gh-checkpoints-list");
    const ghCommitInput = document.getElementById("gh-commit-input");
    const ghPushBtn = document.getElementById("gh-push-btn");
    const ghPullBtn = document.getElementById("gh-pull-btn");
    const ghAutoSyncToggle = document.getElementById("gh-autosync-toggle");

    let selectedCheckpointId = null;

    const GH_TOKENS_SESSION_KEY = "ai_helper_gh_tokens";

    function getSessionGhToken(projectName) {
        try {
            const map = JSON.parse(sessionStorage.getItem(GH_TOKENS_SESSION_KEY) || "{}");
            return map[projectName] || "";
        } catch {
            return "";
        }
    }

    function setSessionGhToken(projectName, token) {
        try {
            const map = JSON.parse(sessionStorage.getItem(GH_TOKENS_SESSION_KEY) || "{}");
            if (token) {
                map[projectName] = token;
            } else {
                delete map[projectName];
            }
            sessionStorage.setItem(GH_TOKENS_SESSION_KEY, JSON.stringify(map));
        } catch {}
    }

    function renderGithubPopover() {
        const activeName = getActiveProjectName();
        if (!activeName) {
            if (ghConnectView) ghConnectView.hidden = false;
            if (ghConnectedView) ghConnectedView.hidden = true;
            if (ghStatusDot) ghStatusDot.className = "tb-dot gray";
            return;
        }

        const data = ensureProjectData(activeName);
        const isConnected = Boolean(data.github && data.github.repo);

        if (ghConnectView) ghConnectView.hidden = isConnected;
        if (ghConnectedView) ghConnectedView.hidden = !isConnected;
        if (ghStatusDot) {
            ghStatusDot.className = "tb-dot " + (isConnected ? "green" : "amber");
        }

        if (!isConnected) {
            if (ghRepoInput) {
                const slug = getActiveProjectName().toLowerCase().replace(/[^a-z0-9]+/g, "-");
                ghRepoInput.placeholder = `user/${slug}`;
            }
            return;
        }

        if (ghRepoLabel) {
            ghRepoLabel.textContent = `${data.github.repo} • ${data.github.branch || "main"}`;
        }
        if (ghAutoSyncToggle) {
            ghAutoSyncToggle.checked = Boolean(data.autoSync);
        }

        if (ghCheckpointsList) {
            ghCheckpointsList.innerHTML = "";
            const list = data.checkpoints || [];
            if (!selectedCheckpointId || !list.some((c) => c.id === selectedCheckpointId)) {
                selectedCheckpointId = list[0]?.id || null;
            }

            list.forEach((cp) => {
                const item = document.createElement("button");
                item.type = "button";
                item.className = "checkpoint-item" + (cp.id === selectedCheckpointId ? " selected" : "");
                const prefix = cp.id === selectedCheckpointId ? "✓ " : "• ";
                item.innerHTML = `<span class="cp-msg">${prefix}${escapeHtml(cp.message)}</span><span class="cp-time">${escapeHtml(cp.time)}</span>`;
                item.addEventListener("click", () => {
                    selectedCheckpointId = cp.id;
                    renderGithubPopover();
                });
                ghCheckpointsList.appendChild(item);
            });
        }
    }

    if (ghConnectBtn) {
        ghConnectBtn.addEventListener("click", () => {
            const activeName = getActiveProjectName();
            if (!activeName) {
                showWorkspaceToast("Create a project first before connecting GitHub.");
                return;
            }

            const repo = ghRepoInput?.value.trim();
            if (!repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
                showWorkspaceToast("Enter repository in valid format: owner/repo");
                return;
            }
            const branch = ghBranchInput?.value.trim() || "main";
            if (!/^[A-Za-z0-9._/-]+$/.test(branch) || branch.includes("..")) {
                showWorkspaceToast("Invalid branch name.");
                return;
            }
            const token = ghTokenInput?.value.trim() || "";

            const data = ensureProjectData(activeName);
            data.github = { repo, branch }; // bez tokena w bazie!
            setSessionGhToken(activeName, token);

            if (!data.checkpoints || data.checkpoints.length === 0) {
                data.checkpoints = [
                    {
                        id: "cp-" + Date.now(),
                        message: "v1.0 - Initial link",
                        time: "Just now",
                        files: JSON.parse(JSON.stringify(projectFiles))
                    }
                ];
            }
            saveProjectsStore();
            if (ghTokenInput) ghTokenInput.value = "";
            renderGithubPopover();
            showWorkspaceToast(`Connected repository: ${repo}`);
        });
    }

    if (ghDisconnectBtn) {
        ghDisconnectBtn.addEventListener("click", () => {
            const activeName = getActiveProjectName();
            const data = ensureProjectData(activeName);
            if (!data) return;
            data.github = null;
            setSessionGhToken(activeName, "");
            saveProjectsStore();
            renderGithubPopover();
            showWorkspaceToast("Disconnected GitHub repository.");
        });
    }

    if (ghAutoSyncToggle) {
        ghAutoSyncToggle.addEventListener("change", () => {
            const data = ensureProjectData(getActiveProjectName());
            if (!data) return;
            data.autoSync = ghAutoSyncToggle.checked;
            saveProjectsStore();
        });
    }

    async function pushFilesToRealGithub(ghConfig, token, commitMessage) {
        const headers = {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json"
        };

        for (const file of projectFiles) {
            const safePath = sanitizeRelativePath(file.name);
            if (!safePath) continue;
            const encodedPath = safePath.split("/").map(encodeURIComponent).join("/");
            const url = `https://api.github.com/repos/${ghConfig.repo}/contents/${encodedPath}`;
            let sha = undefined;

            const checkRes = await fetch(`${url}?ref=${encodeURIComponent(ghConfig.branch)}`, { headers });
            if (checkRes.ok) {
                const existing = await checkRes.json();
                sha = existing.sha;
            }

            const base64Content = isDataUri(file.content)
                ? (file.content.split(",")[1] || "")
                : utf8ToBase64(file.content);
            const putRes = await fetch(url, {
                method: "PUT",
                headers,
                body: JSON.stringify({
                    message: commitMessage,
                    content: base64Content,
                    branch: ghConfig.branch,
                    ...(sha ? { sha } : {})
                })
            });

            if (!putRes.ok) {
                throw new Error(`GitHub API error (${putRes.status}) for file ${file.name}`);
            }
        }
    }

    if (ghPushBtn) {
        ghPushBtn.addEventListener("click", async () => {
            const activeName = getActiveProjectName();
            const data = ensureProjectData(activeName);
            if (!data || !data.github) return;

            const token = getSessionGhToken(activeName);
            const versionNum = `v1.${(data.checkpoints?.length || 0) + 1}`;
            const msg = ghCommitInput?.value.trim() || `${versionNum} - Update from AI Helper`;
            const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

            ghPushBtn.disabled = true;
            try {
                if (token) {
                    await pushFilesToRealGithub(data.github, token, msg);
                }

                const newCp = {
                    id: "cp-" + Date.now(),
                    message: msg,
                    time: nowTime,
                    files: JSON.parse(JSON.stringify(projectFiles))
                };
                data.checkpoints = [newCp, ...(data.checkpoints || [])].slice(0, 25);
                selectedCheckpointId = newCp.id;
                saveProjectsStore();

                if (ghCommitInput) ghCommitInput.value = "";
                renderGithubPopover();
                showWorkspaceToast(
                    token
                        ? `Pushed to GitHub (${data.github.repo}): ${msg}`
                        : `Saved local checkpoint: ${msg}`
                );
            } catch (err) {
                console.error(err);
                showWorkspaceToast(`Push failed: ${err.message}`);
            } finally {
                ghPushBtn.disabled = false;
            }
        });
    }

    if (ghPullBtn) {
        ghPullBtn.addEventListener("click", () => {
            if (window.AIHelperAgent?.isBusy()) {
                showWorkspaceToast("Wait for AI Agent to finish before restoring a checkpoint.");
                return;
            }
            const data = ensureProjectData(getActiveProjectName());
            if (!data) return;
            const cp = (data.checkpoints || []).find((c) => c.id === selectedCheckpointId);
            if (!cp || !cp.files) {
                showWorkspaceToast("Select a checkpoint to restore.");
                return;
            }

            projectFiles.length = 0;
            cp.files.forEach((f) => projectFiles.push({ ...f }));
            syncCurrentProjectFilesToStore();
            renderWorkspaceFiles();
            if (projectFiles.length > 0) openCodeFile(projectFiles[0].name);
            renderLivePreview();
            closeAllPopovers();
            showWorkspaceToast(`Restored checkpoint: ${cp.message}`);
        });
    }

    // --- 4. LOCALHOST PREVIEW (START / OPEN IN NEW TAB / STOP) ---
    const lhStatusDot = document.getElementById("localhost-status-dot");
    const lhOfflineView = document.getElementById("lh-offline-view");
    const lhRunningView = document.getElementById("lh-running-view");
    const lhStartBtn = document.getElementById("lh-start-btn");
    const lhOpenTabBtn = document.getElementById("lh-open-tab-btn");
    const lhStopBtn = document.getElementById("lh-stop-btn");

    let isLocalhostRunning = false;
    let activePreviewBlobUrl = null;

    function buildCombinedPreviewHtml() {
        const htmlFileObj =
            projectFiles.find((f) => f.name.toLowerCase() === "index.html") ||
            projectFiles.find((f) => f.lang === "html");
        const htmlFile = htmlFileObj?.content || "";
        const cssFiles = projectFiles.filter((f) => f.lang === "css").map((f) => f.content).join("\n");
        const jsFiles = projectFiles.filter((f) => f.lang === "js").map((f) => f.content).join("\n");

        const { htmlAttrs, headExtras, bodyAttrs, rawBody } = extractDocumentParts(htmlFile);
        const { html: inlinedHead } = inlineProjectAssets(headExtras, "");
        const { html: bodyContent, css: inlinedCss } = inlineProjectAssets(rawBody, cssFiles);
        const safeCss = escapeClosingTag(inlinedCss, "style");
        const safeJs = escapeClosingTag(jsFiles, "script");
        const hasTitle = /<title\b/i.test(inlinedHead);
        const hasViewport = /<meta\b[^>]*name\s*=\s*["']viewport["']/i.test(inlinedHead);

        const navGuardScript = String.raw`
            (function() {
                function ensureMemoryStorage(prop) {
                    try {
                        var s = window[prop];
                        s.setItem("__ai_probe__", "1");
                        s.removeItem("__ai_probe__");
                    } catch (e) {
                        var mem = Object.create(null);
                        var shim = {
                            getItem: function(k) { return Object.prototype.hasOwnProperty.call(mem, String(k)) ? mem[String(k)] : null; },
                            setItem: function(k, v) { mem[String(k)] = String(v); },
                            removeItem: function(k) { delete mem[String(k)]; },
                            clear: function() { mem = Object.create(null); },
                            key: function(i) { return Object.keys(mem)[i] || null; },
                            get length() { return Object.keys(mem).length; }
                        };
                        try { Object.defineProperty(window, prop, { value: shim, configurable: true }); } catch (err) {}
                    }
                }
                ensureMemoryStorage("localStorage");
                ensureMemoryStorage("sessionStorage");

                document.addEventListener("click", function(e) {
                    const link = e.target?.closest?.("a[href]");
                    if (!link) return;

                    const raw = (link.getAttribute("href") || "").trim();
                    if (/^(mailto:|tel:|javascript:|data:|blob:|https?:|\/\/)/i.test(raw)) return;

                    if (!raw || raw === "#" || raw === "/" || raw === "./") {
                        e.preventDefault();
                        window.scrollTo({ top: 0, behavior: "smooth" });
                        return;
                    }

                    if (raw.charAt(0) === "#") {
                        e.preventDefault();
                        let id = raw.slice(1);
                        try { id = decodeURIComponent(id); } catch (err) {}
                        const target = document.getElementById(id) || document.getElementsByName(id)[0];
                        if (target) target.scrollIntoView({ behavior: "smooth" });
                        return;
                    }

                    e.preventDefault();
                    const pathPart = raw.split("?")[0].split("#")[0];
                    const clean = pathPart.replace(/^(\.\/|\/)+/, "").toLowerCase();
                    if (!clean || clean === "index.html") {
                        window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                }, true);

                document.addEventListener("submit", function(e) {
                    const action = (e.target?.getAttribute?.("action") || "").trim();
                    if (!action || action === "#" || !/^https?:/i.test(action)) {
                        e.preventDefault();
                    }
                }, true);
            })();
        `;

        return `<!DOCTYPE html>
            <html${htmlAttrs}>
            <head>
                <meta charset="UTF-8">
                ${hasViewport ? "" : '<meta name="viewport" content="width=device-width, initial-scale=1.0">'}
                ${hasTitle ? "" : `<title>${escapeHtml(getActiveProjectName() || "Project")} — Preview</title>`}
                <script>${navGuardScript}<` + `/script>
                ${inlinedHead}
                <style>${safeCss}</style>
            </head>
            <body${bodyAttrs}>
                ${bodyContent}
                <script>${safeJs}<` + `/script>
            </body>
            </html>`;
    }

    function buildSandboxedStandaloneShell() {
        const title = escapeHtml(getActiveProjectName() || "Project");
        const combinedHtml = buildCombinedPreviewHtml();
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title} — Standalone Preview</title>
    <style>html,body{margin:0;padding:0;height:100%;overflow:hidden;background:#09090b;}iframe{position:fixed;inset:0;width:100%;height:100%;border:0;display:block;}</style>
</head>
<body>
    <iframe sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox" srcdoc="${escapeHtml(combinedHtml)}" title="${title} Preview"></iframe>
</body>
</html>`;
    }

    function updateLocalhostUI() {
        if (lhOfflineView) lhOfflineView.hidden = isLocalhostRunning;
        if (lhRunningView) lhRunningView.hidden = !isLocalhostRunning;
        if (lhStatusDot) {
            lhStatusDot.className = "tb-dot " + (isLocalhostRunning ? "green" : "gray");
        }
    }

    if (lhStartBtn) {
        lhStartBtn.addEventListener("click", () => {
            isLocalhostRunning = true;
            updateLocalhostUI();
            showWorkspaceToast("Standalone Preview ready.");
        });
    }

    if (lhOpenTabBtn) {
        lhOpenTabBtn.addEventListener("click", () => {
            const blob = new Blob([buildSandboxedStandaloneShell()], { type: "text/html;charset=utf-8" });
            const nextUrl = URL.createObjectURL(blob);
            window.open(nextUrl, "_blank", "noopener,noreferrer");
            if (activePreviewBlobUrl) {
                const prevUrl = activePreviewBlobUrl;
                setTimeout(() => URL.revokeObjectURL(prevUrl), 60000);
            }
            activePreviewBlobUrl = nextUrl;
        });
    }

    if (lhStopBtn) {
        lhStopBtn.addEventListener("click", () => {
            isLocalhostRunning = false;
            if (activePreviewBlobUrl) {
                URL.revokeObjectURL(activePreviewBlobUrl);
                activePreviewBlobUrl = null;
            }
            updateLocalhostUI();
            showWorkspaceToast("Standalone Preview stopped.");
        });
    }

    // Startowa synchronizacja projektu po wejściu do WSM.html (bez tworzenia projektu-ducha)
    applyProjectToWorkspace(getActiveProjectName());
    updateLocalhostUI();

    function applyWsmCloudSync(cloud = {}) {
        if (Array.isArray(cloud.homeProjects)) {
            homeProjects = cloud.homeProjects;
            safeLocalSet("homeProjects", JSON.stringify(homeProjects));
        } else if (cloud.isFresh) {
            homeProjects = [];
            safeLocalSet("homeProjects", "[]");
        }
        if (cloud.projectsStore && typeof cloud.projectsStore === "object") {
            projectsStore = cloud.projectsStore;
            safeLocalSet(STORAGE_KEY, JSON.stringify(projectsStore));
        } else if (cloud.isFresh) {
            projectsStore = {};
            localStorage.removeItem(STORAGE_KEY);
        }
        if (cloud.activeProjectName) {
            safeLocalSet("projectName", cloud.activeProjectName);
        } else if (cloud.isFresh) {
            localStorage.removeItem("projectName");
            localStorage.removeItem("activeProject_HTML");
        }
        applyProjectToWorkspace(getActiveProjectName());
    }

    window.addEventListener("aihelper:cloud-sync", (e) => {
        applyWsmCloudSync(e.detail || {});
    });

    if (window.AIHelperCloud?.getLastSync?.()) {
        applyWsmCloudSync(window.AIHelperCloud.getLastSync());
    }

    // --- 5. MOSTEK WORKSPACE DLA AGENTA AI ---
    function refreshWorkspaceAfterAgentEdit(focusFilename) {
        syncCurrentProjectFilesToStore();
        renderWorkspaceFiles();
        if (focusFilename && projectFiles.some((f) => f.name === focusFilename)) {
            openCodeFile(focusFilename);
        } else if (projectFiles.length > 0) {
            openCodeFile(projectFiles[0].name);
        } else if (aiCodeText) {
            aiCodeText.innerHTML = "";
        }
        renderLivePreview();
    }

    function escapeChatHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&" + "amp;")
            .replace(/</g, "&" + "lt;")
            .replace(/>/g, "&" + "gt;")
            .replace(/"/g, "&" + "quot;")
            .replace(/'/g, "&" + "#39;");
    }

    function formatSavedReply(raw) {
        return escapeChatHtml(raw.trim())
            .replace(/`([^`]+)`/g, '<code class="agent-inline-code">$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
            .replace(/\n/g, "<br>");
    }

    function renderProjectChat(activeName) {
        revokeChatBlobUrls();
        const messagesEl = document.getElementById("code-messages");
        if (!messagesEl) return;

        messagesEl.innerHTML = "";

        if (!activeName) return;

        const data = ensureProjectData(activeName);
        if (!Array.isArray(data.chat)) data.chat = [];

        // Domyślna wiadomość powitalna na górze czatu
        const welcome = document.createElement("div");
        welcome.className = "msg msg-ai";
        welcome.textContent = "Project workspace ready. Describe what you want to build and I'll generate the code and add any new files you need.";
        messagesEl.appendChild(welcome);

        data.chat.forEach((entry) => {
            if (entry.role === "user") {
                const msg = document.createElement("div");
                msg.className = "msg msg-user";

                if (entry.hasSketch) {
                    const chip = document.createElement("div");
                    chip.className = "msg-file-chip";
                    chip.textContent = "🎨 Visual Sketch (saved in previous session)";
                    msg.appendChild(chip);
                }
                if (entry.hasImage) {
                    const chip = document.createElement("div");
                    chip.className = "msg-file-chip";
                    chip.textContent = "🖼️ Image attachment";
                    msg.appendChild(chip);
                }
                if (entry.fileLabel) {
                    const chip = document.createElement("div");
                    chip.className = "msg-file-chip";
                    chip.textContent = entry.fileLabel;
                    msg.appendChild(chip);
                }
                if (entry.text) {
                    const textEl = document.createElement("div");
                    textEl.textContent = entry.text;
                    msg.appendChild(textEl);
                }

                messagesEl.appendChild(msg);
            } else if (entry.role === "assistant") {
                const msg = document.createElement("div");
                msg.className = "msg msg-ai msg-agent";

                if (Array.isArray(entry.steps) && entry.steps.length > 0) {
                    const stepsWrap = document.createElement("div");
                    stepsWrap.className = "agent-steps";
                    entry.steps.forEach((s) => {
                        const step = document.createElement("div");
                        step.className = `agent-step is-${s.state || "done"}`;
                        step.innerHTML = `<span class="step-dot"></span><span class="step-text">${escapeChatHtml(s.label)}</span>`;
                        stepsWrap.appendChild(step);
                    });
                    msg.appendChild(stepsWrap);
                }

                const replyEl = document.createElement("div");
                replyEl.className = entry.isError ? "agent-reply agent-error" : "agent-reply";
                replyEl.innerHTML = entry.isError
                    ? escapeChatHtml(entry.text || "Error")
                    : formatSavedReply(entry.text || "Done.");
                msg.appendChild(replyEl);

                if (entry.checkpointId && Array.isArray(entry.modifiedFiles) && entry.modifiedFiles.length > 0) {
                    const footerEl = document.createElement("div");
                    footerEl.className = "agent-footer";

                    const summary = document.createElement("span");
                    summary.className = "agent-files-summary";
                    summary.textContent = `Updated: ${entry.modifiedFiles.join(", ")}`;

                    const undoBtn = document.createElement("button");
                    undoBtn.type = "button";
                    undoBtn.className = "agent-undo-btn";
                    undoBtn.textContent = "Undo changes";
                    undoBtn.addEventListener("click", () => {
                        const ok = window.AIHelperWorkspace?.restoreCheckpoint(entry.checkpointId);
                        if (ok) {
                            undoBtn.disabled = true;
                            undoBtn.textContent = "Restored";
                        }
                    });

                    footerEl.appendChild(summary);
                    footerEl.appendChild(undoBtn);
                    msg.appendChild(footerEl);
                }

                messagesEl.appendChild(msg);
            }
        });

        messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    async function fileToOptimizedAsset(file) {
        const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
        if (isSvg) {
            if (file.size > 350 * 1024) return null;
            return await file.text();
        }

        const readAsDataUrl = (f) =>
            new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ""));
                reader.onerror = () => reject(new Error("Could not read image."));
                reader.readAsDataURL(f);
            });

        if (file.type === "image/gif" || file.type === "image/x-icon" || /\.(gif|ico)$/i.test(file.name)) {
            if (file.size > 350 * 1024) return null;
            return await readAsDataUrl(file);
        }

        const rawDataUrl = await readAsDataUrl(file);
        if (rawDataUrl.length < 160000) return rawDataUrl;

        return await new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                const maxDim = 800;
                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                const outMime = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
                let compressed = canvas.toDataURL(outMime, 0.85);
                if (outMime === "image/png" && compressed.length > 280000) {
                    const scale2 = Math.min(1, 512 / Math.max(img.width, img.height));
                    canvas.width = Math.max(1, Math.round(img.width * scale2));
                    canvas.height = Math.max(1, Math.round(img.height * scale2));
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    compressed = canvas.toDataURL("image/png");
                }
                resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
            };
            img.onerror = () => resolve(rawDataUrl);
            img.src = rawDataUrl;
        });
    }

    function getUniqueAssetFilename(rawName) {
        const safe = (rawName || "image.png")
            .toLowerCase()
            .replace(/[^a-z0-9._-]+/g, "-")
            .replace(/^-+|-+$/g, "");
        const dotIdx = safe.lastIndexOf(".");
        const base = dotIdx > 0 ? safe.slice(0, dotIdx) : safe;
        const ext = dotIdx > 0 ? safe.slice(dotIdx) : ".png";

        let candidate = `${base}${ext}`;
        let counter = 2;
        while (projectFiles.some((f) => f.name.toLowerCase() === candidate.toLowerCase())) {
            candidate = `${base}-${counter}${ext}`;
            counter++;
        }
        return candidate;
    }

    window.AIHelperWorkspace = {
        getActiveProjectName,
        showToast: showWorkspaceToast,
        getPreviewErrors: () => [...previewRuntimeErrors],
        listFiles: () =>
            projectFiles.map((f) => ({
                name: f.name,
                lang: f.lang,
                status: f.status,
                chars: f.content.length
            })),
        readFile: (filename) => {
            const safePath = sanitizeRelativePath(filename);
            if (!safePath) return null;
            const found = projectFiles.find((f) => f.name === safePath);
            if (!found) return null;
            if (isDataUri(found.content)) {
                return `[Binary asset "${found.name}" — reference it directly by path "${found.name}". Do not recreate or edit it as text.]`;
            }
            return found.content;
        },
        saveImageAsset: async (file) => {
            if (!getActiveProjectName() || !file) return null;
            try {
                const content = await fileToOptimizedAsset(file);
                if (!content) {
                    showWorkspaceToast(`Image "${file.name}" exceeds 350 KB limit for SVG/GIF/ICO assets.`);
                    return null;
                }
                const name = getUniqueAssetFilename(file.name);
                const meta = inferFileMeta(name);
                projectFiles.push({
                    name,
                    lang: meta.lang,
                    badge: meta.badge,
                    status: "ready",
                    content
                });
                syncCurrentProjectFilesToStore();
                renderWorkspaceFiles();
                return name;
            } catch (err) {
                console.error("Failed to save image asset:", err);
                return null;
            }
        },
        syncFiles: () => syncCurrentProjectFilesToStore(),
        renameActiveProject,
        writeFile: (filename, content) => {
            const safePath = sanitizeRelativePath(filename);
            if (!safePath) {
                return { ok: false, error: "Invalid filename or path traversal rejected." };
            }
            const meta = inferFileMeta(safePath);
            const existing = projectFiles.find((f) => f.name === safePath);
            if (existing) {
                existing.content = content;
                existing.lang = meta.lang;
                existing.badge = meta.badge;
                existing.status = "ready";
            } else {
                projectFiles.push({
                    name: safePath,
                    lang: meta.lang,
                    badge: meta.badge,
                    status: "ready",
                    content
                });
            }
            refreshWorkspaceAfterAgentEdit(safePath);
            return { ok: true };
        },
        editFile: (filename, oldText, newText) => {
            const safePath = sanitizeRelativePath(filename);
            if (!safePath) {
                return { ok: false, error: "Invalid filename or path traversal rejected." };
            }
            const file = projectFiles.find((f) => f.name === safePath);
            if (!file) {
                return { ok: false, error: `File "${safePath}" does not exist. Use write_file to create it.` };
            }
            if (isDataUri(file.content)) {
                return { ok: false, error: `"${safePath}" is a binary asset and cannot be edited as text.` };
            }
            if (!oldText) {
                return { ok: false, error: "old_text cannot be empty." };
            }
            const firstIdx = file.content.indexOf(oldText);
            if (firstIdx === -1) {
                return { ok: false, error: `old_text was not found verbatim in "${safePath}". Call read_file first and retry.` };
            }
            if (file.content.indexOf(oldText, firstIdx + 1) !== -1) {
                return { ok: false, error: `old_text matched multiple places in "${safePath}". Provide a more specific snippet.` };
            }
            file.content = file.content.slice(0, firstIdx) + newText + file.content.slice(firstIdx + oldText.length);
            file.status = "ready";
            refreshWorkspaceAfterAgentEdit(safePath);
            return { ok: true };
        },
        deleteFile: (filename) => {
            const safePath = sanitizeRelativePath(filename);
            if (!safePath) {
                return { ok: false, error: "Invalid filename or path traversal rejected." };
            }
            const idx = projectFiles.findIndex((f) => f.name === safePath);
            if (idx === -1) {
                return { ok: false, error: `File "${safePath}" does not exist.` };
            }
            projectFiles.splice(idx, 1);
            refreshWorkspaceAfterAgentEdit();
            return { ok: true };
        },
        createCheckpoint: (message) => {
            const activeName = getActiveProjectName();
            if (!activeName) return null;
            const data = ensureProjectData(activeName);
            const id = "cp-ai-" + Date.now();
            const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            data.checkpoints = [
                {
                    id,
                    message,
                    time: nowTime,
                    files: JSON.parse(JSON.stringify(projectFiles))
                },
                ...(data.checkpoints || [])
            ].slice(0, 25);
            saveProjectsStore();
            renderGithubPopover();
            return id;
        },
        restoreCheckpoint: (checkpointId) => {
            if (window.AIHelperAgent?.isBusy()) {
                showWorkspaceToast("Wait for AI Agent to finish before restoring a checkpoint.");
                return false;
            }
            const activeName = getActiveProjectName();
            if (!activeName) return false;
            const data = ensureProjectData(activeName);
            if (!data) return false;
            const cp = (data.checkpoints || []).find((c) => c.id === checkpointId);
            if (!cp || !cp.files) return false;

            projectFiles.length = 0;
            cp.files.forEach((f) => projectFiles.push({ ...f }));
            refreshWorkspaceAfterAgentEdit();
            showWorkspaceToast(`Restored: ${cp.message}`);
            return true;
        },
        getChatHistory: () => {
            const activeName = getActiveProjectName();
            if (!activeName) return [];
            const data = ensureProjectData(activeName);
            return Array.isArray(data.chat) ? data.chat : [];
        },
        appendChatEntry: (entry) => {
            const activeName = getActiveProjectName();
            if (!activeName) return;
            const data = ensureProjectData(activeName);
            if (!Array.isArray(data.chat)) data.chat = [];
            data.chat.push({
                id: "msg-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
                timestamp: Date.now(),
                ...entry
            });
            if (data.chat.length > 80) {
                data.chat = data.chat.slice(-80);
            }
            saveProjectsStore();
        }
    };
}