(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const m = location.pathname.match(/^\/thiep\/([^/]+)/);
  const slug = m ? decodeURIComponent(m[1]) : null;
  const sideParam = new URLSearchParams(location.search).get('side');

  let data = null;
  const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  function parseDate(s) { const d = s ? new Date(s) : null; return d && !isNaN(d) ? d : null; }
  const pad = n => String(n).padStart(2, '0');
  const fmtTime = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const fmtLong = d => `${WEEKDAYS[d.getDay()]}, ngày ${pad(d.getDate())} tháng ${pad(d.getMonth() + 1)} năm ${d.getFullYear()}`;
  const fmtShort = d => `${pad(d.getDate())} . ${pad(d.getMonth() + 1)} . ${d.getFullYear()}`;

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function setBg(el, url, fallback) {
    if (url) { el.style.backgroundImage = `url("${url.replace(/"/g, '%22')}")`; el.textContent = ''; }
    else el.textContent = fallback || '';
  }

  function mapSrc(v) {
    const link = (v.mapLink || '').trim();
    const iframe = link.match(/src=["']([^"']+)["']/);
    if (iframe) return iframe[1];
    if (/google\.[^/]+\/maps\/embed/.test(link)) return link;
    const q = [v.place, v.address].filter(Boolean).join(', ');
    return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=16&output=embed`;
  }
  function mapHref(v) {
    const link = (v.mapLink || '').trim();
    if (link && !/<iframe/i.test(link) && !/\/maps\/embed/.test(link)) return link;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([v.place, v.address].filter(Boolean).join(', '))}`;
  }

  /* ---------------- Render ---------------- */
  function render() {
    const s = data.settings;
    document.title = `${s.title || 'Thiệp Mời Cưới'} · ${s.groomName} & ${s.brideName}`;
    $$('[data-f]').forEach(el => { el.textContent = s[el.dataset.f] ?? ''; });

    const guestName = data.guest ? data.guest.name : 'Quý khách';
    $('#coverTo').innerHTML = data.guest ? `Trân trọng kính mời<strong>${esc(guestName)}</strong>` : 'Trân trọng kính mời quý khách';
    $('#guestName').textContent = guestName;

    const wd = parseDate(s.weddingDate);
    $('#heroDate').textContent = wd ? fmtShort(wd) : '';
    setBg($('#coverPhoto'), s.coverPhoto, `${s.groomName[0] || ''} & ${s.brideName[0] || ''}`);

    // Gia đình
    const fam = (f) => `
      <h3>${esc(f.label)}</h3>
      ${f.father ? `<p>${esc(f.father)}</p>` : ''}
      ${f.mother ? `<p>${esc(f.mother)}</p>` : ''}
      ${f.address ? `<p class="addr">${esc(f.address)}</p>` : ''}`;
    $('#famGroom').innerHTML = fam(s.groomFamily);
    $('#famBride').innerHTML = fam(s.brideFamily);

    // Địa điểm theo bên khách
    const v = data.venue || {};
    $('#ceremonyName').textContent = v.ceremonyName || 'Lễ Thành Hôn';
    $('#venuePlace').textContent = v.place || '';
    $('#venueAddress').textContent = v.address || '';
    const vt = parseDate(v.time) || wd;
    $('#venueTime').textContent = vt ? fmtTime(vt) : '';
    $('#venueDate').textContent = vt ? fmtLong(vt) : '';
    $('#mapFrame').src = mapSrc(v);
    $('#mapBtn').href = mapHref(v);
    startCountdown(vt);

    // Thông điệp + ảnh
    $('#storyList').innerHTML = data.stories.map(st => `
      <article class="story reveal ${st.image ? '' : 'no-photo'}">
        ${st.image ? `<div class="story-photo"><img src="${esc(st.image)}" alt="Ảnh cưới" loading="lazy"></div>` : ''}
        ${st.message || st.author ? `<div class="story-msg">
          ${st.message ? `<p>${esc(st.message)}</p>` : ''}
          ${st.author ? `<div class="author">${esc(st.author)}</div>` : ''}
        </div>` : ''}
      </article>`).join('');
    $('.stories').hidden = !data.stories.length;

    // Timeline
    $('#timeline').innerHTML = data.timeline.map(t => `
      <li class="reveal"><div class="t-time">${esc(t.time)}</div>
      <div><div class="t-title">${esc(t.title)}</div>${t.desc ? `<div class="t-desc">${esc(t.desc)}</div>` : ''}</div></li>`).join('');
    $('.timeline-sec').hidden = !data.timeline.length;

    // RSVP
    if (!data.guest) { $('#rsvpForm').hidden = true; $('#rsvpNoGuest').hidden = false; }
    else if (data.rsvp) {
      const f = $('#rsvpForm');
      f.attending.value = data.rsvp.attending ? 'yes' : 'no';
      f.count.value = data.rsvp.count || 1;
      f.note.value = data.rsvp.note || '';
      $('#rsvpHint').textContent = 'Bạn đã xác nhận rồi — có thể cập nhật lại bất cứ lúc nào.';
      toggleCount();
    }

    // Lời chúc
    if (data.guest) $('#wishForm').name.value = data.guest.name;
    renderWishes(data.wishes);
    setHearts(data.hearts);

    // QR
    const qr = (title, q) => `
      <h4>${esc(title)}</h4>
      <div class="qr-img">${q.image ? `<img src="${esc(q.image)}" alt="Mã QR ${esc(title)}" loading="lazy">` : 'Chưa có mã QR'}</div>
      ${q.bank ? `<p>${esc(q.bank)}</p>` : ''}
      ${q.accountName ? `<p>${esc(q.accountName)}</p>` : ''}
      ${q.accountNumber ? `<p class="acc">${esc(q.accountNumber)}</p>
        <button class="btn btn-outline copy-btn" data-copy="${esc(q.accountNumber)}">Sao chép STK</button>` : ''}`;
    $('#qrGroom').innerHTML = qr(`Mừng cưới chú rể`, s.qrGroom || {});
    $('#qrBride').innerHTML = qr(`Mừng cưới cô dâu`, s.qrBride || {});

    // Nhạc
    if (s.music) $('#bgm').src = s.music;
    else $('#musicBtn').hidden = true;

    observeReveal();
  }

  function renderWishes(list) {
    $('#wishList').innerHTML = list.length ? list.map(w => `
      <div class="wish"><div class="w-name">${esc(w.name)}<span class="w-time">${new Date(w.createdAt).toLocaleDateString('vi-VN')}</span></div>
      <p>${esc(w.message)}</p></div>`).join('')
      : '<p class="muted center">Hãy là người đầu tiên gửi lời chúc nhé ♥</p>';
  }

  /* ---------------- Countdown ---------------- */
  let cdTimer;
  function startCountdown(target) {
    const el = $('#countdown');
    clearInterval(cdTimer);
    if (!target) { el.hidden = true; return; }
    const tick = () => {
      const diff = target - Date.now();
      if (diff <= 0) { el.innerHTML = '<p class="script" style="font-size:2rem;margin:0">Hôm nay là ngày vui!</p>'; clearInterval(cdTimer); return; }
      const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24, mi = Math.floor(diff / 6e4) % 60, se = Math.floor(diff / 1e3) % 60;
      el.innerHTML = [[d, 'Ngày'], [h, 'Giờ'], [mi, 'Phút'], [se, 'Giây']].map(([n, l]) => `<div><b>${pad(n)}</b><span>${l}</span></div>`).join('');
    };
    tick();
    cdTimer = setInterval(tick, 1000);
  }

  /* ---------------- Reveal on scroll ---------------- */
  let io;
  function observeReveal() {
    if (!('IntersectionObserver' in window)) { $$('.reveal').forEach(e => e.classList.add('in')); return; }
    io = io || new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { threshold: 0.12 });
    $$('.reveal:not(.in)').forEach(e => io.observe(e));
  }

  /* ---------------- Nhạc ---------------- */
  const audio = $('#bgm');
  function playMusic() {
    if (!audio.src) return;
    audio.play().then(() => $('#musicBtn').classList.add('playing')).catch(() => {});
  }
  $('#musicBtn').addEventListener('click', () => {
    if (audio.paused) playMusic();
    else { audio.pause(); $('#musicBtn').classList.remove('playing'); }
  });

  /* ---------------- Mở thiệp ---------------- */
  $('#openBtn').addEventListener('click', () => {
    $('#app').hidden = false;
    $('#fabs').hidden = false;
    $('#cover').classList.add('closing');
    setTimeout(() => $('#cover').remove(), 900);
    playMusic();
    startPetals();
    observeReveal();
    window.scrollTo(0, 0);
  });

  /* ---------------- Hoa rơi ---------------- */
  function startPetals() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = $('.petals');
    const chars = ['❀', '✿', '❤', '❁'];
    let n = 0;
    const spawn = () => {
      if (document.hidden) return;
      const p = document.createElement('span');
      p.className = 'petal';
      p.textContent = chars[n++ % chars.length];
      const dur = 8 + Math.random() * 7;
      p.style.left = Math.random() * 100 + 'vw';
      p.style.fontSize = 10 + Math.random() * 14 + 'px';
      p.style.animationDuration = dur + 's';
      p.style.setProperty('--drift', (Math.random() * 160 - 80) + 'px');
      p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      box.appendChild(p);
      setTimeout(() => p.remove(), dur * 1000);
    };
    for (let i = 0; i < 6; i++) setTimeout(spawn, i * 400);
    setInterval(spawn, 1300);
  }

  /* ---------------- Thả tim ---------------- */
  let heartTotal = 0, pending = 0, heartTimer;
  function setHearts(n) { heartTotal = n; $$('.heart-count').forEach(e => e.textContent = n > 999 ? (n / 1000).toFixed(1) + 'k' : n); }
  function burst(btn) {
    const r = btn.getBoundingClientRect();
    for (let i = 0; i < 3; i++) {
      const h = document.createElement('span');
      h.className = 'flying-heart';
      h.textContent = '❤';
      h.style.left = r.left + r.width / 2 - 8 + 'px';
      h.style.top = r.top + 'px';
      h.style.fontSize = 14 + Math.random() * 14 + 'px';
      h.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
      h.style.animationDelay = i * 0.08 + 's';
      document.body.appendChild(h);
      setTimeout(() => h.remove(), 1900);
    }
  }
  function onHeart(e) {
    burst(e.currentTarget);
    pending++;
    setHearts(heartTotal + 1);
    clearTimeout(heartTimer);
    heartTimer = setTimeout(async () => {
      const count = pending; pending = 0;
      try {
        const r = await fetch('/api/hearts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ count, slug }) });
        const j = await r.json();
        if (j.hearts != null) setHearts(j.hearts);
      } catch { /* bỏ qua */ }
    }, 700);
  }
  $('#heartBtn').addEventListener('click', onHeart);
  $('#heartInline').addEventListener('click', onHeart);

  /* ---------------- RSVP ---------------- */
  const rsvpForm = $('#rsvpForm');
  function toggleCount() { $('#countField').hidden = rsvpForm.attending.value !== 'yes'; }
  $$('input[name=attending]').forEach(r => r.addEventListener('change', toggleCount));
  $$('.stepper button').forEach(b => b.addEventListener('click', () => {
    const inp = rsvpForm.count;
    inp.value = Math.max(1, Math.min(20, (parseInt(inp.value, 10) || 1) + Number(b.dataset.step)));
  }));
  rsvpForm.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = rsvpForm.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const body = { attending: rsvpForm.attending.value === 'yes', count: rsvpForm.count.value, note: rsvpForm.note.value };
      const r = await fetch('/api/rsvp/' + encodeURIComponent(slug), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      $('#rsvpMsg').textContent = body.attending ? `Cảm ơn bạn! Hẹn gặp ${body.count > 1 ? body.count + ' người' : 'bạn'} trong ngày vui nhé ♥` : 'Cảm ơn bạn đã báo cho chúng mình biết ♥';
      toast('Đã gửi xác nhận');
    } catch (err) {
      $('#rsvpMsg').textContent = err.message || 'Có lỗi, thử lại nhé';
    } finally { btn.disabled = false; }
  });

  /* ---------------- Lời chúc ---------------- */
  const wishForm = $('#wishForm');
  wishForm.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = wishForm.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const r = await fetch('/api/wishes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: wishForm.name.value, message: wishForm.message.value, slug }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      wishForm.message.value = '';
      renderWishes(j.wishes);
      $('#wishMsg').textContent = 'Cảm ơn lời chúc của bạn ♥';
      burst(btn);
    } catch (err) {
      $('#wishMsg').textContent = err.message || 'Có lỗi, thử lại nhé';
    } finally { btn.disabled = false; }
  });
  // cập nhật lời chúc & tim mới mỗi 30 giây
  setInterval(async () => {
    if (document.hidden) return;
    try {
      const j = await (await fetch('/api/wishes')).json();
      renderWishes(j.wishes);
      if (!pending) setHearts(j.hearts);
    } catch { /* bỏ qua */ }
  }, 30000);

  /* ---------------- Sao chép STK ---------------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); toast('Đã sao chép số tài khoản'); }
    catch { toast(b.dataset.copy); }
  });

  /* ---------------- Tải dữ liệu ---------------- */
  (async () => {
    try {
      const url = '/api/invite' + (slug ? '/' + encodeURIComponent(slug) : '') + (sideParam ? '?side=' + encodeURIComponent(sideParam) : '');
      const r = await fetch(url);
      if (!r.ok) throw new Error((await r.json()).error);
      data = await r.json();
      render();
    } catch (err) {
      $('.cover-card').innerHTML = `<p class="eyebrow">Thiệp Mời Cưới</p><p class="muted">${esc(err.message || 'Không tải được thiệp')}</p>`;
    }
  })();
})();
