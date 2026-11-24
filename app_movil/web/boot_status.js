// Estado previo al primer frame. Nunca muestra excepciones, URLs o credenciales.
(() => {
  const panel = document.getElementById('uam-boot');
  const message = document.getElementById('uam-boot-message');
  const retry = document.getElementById('uam-boot-retry');
  let ready = false;
  const failed = () => {
    if (ready) return;
    message.textContent = 'No se pudo iniciar UAM Connect. Revisa tu conexión y vuelve a intentarlo.';
    retry.hidden = false;
  };
  window.uamBootFailure = failed;
  retry.addEventListener('click', () => window.location.reload());
  const timeout = setTimeout(failed, 45000);
  window.addEventListener('flutter-first-frame', () => {
    ready = true;
    clearTimeout(timeout);
    panel.remove();
    delete window.uamBootFailure;
  }, { once: true });
  window.addEventListener('error', failed);
  window.addEventListener('unhandledrejection', failed);
})();
