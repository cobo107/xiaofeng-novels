(function () {
  const SUPABASE_URL = "https://uadsmazpdckonoeckala.supabase.co";
  const SUPABASE_KEY = "sb_publishable_HSeNc5MZitY5hIz3jXgXOQ_-0qZRhay";
  const ADMIN_KEY = "xiaofeng_admin_secret";
  const VISITOR_KEY = "xiaofeng_visitor_id";
  const page = document.body.getAttribute("data-page") || "";
  const params = new URLSearchParams(window.location.search);
  const currentBookId = params.get("id") || "";

  let cachedStats = null;

  function getAdminPass() {
    try {
      return localStorage.getItem(ADMIN_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function setAdminPass(p) {
    try {
      if (p) localStorage.setItem(ADMIN_KEY, p);
      else localStorage.removeItem(ADMIN_KEY);
    } catch (e) {}
  }

  function getVisitorId() {
    try {
      let vid = localStorage.getItem(VISITOR_KEY);
      if (!vid) {
        vid =
          (typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : Math.random().toString(36).slice(2) + Date.now().toString(36));
        localStorage.setItem(VISITOR_KEY, vid);
      }
      return vid;
    } catch (e) {
      return "anon-" + Math.random().toString(36).slice(2, 10);
    }
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function rpc(fnName, payload) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
      body: JSON.stringify(payload || {}),
      keepalive: fnName === "record_hit",
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  /* ===================== SILENT HIT TRACKER ===================== */
  function sendHit(kind, bookId, target) {
    // Automatically exclude owner's own visits & listens when logged in
    if (getAdminPass()) return;
    rpc("record_hit", {
      p_kind: kind,
      p_book_id: bookId || "",
      p_target: target || "",
      p_visitor_id: getVisitorId(),
    }).catch(() => {});
  }

  // Record page view once per load
  if (page === "home") {
    sendHit("home", "");
  } else if (page === "book" && currentBookId) {
    sendHit("book", currentBookId);
  } else if (page === "reader" && currentBookId) {
    sendHit("reader", currentBookId);
  }

  // Track audio playback (once per episode src per page load)
  const playedSrcs = new Set();
  function bindAudioTracker() {
    const audio = document.getElementById("audioPlayer");
    if (!audio || audio.dataset.statsBound) return;
    audio.dataset.statsBound = "1";
    audio.addEventListener("play", () => {
      const src = audio.currentSrc || audio.src || "";
      if (!src || playedSrcs.has(src)) return;
      playedSrcs.add(src);
      sendHit("play", currentBookId, src.split("/").pop() || "");
    });
  }

  /* ===================== ADMIN LOGIN MODAL ===================== */
  function openLoginModal() {
    let modal = document.getElementById("xfAdminModal");
    if (modal) {
      modal.classList.add("open");
      const inp = modal.querySelector("input");
      if (inp) {
        inp.value = "";
        setTimeout(() => inp.focus(), 50);
      }
      return;
    }

    modal = document.createElement("div");
    modal.id = "xfAdminModal";
    modal.className = "xf-modal open";
    modal.innerHTML = `
      <div class="xf-modal-card" role="dialog" aria-modal="true" aria-label="站长登录">
        <div class="xf-modal-head">
          <span>站长统计登录</span>
          <button type="button" class="xf-modal-close" aria-label="关闭">×</button>
        </div>
        <p class="xf-modal-tip">仅站长本人登录后可见全站与各书浏览数据，且自动排除本人访问。</p>
        <form id="xfLoginForm">
          <input type="password" id="xfPwdInput" class="xf-input" placeholder="请输入站长密码" autocomplete="current-password" required>
          <div class="xf-modal-err" id="xfLoginErr"></div>
          <div class="xf-modal-actions">
            <button type="submit" class="btn-pdf" id="xfLoginSubmit">登录查看统计</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    const closeBtn = modal.querySelector(".xf-modal-close");
    const form = modal.querySelector("#xfLoginForm");
    const inp = modal.querySelector("#xfPwdInput");
    const errEl = modal.querySelector("#xfLoginErr");
    const submitBtn = modal.querySelector("#xfLoginSubmit");

    function close() {
      modal.classList.remove("open");
    }
    closeBtn.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.textContent = "";
      submitBtn.disabled = true;
      submitBtn.textContent = "验证中……";
      try {
        const pwd = inp.value;
        const r = await rpc("get_admin_stats", { p_password: pwd });
        if (!r.ok || !r.data || !r.data.site) {
          errEl.textContent = r.status === 400 || r.status === 401 || r.status === 403 ? "密码错误，请重试" : "服务响应异常，请稍后重试";
          return;
        }
        setAdminPass(pwd);
        cachedStats = r.data;
        close();
        updateFooterEntry();
        renderHomeStats(cachedStats);
        renderBookPageStats(cachedStats);
      } catch (err) {
        errEl.textContent = "网络异常，请稍后重试";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "登录查看统计";
      }
    });

    setTimeout(() => inp.focus(), 50);
  }

  /* ===================== ADMIN STATS RENDERER ===================== */
  async function fetchStats() {
    const pwd = getAdminPass();
    if (!pwd) return null;
    const r = await rpc("get_admin_stats", { p_password: pwd });
    if (!r.ok || !r.data || !r.data.site) {
      setAdminPass("");
      cachedStats = null;
      removeStatsUI();
      updateFooterEntry();
      return null;
    }
    return r.data;
  }

  function removeStatsUI() {
    document.querySelectorAll(".xf-stats-panel, .xf-book-stats-pill, .xf-hero-stats").forEach((el) => el.remove());
  }

  function renderHomeStats(stats) {
    if (!stats || page !== "home") return;
    const main = document.querySelector("main");
    if (!main) return;

    let panel = document.getElementById("xfHomeStatsPanel");
    if (!panel) {
      panel = document.createElement("section");
      panel.id = "xfHomeStatsPanel";
      panel.className = "xf-stats-panel";
      main.insertBefore(panel, main.firstChild);
    }

    const s = stats.site || {};
    const daily = Array.isArray(stats.daily) ? stats.daily : [];
    const maxPv = Math.max(1, ...daily.map((d) => d.pv || 0));
    const barsHtml = daily
      .map((d) => {
        const pct = Math.max(6, Math.round(((d.pv || 0) / maxPv) * 100));
        const label = (d.day || "").slice(5);
        return `
          <div class="xf-bar-col" title="${esc(d.day)}：浏览 ${d.pv} / 访客 ${d.uv}">
            <div class="xf-bar-val">${d.pv}</div>
            <div class="xf-bar-track"><div class="xf-bar-fill" style="height:${pct}%"></div></div>
            <div class="xf-bar-day">${esc(label)}</div>
          </div>
        `;
      })
      .join("");

    panel.innerHTML = `
      <div class="xf-stats-head">
        <div class="xf-stats-title">
          <span class="seal">站长私密统计</span>
          <span class="xf-stats-note">仅你登录可见 · 已自动排除本人访问</span>
        </div>
        <div class="xf-stats-btns">
          <button type="button" class="ctrl" id="xfRefreshStats">刷新</button>
          <button type="button" class="ctrl" id="xfLogoutBtn">退出站长</button>
        </div>
      </div>
      <div class="xf-kpi-grid">
        <div class="xf-kpi"><div class="xf-kpi-label">全站累计浏览 (PV)</div><div class="xf-kpi-num">${s.total_pv || 0}</div><div class="xf-kpi-sub">今日 +${s.today_pv || 0}</div></div>
        <div class="xf-kpi"><div class="xf-kpi-label">独立访客 (UV)</div><div class="xf-kpi-num">${s.total_uv || 0}</div><div class="xf-kpi-sub">今日 +${s.today_uv || 0}</div></div>
        <div class="xf-kpi"><div class="xf-kpi-label">有声书播放</div><div class="xf-kpi-num">${s.total_plays || 0}</div><div class="xf-kpi-sub">今日 +${s.today_plays || 0}</div></div>
        <div class="xf-kpi"><div class="xf-kpi-label">近 7 日访问</div><div class="xf-kpi-num">${s.last7_pv || 0}</div><div class="xf-kpi-sub">${s.last7_uv || 0} 位访客</div></div>
      </div>
      <div class="xf-trend-wrap">
        <div class="xf-trend-label">近 7 日趋势（北京时间，截至 ${esc(stats.today || "")}）</div>
        <div class="xf-bars">${barsHtml}</div>
      </div>
    `;

    panel.querySelector("#xfRefreshStats")?.addEventListener("click", () => refreshStats());
    panel.querySelector("#xfLogoutBtn")?.addEventListener("click", () => {
      setAdminPass("");
      cachedStats = null;
      removeStatsUI();
      updateFooterEntry();
    });

    decorateBookCards(stats);
  }

  function decorateBookCards(stats) {
    if (!stats || page !== "home") return;
    const booksMap = stats.books || {};
    document.querySelectorAll(".book-card").forEach((card) => {
      const link = card.querySelector('a[href*="book.html?id="]');
      if (!link) return;
      const m = link.getAttribute("href").match(/[?&]id=([^&]+)/);
      if (!m) return;
      const bid = decodeURIComponent(m[1]);
      const b = booksMap[bid] || { book_pv: 0, reader_pv: 0, play_count: 0, total_pv: 0, total_uv: 0, today_pv: 0 };

      let pill = card.querySelector(".xf-book-stats-pill");
      if (!pill) {
        pill = document.createElement("div");
        pill.className = "xf-book-stats-pill";
        const body = card.querySelector(".book-body > div");
        if (body) body.appendChild(pill);
      }
      pill.innerHTML = `
        <span>总览 <strong>${b.total_pv}</strong>（今日 +${b.today_pv}）</span>
        <span>访客 <strong>${b.total_uv}</strong></span>
        <span>详情 <strong>${b.book_pv}</strong></span>
        <span>阅读 <strong>${b.reader_pv}</strong></span>
        <span>播放 <strong>${b.play_count}</strong></span>
      `;
    });
  }

  function renderBookPageStats(stats) {
    if (!stats || page !== "book" || !currentBookId) return;
    const hero = document.querySelector("#bookContainer .hero");
    if (!hero) return;
    const b = (stats.books && stats.books[currentBookId]) || {
      book_pv: 0,
      reader_pv: 0,
      play_count: 0,
      total_pv: 0,
      total_uv: 0,
      today_pv: 0,
    };

    let bar = document.getElementById("xfHeroStats");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "xfHeroStats";
      bar.className = "xf-hero-stats";
      hero.insertAdjacentElement("afterend", bar);
    }
    bar.innerHTML = `
      <div class="xf-hero-stats-left">
        <span class="seal">本书私密统计</span>
        <span>总浏览 <strong>${b.total_pv}</strong>（今日 +${b.today_pv}）</span>
        <span>独立访客 <strong>${b.total_uv}</strong></span>
        <span>详情页 <strong>${b.book_pv}</strong></span>
        <span>网页直读 <strong>${b.reader_pv}</strong></span>
        <span>音频播放 <strong>${b.play_count}</strong></span>
      </div>
      <button type="button" class="ctrl" id="xfBookLogout">退出站长</button>
    `;
    bar.querySelector("#xfBookLogout")?.addEventListener("click", () => {
      setAdminPass("");
      cachedStats = null;
      removeStatsUI();
      updateFooterEntry();
    });
  }

  async function refreshStats() {
    try {
      const stats = await fetchStats();
      cachedStats = stats;
      updateFooterEntry();
      if (!stats) return;
      renderHomeStats(stats);
      renderBookPageStats(stats);
    } catch (e) {}
  }

  /* ===================== SUBTLE FOOTER ENTRY ===================== */
  function updateFooterEntry() {
    const footer = document.querySelector(".site-footer");
    if (!footer) return;
    let btn = document.getElementById("xfAdminTrigger");
    if (!btn) {
      const sub = footer.querySelector(".footer-sub") || footer.lastElementChild || footer;
      const sep = document.createTextNode(" · ");
      btn = document.createElement("button");
      btn.id = "xfAdminTrigger";
      btn.type = "button";
      btn.className = "xf-admin-link";
      btn.addEventListener("click", () => {
        if (getAdminPass()) {
          refreshStats();
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          openLoginModal();
        }
      });
      sub.appendChild(sep);
      sub.appendChild(btn);
    }
    btn.textContent = getAdminPass() ? "站长已登录" : "站长";
  }

  /* ===================== OBSERVE DYNAMIC RENDERS ===================== */
  const grid = document.getElementById("shelfGrid");
  if (grid) {
    new MutationObserver(() => {
      if (cachedStats) decorateBookCards(cachedStats);
    }).observe(grid, { childList: true });
  }

  const bookContainer = document.getElementById("bookContainer");
  if (bookContainer) {
    new MutationObserver(() => {
      bindAudioTracker();
      if (cachedStats) renderBookPageStats(cachedStats);
    }).observe(bookContainer, { childList: true });
  }

  updateFooterEntry();
  bindAudioTracker();

  if (getAdminPass()) {
    refreshStats();
  } else if (params.has("admin")) {
    openLoginModal();
  }
})();
