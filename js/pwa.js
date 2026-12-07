let installPrompt = null;
let status = "";
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function refreshInstallButton() {
  const button = document.getElementById("install-app");
  const message = document.getElementById("install-message");
  if (button) button.hidden = installed();
  if (message) message.textContent = status || (installed() ? "La app ya está instalada." : "");
}
window.bsaInstall = { refresh: refreshInstallButton };

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  refreshInstallButton();
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  status = "Academia BSA se instaló.";
  refreshInstallButton();
});

document.addEventListener("click", async event => {
  const button = event.target.closest("#install-app");
  if (!button) return;
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = null;
    button.disabled = true;
    try {
      await prompt.prompt();
      const result = await prompt.userChoice;
      status = result.outcome === "accepted" ? "Instalación solicitada." : "Puedes instalarla después.";
    } catch {
      status = "No se pudo abrir la instalación. Prueba desde el menú del navegador.";
    } finally {
      button.disabled = false;
      refreshInstallButton();
    }
    return;
  }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  status = ios
    ? "En Safari: Compartir → Añadir a pantalla de inicio."
    : window.isSecureContext
      ? "Busca Instalar app en el menú de Chrome o Edge."
      : "Abre la página publicada con HTTPS para instalarla.";
  refreshInstallButton();
});

refreshInstallButton();
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    status = "Recarga la página para preparar la instalación.";
    refreshInstallButton();
  });
}
