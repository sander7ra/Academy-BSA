import {
  HOUSES, registrationEnd, registrationScope, mexicoInput, mexicoTimestamp, listEvents, getEvent,
  myApplication, listApplications, myBalance, saveEvent, register, reviewApplication,
  scheduleVote, getMyVote, getResults, castVote, currentVoterId, listEventStudents, listVotes, removeEvent
} from "./eventos-datos.js";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City"
});
const statusNames = { pendiente: "Pendiente", aceptada: "Aceptada", rechazada: "Rechazada" };

function el(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  return node;
}

function button(text, action, primary = false) {
  const node = el("button", text, { type: "button", class: primary ? "store-primary" : "store-secondary" });
  node.addEventListener("click", action);
  return node;
}

function notice(text) {
  return el("p", text, { class: "event-note", role: "status" });
}

function field(label, control) {
  const wrapper = el("label", null, { class: "event-field" });
  wrapper.append(el("span", label), control);
  return wrapper;
}

function input(type, value = "", attributes = {}) {
  const node = el("input", null, { type, ...attributes });
  node.value = value;
  return node;
}

function checkbox(label, checked = false) {
  const control = input("checkbox");
  control.checked = checked;
  return { control, label: field(label, control) };
}

function select(options, value) {
  const node = el("select");
  for (const [key, label] of options) node.append(el("option", label, { value: key }));
  node.value = value;
  return node;
}

function section(title) {
  const node = el("section", null, { class: "event-block" });
  node.append(el("h3", title));
  return node;
}

function formButton(label) {
  return el("button", label, { type: "submit", class: "store-primary" });
}

function positiveInteger(control, maximum) {
  const value = +control.value;
  if (!Number.isInteger(value) || value < 0 || value > maximum) throw new Error("Revisa la cantidad de monedas o lugares.");
  return value;
}

function problem(error) {
  if (error.code === "permission-denied") {
    return "Firestore bloqueó la operación. Actualiza el evento y revisa su horario o los permisos de Eventos.";
  }
  return error.message || "No se pudo completar la acción.";
}

async function attempt(control, status, action) {
  control.disabled = true;
  status.textContent = "Guardando…";
  try {
    await action();
  } catch (error) {
    status.textContent = problem(error);
    control.disabled = false;
  }
}

function audienceEditor(initial, locked) {
  const mode = select([
    ["todos", "Todos los alumnos"],
    ["excepto", "Todos excepto…"],
    ["solo", "Solo permitir a…"]
  ], initial?.modo || "todos");
  mode.disabled = locked;

  const chosen = new Set(initial?.usuarios || []);
  const area = el("fieldset", null, { class: "event-audience" });
  area.append(el("legend", "¿Quién puede votar?"), field("Participantes", mode));
  const picker = el("div", null, { class: "event-audience-picker" });
  const search = input("search", "", { placeholder: "Ej. boosaurus", maxlength: "80" });
  const selectedList = el("div", null, { class: "event-actions" });
  const list = el("div", null, { class: "event-student-list" });
  const status = notice("");
  picker.append(field("Buscar por nombre o @usuario", search), selectedList, list, status);
  area.append(picker);
  let students;
  let loading = false;

  function paint() {
    picker.hidden = mode.value === "todos";
    if (picker.hidden) return;
    selectedList.replaceChildren();
    for (const id of chosen) {
      const profile = students?.find(person => person.id === id);
      const name = profile ? `@${profile.usuario}` : id;
      const remove = button(`Quitar ${name}`, () => { chosen.delete(id); paint(); });
      remove.disabled = locked;
      selectedList.append(remove);
    }
    if (!students) return;
    const term = search.value.trim().replace(/^@/, "").toLowerCase();
    const matches = students.filter(person => `${person.usuario} ${person.nombre}`.toLowerCase().includes(term));
    list.replaceChildren();
    if (!matches.length) list.append(notice("No se encontró ningún alumno."));
    for (const profile of matches) {
      const option = checkbox(`${profile.nombre || profile.usuario} · @${profile.usuario}`, chosen.has(profile.id));
      option.control.disabled = locked;
      option.control.addEventListener("change", () => {
        if (option.control.checked && chosen.size >= 200) {
          option.control.checked = false;
          status.textContent = "Puedes seleccionar hasta 200 alumnos.";
          return;
        }
        const focusIndex = matches.indexOf(profile);
        if (option.control.checked) chosen.add(profile.id);
        else chosen.delete(profile.id);
        paint();
        list.querySelectorAll("input")[focusIndex]?.focus();
      });
      list.append(option.label);
    }
  }

  async function load() {
    paint();
    if (picker.hidden || loading || students) return;
    loading = true;
    status.textContent = "Buscando alumnos…";
    try {
      students = await listEventStudents();
      status.textContent = "";
      paint();
    } catch (error) {
      status.textContent = problem(error);
      list.replaceChildren(button("Reintentar búsqueda", load));
    } finally {
      loading = false;
    }
  }

  mode.addEventListener("change", load);
  search.addEventListener("input", paint);
  load();
  return {
    area,
    value: () => {
      const users = mode.value === "todos" ? [] : [...chosen];
      if (mode.value !== "todos" && !users.length) throw new Error("Selecciona al menos un alumno o elige Todos.");
      return { modo: mode.value, usuarios: users };
    }
  };
}

function renderEditor(root, event, profile, open, back) {
  const settingsLocked = Boolean(event && (event.total > 0 || event.fase !== "preparacion"));
  const voteLocked = Boolean(event && event.fase !== "preparacion");
  const form = el("form", null, { class: "event-form event-block" });
  form.append(el("h2", event ? "Editar aviso" : "Crear evento"));
  const title = input("text", event?.titulo, { required: "", maxlength: "100" });
  const description = el("textarea", null, { required: "", maxlength: "4000", rows: "5" });
  description.value = event?.descripcion || "";
  form.append(field("Título", title), field("Descripción", description));

  const linkToggle = checkbox("Añadir enlace", Boolean(event?.enlace.url));
  const registrationToggle = checkbox("Añadir inscripciones", event?.inscripcion.activa);
  const voteToggle = checkbox("Añadir votación", Boolean(event && event.votacion.modo !== "ninguna"));
  const tools = el("div", null, { class: "event-actions event-tools" });
  tools.append(linkToggle.label, registrationToggle.label, voteToggle.label);
  form.append(el("h3", "Herramientas"), tools);

  const linkPanel = section("Enlace");
  const linkTitle = input("text", event?.enlace.texto, { maxlength: "60", placeholder: "Ir a Actividades" });
  const url = input("url", event?.enlace.url, { maxlength: "600", placeholder: "https://…" });
  linkPanel.append(field("Texto del botón", linkTitle), field("Dirección del enlace (https://)", url));

  const registration = section("Inscripciones");
  const paid = checkbox("Cobrar inscripción", Boolean(event?.inscripcion.costo));
  const cost = input("number", event?.inscripcion.costo || 30, { min: "1", max: "1000000", step: "1" });
  const costField = field("¿Cuántas coins cuesta inscribirse?", cost);
  const scope = select([["general", "Candidatos en general"], ["casas", "Candidatos por casa"]], registrationScope(event));
  const initialClose = event?.inscripcion.activa ? mexicoInput(registrationEnd(event)) : "";
  const close = input("datetime-local", initialClose);
  const existingMode = event?.votacion.modo;
  const review = checkbox("Revisar cada postulación antes de aceptarla", event?.inscripcion.revision ?? true);
  const evidence = checkbox("Pedir evidencia", event?.inscripcion.poster);
  registration.append(
    field("Agrupar inscripciones por", scope), field("Cierre de inscripciones (hora de CDMX)", close),
    paid.label, costField, review.label, evidence.label,
    el("p", "Si pides evidencia, explica en el aviso qué deben enviar y dónde. Puedes añadir un enlace al grupo.")
  );

  const poll = section("Votación");
  const audience = audienceEditor(event?.votacion.audiencia, voteLocked);
  const question = input("text", event?.votacion.pregunta, { maxlength: "160" });
  const optionPanel = el("div", null, { class: "event-option-editor" });
  const optionList = el("div", null, { class: "event-grid" });
  const add = button("Añadir opción", () => addOption());
  optionPanel.append(optionList, add);
  const electionHelp = el("p", "Las cuatro boletas se llenan con los candidatos aceptados de cada casa.");
  const candidates = checkbox("Usar candidatos aceptados como opciones", existingMode === "candidatos");
  poll.append(audience.area, field("Pregunta", question), candidates.label, optionPanel, electionHelp);
  form.append(linkPanel, registration, poll);

  function updateOptions() {
    const options = [...optionList.children];
    options.forEach((row, index) => {
      row.querySelector("label span").textContent = `Opción ${index + 1}`;
      row.querySelector("input").setAttribute("aria-label", `Opción ${index + 1}`);
      row.querySelector("button").disabled = voteLocked || options.length <= 2;
    });
    add.disabled = voteLocked || options.length >= 15;
  }

  function addOption(value = "") {
    const row = el("div", null, { class: "event-option-row" });
    const option = input("text", value, { maxlength: "120" });
    option.disabled = voteLocked;
    row.append(field("Opción", option), button("Quitar", () => {
      row.remove();
      updateOptions();
    }));
    optionList.append(row);
    updateOptions();
  }

  const existingOptions = event?.votacion.opciones;
  for (const option of existingOptions?.length ? existingOptions : ["", ""]) addOption(option);

  function votingMode() {
    if (!voteToggle.control.checked) return "ninguna";
    if (registrationToggle.control.checked && scope.value === "casas") return "casas";
    return registrationToggle.control.checked && candidates.control.checked ? "candidatos" : "general";
  }

  function updateTools() {
    const voting = votingMode();
    const enabled = registrationToggle.control.checked;
    const perHouse = enabled && scope.value === "casas";
    const mustReview = perHouse || voting === "candidatos" || evidence.control.checked;
    if (mustReview && enabled) review.control.checked = true;
    linkPanel.hidden = !linkToggle.control.checked;
    registration.hidden = !enabled;
    poll.hidden = voting === "ninguna";
    costField.hidden = !paid.control.checked;
    optionPanel.hidden = voting !== "general";
    electionHelp.hidden = voting !== "casas";
    candidates.label.hidden = !enabled || perHouse;
    registrationToggle.control.disabled = settingsLocked;
    scope.disabled = settingsLocked || !enabled;
    close.disabled = voteLocked || !enabled;
    close.required = enabled && !voteLocked;
    review.control.disabled = settingsLocked || mustReview;
    cost.disabled = settingsLocked || costField.hidden || registration.hidden;
    linkTitle.required = url.required = !linkPanel.hidden;
    linkTitle.disabled = url.disabled = linkPanel.hidden;
    question.required = !poll.hidden;
  }

  for (const control of [linkToggle.control, registrationToggle.control, voteToggle.control, paid.control, evidence.control, scope, candidates.control]) {
    control.addEventListener("change", updateTools);
  }
  voteToggle.control.disabled = candidates.control.disabled = settingsLocked;
  question.disabled = voteLocked;
  paid.control.disabled = evidence.control.disabled = settingsLocked;
  updateTools();

  const status = notice("");
  const submit = formButton(event ? "Guardar cambios" : "Publicar evento");
  const actions = el("div", null, { class: "event-actions" });
  actions.append(submit, button("Cancelar", () => event ? open(event.id) : back()));
  form.append(status, actions);

  form.addEventListener("submit", eventSubmit => {
    eventSubmit.preventDefault();
    attempt(submit, status, async () => {
      const enabled = registrationToggle.control.checked;
      const voting = votingMode();
      const options = voting === "general" ? [...optionList.querySelectorAll("input")].map(item => item.value.trim()) : [];
      if (!title.value.trim() || !description.value.trim()) throw new Error("Escribe el título y la descripción.");
      if (voting !== "ninguna" && !question.value.trim()) throw new Error("Escribe una pregunta.");
      if (voting === "general" && (options.some(text => !text || text.includes("|")) || new Set(options).size !== options.length)) {
        throw new Error("Escribe opciones distintas y completas, sin usar el símbolo |.");
      }
      const rawUrl = linkToggle.control.checked ? url.value.trim() : "";
      const votingAudience = voting === "ninguna" ? { modo: "todos", usuarios: [] } : audience.value();
      const linkText = linkToggle.control.checked ? linkTitle.value.trim() : "";
      if (rawUrl && (!rawUrl.startsWith("https://") || !linkText)) throw new Error("Escribe un enlace https:// y el nombre del botón.");
      const preserveDeadline = event && (!enabled || close.value === initialClose);
      const deadline = !enabled ? null
        : preserveDeadline ? event.cierraInscripcionEn ?? null : mexicoTimestamp(close.value);
      if (enabled && !preserveDeadline && deadline.toMillis() <= Date.now()) {
        throw new Error("Elige una fecha de cierre posterior a la hora actual.");
      }
      const values = {
        titulo: title.value.trim(), descripcion: description.value.trim(),
        cierraInscripcionEn: deadline,
        enlace: { texto: linkText, url: rawUrl },
        inscripcion: settingsLocked ? event.inscripcion : {
          activa: enabled,
          costo: enabled && paid.control.checked ? positiveInteger(cost, 1000000) : 0,
          cupo: 0,
          revision: enabled && review.control.checked,
          poster: enabled && evidence.control.checked,
          alcance: enabled ? scope.value : "general"
        },
        votacion: voteLocked ? event.votacion : {
          modo: voting, pregunta: voting === "ninguna" ? "" : question.value.trim(),
          opciones: options, audiencia: votingAudience
        }
      };
      const created = await saveEvent(event?.id, values, profile);
      await open(event?.id || created.id, event ? "Cambios guardados." : "Evento publicado.");
    });
  });
  root.replaceChildren(form);
  title.focus();
}

async function studentRegistration(event, profile, application, open) {
  const panel = section("Inscripción");
  const closes = registrationEnd(event);
  panel.append(el("p", `Cierra el ${dateFormat.format(event.cierraInscripcionEn ? closes : closes - 60000)} (CDMX). ${event.inscripcion.costo ? `Costo: ${event.inscripcion.costo} coins.` : "Inscripción gratuita."}`));
  if (application) {
    panel.append(notice(statusNames[application.estado] +
      (application.estado === "rechazada" && application.costo ? ` · Reembolso: ${application.costo} coins.` : "")));
    return panel;
  }
  if (Date.now() >= closes || event.fase !== "preparacion") {
    panel.append(notice("Las inscripciones cerraron."));
    return panel;
  }
  const cost = event.inscripcion.costo;
  const balance = cost ? await myBalance() : 0;
  if (cost) panel.append(el("p", `Tu saldo: ${balance} coins.`));
  const group = registrationScope(event) === "casas" ? String(profile.casa || "").replace(/^Casa /, "") : "general";
  const noHouse = !Object.hasOwn(event.aceptados, group);
  if (noHouse || balance < cost) {
    panel.append(notice(noHouse ? "Tu perfil necesita una casa asignada." : "Aún no tienes suficientes coins."));
    return panel;
  }
  const sent = checkbox("Ya envié la evidencia solicitada");
  if (event.inscripcion.poster) panel.append(sent.label);
  const status = notice("");
  const action = button("Confirmar inscripción", () => {
    if (event.inscripcion.poster && !sent.control.checked) {
      status.textContent = "Envía la evidencia indicada en el aviso y marca la casilla.";
      return;
    }
    if (!confirm(`¿Confirmar tu única postulación a este evento?${cost ? ` Se descontarán ${cost} coins.` : ""}`)) return;
    attempt(action, status, async () => {
      await register(event.id, profile, event.inscripcion.poster);
      await open(event.id, "Inscripción registrada.");
    });
  }, true);
  panel.append(action, status);
  return panel;
}

async function teacherApplications(event, open) {
  const panel = section("Postulaciones");
  const groups = registrationScope(event) === "casas" ? HOUSES : ["general"];
  const seats = groups.map(key => `${key === "general" ? "General" : key} · ${event.aceptados[key].length} aceptados`);
  panel.append(el("p", `Cierre: ${dateFormat.format(registrationEnd(event) - (event.cierraInscripcionEn ? 0 : 60000))} (CDMX).`, { class: "event-meta" }));
  panel.append(el("p", seats.join("  ·  "), { class: "event-meta" }));
  const applications = await listApplications(event.id);
  if (!applications.length) panel.append(notice("Aún no hay postulaciones."));
  for (const application of applications) {
    const row = el("article", null, { class: "event-entry" });
    row.append(el("strong", application.nombre), el("p", [application.casa, statusNames[application.estado],
      application.poster ? "Indicó que envió la evidencia" : "", dateFormat.format(application.creadaEn.toMillis())
    ].filter(Boolean).join(" · "), { class: "event-meta" }));
    if (application.estado === "pendiente") {
      const status = notice("");
      const actions = el("div", null, { class: "event-actions" });
      function review(accept, control) {
        const message = accept
          ? (event.inscripcion.poster ? `¿Confirmas que revisaste la evidencia de ${application.nombre}?` : `¿Aceptar a ${application.nombre}?`)
          : `¿Rechazar a ${application.nombre}?${application.costo ? ` Se devolverán ${application.costo} coins.` : ""}`;
        if (confirm(message)) attempt(control, status, async () => {
          await reviewApplication(event.id, application.id, accept);
          await open(event.id, accept ? "Postulación aceptada." : "Postulación rechazada.");
        });
      }
      const accept = button("Aceptar", () => review(true, accept), true);
      const reject = button(application.costo ? "Rechazar y reembolsar" : "Rechazar", () => review(false, reject));
      actions.append(accept, reject);
      row.append(actions, status);
    }
    panel.append(row);
  }
  return panel;
}

function voteScheduler(event, open) {
  const area = section("Programar votación");
  if (event.inscripcion.activa && Date.now() < registrationEnd(event)) {
    area.append(notice("Podrás programarla cuando cierren las inscripciones."));
    return area;
  }
  const missingCandidates = event.votacion.modo === "casas" ? !HOUSES.some(house => event.aceptados[house].length)
    : event.votacion.modo === "candidatos" && !event.aceptados.general.length;
  if (event.pendientes > 0 || missingCandidates) {
    area.append(notice(event.pendientes ? "Resuelve todas las postulaciones pendientes." : "Hace falta al menos un candidato aceptado."));
    return area;
  }
  const now = Date.now();
  const form = el("form", null, { class: "event-form" });
  const start = input("datetime-local", mexicoInput(Math.ceil(now / 60000) * 60000), { required: "" });
  const end = input("datetime-local", mexicoInput(now + 86400000), { required: "" });
  const status = notice("");
  const submit = formButton("Programar votación");
  form.append(field("Abre (CDMX)", start), field("Cierra (CDMX)", end), submit, status);
  form.addEventListener("submit", ev => {
    ev.preventDefault();
    attempt(submit, status, async () => {
      const from = mexicoTimestamp(start.value);
      const to = mexicoTimestamp(end.value);
      if (to.toMillis() <= from.toMillis() || to.toMillis() <= Date.now()) throw new Error("El cierre debe quedar después de la apertura y de la hora actual.");
      if (!confirm("¿Programar la votación? Se fijarán los horarios, las opciones y quién puede votar. Ambos profes podrán ver quién votó y qué eligió.")) {
        submit.disabled = false;
        status.textContent = "";
        return;
      }
      await scheduleVote(event.id, from, to);
      await open(event.id, "Votación programada.");
    });
  });
  area.append(form);
  return area;
}

async function showBallot(event, key, labels, context, open) {
  const { student, application, closed } = context;
  const ballot = section(key === "general" ? "Boleta" : key);
  if (!labels.length) {
    ballot.append(notice("Esta casa no tiene candidatos."));
    return ballot;
  }
  if (closed) {
    const snapshot = await getResults(event.id, key);
    const totals = new Map(snapshot.docs.map(doc => [doc.id, doc.data().votos]));
    const results = labels.map((label, index) => ({ label, votes: totals.get(String(index)) || 0 }))
      .sort((a, b) => b.votes - a.votes);
    const leader = results[0].votes;
    const tied = results.filter(result => result.votes === leader);
    const list = el("ul", null, { class: "event-results" });
    for (const item of results) list.append(el("li", `${item.label} · ${item.votes} ${item.votes === 1 ? "voto" : "votos"}`));
    ballot.append(notice(leader === 0 ? "No se registraron votos."
      : tied.length > 1 ? `Empate: ${tied.map(item => item.label).join(", ")}.`
      : `${key === "general" ? "Opción ganadora" : "Representante electo"}: ${tied[0].label}.`), list);
    return ballot;
  }
  if (!student) {
    ballot.append(el("p", labels.join(" · ")));
    return ballot;
  }
  if (key !== "general" && application?.estado === "aceptada" && application.casa === key) {
    ballot.append(notice("Tu candidatura está aceptada. Puedes votar en las otras casas."));
    return ballot;
  }
  if ((await getMyVote(event.id, key)).exists()) {
    ballot.append(notice("Voto registrado."));
    return ballot;
  }

  const form = el("form", null, { class: "event-form" });
  const choices = el("fieldset", null, { class: "event-choices" });
  choices.append(el("legend", key === "general" ? "Elige una opción" : `Elige un candidato de ${key}`));
  labels.forEach((label, index) => choices.append(field(label, input("radio", String(index), { name: "opcion", required: "" }))));
  const submit = formButton("Enviar voto");
  const status = notice("");
  form.append(choices, submit, status);
  form.addEventListener("submit", ev => {
    ev.preventDefault();
    if (!confirm("¿Confirmas tu voto? Después de enviarlo queda registrado.")) return;
    const option = new FormData(form).get("opcion");
    attempt(submit, status, async () => {
      await castVote(event.id, key, option, event.votosVisibles === true);
      await open(event.id, "Voto registrado.");
    });
  });
  ballot.append(form);
  return ballot;
}

function ballotLabels(event, key) {
  return event.votacion.modo === "general" ? event.votacion.opciones : event.aceptados[key].map(item => item.nombre);
}

function voterRegistry(event, groups) {
  const details = el("details", null, { class: "event-voter-registry" });
  details.append(el("summary", "Ver quién votó y qué eligió"));
  const content = el("div", null, { class: "event-grid" });
  details.append(content);
  let loading = false;

  async function load() {
    if (loading) return;
    loading = true;
    content.replaceChildren(notice("Cargando votos…"));
    try {
      const [profiles, ...records] = await Promise.all([
        listEventStudents(), ...groups.map(key => listVotes(event.id, key))
      ]);
      const directory = new Map(profiles.map(profile => [profile.id, profile]));
      const sections = groups.map((key, index) => {
        const panel = section(key === "general" ? "Votos de la Academia" : key);
        const labels = ballotLabels(event, key);
        const list = el("ul", null, { class: "event-results" });
        const votes = records[index].map(record => {
          const profile = directory.get(record.id);
          return { name: profile ? `${profile.nombre || profile.usuario} (@${profile.usuario})` : record.id, option: labels[Number(record.opcion)] };
        }).sort((a, b) => a.name.localeCompare(b.name, "es"));
        for (const vote of votes) list.append(el("li", `${vote.name} → ${vote.option}`));
        panel.append(votes.length ? list : notice("Aún no hay votos."));
        return panel;
      });
      content.replaceChildren(button("Actualizar registro", load), ...sections);
    } catch (error) {
      content.replaceChildren(notice(problem(error)), button("Reintentar", load));
    } finally {
      loading = false;
    }
  }

  details.addEventListener("toggle", () => { if (details.open) load(); });
  return details;
}

async function voteView(event, profile, application, open) {
  if (event.fase !== "programada") {
    if (profile.rol === "profesor") return voteScheduler(event, open);
    const panel = section("Votación");
    panel.append(notice("Todavía no hay un horario de votación publicado."));
    return panel;
  }
  const panel = section(event.votacion.pregunta);
  const from = event.votaDesde.toMillis();
  const to = event.votaHasta.toMillis();
  panel.append(el("p", `Del ${dateFormat.format(from)} al ${dateFormat.format(to)} (CDMX).`, { class: "event-meta" }));
  const remaining = from - Date.now();
  if (remaining > 0) {
    panel.append(notice("La votación aún no abre."));
    return panel;
  }
  const closed = Date.now() >= to;
  const groups = event.votacion.modo === "casas" ? HOUSES : ["general"];
  const audience = event.votacion.audiencia;
  const student = profile.rol === "alumno";
  panel.append(notice(closed ? "Votación cerrada · Resultados" : "Votación abierta · El conteo se publica al cierre."));
  if (!closed && student && audience && audience.modo !== "todos") {
    const included = audience.usuarios.includes(currentVoterId());
    if (included !== (audience.modo === "solo")) {
      panel.append(notice("Esta votación no está disponible para tu cuenta. Podrás consultar los resultados al cierre."));
      return panel;
    }
  }
  if (!closed && student && event.votosVisibles) {
    panel.append(notice("Los profesores podrán ver tu usuario y la opción que elijas."));
  }
  if (profile.rol === "profesor" && event.votosVisibles) panel.append(voterRegistry(event, groups));
  const context = { student, application, closed };
  const ballots = await Promise.all(groups.map(key => showBallot(event, key,
    ballotLabels(event, key),
    context, open)));
  const grid = el("div", null, { class: "event-ballots" });
  grid.append(...ballots);
  panel.append(grid);
  return panel;
}

export async function initEventsPage(profile) {
  if (!profile) return;
  const root = document.getElementById("events-app");
  const teacher = profile.rol === "profesor";
  const student = profile.rol === "alumno";
  let request = 0;

  async function back(message = "") {
    const token = ++request;
    root.replaceChildren(notice("Cargando eventos…"));
    try {
      const events = await listEvents();
      if (!root.isConnected || token !== request) return;
      const toolbar = el("div", null, { class: "event-actions" });
      if (teacher) toolbar.append(button("Crear evento", () => renderEditor(root, null, profile, open, back), true));
      toolbar.append(button("Actualizar", () => back()));
      root.replaceChildren(toolbar);
      if (message) root.append(notice(message));
      if (!events.length) root.append(notice("Aún no hay eventos publicados."));
      for (const event of events) {
        const card = section(event.titulo);
        card.append(el("p", `Publicado por ${event.autorNombre} · ${dateFormat.format(event.creadoEn.toMillis())}`, { class: "event-meta" }));
        card.append(el("p", event.descripcion.length > 170 ? event.descripcion.slice(0, 170) + "…" : event.descripcion, { class: "event-description" }));
        card.append(button("Abrir evento", () => open(event.id), true));
        root.append(card);
      }
    } catch (error) {
      if (token === request) root.replaceChildren(notice(problem(error)), button("Reintentar", () => back()));
    }
  }

  async function open(id, message = "") {
    const token = ++request;
    root.replaceChildren(notice("Abriendo evento…"));
    try {
      const event = await getEvent(id);
      const toolbar = el("div", null, { class: "event-actions" });
      toolbar.append(button("Volver a Eventos", () => back()), button("Actualizar", () => open(id)));
      const removalStatus = notice("");
      if (teacher) {
        const remove = button("Eliminar evento", () => {
          if (!confirm("¿Eliminar este evento de la lista y cerrar sus inscripciones y votaciones? Se conservan el historial y los cobros de las postulaciones aceptadas.")) return;
          attempt(remove, removalStatus, async () => {
            await removeEvent(event.id);
            await back("Evento eliminado.");
          });
        });
        remove.classList.add("event-delete");
        remove.disabled = event.pendientes > 0;
        if (remove.disabled) removalStatus.textContent = "Para eliminar el evento, revisa primero las postulaciones pendientes.";
        toolbar.append(button("Editar aviso", () => renderEditor(root, event, profile, open, back)), remove);
      }
      const detail = section(event.titulo);
      detail.append(el("p", `Publicado por ${event.autorNombre}`, { class: "event-meta" }), el("p", event.descripcion, { class: "event-description" }));
      if (event.enlace.url.startsWith("https://")) {
        detail.append(el("a", event.enlace.texto + " ↗", { href: event.enlace.url, target: "_blank", rel: "noopener noreferrer", class: "event-link" }));
      }
      const parts = [toolbar, removalStatus, detail];
      if (message) parts.splice(1, 0, notice(message));
      const application = student && event.inscripcion.activa ? await myApplication(id) : null;
      if (event.inscripcion.activa) {
        if (teacher) parts.push(await teacherApplications(event, open));
        if (student) parts.push(await studentRegistration(event, profile, application, open));
      }
      if (event.votacion.modo !== "ninguna") {
        try {
          parts.push(await voteView(event, profile, application, open));
        } catch (error) {
          const unavailable = section("Votación");
          unavailable.append(notice(problem(error)));
          parts.push(unavailable);
        }
      }
      if (root.isConnected && token === request) root.replaceChildren(...parts);
    } catch (error) {
      if (token === request) root.replaceChildren(notice(problem(error)), button("Volver a Eventos", () => back()), button("Reintentar", () => open(id)));
    }
  }

  await back();
}
