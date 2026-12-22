// Meldingen op het telefoonscherm. Op een iPhone kan dat alleen als de site op het beginscherm staat.
window.MELDING = (() => {
  const { esc } = HULP;
  const BAK = 'melding-reissite'; // hier vindt sw.js de inlog om de titel op te halen
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const alsApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const kan = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let sleutel = '', rol = '', abo = null, klaar = false, bericht = '', bezig = false;

  const magZien = () => sleutel && !API.demo && (SITE.meldingen === 'iedereen' || (SITE.meldingen === 'beheer' && rol === 'beheer'));
  const alsBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const zelfdeSleutel = a => { const k = a.options?.applicationServerKey; return !k || String(new Uint8Array(k)) === String(alsBytes(sleutel)); };
  async function bewaarInlog() {
    const c = await caches.open(BAK);
    await c.put('inlog', new Response(JSON.stringify({ api: new URL(SITE.api || 'api', location.href).href, token: API.token() })));
  }

  async function start(data) {
    sleutel = data.meldSleutel || ''; rol = data.rol;
    if (!magZien() || !kan) { klaar = true; return teken(); }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      abo = await reg?.pushManager.getSubscription() || null;
      if (abo && (Notification.permission !== 'granted' || !zelfdeSleutel(abo))) { await abo.unsubscribe(); abo = null; }
      if (abo) {
        await bewaarInlog();
        // Telefoons vernieuwen hun meldadres soms: dan opnieuw doorgeven
        if (localStorage.getItem('reissite-melding') !== abo.endpoint) { await API.roep('aanmelden', { endpoint: abo.endpoint }); localStorage.setItem('reissite-melding', abo.endpoint); }
      }
    } catch { /* volgende keer opnieuw */ }
    klaar = true; teken();
  }

  async function aan() {
    // Eerst de vraag aan de telefoon: die mag alleen direct na een tik
    const mag = await Notification.requestPermission();
    if (mag !== 'granted') { bericht = mag === 'denied' ? '' : 'Je hebt nog geen toestemming gegeven.'; return; }
    await navigator.serviceWorker.register('sw.js');
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, nee) => setTimeout(() => nee(new Error('Meldingen aanzetten lukt nu niet. Sluit de site en probeer het opnieuw.')), 15000))]);
    const a = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: alsBytes(sleutel) });
    try { await API.roep('aanmelden', { endpoint: a.endpoint }); } catch (x) { await a.unsubscribe().catch(() => {}); throw x; }
    await bewaarInlog();
    localStorage.setItem('reissite-melding', a.endpoint); abo = a; bericht = '';
  }
  async function uit() {
    if (kan && !abo) abo = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() || null;
    const e = abo?.endpoint;
    if (abo) await abo.unsubscribe();
    abo = null; localStorage.removeItem('reissite-melding'); await caches.delete(BAK);
    if (e) await API.roep('afmelden', { endpoint: e }).catch(() => {}); // lukt dit niet, dan ruimt de opslag het adres later op
  }

  function inhoud() {
    if (!kan) {
      if (!iphone || alsApp) return '';
      return `<details><summary>Meldingen op je iPhone</summary><p>Krijg een melding als er een nieuw verhaal is. Zet de site daarvoor eerst op je beginscherm:</p>
        <ol><li>Open deze site in Safari en tik op de deelknop.</li><li>Kies <b>Zet op beginscherm</b>.</li><li>Open de site via het nieuwe icoon, log in en tik op <b>Stuur mij meldingen</b>.</li></ol></details>`;
    }
    if (abo) return `<p>Meldingen staan aan op dit apparaat.</p><div>${rol === 'beheer' ? '<button class="knop licht" data-meld="proef">Stuur proefmelding</button>' : ''}<button class="kaal" data-meld="uit">Zet uit</button></div>`;
    if (Notification.permission === 'denied') return '<p>Meldingen zijn geblokkeerd. Zet ze aan bij de instellingen van je telefoon of browser en open de site opnieuw.</p>';
    return '<p>Weten wanneer er een nieuw verhaal is?</p><div><button class="knop" data-meld="aan">Stuur mij meldingen</button></div>';
  }
  function teken() {
    const el = document.getElementById('meldingen');
    if (!el) return;
    const h = klaar && magZien() ? inhoud() : '';
    el.hidden = !h;
    el.innerHTML = h && h + `<p class="meldstatus" role="status">${esc(bericht)}</p>`;
    el.querySelectorAll('button').forEach(b => { b.disabled = bezig; });
  }
  document.addEventListener('click', async e => {
    const k = e.target.closest('[data-meld]');
    if (!k || bezig) return;
    const wat = k.dataset.meld;
    const werk = wat === 'aan' ? aan() : wat === 'uit' ? uit() : API.roep('proefmelding', { endpoint: abo.endpoint }).then(() => { bericht = 'Verstuurd. De melding komt binnen een paar tellen.'; });
    bezig = true; bericht = wat === 'aan' ? 'Meldingen aanzetten…' : wat === 'uit' ? '' : 'Proefmelding versturen…'; teken();
    const was = bericht;
    try { await werk; if (bericht === was) bericht = ''; } catch (x) { bericht = x instanceof API.ApiFout || x.message?.startsWith('Meldingen') ? x.message : 'Dit lukt niet op dit apparaat.'; }
    bezig = false; teken();
  });
  return { start, teken, uit };
})();
