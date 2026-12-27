/* INSTALLING ON A PHONE
   Offers "Install app" until the app is running from the home screen. */
{
  const bar = document.getElementById('install'), how = document.getElementById('how'), add = document.getElementById('add'), no = document.getElementById('no');
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let ask = null, hidden = false;
  try { hidden = sessionStorage.getItem('yard-noinstall'); } catch {}

  if (!installed && !hidden) bar.hidden = false;
  add.onclick = async () => {
    if (ask) { ask.prompt(); const r = await ask.userChoice; ask = null; if (r.outcome === 'accepted') bar.hidden = true; return; }
    how.textContent = iphone ? 'Open this page in Safari, tap Share, then Add to Home Screen.' : 'Open your browser menu, then tap Install app or Add to Home screen.';
  };
  no.onclick = () => { bar.hidden = true; try { sessionStorage.setItem('yard-noinstall', '1'); } catch {} };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
  addEventListener('appinstalled', () => { bar.hidden = true; });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
