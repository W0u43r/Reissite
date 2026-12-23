(() => {
  const { esc, datum, nieuwId } = HULP;
  const app = document.getElementById('app');
  const vraag = new URLSearchParams(location.search);
  let data = null, nieuwsteEerst = true, spion = null;
  const open = new Set();
  const rustig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Niet meer beeldpunten ophalen dan dit scherm kan tonen: scheelt data op reis
  const scherm = Math.ceil(Math.max(screen.width, innerWidth) * Math.min(devicePixelRatio || 1, 3) / 400) * 400;
  const img = (f, breed, klas = '', lui = true) =>
    `<img class="${klas}" src="${esc(API.fotoUrl(f.id, Math.min(breed, scherm)))}" data-reserve="${esc(API.fotoReserve(f.id, Math.min(breed, scherm)))}" alt="${esc(f.bijschrift || '')}"${f.b ? ` width="${+f.b}" height="${+f.h}"` : ''}${lui ? ' loading="lazy" decoding="async"' : ' decoding="sync"'}>`;
  const verhalenVan = id => data.verhalen.filter(v => v.reisId === id).sort((a, b) => a.datum.localeCompare(b.datum) || (a.bijgewerkt || '').localeCompare(b.bijgewerkt || ''));
  const periode = r => {
    if (!r.start) return '';
    if (!r.eind || r.eind === r.start) return datum(r.start);
    return `${datum(r.start, { day: 'numeric', month: 'long' })} tot ${datum(r.eind)}`;
  };
  const omslagVan = r => {
    if (r.omslag) return { id: r.omslag };
    const v = verhalenVan(r.id).find(v => v.fotos.length);
    return v && v.fotos[0];
  };
  // Elke reis heeft een eigen kleur. Op de keuzepagina gaat ?kleur= voor.
  const kleurVan = r => [API.demo && vraag.get('kleur'), r?.kleur, SITE.kleur].filter(n => n && Object.hasOwn(SITE.kleuren, n)).map(n => SITE.kleuren[n])[0] || '#ffd60a';
  const themaKleur = document.querySelector('[name=theme-color]');
  const donker = matchMedia('(prefers-color-scheme: dark)');
  let kleurNu;
  donker.addEventListener('change', () => kleurPagina(kleurNu));
  function kleurPagina(r) {
    kleurNu = r;
    document.documentElement.style.setProperty('--kleur', kleurVan(r));
    if (SITE_THEMA === 'strak-vlak') themaKleur.content = r ? kleurVan(r) : donker.matches ? '#16181c' : '#ffffff';
  }
  const alineas = t => esc(t).split(/\n\s*\n/).map(a => `<p>${a.trim().replace(/\n/g, '<br>')}</p>`).join('');

  function balk(terug) {
    return `<header class="balk"><a class="merk" href="#/">${esc(SITE.naam)}</a>
      <nav>${terug ? '<a href="#/">Alle reizen</a>' : ''}${data?.rol === 'beheer' ? '<a href="beheer.html">Beheer</a>' : ''}${API.demo ? '' : '<button class="kaal" data-doe="uitloggen">Uitloggen</button>'}</nav></header>`;
  }

  function toonLogin(fout = '') {
    kleurPagina();
    document.title = SITE.naam;
    app.innerHTML = `<main class="login"><form>
      <h1>${esc(SITE.naam)}</h1><p>Deze site is alleen voor familie en vrienden.</p>
      <label for="ww">Wachtwoord</label><input class="onzichtbaar" type="text" name="gebruiker" autocomplete="username" value="familie" readonly tabindex="-1" aria-hidden="true"><input id="ww" type="password" autocomplete="current-password" required>
      <button class="knop">Naar de reizen</button><p class="fout" role="alert">${esc(fout)}</p></form></main>`;
    const f = app.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault();
      const k = f.querySelector('button'); k.disabled = true; k.textContent = 'Even kijken…';
      try { await API.login(f.ww.value); await laad(); } catch (x) { toonLogin(x.message); app.querySelector('input')?.focus(); }
    };
  }

  function toonReizen() {
    kleurPagina();
    document.title = SITE.naam;
    const reizen = [...data.reizen].sort((a, b) => (b.start || '').localeCompare(a.start || ''));
    app.innerHTML = balk() + `<main class="reizen"><h1>${esc(SITE.naam)}</h1><section class="meldingen" id="meldingen" aria-label="Meldingen" hidden></section>` + (reizen.length ? `<div class="reislijst">${reizen.map((r, i) => {
      const o = omslagVan(r), n = verhalenVan(r.id).length;
      return `<a class="reis" style="--geel:${kleurVan(r)}" href="#/reis/${encodeURIComponent(r.id)}">${o ? img(o, 1600, 'reisfoto', i > 1) : '<span class="reisfoto leeg"></span>'}
        <span class="reistekst"><strong>${esc(r.titel)}</strong><span>${esc(periode(r))}</span><span>${n} ${n === 1 ? 'verhaal' : 'verhalen'}</span></span></a>`;
    }).join('')}</div>` : `<p class="niets">Er staat nog geen reis op de site.${data.rol === 'beheer' ? ' <a href="beheer.html">Maak de eerste reis aan</a>.' : ''}</p>`) + '</main>';
    MELDING.teken();
  }

  // Routekaart: de plaatsen op schaal, zonder kaartdienst van buiten
  function route(verhalen) {
    const p = verhalen.filter(v => Number.isFinite(v.lat) && Number.isFinite(v.lon));
    if (p.length < 2) return '';
    const mid = p.reduce((s, v) => s + v.lat, 0) / p.length, k = Math.cos(mid * Math.PI / 180);
    const xs = p.map(v => v.lon * k), ys = p.map(v => -v.lat);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), bx = Math.max(...xs) - x0 || 1e-6, by = Math.max(...ys) - y0 || 1e-6;
    const W = 300, rand = 34, H = Math.round(Math.min(420, Math.max(190, by / bx * (W - 120) + rand * 2)));
    const sch = Math.min((W - 120) / bx, (H - rand * 2) / by);
    const pt = p.map((v, i) => [(W - bx * sch) / 2 + (xs[i] - x0) * sch, (H - by * sch) / 2 + (ys[i] - y0) * sch]);
    let d = `M${pt[0].map(n => n.toFixed(1))}`;
    for (let i = 1; i < pt.length; i++) {
      const [a, b] = [pt[i - 1], pt[i]], dx = b[0] - a[0], dy = b[1] - a[1], s = i % 2 ? .16 : -.16;
      d += ` Q${((a[0] + b[0]) / 2 - dy * s).toFixed(1)},${((a[1] + b[1]) / 2 + dx * s).toFixed(1)} ${b.map(n => n.toFixed(1))}`;
    }
    // Namen naast de stip zetten, op de plek waar ze het minst op de lijn, een andere stip of een andere naam staan
    const lijn = [], gezet = [], gezien = new Set();
    for (let i = 1; i < pt.length; i++) {
      const [a, b] = [pt[i - 1], pt[i]], dx = b[0] - a[0], dy = b[1] - a[1], s = i % 2 ? .16 : -.16, c = [(a[0] + b[0]) / 2 - dy * s, (a[1] + b[1]) / 2 + dx * s];
      for (let t = 0; t <= 1; t += .02) lijn.push([0, 1].map(n => (1 - t) ** 2 * a[n] + 2 * t * (1 - t) * c[n] + t * t * b[n]));
    }
    const namen = p.map((v, i) => {
      const [x, y] = pt[i], sl = v.plaats + pt[i].map(Math.round);
      if (!v.plaats || gezien.has(sl)) return '';
      gezien.add(sl);
      const br = v.plaats.length * 7.6 + 4, kant = x >= W / 2 ? 1 : -1;
      const beste = [[kant * 13, 5], [-kant * 13, 5], [kant * 10, -10], [-kant * 10, -10], [kant * 10, 20], [-kant * 10, 20], [0, -15], [0, 26]].map(([dx, dy], n) => {
        const l = dx > 0 ? x + dx : dx < 0 ? x + dx - br : x - br / 2, vak = [l, y + dy - 13, l + br, y + dy + 5];
        const in_ = (q, m) => q[0] > vak[0] - m && q[0] < vak[2] + m && q[1] > vak[1] - m && q[1] < vak[3] + m;
        const prijs = n * .6 + lijn.filter(q => in_(q, 1)).length * 2 + pt.filter((q, k) => k !== i && Math.hypot(q[0] - x, q[1] - y) > 3 && in_(q, 7)).length * 30
          + gezet.filter(g => g[0] < vak[2] && g[2] > vak[0] && g[1] < vak[3] && g[3] > vak[1]).length * 80 + (Math.max(0, -vak[0]) + Math.max(0, vak[2] - W)) * 3;
        return { dx, dy, vak, prijs };
      }).sort((a, b) => a.prijs - b.prijs)[0];
      gezet.push(beste.vak);
      return `<text x="${(x + beste.dx).toFixed(1)}" y="${(y + beste.dy).toFixed(1)}" text-anchor="${beste.dx > 0 ? 'start' : beste.dx < 0 ? 'end' : 'middle'}">${esc(v.plaats)}</text>`;
    });
    return `<aside class="route" aria-label="Route"><svg viewBox="0 0 ${W} ${H}">
      <path class="weg" d="${d}"/><path class="streep" d="${d}"/>
      ${p.map((v, i) => `<a href="#" data-naar="${esc(v.id)}" aria-label="${esc(v.plaats || v.titel)}"><circle class="raak" cx="${pt[i][0].toFixed(1)}" cy="${pt[i][1].toFixed(1)}" r="16"/><circle class="stip" cx="${pt[i][0].toFixed(1)}" cy="${pt[i][1].toFixed(1)}" r="6"/>${namen[i]}</a>`).join('')}
    </svg></aside>`;
  }

  // Op de telefoon: een balk met plaatsen die blijft staan, met de kaart achter een knop
  const plaatsen = (vs, kaart) => vs.length < 2 ? '' : `<nav class="plaatsen" aria-label="Verhalen in deze reis">${kaart ? '<button data-doe="kaart" aria-expanded="false">Kaart</button>' : ''}<div class="strook">${vs.map(v => `<a href="#" data-naar="${esc(v.id)}">${esc(v.plaats || v.titel)}</a>`).join('')}</div></nav>`;

  // Hartjes: elk apparaat heeft een eigen willekeurig kenmerk, zonder naam
  const lokaalLees = (n, anders) => { try { return JSON.parse(localStorage.getItem(n)) ?? anders; } catch { return anders; } };
  const mijn = new Set(API.demo ? [] : lokaalLees('reissite-harten', []));
  const ik = () => { let i = localStorage.getItem('reissite-ik'); if (!i) localStorage.setItem('reissite-ik', i = nieuwId()); return i; };
  const HART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5.5 15.6 2.8 12.4 2.8 8.9 2.8 6.2 4.9 4.2 7.4 4.2c1.9 0 3.6 1 4.6 2.8 1-1.8 2.7-2.8 4.6-2.8 2.5 0 4.6 2 4.6 4.7 0 3.5-2.7 6.7-9.2 11.6z"/></svg>';
  function hartInhoud(k) {
    const n = data.harten?.[k] || 0, aan = mijn.has(k);
    return { n, aan, naam: `Hartje voor ${k.includes('/') ? 'deze foto' : 'dit verhaal'}${n ? `, ${n} in totaal` : ''}` };
  }
  // Kent de opslag nog geen hartjes, dan blijven ze weg
  function hart(v, f) {
    if (!data.harten) return '';
    const k = v.id + (f ? '/' + f.id : ''), h = hartInhoud(k);
    return `<button type="button" class="hart" data-hart="${esc(k)}" aria-pressed="${h.aan}" aria-label="${h.naam}">${HART}${f ? '' : '<b>Hartje voor dit verhaal</b>'}<span>${h.n || ''}</span></button>`;
  }
  function hartTeken(k) {
    const h = hartInhoud(k);
    document.querySelectorAll('[data-hart]').forEach(b => {
      if (b.dataset.hart !== k) return;
      b.setAttribute('aria-pressed', h.aan); b.setAttribute('aria-label', h.naam); b.querySelector('span').textContent = h.n || '';
    });
  }
  const onderweg = new Set();
  async function hartTik(k) {
    const zet = aan => { mijn[aan ? 'add' : 'delete'](k); if (!API.demo) try { localStorage.setItem('reissite-harten', JSON.stringify([...mijn])); } catch { /* vol */ } };
    const doel = !mijn.has(k);
    zet(doel); data.harten[k] = Math.max(0, (data.harten[k] || 0) + (doel ? 1 : -1)); hartTeken(k);
    if (onderweg.has(k)) return; // het lopende verzoek stuurt de laatste stand achteraf
    onderweg.add(k);
    const [verhaalId, foto = ''] = k.split('/');
    let bekend = !doel;
    try {
      let a;
      while (mijn.has(k) !== bekend) { const aan = mijn.has(k); a = await API.roep('hart', { verhaalId, foto, aan, wie: ik() }); bekend = aan; }
      if (!data) return;
      if (a) data.harten[k] = a.aantal;
      API.bewaarKopie(data);
    } catch (x) {
      if (mijn.has(k) !== bekend && data?.harten) data.harten[k] = Math.max(0, (data.harten[k] || 0) + (bekend ? 1 : -1));
      zet(bekend);
      if (x.code === 'login') { kijker.close(); data = null; return toonLogin(x.message); }
      toost(x.message);
    } finally { onderweg.delete(k); if (data) hartTeken(k); }
  }
  let toostTijd;
  function toost(t) {
    document.querySelector('.toost')?.remove(); clearTimeout(toostTijd);
    const p = document.createElement('p'); p.className = 'toost'; p.setAttribute('role', 'alert'); p.textContent = t;
    (kijker.open ? kijker : document.body).append(p); toostTijd = setTimeout(() => p.remove(), 5000);
  }
  document.addEventListener('click', e => { const h = e.target.closest('[data-hart]'); if (h) hartTik(h.dataset.hart); });

  function reacties(v) {
    const rs = data.reacties.filter(r => r.verhaalId === v.id).sort((a, b) => a.tijd.localeCompare(b.tijd));
    return `<section class="reacties" aria-label="Reacties">
      <div class="reactiekop"><h3>${rs.length ? `${rs.length} ${rs.length === 1 ? 'reactie' : 'reacties'}` : 'Nog geen reacties'}</h3></div>
      <ul>${rs.map(r => `<li><strong>${esc(r.naam)}</strong> <time>${esc(datum(r.tijd, { day: 'numeric', month: 'long' }))}</time><p>${esc(r.tekst).replace(/\n/g, '<br>')}</p></li>`).join('')}</ul>
      ${open.has(v.id) ? `<form data-verhaal="${esc(v.id)}"><label>Je naam<input name="naam" maxlength="60" required autocomplete="given-name" autocapitalize="words" enterkeyhint="next" value="${esc(API.demo ? '' : localStorage.getItem('reissite-naam') || '')}"></label>
        <label>Je reactie<textarea name="tekst" rows="3" maxlength="2000" required></textarea></label><button class="knop">Plaats reactie</button><p class="fout" role="alert"></p></form>`
        : `<button class="knop licht" data-doe="reageer" data-id="${esc(v.id)}">Schrijf een reactie</button>`}</section>`;
  }

  function verhaal(v) {
    const [een, ...rest] = v.fotos;
    const knop = (f, i, klas, breed) => `<figure class="${klas}"><div class="fotovak"><button data-foto="${i}" aria-label="Foto groot bekijken">${img(f, breed)}</button>${hart(v, f)}</div>${f.bijschrift ? `<figcaption>${esc(f.bijschrift)}</figcaption>` : ''}</figure>`;
    return `<article class="verhaal${een ? '' : ' zonder-foto'}" id="v-${esc(v.id)}" data-id="${esc(v.id)}">
      <div class="kop"><span class="dag" aria-hidden="true"><b>${esc(datum(v.datum, { day: 'numeric' }))}</b>${esc(datum(v.datum, { month: 'long' }))}</span><p class="waar">${v.plaats ? `<span class="plaats">${esc(v.plaats)}</span>` : ''}<time datetime="${esc(v.datum)}">${esc(datum(v.datum, { weekday: 'long', day: 'numeric', month: 'long' }))}</time></p><h2>${esc(v.titel)}</h2>${v.status === 'concept' ? '<p class="concept">Concept, alleen jij ziet dit</p>' : ''}</div>
      ${een ? knop(een, 0, 'hoofdfoto', 1600).replace('<figure', `<figure data-plaats="${esc(v.plaats)}"`) : ''}
      <div class="poststempel" aria-hidden="true"><b>${esc(v.plaats)}</b><i>${esc(datum(v.datum, { day: 'numeric', month: 'numeric', year: '2-digit' }))}</i></div>
      <div class="tekst">${alineas(v.tekst)}${hart(v)}</div>
      ${rest.length ? `<div class="fotos aantal-${Math.min(rest.length, 4)}">${rest.map((f, i) => knop(f, i + 1, 'foto', 1000)).join('')}</div>` : ''}
      ${reacties(v)}</article>`;
  }

  function toonReis(id) {
    const r = data.reizen.find(r => r.id === id);
    if (!r) { location.hash = '#/'; return; }
    document.title = `${r.titel} | ${SITE.naam}`;
    kleurPagina(r);
    const vs = verhalenVan(id), o = omslagVan(r), kaart = route(vs), lijst = nieuwsteEerst ? [...vs].reverse() : vs;
    app.innerHTML = balk(true) + `<main class="reispagina">
      <section class="omslag${o ? '' : ' leeg'}">${o ? img(o, 2000, '', false) : ''}<div class="omslagtekst"><h1>${esc(r.titel)}</h1><p class="wanneer">${esc(periode(r))}</p></div></section>
      ${r.intro ? `<div class="intro">${alineas(r.intro)}</div>` : ''}
      ${plaatsen(lijst, kaart)}
      <div class="inhoud${kaart ? '' : ' zonder-route'}">${kaart}
        <div class="verhalen">${vs.length > 1 ? `<div class="volgorde" role="group" aria-label="Volgorde"><button data-doe="nieuw" aria-pressed="${nieuwsteEerst}">Nieuwste eerst</button><button data-doe="oud" aria-pressed="${!nieuwsteEerst}">Vanaf het begin</button></div>` : ''}
        ${lijst.map(verhaal).join('') || '<p class="niets">Er staan nog geen verhalen bij deze reis.</p>'}</div></div></main>`;
    volgScroll();
  }

  // De stip op de route loopt mee met het verhaal dat je leest
  function volgScroll() {
    spion?.disconnect();
    spion = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      app.querySelectorAll('[data-naar]').forEach(a => a.classList.toggle('hier', a.dataset.naar === e.target.dataset.id));
      const s = app.querySelector('.strook'), a = s?.querySelector('.hier');
      if (a) s.scrollTo({ left: a.offsetLeft - (s.clientWidth - a.offsetWidth) / 2, behavior: rustig() ? 'auto' : 'smooth' });
    }), { rootMargin: '-35% 0px -60% 0px' });
    app.querySelectorAll('.verhaal').forEach(v => spion.observe(v));
  }

  function teken() {
    if (!data) return;
    const m = location.hash.match(/^#\/reis\/([^/]+)/);
    m ? toonReis(decodeURIComponent(m[1])) : toonReizen();
  }
  const verversReacties = id => {
    const v = data.verhalen.find(v => v.id === id), el = document.getElementById('v-' + id)?.querySelector('.reacties');
    if (v && el) el.outerHTML = reacties(v);
  };

  app.addEventListener('click', async e => {
    const n = e.target.closest('[data-naar]');
    if (n) { e.preventDefault(); document.getElementById('v-' + n.dataset.naar)?.scrollIntoView({ behavior: rustig() ? 'auto' : 'smooth' }); return; }
    const f = e.target.closest('[data-foto]');
    if (f) { kijkBij = data.verhalen.find(v => v.id === f.closest('.verhaal').dataset.id); kijk(kijkBij.fotos, +f.dataset.foto); return; }
    const k = e.target.closest('[data-doe]');
    if (!k) return;
    if (k.dataset.doe === 'uitloggen') { k.disabled = true; await MELDING.uit().catch(() => {}); API.uitloggen(); data = null; toonLogin(); }
    if (k.dataset.doe === 'kaart') {
      const aan = app.querySelector('.reispagina').classList.toggle('kaart-open');
      k.setAttribute('aria-expanded', aan);
      if (aan) app.querySelector('.inhoud').scrollIntoView({ behavior: rustig() ? 'auto' : 'smooth' });
      return;
    }
    if (k.dataset.doe === 'nieuw' || k.dataset.doe === 'oud') { nieuwsteEerst = k.dataset.doe === 'nieuw'; const y = scrollY; teken(); scrollTo(0, y); app.querySelector(`[data-doe=${k.dataset.doe}]`).focus({ preventScroll: true }); }
    if (k.dataset.doe === 'reageer') { open.add(k.dataset.id); verversReacties(k.dataset.id); document.getElementById('v-' + k.dataset.id).querySelector('form [name=naam]').focus(); }
  });
  app.addEventListener('submit', async e => {
    const f = e.target.closest('form[data-verhaal]');
    if (!f) return;
    e.preventDefault();
    const k = f.querySelector('button'), id = f.dataset.verhaal;
    f.dataset.id ||= nieuwId();
    k.disabled = true; k.textContent = 'Bezig met plaatsen…';
    try {
      const a = await API.roep('reageer', { id: f.dataset.id, verhaalId: id, naam: f.naam.value.trim(), tekst: f.tekst.value.trim() });
      if (!API.demo) localStorage.setItem('reissite-naam', f.naam.value.trim());
      if (!data.reacties.some(r => r.id === a.reactie.id)) data.reacties.push(a.reactie);
      open.delete(id); verversReacties(id);
    } catch (x) {
      if (x.code === 'login') return toonLogin(x.message);
      k.disabled = false; k.textContent = 'Plaats reactie'; f.querySelector('.fout').textContent = x.message;
    }
  });

  // Foto's groot bekijken
  const kijker = document.getElementById('kijker');
  let reeks = [], nu = 0, kijkBij = null;
  function kijk(fotos, i) {
    reeks = fotos; nu = (i + fotos.length) % fotos.length;
    const p = kijker.querySelector('img'), f = fotos[nu];
    p.dataset.reserve = API.fotoReserve(f.id, 2000); p.src = API.fotoUrl(f.id, 2000); p.alt = f.bijschrift || '';
    kijker.querySelector('p').textContent = f.bijschrift || '';
    kijker.querySelector('.hart')?.remove(); kijker.insertAdjacentHTML('beforeend', hart(kijkBij, f));
    kijker.classList.toggle('alleen', fotos.length < 2);
    if (!kijker.open) kijker.showModal();
  }
  kijker.addEventListener('click', e => {
    if (e.target.closest('.hart, .toost')) return;
    if (e.target.closest('.vorige')) kijk(reeks, nu - 1);
    else if (e.target.closest('.volgende')) kijk(reeks, nu + 1);
    else if (e.target.tagName !== 'IMG') kijker.close();
  });
  kijker.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') kijk(reeks, nu - 1); if (e.key === 'ArrowRight') kijk(reeks, nu + 1); });
  // Vegen: opzij voor de volgende foto, omlaag om te sluiten. Niet tijdens inzoomen.
  let veeg = null;
  const ingezoomd = () => (visualViewport?.scale || 1) > 1.05;
  kijker.addEventListener('touchstart', e => { veeg = e.touches.length === 1 && !ingezoomd() ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  kijker.addEventListener('touchend', e => {
    if (!veeg || ingezoomd()) return;
    const dx = e.changedTouches[0].clientX - veeg[0], dy = e.changedTouches[0].clientY - veeg[1];
    veeg = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && reeks.length > 1) kijk(reeks, nu + (dx < 0 ? 1 : -1));
    else if (dy > 80 && dy > Math.abs(dx)) kijker.close();
  });
  // Pagina erachter stilzetten
  new MutationObserver(() => document.documentElement.classList.toggle('stil', kijker.open)).observe(kijker, { attributeFilter: ['open'] });

  async function laad() {
    const kopie = API.kopie();
    if (kopie) { data = kopie; teken(); } else app.innerHTML = '<main class="laden"><p>De verhalen worden opgehaald…</p></main>';
    try {
      const vers = await API.roep('lees');
      API.bewaarKopie(vers);
      const anders = JSON.stringify(vers) !== JSON.stringify(kopie);
      data = vers;
      MELDING.start(vers);
      if (anders && !app.querySelector('form')) { const y = scrollY; teken(); if (kopie) scrollTo(0, y); }
    } catch (x) {
      if (x.code === 'login') { data = null; return toonLogin(x.message); }
      if (!kopie) { app.innerHTML = `<main class="laden"><p>${esc(x.message)}</p><button class="knop">Opnieuw proberen</button></main>`; app.querySelector('button').onclick = laad; }
    }
    const naar = vraag.get('naar');
    if (naar && API.demo) {
      if (naar === 'reactie') { open.add(verhalenVan('noorwegen').at(-1).id); teken(); }
      await document.fonts?.ready;
      const el = app.querySelector(naar === 'reactie' ? '.reacties form' : '.verhaal');
      el?.scrollIntoView({ block: naar === 'reactie' ? 'end' : 'start' });
    }
  }

  // Verversen: nieuwste verhalen, reacties en hartjes. Stil = zonder foutmelding, bij terugkomen in de app.
  let laatst = Date.now(), haalt = null;
  function ververs(stil) {
    return haalt ||= (async () => {
      try {
        const vers = await API.roep('lees');
        if (!data) return;
        const anders = JSON.stringify(vers) !== JSON.stringify(data);
        API.bewaarKopie(vers); data = vers; laatst = Date.now();
        if (anders && !app.querySelector('form')) { const y = scrollY; teken(); scrollTo(0, y); }
      } catch (x) {
        if (x.code === 'login') { data = null; kijker.close(); toonLogin(x.message); } else if (!stil) toost(x.message);
      }
    })().finally(() => { haalt = null; });
  }
  // Omlaag trekken haalt ook een nieuwe versie van de site zelf op
  TREK(async () => {
    await ververs();
    const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
    if (!reg || !data || app.querySelector('form')) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!app.querySelector('form')) location.reload(); }, { once: true });
    reg.update().catch(() => {});
  }, () => !!data);
  // Een app die nog openstond, toont anders de oude verhalen
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data && !API.demo && Date.now() - laatst > 10000) ververs(true); });

  // Er komt een melding binnen (vers), of er is op getikt (naar) terwijl de site al open is
  navigator.serviceWorker?.addEventListener('message', async e => {
    if (!data || !(e.data?.naar || e.data?.vers)) return;
    await haalt; await ververs(true);
    if (e.data.naar && data) location.href = e.data.naar;
  });
  addEventListener('hashchange', () => { teken(); scrollTo(0, 0); });
  if ('serviceWorker' in navigator && !API.demo) navigator.serviceWorker.register('sw.js').catch(() => {});
  API.ingelogd() ? laad() : toonLogin();
})();
