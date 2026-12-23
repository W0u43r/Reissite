(() => {
  const { esc, datum, vandaag, nieuwId } = HULP;
  const app = document.getElementById('app'), melding = document.getElementById('melding');
  let data = null, werk = null, timer = 0, bezig = false, urls = [];

  // ---- Bewaren op dit apparaat (verhaal met foto's), ook zonder internet
  const db = new Promise((ja, nee) => {
    const v = indexedDB.open('reissite', 1);
    v.onupgradeneeded = () => v.result.createObjectStore('concepten', { keyPath: 'id' });
    v.onsuccess = () => ja(v.result); v.onerror = () => nee(v.error);
  });
  db.catch(() => {});
  const op = async (soort, f) => { const d = await db; return new Promise((ja, nee) => { const t = d.transaction('concepten', soort), v = f(t.objectStore('concepten')); t.oncomplete = () => ja(v.result); t.onerror = t.onabort = () => nee(t.error); }); };
  const lokaal = { alle: () => op('readonly', s => s.getAll()), een: id => op('readonly', s => s.get(id)), zet: v => op('readwrite', s => s.put(v)), weg: id => op('readwrite', s => s.delete(id)) };

  function meld(t) { melding.textContent = t; clearTimeout(meld.t); meld.t = setTimeout(() => { melding.textContent = ''; }, 4000); }
  const fotoBron = f => { if (f.id) return API.fotoUrl(f.id, 400); const u = URL.createObjectURL(f.blob); urls.push(u); return u; };
  const ruimOp = () => { urls.forEach(URL.revokeObjectURL); urls = []; };
  const reisNaam = id => data.reizen.find(r => r.id === id)?.titel || 'Onbekende reis';
  const reizenOpDatum = () => [...data.reizen].sort((a, b) => (b.start || '').localeCompare(a.start || ''));

  function kader(tab, inhoud) {
    ruimOp();
    const t = [['verhalen', 'Verhalen'], ['reacties', 'Reacties'], ['reizen', 'Reizen']];
    app.innerHTML = `<header class="balk"><a class="merk" href="#/verhalen">Beheer</a><nav><a href="index.html">Bekijk de site</a><button class="kaal" data-doe="uitloggen">Uitloggen</button>${STAND.knop()}</nav></header>
      <main class="beheer">${tab ? `<nav class="tabs" aria-label="Onderdelen">${t.map(([i, n]) => `<a href="#/${i}"${i === tab ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>` : ''}${inhoud}</main>`;
  }

  function toonLogin(fout = '') {
    app.innerHTML = `<main class="login"><form><h1>Beheer</h1><p>Log in met je beheerwachtwoord.</p><label for="ww">Wachtwoord</label><input class="onzichtbaar" type="text" name="gebruiker" autocomplete="username" value="beheer" readonly tabindex="-1" aria-hidden="true"><input id="ww" type="password" autocomplete="current-password" required><button class="knop">Inloggen</button><p class="fout" role="alert">${esc(fout)}</p><p><a href="index.html">Terug naar de site</a></p></form></main>`;
    const f = app.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault(); f.querySelector('button').disabled = true;
      try { await API.login(f.ww.value); await laad(); } catch (x) { toonLogin(x.message); }
    };
  }

  // ---- Overzichten
  async function toonVerhalen() {
    let eigen = []; try { eigen = await lokaal.alle(); } catch { /* geen opslag in privévenster */ }
    const ids = new Set(eigen.map(v => v.id));
    const alles = [...eigen.map(v => ({ ...v, lokaal: true })), ...data.verhalen.filter(v => !ids.has(v.id))];
    const label = v => v.lokaal ? '<span class="status lokaal">Alleen op dit apparaat</span>' : v.status === 'concept' ? '<span class="status concept">Concept</span>' : v.zichtbaarVanaf > vandaag() ? `<span class="status concept">Zichtbaar vanaf ${esc(datum(v.zichtbaarVanaf, { day: 'numeric', month: 'long' }))}</span>` : '<span class="status">Gepubliceerd</span>';
    kader('verhalen', `<div class="titelrij"><h1>Verhalen</h1>${data.reizen.length ? '<a class="knop" href="#/nieuw">Nieuw verhaal</a>' : ''}</div>` +
      (data.reizen.length ? reizenOpDatum().map(r => {
        const vs = alles.filter(v => v.reisId === r.id).sort((a, b) => b.datum.localeCompare(a.datum));
        return `<h2 class="groep">${esc(r.titel)}</h2>` + (vs.length ? `<ul class="lijst">${vs.map(v => `<li>${v.fotos[0] ? `<img class="mini" src="${esc(fotoBron(v.fotos[0]))}" alt="">` : '<span class="mini"></span>'}<div class="midden"><a href="#/verhaal/${esc(v.id)}">${esc(v.titel || 'Nog geen titel')}</a><small>${esc([datum(v.datum, { day: 'numeric', month: 'long' }), v.plaats].filter(Boolean).join(', '))}</small>${label(v)}</div></li>`).join('')}</ul>` : '<p class="niets">Nog geen verhalen.</p>');
      }).join('') : '<p class="niets">Maak eerst een reis aan. Daarna kun je verhalen schrijven.</p><a class="knop" href="#/reis/nieuw">Nieuwe reis</a>'));
  }

  function toonReacties() {
    const rs = [...data.reacties].sort((a, b) => b.tijd.localeCompare(a.tijd));
    kader('reacties', '<div class="titelrij"><h1>Reacties</h1></div>' + (rs.length ? `<ul class="lijst">${rs.map(r => `<li><div class="midden"><strong>${esc(r.naam)}</strong><p>${esc(r.tekst)}</p><small>${esc(datum(r.tijd))} bij ${esc(data.verhalen.find(v => v.id === r.verhaalId)?.titel || 'een verwijderd verhaal')}</small></div><button class="weg" data-doe="weg-reactie" data-id="${esc(r.id)}">Verwijder</button></li>`).join('')}</ul>` : '<p class="niets">Er zijn nog geen reacties.</p>'));
  }

  function toonReizen() {
    kader('reizen', `<div class="titelrij"><h1>Reizen</h1><a class="knop" href="#/reis/nieuw">Nieuwe reis</a></div>` + (data.reizen.length ? `<ul class="lijst">${reizenOpDatum().map(r => `<li><div class="midden"><a href="#/reis/${esc(r.id)}">${esc(r.titel)}</a><small>${esc(datum(r.start))}${r.eind ? ` tot ${esc(datum(r.eind))}` : ''}</small></div></li>`).join('')}</ul>` : '<p class="niets">Er zijn nog geen reizen.</p>'));
  }

  function toonReis(id) {
    const nieuw = id === 'nieuw', r = nieuw ? { id: nieuwId(), titel: '', intro: '', start: vandaag(), eind: '', omslag: '', kleur: SITE.kleur } : data.reizen.find(r => r.id === id);
    if (!r) { location.hash = '#/reizen'; return; }
    const kleur = Object.hasOwn(SITE.kleuren, r.kleur || '') ? r.kleur : SITE.kleur;
    const fotos = data.verhalen.filter(v => v.reisId === r.id).flatMap(v => v.fotos.map(f => [f.id, `${v.titel}: ${f.bijschrift || 'zonder bijschrift'}`]));
    if (r.omslag && !fotos.some(f => f[0] === r.omslag)) fotos.unshift([r.omslag, 'Huidige omslagfoto']);
    kader('', `<div class="titelrij"><h1>${nieuw ? 'Nieuwe reis' : 'Reis aanpassen'}</h1><a href="#/reizen">Terug</a></div><form class="vak">
      <label>Naam van de reis<input name="titel" maxlength="120" required value="${esc(r.titel)}"></label>
      <label>Korte inleiding<textarea name="intro" rows="3" maxlength="2000">${esc(r.intro)}</textarea></label>
      <div class="twee"><label>Eerste dag<input type="date" name="start" required value="${esc(r.start)}"></label><label>Laatste dag<input type="date" name="eind" value="${esc(r.eind)}"></label></div>
      <label>Omslagfoto<select name="omslag"><option value="">Eerste foto van de reis</option>${fotos.map(([i, n]) => `<option value="${esc(i)}"${i === r.omslag ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <fieldset class="kleurkeuze"><legend>Kleur van de reis</legend>${Object.entries(SITE.kleuren).map(([n, c]) => `<label><input type="radio" name="kleur" value="${n}"${n === kleur ? ' checked' : ''}><i style="background:${c}"></i>${n[0].toUpperCase() + n.slice(1)}</label>`).join('')}</fieldset>
      <p class="fout" role="alert"></p><div class="titelrij"><button class="knop">Bewaar reis</button>${nieuw ? '' : '<button type="button" class="weg">Verwijder reis</button>'}</div></form>`);
    const f = app.querySelector('form'), fout = x => { f.querySelector('.fout').textContent = x.message; f.querySelectorAll('button').forEach(b => { b.disabled = false; }); };
    f.onsubmit = async e => {
      e.preventDefault();
      if (f.eind.value && f.eind.value < f.start.value) return fout({ message: 'De laatste dag ligt vóór de eerste dag.' });
      f.querySelector('.knop').disabled = true;
      try { const a = await API.roep('bewaarReis', { id: r.id, titel: f.titel.value, intro: f.intro.value, start: f.start.value, eind: f.eind.value, omslag: f.omslag.value, kleur: f.kleur.value }); vervang('reizen', a.reis); meld('Reis bewaard'); location.hash = nieuw ? '#/verhalen' : '#/reizen'; } catch (x) { fout(x); }
    };
    f.querySelector('.weg')?.addEventListener('click', async () => {
      if (!confirm(`De reis "${r.titel}" verwijderen?`)) return;
      try { await API.roep('verwijderReis', { id: r.id }); data.reizen = data.reizen.filter(x => x.id !== r.id); bewaarKopie(); meld('Reis verwijderd'); location.hash = '#/reizen'; } catch (x) { fout(x); }
    });
  }
  const bewaarKopie = () => API.bewaarKopie(data);
  function vervang(soort, rij) { const i = data[soort].findIndex(x => x.id === rij.id); i < 0 ? data[soort].push(rij) : data[soort][i] = rij; bewaarKopie(); }

  // ---- Verhaal schrijven
  async function toonVerhaal(id) {
    const bestaand = id && data.verhalen.find(v => v.id === id);
    let eigen = null; if (id) try { eigen = await lokaal.een(id); } catch { /* */ }
    if (id && !bestaand && !eigen) { location.hash = '#/verhalen'; return; }
    const laatste = [...data.verhalen].sort((a, b) => b.datum.localeCompare(a.datum))[0];
    const nuBezig = data.reizen.find(r => r.start <= vandaag() && (r.eind || r.start) >= vandaag());
    werk = eigen || (bestaand ? structuredClone(bestaand) : { id: nieuwId(), reisId: nuBezig?.id || laatste?.reisId || reizenOpDatum()[0]?.id, datum: vandaag(), titel: '', plaats: '', lat: null, lon: null, tekst: '', fotos: [], status: 'concept', zichtbaarVanaf: '' });
    if (!werk.reisId) { location.hash = '#/reis/nieuw'; return; }
    const openbaar = bestaand?.status === 'openbaar';
    kader('', `<div class="titelrij"><h1>${bestaand ? 'Verhaal aanpassen' : 'Nieuw verhaal'}</h1><a href="#/verhalen">Terug</a></div><form class="vak">
      <label>Titel<input name="titel" maxlength="160" value="${esc(werk.titel)}"></label>
      <div class="twee"><label>Reis<select name="reisId">${reizenOpDatum().map(r => `<option value="${esc(r.id)}"${r.id === werk.reisId ? ' selected' : ''}>${esc(r.titel)}</option>`).join('')}</select></label><label>Datum<input type="date" name="datum" value="${esc(werk.datum)}"></label></div>
      <label>Verhaal<textarea name="tekst" rows="10" maxlength="40000">${esc(werk.tekst)}</textarea><small>Een lege regel begint een nieuwe alinea.</small></label>
      <div class="veld">Foto's<div class="kiesfoto"><input type="file" accept="image/*" multiple aria-label="Foto's kiezen"><span class="muis">Kies foto's of sleep ze hierheen</span><span class="vinger">Kies foto's</span></div><small>De eerste foto komt groot bovenaan. Foto's worden verkleind en de locatie die erin zit, wordt verwijderd.</small><div class="fotolijst"></div></div>
      <div class="twee"><label>Plaats<input name="plaats" maxlength="80" autocapitalize="words" value="${esc(werk.plaats)}"></label>
      <div class="veld"><label for="plek">Punt op de route</label><div class="plek"><input id="plek" name="plek" autocomplete="off" autocorrect="off" placeholder="62.101, 7.206" value="${werk.lat == null ? '' : esc(`${werk.lat}, ${werk.lon}`)}"><button type="button" class="knop licht" data-doe="hier">Ik ben hier</button></div><small id="plekhulp" role="status"></small></div></div>
      <label>Zichtbaar vanaf<input type="date" name="zichtbaarVanaf" value="${esc(werk.zichtbaarVanaf || '')}"><small>Leeg betekent meteen. Kies een latere dag als je niet wilt laten weten waar je nu bent.</small></label>
      ${data.meldSleutel ? `<label class="vink"><input type="checkbox" name="melden"${werk.melden ?? (werk.melding !== 'verstuurd' && !(openbaar && !werk.melding)) ? ' checked' : ''}><span>Stuur een melding naar je lezers<small>${werk.melding === 'verstuurd' ? 'Voor dit verhaal is al een melding verstuurd.' : 'Alleen bij publiceren. Bij een latere dag gaat de melding die ochtend uit.'}</small></span></label>` : ''}
      ${bestaand || eigen ? `<div><button type="button" class="weg" data-doe="weg-verhaal">${bestaand ? 'Verwijder verhaal' : 'Gooi concept weg'}</button>${bestaand && eigen ? ' <button type="button" class="weg" data-doe="herstel">Vergeet mijn wijzigingen</button>' : ''}</div>` : ''}</form>
      <div class="onder"><div><p role="status">${eigen ? 'Niet verstuurde wijzigingen teruggevonden op dit apparaat.' : ''}</p><button class="knop licht" data-doe="concept">${openbaar ? 'Maak concept' : 'Bewaar concept'}</button><button class="knop" data-doe="publiceer">${openbaar ? 'Werk bij' : 'Publiceer'}</button></div></div>`);
    tekenFotos(); plekHulp();
    const f = app.querySelector('form'), kies = f.querySelector('.kiesfoto');
    f.onsubmit = e => e.preventDefault();
    const plaatsWas = bestaand?.plaats || '';
    f.plaats.onchange = () => { if (f.plaats.value.trim() !== plaatsWas || werk.plekVan) zoekPlek(); };
    f.plek.onchange = () => plekHulp();
    f.addEventListener('input', e => { if (e.target.dataset.bij) werk.fotos[+e.target.dataset.bij].bijschrift = e.target.value; else if (e.target.type === 'file') return; bewaarStraks(); });
    f.querySelector('[type=file]').onchange = e => { const b = [...e.target.files]; e.target.value = ''; voegToe(b); };
    kies.ondragover = e => { e.preventDefault(); kies.classList.add('boven'); }; kies.ondragleave = () => kies.classList.remove('boven');
    kies.ondrop = e => { e.preventDefault(); kies.classList.remove('boven'); voegToe([...e.dataTransfer.files].filter(b => b.type.startsWith('image/') || /\.hei[cf]$/i.test(b.name))); };
  }

  // ---- Punt op de route zoeken bij de plaatsnaam
  let zoekt = null;
  function plekHulp(t) {
    const h = document.getElementById('plekhulp'), f = app.querySelector('form'); if (!h) return;
    const naam = f.plaats.value.trim();
    h.textContent = t || (f.plek.value.trim() ? 'Dit punt staat op de kaart. Aanpassen mag.' : 'Vul een plaats in, dan zoekt de site het punt op. Leeg laten mag ook.');
    if (naam && !zoekt && f.plek.value !== werk.plekAuto && werk.plekVan !== naam) h.insertAdjacentHTML('beforeend', ` <button type="button" class="kaal" data-doe="zoekplek">Zoek ${esc(naam)} op</button>`);
  }
  function zoekPlek(altijd) {
    const v = werk, f = app.querySelector('form'), naam = f.plaats.value.trim(), eigen = f.plek.value.trim() && f.plek.value !== v.plekAuto;
    if (!naam) { if (f.plek.value && !eigen) { f.plek.value = ''; v.plekVan = v.plekAuto = ''; bewaarHier(); } return plekHulp(); }
    // Een punt dat je zelf hebt gekozen, blijft staan
    if (!altijd && eigen) return plekHulp(`Dit punt hoort misschien nog bij een andere plaats.`);
    if (!altijd && v.plekVan === naam) return;
    if (!eigen || altijd) f.plek.value = '';
    const beurt = zoekt = (async () => {
      let t;
      try {
        const a = await API.roep('zoekPlek', { plaats: naam, reisId: f.reisId.value });
        if (zoekt !== beurt || werk !== v || f.plaats.value.trim() !== naam) return;
        if (f.plek.value.trim()) t = ''; // intussen zelf ingevuld
        else if (a.lat == null) { v.plekVan = naam; t = `${naam} is niet gevonden. Probeer het met het land erbij, of vul het punt zelf in.`; }
        else { v.plekVan = naam; v.plekAuto = f.plek.value = `${a.lat}, ${a.lon}`; t = `Gevonden: ${a.naam}. Klopt het niet, pas het punt dan aan.`; }
      } catch { t = 'Opzoeken lukt nu niet. Publiceren kan wel; dan komt deze plaats nog niet op de kaart.'; }
      if (zoekt === beurt) zoekt = null;
      if (werk === v && f.isConnected) { plekHulp(t); if (!bezig) await bewaarHier(); }
    })();
    plekHulp(`${naam} opzoeken…`);
  }

  function tekenFotos() {
    app.querySelector('.fotolijst').innerHTML = werk.fotos.map((f, i) => `<div class="fotokaart"><img src="${esc(fotoBron(f))}" alt=""><input data-bij="${i}" maxlength="200" placeholder="Bijschrift" aria-label="Bijschrift bij foto ${i + 1}" value="${esc(f.bijschrift)}">
      <div><button type="button" class="schuif" data-doe="links" data-i="${i}" aria-label="Foto ${i + 1} naar voren"${i ? '' : ' disabled'}>‹</button><button type="button" class="weg" data-doe="weg-foto" data-i="${i}" aria-label="Foto ${i + 1} weghalen">Haal weg</button><button type="button" class="schuif" data-doe="rechts" data-i="${i}" aria-label="Foto ${i + 1} naar achteren"${i < werk.fotos.length - 1 ? '' : ' disabled'}>›</button></div></div>`).join('');
  }
  const status = (t, mis) => { const p = app.querySelector('.onder p'); if (p) { p.textContent = t; p.classList.toggle('mis', !!mis); }
    if (mis && matchMedia('(pointer: coarse)').matches) meld(t); }; // de onderbalk kan achter het toetsenbord zitten

  function leesPlek(s) {
    const m = s.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!m || Math.abs(m[1]) > 90 || Math.abs(m[2]) > 180) return null;
    return [+(+m[1]).toFixed(4), +(+m[2]).toFixed(4)];
  }
  function leesFormulier() {
    const f = app.querySelector('form');
    for (const n of ['titel', 'reisId', 'datum', 'tekst', 'plaats', 'zichtbaarVanaf']) werk[n] = f[n].value;
    if (f.melden) werk.melden = f.melden.checked;
    const p = leesPlek(f.plek.value); werk.lat = p ? p[0] : null; werk.lon = p ? p[1] : null;
    return !f.plek.value.trim() || !!p;
  }
  function bewaarStraks() { clearTimeout(timer); timer = setTimeout(bewaarHier, 500); }
  async function bewaarHier() {
    clearTimeout(timer); timer = 0;
    if (!werk || !app.querySelector('.onder')) return;
    leesFormulier();
    try { await lokaal.zet(werk); if (location.hash === '#/nieuw') history.replaceState(null, '', `#/verhaal/${werk.id}`); status(`Bewaard op dit apparaat om ${new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}, nog niet verstuurd.`); }
    catch { status('Bewaren op dit apparaat lukt niet. Verstuur het verhaal voordat je de pagina sluit.', true); }
  }

  // Verkleinen haalt ook de verborgen gegevens uit de foto, zoals de GPS-locatie
  async function verklein(bestand) {
    const u = URL.createObjectURL(bestand);
    try {
      const i = new Image(); i.src = u; await i.decode();
      const k = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
      if (!blob) throw new Error('leeg');
      return { blob, b: c.width, h: c.height, bijschrift: '' };
    } finally { URL.revokeObjectURL(u); }
  }
  async function voegToe(bestanden) {
    const doel = werk, mis = [];
    for (const [n, b] of bestanden.entries()) {
      status(`Foto ${n + 1} van ${bestanden.length} verkleinen…`);
      try { doel.fotos.push(await verklein(b)); } catch { mis.push(b.name); }
      if (werk !== doel) return;
    }
    tekenFotos(); await bewaarHier();
    if (mis.length) status(`Deze browser kan ${mis.join(', ')} niet openen. Bewaar de foto als JPG en kies hem opnieuw.`, true);
  }
  const alsTekst = blob => new Promise((ja, nee) => { const r = new FileReader(); r.onload = () => ja(r.result.split(',')[1]); r.onerror = () => nee(r.error); r.readAsDataURL(blob); });

  async function verstuur(nieuweStatus) {
    if (bezig) return;
    if (zoekt) { // meteen na het intikken van de plaats op Publiceer getikt
      const v = werk; bezig = true; status('Plaats opzoeken…');
      await Promise.race([zoekt, new Promise(r => setTimeout(r, 8000))]);
      bezig = false; zoekt = null; if (werk !== v || !v) return;
    }
    const plekGoed = leesFormulier();
    if (!werk.titel.trim()) { status('Geef het verhaal een titel.', true); app.querySelector('[name=titel]').focus(); return; }
    if (!werk.datum) { status('Vul de datum in.', true); app.querySelector('[name=datum]').focus(); return; }
    if (!plekGoed) { status('Het punt op de route klopt niet. Schrijf het als 62.101, 7.206.', true); app.querySelector('#plek').focus(); return; }
    bezig = true; clearTimeout(timer);
    const v = werk, slot = aan => app.querySelectorAll('main button, main input, main textarea, main select').forEach(b => { if (aan) { b.dataset.was = b.disabled ? 1 : ''; b.disabled = true; } else b.disabled = !!b.dataset.was; });
    slot(true);
    try {
      await lokaal.zet(v).catch(() => {});
      const nog = v.fotos.filter(f => !f.id);
      for (const [n, f] of nog.entries()) {
        status(`Foto ${n + 1} van ${nog.length} versturen…`);
        f.id = (await API.roep('foto', { data: await alsTekst(f.blob), naam: `${v.datum} ${v.titel}`.slice(0, 80) })).id;
        delete f.blob;
        await lokaal.zet(v).catch(() => {}); // valt de verbinding weg, dan gaan we hier verder
      }
      status('Verhaal versturen…');
      const a = await API.roep('bewaarVerhaal', { ...v, status: nieuweStatus });
      await lokaal.weg(v.id).catch(() => {});
      let gemeld = '';
      if (a.verhaal.melding === 'wacht' && !(a.verhaal.zichtbaarVanaf > vandaag())) {
        // De opslag wacht een halve minuut en verstuurt dan, ook als je deze pagina sluit. Lukt dit niet, dan gaat de melding de volgende ochtend uit.
        a.verhaal.melding = 'verstuurd'; gemeld = ', de melding volgt over een halve minuut';
        API.roep('meld', { wacht: true }).then(({ aantal }) => meld(aantal ? `${aantal} ${aantal === 1 ? 'melding' : 'meldingen'} verstuurd` : 'Nog niemand krijgt meldingen')).catch(() => meld('De melding volgt later.'));
      }
      vervang('verhalen', a.verhaal); werk = null;
      meld(nieuweStatus === 'concept' ? 'Concept bewaard' : a.verhaal.zichtbaarVanaf > vandaag() ? `Klaar, zichtbaar vanaf ${datum(a.verhaal.zichtbaarVanaf)}` : 'Gepubliceerd' + gemeld);
      location.hash = '#/verhalen';
    } catch (x) {
      if (x.code === 'login') { werk = null; toonLogin('Log opnieuw in. Je verhaal is op dit apparaat bewaard.'); return; }
      slot(false); status(`${x.message} Je verhaal staat nog op dit apparaat.`, true);
    } finally { bezig = false; }
  }

  app.addEventListener('click', async e => {
    const k = e.target.closest('[data-doe]'); if (!k) return;
    const i = +k.dataset.i, doe = k.dataset.doe;
    if (doe === 'uitloggen') { if (timer) await bewaarHier(); API.uitloggen(); data = werk = null; toonLogin(); }
    if (doe === 'concept') verstuur('concept');
    if (doe === 'publiceer') verstuur('openbaar');
    if (doe === 'links' || doe === 'rechts') { const j = i + (doe === 'links' ? -1 : 1); [werk.fotos[i], werk.fotos[j]] = [werk.fotos[j], werk.fotos[i]]; tekenFotos(); bewaarStraks(); }
    if (doe === 'weg-foto') { werk.fotos.splice(i, 1); tekenFotos(); bewaarStraks(); }
    if (doe === 'zoekplek') zoekPlek(true);
    if (doe === 'hier') {
      if (!navigator.geolocation) return status('Dit apparaat geeft geen locatie door.', true);
      k.disabled = true; status('Locatie zoeken…');
      navigator.geolocation.getCurrentPosition(p => { k.disabled = false; const v = document.getElementById('plek'); if (v) { v.value = `${p.coords.latitude.toFixed(3)}, ${p.coords.longitude.toFixed(3)}`; plekHulp(); bewaarHier(); } }, () => { k.disabled = false; status('Je locatie is niet gevonden. Geef toestemming of vul het punt zelf in.', true); }, { timeout: 15000, maximumAge: 300000 });
    }
    if (doe === 'herstel') { if (!confirm('Je niet verstuurde wijzigingen weggooien?')) return; clearTimeout(timer); const id = werk.id; await lokaal.weg(id); toonVerhaal(id); }
    if (doe === 'weg-verhaal') {
      const v = werk, online = data.verhalen.some(x => x.id === v.id);
      if (!confirm(online ? `"${v.titel}" verwijderen, met de foto's en reacties?` : 'Dit concept weggooien?')) return;
      clearTimeout(timer);
      try { if (online) await API.roep('verwijderVerhaal', { id: v.id }); await lokaal.weg(v.id).catch(() => {}); data.verhalen = data.verhalen.filter(x => x.id !== v.id); data.reacties = data.reacties.filter(r => r.verhaalId !== v.id); bewaarKopie(); werk = null; meld('Verwijderd'); location.hash = '#/verhalen'; } catch (x) { status(x.message, true); }
    }
    if (doe === 'weg-reactie') {
      const r = data.reacties.find(r => r.id === k.dataset.id); if (!confirm(`De reactie van ${r.naam} verwijderen?`)) return;
      try { await API.roep('verwijderReactie', { id: r.id }); data.reacties = data.reacties.filter(x => x !== r); bewaarKopie(); toonReacties(); meld('Reactie verwijderd'); } catch (x) { meld(x.message); }
    }
  });

  async function ga() {
    if (!data) return;
    if (timer) await bewaarHier();
    werk = null;
    const [, deel, id] = location.hash.split('/');
    scrollTo(0, 0);
    if (deel === 'nieuw') return toonVerhaal();
    if (deel === 'verhaal') return toonVerhaal(decodeURIComponent(id));
    if (deel === 'reis') return toonReis(decodeURIComponent(id));
    if (deel === 'reizen') return toonReizen();
    if (deel === 'reacties') return toonReacties();
    toonVerhalen();
  }
  // Verversen kan op de lijsten, niet terwijl je schrijft
  TREK(laad, () => !!data && !werk && !app.querySelector('form'));
  addEventListener('hashchange', ga);
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) bewaarHier(); });
  addEventListener('beforeunload', e => { if (bezig) e.preventDefault(); });

  async function laad() {
    const kopie = API.kopie();
    app.innerHTML = '<main class="laden"><p>Even laden…</p></main>';
    try { data = await API.roep('lees'); bewaarKopie(); } catch (x) {
      if (x.code === 'login') return toonLogin(x.message);
      if (kopie?.rol !== 'beheer') { app.innerHTML = `<main class="laden"><p>${esc(x.message)}</p><button class="knop">Opnieuw proberen</button></main>`; app.querySelector('button').onclick = laad; return; }
      data = kopie; meld('Geen verbinding. Je kunt wel schrijven; versturen kan later.');
    }
    if (data.rol !== 'beheer') { data = null; return toonLogin('Je bent ingelogd als bezoeker. Voor beheer is een ander wachtwoord nodig.'); }
    navigator.storage?.persist?.();
    ga();
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  API.ingelogd() && !API.demo ? laad() : toonLogin();
})();
