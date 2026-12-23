// Licht of donker. Uit zichzelf volgt de site het toestel. Met de knop kies je zelf; dat onthoudt dit apparaat.
// Kies je weer wat het toestel ook doet, dan volgt de site het toestel opnieuw.
window.STAND = (() => {
  const VAK = 'reissite-stand', toestel = matchMedia('(prefers-color-scheme: dark)');
  const kan = !window.SITE_THEMA || SITE_THEMA === 'strak-vlak'; // andere ontwerpen hebben geen donkere stand
  let keuze = '';
  try { keuze = localStorage.getItem(VAK) || ''; } catch { /* privévenster */ }
  if (!['licht', 'donker'].includes(keuze)) keuze = '';
  const donker = () => kan && (keuze ? keuze === 'donker' : toestel.matches);
  const ICOON = {
    maan: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
    zon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5"/></svg>'
  };
  const naam = () => donker() ? 'Lichte weergave' : 'Donkere weergave';
  function toe() {
    if (!kan) { document.getElementById('nacht').media = 'not all'; return; }
    document.getElementById('nacht').media = donker() ? 'all' : 'not all';
    document.querySelector('[name=color-scheme]').content = donker() ? 'dark' : 'only light';
    document.querySelectorAll('[name=theme-color][media]').forEach(m => { m.content = donker() ? '#16181c' : '#f4f5f7'; });
    document.querySelectorAll('[data-stand]').forEach(b => { b.innerHTML = donker() ? ICOON.zon : ICOON.maan; b.setAttribute('aria-label', naam()); b.title = naam(); });
    dispatchEvent(new Event('stand'));
  }
  toestel.addEventListener('change', toe);
  document.addEventListener('click', e => {
    if (!e.target.closest('[data-stand]')) return;
    const nieuw = !donker();
    keuze = nieuw === toestel.matches ? '' : nieuw ? 'donker' : 'licht';
    try { keuze ? localStorage.setItem(VAK, keuze) : localStorage.removeItem(VAK); } catch { /* dan alleen voor nu */ }
    toe();
  });
  toe();
  return { donker, knop: () => kan ? `<button type="button" class="standknop" data-stand aria-label="${naam()}" title="${naam()}">${donker() ? ICOON.zon : ICOON.maan}</button>` : '' };
})();
