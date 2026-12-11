(function () {
  const page = document.body.getAttribute('data-page');

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function joinUrl(base, file) {
    if (!file) return '';
    if (/^https?:\/\//i.test(file)) return file;
    if (!base) return file;
    return base.replace(/\/+$/, '') + '/' + file.replace(/^\/+/, '');
  }

  async function fetchJson(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  /* ===================== HOME PAGE ===================== */
  async function initHome() {
    const grid = document.getElementById('shelfGrid');
    const countAll = document.getElementById('countAll');
    const filterBar = document.getElementById('filterBar');

    try {
      const data = await fetchJson('data/books.json');
      const books = Array.isArray(data.books) ? data.books : [];
      if (countAll) countAll.textContent = '(' + books.length + ')';

      function render(filter) {
        const list = books.filter((b) => {
          if (filter === 'audiobook') return !!b.hasAudiobook;
          if (filter === 'ebook') return !!b.hasPdf || !!b.hasReader;
          return true;
        });

        if (!list.length) {
          grid.innerHTML = '<div class="loading-tip">该分类下暂无作品，敬请期待更新。</div>';
          return;
        }

        grid.innerHTML = list.map((b) => {
          const badges = (b.badges || [])
            .map((t, idx) => `<span class="seal${idx > 0 ? ' outline' : ''}">${esc(t)}</span>`)
            .join('');
          const detailHref = 'book.html?id=' + encodeURIComponent(b.id);
          const primaryLabel = b.hasAudiobook ? '在线收听 / 详情' : '查看详情 / 阅读';
          const pdfBtn = b.pdfUrl
            ? `<a class="btn-pdf outline" href="${esc(b.pdfUrl)}" target="_blank" rel="noopener">在线阅读 PDF</a>`
            : '';
          const readerBtn = b.hasReader
            ? `<a class="btn-pdf outline" href="reader.html?id=${encodeURIComponent(b.id)}&ch=0">网页分章直读</a>`
            : '';
          return `
            <article class="book-card">
              <a class="book-cover-link" href="${detailHref}">
                <img class="book-cover" src="${esc(b.cover)}" alt="${esc(b.title)}封面" loading="lazy">
              </a>
              <div class="book-body">
                <div>
                  <div class="book-title-row">
                    <h2 class="book-title"><a href="${detailHref}">${esc(b.title)}</a></h2>
                    ${badges}
                  </div>
                  <div class="book-meta">${esc(b.author || '萧风 著')} · ${esc(b.stats || '')}</div>
                  <p class="book-summary">${esc(b.summary || '')}</p>
                </div>
                <div class="book-actions">
                  <a class="btn-pdf" href="${detailHref}">${primaryLabel}</a>
                  ${readerBtn}
                  ${pdfBtn}
                </div>
              </div>
            </article>
          `;
        }).join('');
      }

      render('all');

      if (filterBar) {
        filterBar.addEventListener('click', (e) => {
          const btn = e.target.closest('.filter-btn');
          if (!btn) return;
          filterBar.querySelectorAll('.filter-btn').forEach((el) => el.classList.remove('active'));
          btn.classList.add('active');
          render(btn.getAttribute('data-filter') || 'all');
        });
      }
    } catch (err) {
      grid.innerHTML = '<div class="error-tip">书目加载失败，请刷新重试。</div>';
    }
  }

  /* ===================== BOOK DETAIL PAGE ===================== */
  async function initBook() {
    const container = document.getElementById('bookContainer');
    const navTitle = document.getElementById('navBookTitle');
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');

    if (!id) {
      container.innerHTML = '<div class="error-tip">未指定作品编号。<a href="index.html">返回书架</a></div>';
      return;
    }

    try {
      const book = await fetchJson('books/' + encodeURIComponent(id) + '/book.json');
      document.title = `《${book.title}》 · 萧风书房`;
      if (navTitle) navTitle.textContent = book.title;

      const coverSrc = book.cover || ('books/' + encodeURIComponent(id) + '/cover.jpg');
      const audioBase = book.audioBaseUrl || '';
      const pdfHref = book.pdfUrl ? joinUrl(audioBase, book.pdfUrl) : '';
      const pdfDownload = book.pdfDownloadName || (book.title + '.pdf');

      const badgesHtml = (book.badges || [])
        .map((t, i) => `<span class="seal${i > 0 ? ' outline' : ''}">${esc(t)}</span>`)
        .join(' ');

      const actions = [];
      if (book.readerChapters && book.readerChapters.length) {
        actions.push(`<a class="btn-pdf" href="reader.html?id=${encodeURIComponent(id)}&ch=0">网页分章直读</a>`);
      }
      if (pdfHref) {
        actions.push(`<a class="btn-pdf" href="${esc(pdfHref)}" target="_blank" rel="noopener">在线阅读全本 PDF</a>`);
        actions.push(`<a class="btn-pdf outline" href="${esc(pdfHref)}" download="${esc(pdfDownload)}">下载全本 PDF</a>`);
      }

      const heroHtml = `
        <section class="hero">
          <img src="${esc(coverSrc)}" alt="${esc(book.title)}封面">
          <div>
            <h1>${esc(book.title)}</h1>
            <div class="author">${esc(book.author || '萧风 著')} ${badgesHtml}</div>
            ${(book.statsLines || []).map((line) => `<div class="stats">${line}</div>`).join('')}
            ${actions.length ? `<div class="hero-actions">${actions.join('')}</div>` : ''}
          </div>
        </section>
      `;

      // Flatten episodes across parts
      const parts = Array.isArray(book.parts) ? book.parts : [];
      const flatEpisodes = [];
      let partsHtml = '';

      if (parts.length) {
        partsHtml = parts.map((part) => {
          const epsHtml = (part.episodes || []).map((ep) => {
            const idx = flatEpisodes.length;
            const fullSrc = joinUrl(audioBase, ep.src);
            const fullTitle = `${ep.num} · ${ep.title}`;
            flatEpisodes.push({ idx, num: ep.num, title: ep.title, fullTitle, src: fullSrc, dur: ep.dur || '' });
            return `
              <li class="ep-item${idx === 0 ? ' active' : ''}" data-idx="${idx}">
                <div class="ep-left">
                  <span class="ep-num">${esc(ep.num)}</span>
                  <span class="ep-title">${esc(ep.title)}</span>
                </div>
                <span class="ep-dur">${esc(ep.dur || '')}</span>
              </li>
            `;
          }).join('');
          return `
            <section class="part-block">
              <div class="part-header">${esc(part.header)}</div>
              <ul class="ep-list">${epsHtml}</ul>
            </section>
          `;
        }).join('');
      }

      let playerHtml = '';
      if (flatEpisodes.length) {
        playerHtml = `
          <div class="player-bar">
            <div class="now-row">
              <div class="now-title" id="nowTitle">正在点播：${esc(flatEpisodes[0].fullTitle)}</div>
              <div class="ctrls">
                <button class="ctrl" type="button" id="prevEpBtn">上一集</button>
                <button class="ctrl" type="button" id="nextEpBtn">下一集</button>
                <select class="speed" id="speedSel" aria-label="播放倍速">
                  <option value="0.85">0.85x</option>
                  <option value="1" selected>1.0x</option>
                  <option value="1.15">1.15x</option>
                  <option value="1.25">1.25x</option>
                  <option value="1.5">1.5x</option>
                </select>
              </div>
            </div>
            <audio id="audioPlayer" controls preload="metadata" src="${esc(flatEpisodes[0].src)}"></audio>
            <div class="resume-tip" id="resumeTip"></div>
          </div>
        `;
      }

      container.innerHTML = heroHtml + playerHtml + partsHtml;

      if (flatEpisodes.length) {
        setupAudioPlayer(id, book, coverSrc, flatEpisodes);
      }
    } catch (err) {
      container.innerHTML = '<div class="error-tip">未找到该作品或配置加载失败。<a href="index.html">返回书架</a></div>';
    }
  }

  function setupAudioPlayer(bookId, book, coverSrc, episodes) {
    const STORAGE_KEY = 'xiaofeng_audio_progress_' + bookId;
    const items = Array.from(document.querySelectorAll('.ep-item'));
    const player = document.getElementById('audioPlayer');
    const nowTitle = document.getElementById('nowTitle');
    const speedSel = document.getElementById('speedSel');
    const resumeTip = document.getElementById('resumeTip');
    const prevBtn = document.getElementById('prevEpBtn');
    const nextBtn = document.getElementById('nextEpBtn');
    let curIdx = 0;

    function updateMediaSession(title) {
      if ('mediaSession' in navigator) {
        const absCover = new URL(coverSrc, window.location.href).href;
        navigator.mediaSession.metadata = new MediaMetadata({
          title: title,
          artist: (book.author || '萧风') + ' · ' + book.title,
          album: book.title,
          artwork: [{ src: absCover, sizes: '800x1131', type: 'image/jpeg' }]
        });
        navigator.mediaSession.setActionHandler('previoustrack', () => stepEp(-1));
        navigator.mediaSession.setActionHandler('nexttrack', () => stepEp(1));
      }
    }

    function playIdx(idx, autoPlay, seekSec) {
      if (idx < 0 || idx >= episodes.length) return;
      items.forEach((el) => el.classList.remove('active'));
      if (items[idx]) items[idx].classList.add('active');
      curIdx = idx;
      const ep = episodes[idx];
      player.src = ep.src;
      player.playbackRate = parseFloat(speedSel.value || '1');
      nowTitle.textContent = '正在点播：' + ep.fullTitle;
      updateMediaSession(ep.fullTitle);
      if (seekSec && seekSec > 3) {
        player.addEventListener('loadedmetadata', function onMeta() {
          player.removeEventListener('loadedmetadata', onMeta);
          if (seekSec < player.duration - 2) player.currentTime = seekSec;
        });
      }
      if (autoPlay) player.play().catch(() => {});
    }

    function stepEp(delta) {
      const next = curIdx + delta;
      if (next >= 0 && next < episodes.length) {
        playIdx(next, true, 0);
        if (items[next]) items[next].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    items.forEach((el) => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.getAttribute('data-idx'), 10);
        playIdx(idx, true, 0);
      });
    });

    if (prevBtn) prevBtn.addEventListener('click', () => stepEp(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => stepEp(1));
    if (speedSel) {
      speedSel.addEventListener('change', () => {
        player.playbackRate = parseFloat(speedSel.value || '1');
      });
    }

    player.addEventListener('ended', () => {
      if (curIdx + 1 < episodes.length) stepEp(1);
    });

    let lastSaved = 0;
    player.addEventListener('timeupdate', () => {
      const now = Date.now();
      if (now - lastSaved > 3000) {
        lastSaved = now;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify({
            idx: curIdx,
            time: Math.floor(player.currentTime || 0)
          }));
        } catch (e) {}
      }
    });

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && typeof saved.idx === 'number' && saved.idx >= 0 && saved.idx < episodes.length) {
        playIdx(saved.idx, false, saved.time || 0);
        const mins = Math.floor((saved.time || 0) / 60);
        const secs = String((saved.time || 0) % 60).padStart(2, '0');
        resumeTip.textContent = `已自动定位到上次收听进度：${episodes[saved.idx].fullTitle}（${mins}:${secs}），点击播放键即可续听`;
        resumeTip.style.display = 'block';
      } else {
        updateMediaSession(episodes[0].fullTitle);
      }
    } catch (e) {}
  }

  /* ===================== READER PAGE ===================== */
  async function initReader() {
    const container = document.getElementById('readerContainer');
    const pager = document.getElementById('readerPager');
    const backLink = document.getElementById('readerBackBook');
    const chapSelect = document.getElementById('chapSelect');
    const prevBtn = document.getElementById('prevChapBtn');
    const nextBtn = document.getElementById('nextChapBtn');
    const fontDown = document.getElementById('fontDown');
    const fontUp = document.getElementById('fontUp');
    const themeToggle = document.getElementById('themeToggle');

    let fontSize = parseInt(localStorage.getItem('xiaofeng_reader_font') || '18', 10);
    container.style.setProperty('--reader-size', fontSize + 'px');
    if (localStorage.getItem('xiaofeng_reader_theme') === 'dark') {
      document.body.classList.add('theme-dark');
      if (themeToggle) themeToggle.textContent = '日间';
    }

    if (fontDown) fontDown.addEventListener('click', () => {
      fontSize = Math.max(14, fontSize - 2);
      container.style.setProperty('--reader-size', fontSize + 'px');
      localStorage.setItem('xiaofeng_reader_font', String(fontSize));
    });
    if (fontUp) fontUp.addEventListener('click', () => {
      fontSize = Math.min(26, fontSize + 2);
      container.style.setProperty('--reader-size', fontSize + 'px');
      localStorage.setItem('xiaofeng_reader_font', String(fontSize));
    });
    if (themeToggle) themeToggle.addEventListener('click', () => {
      const dark = document.body.classList.toggle('theme-dark');
      themeToggle.textContent = dark ? '日间' : '夜间';
      localStorage.setItem('xiaofeng_reader_theme', dark ? 'dark' : 'light');
    });

    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    let ch = parseInt(params.get('ch') || '0', 10);
    if (!id) {
      container.innerHTML = '<div class="error-tip">未指定作品。<a href="index.html">返回书架</a></div>';
      return;
    }
    if (backLink) backLink.href = 'book.html?id=' + encodeURIComponent(id);

    try {
      const book = await fetchJson('books/' + encodeURIComponent(id) + '/book.json');
      const chapters = book.readerChapters || [];
      if (!chapters.length) {
        container.innerHTML = '<div class="error-tip">该作品暂未配置网页分章文本，请返回作品页查看 PDF 或有声书。</div>';
        return;
      }
      if (ch < 0 || ch >= chapters.length) ch = 0;

      chapSelect.innerHTML = chapters.map((c, i) => `<option value="${i}">${esc(c.title)}</option>`).join('');
      pager.style.display = 'flex';

      async function loadChapter(index) {
        ch = index;
        chapSelect.value = String(ch);
        prevBtn.disabled = ch <= 0;
        nextBtn.disabled = ch >= chapters.length - 1;
        const item = chapters[ch];
        document.title = `${item.title} · 《${book.title}》`;
        container.innerHTML = '<div class="loading-tip">正在加载章节……</div>';
        const res = await fetch(joinUrl('books/' + encodeURIComponent(id), item.file), { cache: 'no-cache' });
        const md = await res.text();
        const lines = md.split(/\r?\n/);
        let heading = item.title;
        const htmlParts = [];
        for (const raw of lines) {
          const t = raw.trim();
          if (!t) continue;
          if (/^#{1,3}\s+/.test(t)) {
            heading = t.replace(/^#{1,3}\s+/, '');
            continue;
          }
          if (t === '---' || t === '***') {
            htmlParts.push('<div class="scene-break">· · ·</div>');
          } else {
            htmlParts.push(`<p>${esc(t)}</p>`);
          }
        }
        container.innerHTML = `<h2>${esc(heading)}</h2>` + htmlParts.join('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        const nextUrl = `reader.html?id=${encodeURIComponent(id)}&ch=${ch}`;
        history.replaceState(null, '', nextUrl);
      }

      prevBtn.addEventListener('click', () => { if (ch > 0) loadChapter(ch - 1); });
      nextBtn.addEventListener('click', () => { if (ch + 1 < chapters.length) loadChapter(ch + 1); });
      chapSelect.addEventListener('change', () => loadChapter(parseInt(chapSelect.value, 10)));
      loadChapter(ch);
    } catch (err) {
      container.innerHTML = '<div class="error-tip">章节加载失败，请稍后重试。</div>';
    }
  }

  if (page === 'home') initHome();
  else if (page === 'book') initBook();
  else if (page === 'reader') initReader();
})();
