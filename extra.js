// Web pública: instalación como app y, si los datos van cifrados, la clave.
(() => {
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  let aviso; const b = document.getElementById('bInstalar');
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); aviso = e; b.hidden = false; });
  addEventListener('appinstalled', () => { b.hidden = true; });
  b.onclick = async () => { if (!aviso) return; aviso.prompt(); await aviso.userChoice; aviso = null; b.hidden = true; };
})();
