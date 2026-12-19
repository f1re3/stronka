/* Copyright (c) 2026 [Daniel Sobiech]. All rights reserved. */
/* =========================================================
   AI Helper — Home Page Interactive Modules (home.js)
   ========================================================= */

(function initHomeInteractions() {
  // --- 1. Hero Mini Code Window Tabs ---
  const heroTabs = document.querySelectorAll('.preview-tab');
  const heroCodePane = document.getElementById('hero-code-pane');

  const snippets = {
    html: [
      '<span class="ck-tag">&lt;!DOCTYPE html&gt;</span>',
      '<span class="ck-tag">&lt;html</span> <span class="ck-attr">lang</span>=<span class="ck-str">"en"</span><span class="ck-tag">&gt;</span>',
      '  <span class="ck-tag">&lt;head&gt;</span>',
      '    <span class="ck-tag">&lt;meta</span> <span class="ck-attr">charset</span>=<span class="ck-str">"UTF-8"</span><span class="ck-tag">&gt;</span>',
      '    <span class="ck-tag">&lt;meta</span> <span class="ck-attr">name</span>=<span class="ck-str">"viewport"</span><span class="ck-tag">&gt;</span>',
      '    <span class="ck-tag">&lt;link</span> <span class="ck-attr">rel</span>=<span class="ck-str">"stylesheet"</span> <span class="ck-attr">href</span>=<span class="ck-str">"style.css"</span><span class="ck-tag">&gt;</span>',
      '  <span class="ck-tag">&lt;/head&gt;</span>',
      '  <span class="ck-tag">&lt;body&gt;</span>',
      '    <span class="ck-tag">&lt;main</span> <span class="ck-attr">class</span>=<span class="ck-str">"workspace"</span><span class="ck-tag">&gt;</span>',
      '      <span class="ck-tag">&lt;button&gt;</span>Launch<span class="ck-tag">&lt;/button&gt;</span>',
      '    <span class="ck-tag">&lt;/main&gt;</span>',
      '  <span class="ck-tag">&lt;/body&gt;</span>'
    ],
    css: [
      '<span class="ck-tag">.workspace</span> {',
      '  <span class="ck-prop">display</span>: <span class="ck-val">grid</span>;',
      '  <span class="ck-prop">background</span>: <span class="ck-str">#09090b</span>;',
      '  <span class="ck-prop">border</span>: <span class="ck-val">1px solid #27272e</span>;',
      '  <span class="ck-prop">border-radius</span>: <span class="ck-val">10px</span>;',
      '}',
      '',
      '<span class="ck-tag">.workspace button</span> {',
      '  <span class="ck-prop">background</span>: <span class="ck-str">#fafafa</span>;',
      '  <span class="ck-prop">color</span>: <span class="ck-str">#09090b</span>;',
      '  <span class="ck-prop">font-weight</span>: <span class="ck-val">600</span>;',
      '}'
    ]
  };

  function renderHeroSnippet(key) {
    if (!heroCodePane) return;
    const lines = snippets[key] || snippets.html;
    heroCodePane.innerHTML = lines
      .map((line, idx) => `<div class="code-line"><span class="code-ln">${idx + 1}</span><span>${line}</span></div>`)
      .join('');
  }

  if (heroCodePane) {
    renderHeroSnippet('html');
    heroTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.snippet;
        if (!target) return;
        heroTabs.forEach((t) => {
          t.classList.remove('active');
          t.setAttribute('aria-pressed', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-pressed', 'true');
        renderHeroSnippet(target);
      });
    });
  }

  // --- 2. Subscription Billing Toggle (Monthly / Yearly) ---
  const billingBtns = document.querySelectorAll('.billing-opt');
  const proPriceEl = document.getElementById('price-pro');
  const proPeriodEl = document.getElementById('period-pro');
  const proNoteEl = document.getElementById('note-pro');
  const teamPriceEl = document.getElementById('price-team');
  const teamPeriodEl = document.getElementById('period-team');
  const teamNoteEl = document.getElementById('note-team');

  billingBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cycle = btn.dataset.cycle;
      billingBtns.forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');

      if (cycle === 'yearly') {
        if (proPriceEl) proPriceEl.textContent = '$180';
        if (proPeriodEl) proPeriodEl.textContent = '/ yr';
        if (proNoteEl) proNoteEl.textContent = '$15 / mo · Save 20%';

        if (teamPriceEl) teamPriceEl.textContent = '$468';
        if (teamPeriodEl) teamPeriodEl.textContent = '/ yr';
        if (teamNoteEl) teamNoteEl.textContent = '$39 / mo · Save 20%';
      } else {
        if (proPriceEl) proPriceEl.textContent = '$19';
        if (proPeriodEl) proPeriodEl.textContent = '/ mo';
        if (proNoteEl) proNoteEl.textContent = 'or $180 / yr ($15 / mo)';

        if (teamPriceEl) teamPriceEl.textContent = '$49';
        if (teamPeriodEl) teamPeriodEl.textContent = '/ mo';
        if (teamNoteEl) teamNoteEl.textContent = 'or $468 / yr ($39 / mo)';
      }
    });
  });

  // Feedback na przycisku Enterprise (bez nadpisywania etykiety przy szybkim klikaniu)
  const upgradeTeamBtn = document.getElementById('upgrade-team-btn');
  if (upgradeTeamBtn) {
    const defaultTeamLabel = upgradeTeamBtn.textContent;
    let teamResetTimer = null;
    upgradeTeamBtn.addEventListener('click', () => {
      clearTimeout(teamResetTimer);
      upgradeTeamBtn.textContent = 'Sales Contact Demo Ready';
      teamResetTimer = setTimeout(() => {
        upgradeTeamBtn.textContent = defaultTeamLabel;
      }, 2000);
    });
  }
})();