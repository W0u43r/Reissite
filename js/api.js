// Praat met de opslag: Google (Apps Script) of de lokale server. Beide kennen dezelfde acties.
(() => {
  const vraag = new URLSearchParams(location.search);
  const demo = vraag.has('demo');
  const SLEUTEL = 'reissite-token', KOPIE = 'reissite-kopie';
  let demoData = null;

  class ApiFout extends Error {
    constructor(tekst, code) { super(tekst); this.code = code; }
  }

  async function demoActie(actie, d) {
    demoData ||= await (await fetch('voorbeeld/data.json')).json();
    demoData.harten ||= {};
    if (actie === 'lees') return structuredClone({ ...demoData, rol: 'gezin' });
    if (actie === 'hart') {
      const k = d.verhaalId + (d.foto ? '/' + d.foto : '');
      return { aantal: demoData.harten[k] = Math.max(0, (demoData.harten[k] || 0) + (d.aan ? 1 : -1)) };
    }
    if (actie === 'reageer') {
      const r = { id: d.id, verhaalId: d.verhaalId, naam: d.naam, tekst: d.tekst, tijd: new Date().toISOString() };
      demoData.reacties.push(r);
      return { reactie: r };
    }
    throw new ApiFout('Dit kan niet in het voorbeeld.', 'demo');
  }

  async function roep(actie, data = {}) {
    if (demo) return demoActie(actie, data);
    let antwoord;
    try {
      // text/plain: zo stuurt de browser geen extra controleverzoek, dat Apps Script niet kent
      const r = await fetch(SITE.api || 'api', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...data, actie, token: localStorage.getItem(SLEUTEL) || '' })
      });
      antwoord = await r.json();
    } catch {
      throw new ApiFout('Geen verbinding met de opslag. Controleer je internet en probeer het opnieuw.', 'netwerk');
    }
    if (antwoord.fout) {
      if (antwoord.code === 'login') { localStorage.removeItem(SLEUTEL); localStorage.removeItem(KOPIE); }
      throw new ApiFout(antwoord.fout, antwoord.code);
    }
    return antwoord;
  }

  window.API = {
    demo, roep, ApiFout,
    token: () => localStorage.getItem(SLEUTEL) || '',
    ingelogd: () => demo || !!localStorage.getItem(SLEUTEL),
    async login(wachtwoord) {
      const a = await roep('login', { wachtwoord });
      localStorage.setItem(SLEUTEL, a.token);
      return a.rol;
    },
    uitloggen() { localStorage.removeItem(SLEUTEL); localStorage.removeItem(KOPIE); },
    kopie() { try { return demo ? null : JSON.parse(localStorage.getItem(KOPIE)); } catch { return null; } },
    bewaarKopie(d) { if (!demo) try { localStorage.setItem(KOPIE, JSON.stringify(d)); } catch { /* vol: dan maar zonder */ } },
    fotoUrl(id, breed = 1600) {
      // Keuzepagina: het voorbeeld met eigen foto's, die alleen in deze browser blijven
      if (demo) try {
        const eigen = parent.EIGEN_FOTOS, volgorde = ['fjord', 'haarspeld', 'avond', 'trein', 'waterval', 'bergen', 'rots', 'tent', 'veerboot', 'strand'];
        if (eigen?.length) return eigen[Math.max(0, volgorde.indexOf(id.slice(10))) % eigen.length];
      } catch { /* geen keuzepagina eromheen */ }
      if (id.startsWith('voorbeeld-')) return `voorbeeld/${id}.jpg`;
      if (id.startsWith('lokaal-')) return `foto/${id}.jpg`;
      return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${breed}`;
    },
    // Tweede adres, voor als Drive de eerste keer weigert
    fotoReserve: (id, breed = 1600) => /^(voorbeeld|lokaal)-/.test(id) ? '' : `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w${breed}`
  };

  window.HULP = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
    datum(s, opties = { day: 'numeric', month: 'long', year: 'numeric' }) {
      const d = new Date(/^\d{4}-\d\d-\d\d$/.test(s) ? s + 'T12:00:00' : s);
      return isNaN(d) ? '' : d.toLocaleDateString('nl-NL', opties);
    },
    vandaag() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); },
    nieuwId: () => crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12)
  };

  // Foto's die niet laden: één keer het reserve-adres proberen
  document.addEventListener('error', e => {
    const i = e.target;
    if (i.tagName === 'IMG' && i.dataset.reserve) { const u = i.dataset.reserve; delete i.dataset.reserve; i.src = u; }
  }, true);
})();
