// Omlaag trekken om te verversen, in de app op het beginscherm van de iPhone.
// In een gewone browser zit dit er al in, dus daar doet dit niets.
window.TREK = (doe, mag = () => true) => {
  const GENOEG = 130;
  let begin = null, ver = 0, bezig = false;
  const el = document.createElement('div');
  el.className = 'trek'; el.setAttribute('role', 'status'); el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5"/></svg><span class="onzichtbaar"></span>';
  document.body.append(el);
  const zet = d => { el.style.transform = `translate(-50%, ${Math.min(d / 2, 84) - 60}px)`; el.firstChild.style.transform = `rotate(${d * 2}deg)`; el.classList.toggle('genoeg', d >= GENOEG); };
  const weg = () => { begin = null; ver = 0; el.classList.remove('sleept', 'draait', 'genoeg'); el.style.transform = el.firstChild.style.transform = ''; };
  addEventListener('touchstart', e => {
    begin = navigator.standalone === true && !bezig && e.touches.length === 1 && scrollY <= 0 && !document.querySelector('dialog[open]') && mag() ? [e.touches[0].clientX, e.touches[0].clientY] : null;
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (!begin) return;
    const dx = Math.abs(e.touches[0].clientX - begin[0]), dy = e.touches[0].clientY - begin[1];
    // Opzij vegen, inzoomen of gewoon scrollen telt niet
    if (e.touches.length > 1 || scrollY > 0 || (ver < 20 && dx > 12 && dx > dy)) return weg();
    ver = Math.max(0, dy);
    if (ver > 12) { el.classList.add('sleept'); zet(ver); }
  }, { passive: true });
  addEventListener('touchcancel', () => { if (!bezig) weg(); });
  addEventListener('touchend', async () => {
    if (!begin) return;
    const door = ver >= GENOEG;
    if (!door) return weg();
    begin = null; bezig = true;
    el.classList.remove('sleept'); el.classList.add('draait'); zet(GENOEG); el.firstChild.style.transform = ''; el.lastChild.textContent = 'Verversen…';
    try { await doe(); } finally { bezig = false; el.lastChild.textContent = ''; weg(); }
  });
};
