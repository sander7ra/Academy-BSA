const staff = [
  ["Scaramouche", "523221093485"],
  ["Columbina", "525573260980"],
  ["Arlecchino", "525560587894"]
];

export function initSettingsPage(profile) {
  const $ = id => document.getElementById(id);
  const teacher = profile?.rol === "profesor";
  $("settings-name").textContent = profile?.nombre || "Integrante";
  $("settings-role").textContent = $("member-role").textContent;
  const photo = $("settings-photo");
  photo.onerror = () => {
    photo.onerror = null;
    photo.src = "./assets/images/members/default-member.svg";
  };
  photo.src = $("member-photo").src;
  $("settings-grade-row").hidden = teacher;
  $("settings-grade").textContent = profile?.grado || "Sin grado";
  const houses = teacher && Array.isArray(profile?.casasACargo) ? profile.casasACargo.filter(Boolean) : [];
  $("settings-house-label").textContent = teacher ? "Casas a cargo" : "Casa";
  $("settings-house").textContent = teacher ? houses.join(" · ") || "Sin casas asignadas" : profile?.casa || "Sin casa asignada";

  for (const [name, phone] of staff) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    const message = `Hola, ${name}. Vengo de la app de BSA y necesito ayuda de Dirección con: `;
    link.href = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = name;
    link.setAttribute("aria-label", `Contactar a ${name} por WhatsApp (abre otra pestaña)`);
    item.append(link);
    $("settings-staff").append(item);
  }

  const appearance = window.bsaAppearance;
  const { min, max, step } = appearance.limits;
  const theme = $("settings-theme");
  const smaller = $("settings-smaller");
  const larger = $("settings-larger");
  function render(value = appearance.get()) {
    theme.value = value.theme;
    $("settings-scale").value = `${value.scale}%`;
    smaller.disabled = value.scale <= min;
    larger.disabled = value.scale >= max;
  }
  theme.addEventListener("change", () => render(appearance.update({ theme: theme.value })));
  smaller.addEventListener("click", () => render(appearance.update({ scale: appearance.get().scale - step })));
  larger.addEventListener("click", () => render(appearance.update({ scale: appearance.get().scale + step })));
  $("settings-reset").addEventListener("click", () => render(appearance.reset()));
  window.bsaInstall?.refresh();
  render();
}
