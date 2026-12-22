import { initTasksPage } from "./tasks.js";
import { initHousePage } from "./house.js";
import { initStorePage, initRequestsPage } from "./economy.js";
import { initCommunityPage } from "./community.js";
import { initStudentsPage } from "./students.js";
import { initReportsPage } from "./reports.js";
import { initSettingsPage } from "./settings.js";
import { initExamPage } from "./examen.js";
import { initEventsPage } from "./eventos.js";

const routes = new Set(["home", "reglas", "lore", "ajustes", "casa", "calendario", "tareas", "tienda", "solicitudes", "alumnos", "reportes", "examen", "eventos"]);
let currentRoute = "";
let profile = null;
let routeRequest = 0;

function closeMenu(restoreFocus = false) {
  const menu = document.getElementById("academic-menu");
  const button = document.getElementById("menu-toggle");
  menu.classList.remove("open");
  button.setAttribute("aria-expanded", "false");
  if (restoreFocus) button.focus();
}

export function setRouterProfile(value) {
  profile = value;
}

function routeFromHash() {
  const requested = location.hash.slice(1).toLowerCase();
  if (!routes.has(requested)) return "home";
  if (requested === "examen" && !["alumno", "profesor"].includes(profile?.rol)) return "home";
  if (profile?.rol === "profesor" && ["casa", "calendario"].includes(requested)) return "home";
  if (profile?.rol !== "profesor" && ["alumnos", "reportes"].includes(requested)) return "home";
  if (requested === "solicitudes" && !(profile?.esAdmin === true || profile?.rol === "admin")) return "home";
  return requested;
}

function setActiveLinks(route) {
  document.querySelectorAll("[data-route]").forEach(link => {
    const active = link.dataset.route === route;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

export async function renderRoute(force = false) {
  const content = document.getElementById("page-content");
  const route = routeFromHash();
  if (location.hash.slice(1).toLowerCase() !== route) history.replaceState(null, "", `#${route}`);
  closeMenu();
  if (!force && route === currentRoute) return;
  const request = ++routeRequest;
  document.getElementById("portal-banner").hidden = route !== "home";
  currentRoute = route;
  content.setAttribute("aria-busy", "true");
  content.innerHTML = '<div class="loading-card"><span class="spinner"></span><p>Abriendo el grimorio…</p></div>';
  setActiveLinks(route);
  try {
    const response = await fetch(`./pages/${route}.html`);
    if (!response.ok) throw new Error(`No se encontró ${route}`);
    const html = await response.text();
    if (request !== routeRequest) return;
    content.innerHTML = html;
    const heading = content.querySelector("h1");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
    if (route === "home") await initCommunityPage();
    if (route === "tareas") await initTasksPage();
    if (route === "casa") await initHousePage();
    if (route === "tienda") await initStorePage();
    if (route === "solicitudes") await initRequestsPage();
    if (route === "alumnos") await initStudentsPage();
    if (route === "reportes") await initReportsPage();
    if (route === "ajustes") initSettingsPage(profile);
    if (route === "examen") initExamPage(profile);
    if (route === "eventos") await initEventsPage(profile);
  } catch {
    if (request !== routeRequest) return;
    content.innerHTML = '<div class="soon"><span>✦</span><h1>No se pudo abrir</h1><p>Revisa tu conexión y vuelve a intentarlo.</p><button type="button" class="store-secondary">Reintentar</button></div>';
    content.querySelector("button").addEventListener("click", () => renderRoute(true));
  } finally {
    if (request === routeRequest) {
      content.setAttribute("aria-busy", "false");
      window.scrollTo(0, 0);
    }
  }
}

export function startRouter() {
  window.addEventListener("hashchange", () => renderRoute());
  document.getElementById("menu-toggle").addEventListener("click", event => {
    const menu = document.getElementById("academic-menu");
    const open = menu.classList.toggle("open");
    event.currentTarget.setAttribute("aria-expanded", String(open));
    if (open) menu.querySelector("a:not([hidden])")?.focus();
  });
  document.addEventListener("click", event => {
    const menu = document.getElementById("academic-menu");
    if (!menu.classList.contains("open")) return;
    const link = event.target.closest("#academic-menu a");
    if (link) {
      if (link.dataset.route === currentRoute) closeMenu(true);
    } else if (!event.target.closest("#academic-menu, #menu-toggle")) closeMenu();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && document.getElementById("academic-menu").classList.contains("open")) closeMenu(true);
  });
  matchMedia("(max-width: 850px)").addEventListener("change", () => closeMenu());
  if (!location.hash || !routes.has(routeFromHash())) history.replaceState(null, "", "#home");
  return renderRoute(true);
}
