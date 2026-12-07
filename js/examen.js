import {
  collection, doc, getDocFromServer, getDocsFromServer, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { TRIAL_DAY, dateInputValue, editorLocked, examDateLabel, examWindow, fridayOfWeek, parseExamDay } from "./examen-horario.js";

const LIMIT = 16;
const OPTION_LIMIT = 10;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, fn, primary = false) {
  const node = el("button", text, primary ? "store-primary" : "store-secondary");
  node.type = "button";
  node.addEventListener("click", fn);
  return node;
}
function label(text, control) {
  const node = el("label", text);
  node.append(control);
  return node;
}
function status() {
  const node = el("p", "", "form-status");
  node.setAttribute("role", "status");
  return node;
}
const examRef = day => doc(db, "examenes", String(day));
const attemptRef = (day, uid) => doc(examRef(day), "entregas", uid);
const gradeRef = (day, uid) => doc(examRef(day), "calificaciones", uid);
const blank = () => ({ texto: "", tipo: "abierta", opciones: [] });
const optionLabel = i => String.fromCharCode(65 + i);

export function initExamPage(profile) {
  const root = document.getElementById("exam-app");
  const uid = auth.currentUser?.uid;
  if (!root || !uid) return;
  if (profile?.rol === "profesor") teacherPage(root);
  else if (profile?.rol === "alumno") studentPage(root, uid);
}

async function studentPage(root, uid) {
  const day = fridayOfWeek();
  const { opens, closes } = examWindow(day);
  const card = el("article", undefined, "paper-card");
  const message = status();
  const refresh = () => button("Actualizar estado", () => studentPage(root, uid));
  root.replaceChildren(card);
  card.append(el("h2", examDateLabel(day)), message);
  const results = el("section", undefined, "exam-form");
  const resultDate = el("input");
  resultDate.type = "date";
  resultDate.value = dateInputValue(day);
  resultDate.addEventListener("change", loadResult);
  results.append(el("h3", "Mi resultado"), label("Fecha del examen", resultDate));
  const resultBody = el("div");
  results.append(resultBody, button("Actualizar resultado", loadResult));
  root.append(results);
  let resultRequest = 0;
  loadResult();
  message.textContent = "Consultando el examen…";

  async function loadResult() {
    const request = ++resultRequest;
    const selected = parseExamDay(resultDate.value);
    if (selected === null) {
      resultBody.replaceChildren(el("p", "Elige un viernes o el 7 de diciembre de 2026 para consultar la prueba."));
      return;
    }
    resultBody.replaceChildren(el("p", "Consultando…"));
    try {
      const [attempt, grade] = await Promise.all([
        getDocFromServer(attemptRef(selected, uid)), getDocFromServer(gradeRef(selected, uid))
      ]);
      if (request !== resultRequest) return;
      if (attempt.exists() && grade.exists() && grade.data().entregadaEn.isEqual(attempt.data().entregadaEn)) {
        resultBody.replaceChildren(gradeSummary(grade.data()));
      } else {
        resultBody.replaceChildren(el("p", attempt.exists() ? "Pendiente de calificar." : "No tienes una entrega para esta fecha."));
      }
    } catch {
      if (request === resultRequest) resultBody.replaceChildren(el("p", "No se pudo consultar el resultado. Intenta actualizar."));
    }
  }

  function delivered() {
    message.textContent = "Examen entregado. Tu respuesta quedó guardada y no se puede modificar.";
  }
  try {
    const attempt = await getDocFromServer(attemptRef(day, uid));
    if (!root.isConnected) return;
    if (attempt.exists()) return delivered();
    if (Date.now() < opens || Date.now() >= closes) {
      message.textContent = Date.now() < opens
        ? "Todavía no abre. Vuelve en la fecha indicada a las 8:00 a. m. (CDMX)."
        : "Cerró el plazo de este examen.";
      card.append(refresh());
      return;
    }
    const snapshot = await getDocFromServer(examRef(day));
    if (!snapshot.exists() || snapshot.data().estado !== "publicado") {
      message.textContent = "No hay examen publicado para esta fecha.";
      card.append(refresh());
      return;
    }
    const exam = snapshot.data();
    const form = el("form", undefined, "exam-form");
    form.append(el("p", "Responde todas las preguntas. Una vez enviado, no podrás cambiar tus respuestas."));
    const inputs = exam.preguntas.map((q, i) => {
      const title = `${i + 1}. ${q.texto}`;
      if (q.tipo === "abierta") {
        const input = el("textarea");
        input.required = true;
        input.maxLength = 2000;
        input.rows = 4;
        form.append(label(title, input));
        return () => input.value.trim();
      }
      const field = el("fieldset");
      field.append(el("legend", title));
      const radios = q.opciones.map((option, number) => {
        const radio = el("input");
        radio.type = "radio";
        radio.name = "question-" + i;
        radio.required = true;
        const choice = el("label", undefined, "exam-option");
        choice.append(radio, document.createTextNode(`${optionLabel(number)}. ${option}`));
        field.append(choice);
        return radio;
      });
      form.append(field);
      return () => radios.findIndex(radio => radio.checked);
    });
    const submit = el("button", "Enviar examen", "store-primary");
    submit.type = "submit";
    form.append(submit);
    card.insertBefore(form, message);
    message.textContent = "";

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const answers = inputs.map(read => read());
      if (answers.some(answer => answer === "" || answer === -1)) {
        message.textContent = "Responde todas las preguntas antes de enviar.";
        return;
      }
      if (!window.confirm("¿Enviar el examen? Después no podrás editar tus respuestas.")) return;
      for (const input of form.elements) input.disabled = true;
      message.textContent = "Guardando tu entrega…";
      try {
        const ref = attemptRef(day, uid);
        await runTransaction(db, async tx => {
          const saved = await tx.get(ref);
          if (!saved.exists()) tx.set(ref, {
            respuestas: answers, revision: exam.revision, entregadaEn: serverTimestamp()
          });
        });
        form.remove();
        delivered();
        loadResult();
      } catch (error) {
        console.error("No se pudo guardar el examen", error);
        message.textContent = "No se confirmó la entrega. Si sigue abierto, comprueba tu conexión y vuelve a intentar. Si ya se guardó, no se duplicará.";
        for (const input of form.elements) input.disabled = false;
      }
    });
  } catch (error) {
    console.error("No se pudo consultar el examen", error);
    message.textContent = error.code === "permission-denied"
      ? "No hay un examen disponible ahora. Revisa el horario o consulta a Dirección."
      : "No se pudo consultar el examen. Revisa tu conexión.";
    card.append(refresh());
  }
}

function teacherPage(root) {
  const shell = el("article", undefined, "paper-card exam-form");
  const date = el("input");
  date.type = "date";
  const close = examWindow(fridayOfWeek()).closes;
  date.value = dateInputValue(fridayOfWeek() + (Date.now() >= close ? 7 : 0));
  const tabs = el("div", undefined, "exam-actions");
  const body = el("section");
  let view = "editor";
  let dirty = false;
  let generation = 0;
  let savedDate = date.value;
  const editor = button("Editor", () => switchView("editor"));
  const answers = button("Respuestas", () => switchView("respuestas"));
  tabs.append(editor, answers);
  shell.append(label("Selecciona la fecha del examen", date), tabs, body);
  root.replaceChildren(shell);

  function canLeave() { return !dirty || window.confirm("¿Salir sin guardar tus cambios?"); }
  function switchView(next) {
    if (next === view || !canLeave()) return;
    view = next;
    load();
  }
  date.addEventListener("change", () => {
    if (!canLeave()) { date.value = savedDate; return; }
    savedDate = date.value;
    load();
  });
  async function load() {
    const request = ++generation;
    dirty = false;
    editor.setAttribute("aria-pressed", String(view === "editor"));
    answers.setAttribute("aria-pressed", String(view === "respuestas"));
    const day = parseExamDay(date.value);
    body.replaceChildren(el("p", day === null ? "Elige un viernes o la fecha histórica de la prueba (7 de diciembre de 2026)." : "Cargando…"));
    if (day === null) return;
    try {
      const snapshot = await getDocFromServer(examRef(day));
      if (request !== generation || !root.isConnected) return;
      const saved = snapshot.exists() ? snapshot.data() : null;
      if (view === "editor") drawEditor(day, saved);
      else await drawResponses(day, saved, request);
    } catch (error) {
      if (request !== generation) return;
      console.error("No se pudo cargar el examen", error);
      body.replaceChildren(el("p", "No se pudo cargar el examen. Revisa tu conexión y las reglas de Firestore."), button("Reintentar", load));
    }
  }
  load();

  function drawEditor(day, saved) {
    const trial = day === TRIAL_DAY;
    let frozen = editorLocked(day);
    const questions = structuredClone(saved?.preguntas ?? []);
    const form = el("div", undefined, "exam-form");
    const fields = el("div", undefined, "exam-form");
    const message = status();
    const actions = el("div", undefined, "exam-actions");
    let busy = false;
    let revision = saved?.revision ?? 0;
    let state = saved?.estado ?? "borrador";
    const badge = el("p", "");
    const add = button("Añadir pregunta", () => {
      questions.push(blank()); dirty = true; renderFields();
      fields.lastElementChild?.querySelector("input")?.focus();
    });
    const draft = button("Guardar borrador", () => save("borrador"));
    const publish = button("Publicar examen", () => save("publicado"), true);
    form.append(badge, fields, add, actions, message);
    actions.append(draft, publish);
    body.replaceChildren(form);
    if (frozen) { add.hidden = true; actions.hidden = true; }
    renderFields();

    function renderFields() {
      frozen = editorLocked(day);
      add.hidden = actions.hidden = frozen;
      badge.textContent = frozen
        ? (trial ? "Prueba del lunes archivada. Consulta las entregas en Respuestas." : `Editor cerrado · ${state}`)
        : `Estado: ${state}. Las preguntas quedan bloqueadas el viernes a las 8:00 a. m. (CDMX).`;
      publish.textContent = state === "publicado" ? "Guardar examen publicado" : "Publicar examen";
      fields.replaceChildren();
      if (!questions.length && !frozen) fields.append(el("p", "Añade la primera pregunta. Máximo 16 preguntas y 10 opciones por pregunta."));
      questions.forEach((q, i) => {
        const field = el("fieldset");
        field.disabled = frozen || busy;
        field.append(el("legend", `Pregunta ${i + 1}`));
        const prompt = el("input");
        prompt.type = "text";
        prompt.maxLength = 450;
        prompt.value = q.texto;
        prompt.addEventListener("input", () => { q.texto = prompt.value; dirty = true; });
        const type = el("select");
        for (const [value, title] of [["abierta", "Abierta"], ["opcion", "Opción múltiple"]]) {
          const option = el("option", title);
          option.value = value; type.append(option);
        }
        type.value = q.tipo;
        type.addEventListener("change", () => {
          q.tipo = type.value; q.opciones = q.tipo === "opcion" ? ["", ""] : []; dirty = true; renderFields();
        });
        field.append(label("Pregunta", prompt), label("Tipo de respuesta", type));
        if (q.tipo === "opcion") {
          q.opciones.forEach((option, n) => {
            const row = el("div", undefined, "exam-actions");
            const input = el("input");
            input.value = option; input.maxLength = 220;
            input.addEventListener("input", () => { q.opciones[n] = input.value; dirty = true; });
            const remove = button(`Quitar ${optionLabel(n)}`, () => {
              q.opciones.splice(n, 1); dirty = true; renderFields();
            });
            remove.disabled = q.opciones.length <= 2;
            row.append(label(`Opción ${optionLabel(n)}`, input), remove);
            field.append(row);
          });
          const addOption = button("Añadir opción", () => { q.opciones.push(""); dirty = true; renderFields(); });
          addOption.disabled = q.opciones.length >= OPTION_LIMIT;
          field.append(addOption);
        }
        field.append(button("Quitar pregunta", () => { questions.splice(i, 1); dirty = true; renderFields(); }));
        fields.append(field);
      });
      add.disabled = busy || questions.length >= LIMIT;
      draft.disabled = publish.disabled = busy;
    }
    async function save(nextState) {
      if (busy) return;
      if (editorLocked(day)) { renderFields(); message.textContent = "El editor ya está cerrado."; return; }
      const clean = questions.map(q => ({ texto: q.texto.trim(), tipo: q.tipo, opciones: q.opciones.map(s => s.trim()) }));
      if (nextState === "publicado" && (!clean.length || clean.some(q => !q.texto ||
        (q.tipo === "opcion" && (q.opciones.some(o => !o) || new Set(q.opciones.map(o => o.toLowerCase())).size !== q.opciones.length))))) {
        message.textContent = "Antes de publicar, completa las preguntas y escribe opciones distintas."; return;
      }
      busy = true;
      date.disabled = editor.disabled = answers.disabled = true;
      renderFields();
      message.textContent = "Guardando…";
      try {
        await runTransaction(db, async tx => {
          const ref = examRef(day);
          const current = await tx.get(ref);
          if ((current.data()?.revision ?? 0) !== revision) throw new Error("revision-changed");
          tx.set(ref, { preguntas: clean, estado: nextState, revision: revision + 1 });
        });
        revision++;
        state = nextState;
        dirty = false;
        message.textContent = state === "publicado"
          ? "Examen publicado. Se abrirá en el horario del viernes."
          : "Borrador guardado.";
      } catch (error) {
        message.textContent = error.message === "revision-changed"
          ? "Otro profe modificó este examen. Copia tus cambios antes de recargar para ver la versión más reciente."
          : "No se pudo guardar. Revisa la conexión y si el editor sigue abierto.";
      } finally {
        busy = false;
        date.disabled = editor.disabled = answers.disabled = false;
        renderFields();
      }
    }
  }

  async function drawResponses(day, exam, request) {
    if (!exam) { body.replaceChildren(el("p", "No hay examen guardado para esa fecha.")); return; }
    const [snapshot, grades] = await Promise.all([
      getDocsFromServer(collection(examRef(day), "entregas")),
      getDocsFromServer(collection(examRef(day), "calificaciones"))
    ]);
    const graded = new Map(grades.docs.map(item => [item.id, item.data()]));
    const rows = await Promise.all(snapshot.docs.map(async item => {
      const profile = await getDocFromServer(doc(db, "perfilesPublicos", item.id)).catch(() => null);
      return { uid: item.id, name: profile?.data()?.nombre || item.id, casa: profile?.data()?.casa, ...item.data() };
    }));
    if (request !== generation || !root.isConnected) return;
    const list = el("div", undefined, "exam-form");
    list.append(el("h2", `Entregas: ${rows.length}`), button("Actualizar", load));
    if (!rows.length) list.append(el("p", "Todavía no hay entregas para esta fecha."));
    rows.sort((a, b) => a.name.localeCompare(b.name, "es")).forEach(row => {
      const item = el("details", undefined, "exam-response");
      item.append(el("summary", [row.name, row.casa].filter(Boolean).join(" · ")), el("p", `UID: ${row.uid}`));
      if (row.entregadaEn?.toDate) item.append(el("p", row.entregadaEn.toDate().toLocaleString("es-MX", {timeZone: "America/Mexico_City"}) + " · CDMX"));
      const responseList = el("ol");
      const scores = [];
      const grade = graded.get(row.uid);
      exam.preguntas.forEach((question, i) => {
        const answer = row.respuestas[i];
        const li = el("li");
        li.append(el("strong", question.texto), el("p", question.tipo === "opcion"
          ? `${optionLabel(answer)}. ${question.opciones[answer]}` : answer));
        if (!grade) {
          const score = numberInput(100);
          scores.push(score);
          li.append(label(`Puntaje de la pregunta ${i + 1} (0 a 100)`, score));
        }
        responseList.append(li);
      });
      item.append(responseList);
      if (grade) {
        if (grade.entregadaEn.isEqual(row.entregadaEn)) item.append(gradeSummary(grade));
        else item.append(el("p", "Esta cuenta ya recibió una calificación para este examen. La nueva entrega no vuelve a otorgar monedas."));
      }
      else {
        const form = el("form", undefined, "exam-form");
        form.append(responseList);
        initGradeForm(form, day, row, scores);
        item.append(form);
      }
      list.append(item);
    });
    body.replaceChildren(list);
  }
}

function numberInput(max) {
  const input = el("input");
  Object.assign(input, { type: "number", min: "0", max: String(max), step: "1", required: true });
  return input;
}

function gradeSummary(grade) {
  const summary = el("div", undefined, "exam-form");
  const mean = grade.puntajes.reduce((total, n) => total + n, 0) / grade.puntajes.length;
  summary.append(el("p", `Nota final: ${mean.toLocaleString("es-MX", { maximumFractionDigits: 2 })}/100`));
  const breakdown = el("ol");
  grade.puntajes.forEach((score, i) => breakdown.append(el("li", `Pregunta ${i + 1}: ${score}/100`)));
  summary.append(breakdown, el("p", `Monedas otorgadas: ${grade.monedas}. Al saldo: ${grade.monedas - grade.monedasADueda}. A deuda: ${grade.monedasADueda}.`));
  if (grade.comentario) summary.append(el("p", grade.comentario));
  return summary;
}

function initGradeForm(form, day, row, scores) {
  const coins = numberInput(1000);
  coins.value = "0";
  const comment = el("textarea");
  comment.maxLength = 500;
  const submit = el("button", "Guardar calificación y monedas", "store-primary");
  submit.type = "submit";
  const message = status();
  form.append(label("Monedas totales (0 a 1000)", coins),
    el("p", "Si el alumno tiene deuda, las monedas la pagan primero. Este premio solo se puede otorgar una vez."),
    label("Retroalimentación (opcional)", comment), submit, message);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    const points = scores.map(input => Number(input.value));
    const reward = Number(coins.value);
    if (!window.confirm(`¿Confirmar la calificación y otorgar ${reward} monedas? No se podrá volver a premiar esta entrega.`)) return;
    const controls = [...form.elements];
    controls.forEach(control => control.disabled = true);
    const uid = auth.currentUser?.uid;
    if (!uid) {
      message.textContent = "Vuelve a iniciar sesión para calificar.";
      controls.forEach(control => control.disabled = false);
      return;
    }
    try {
      const result = await runTransaction(db, async tx => {
        const delivery = await tx.get(attemptRef(day, row.uid));
        const existing = await tx.get(gradeRef(day, row.uid));
        if (existing.exists()) throw new Error("Esta entrega ya tiene calificación. Actualiza la lista.");
        if (!delivery.exists() || !row.entregadaEn.isEqual(delivery.data().entregadaEn)) throw new Error("La entrega cambió. Actualiza la lista.");
        const walletRef = doc(db, "monederos", row.uid);
        const wallet = reward > 0 ? (await tx.get(walletRef)).data() : null;
        if (reward > 0 && (!Number.isInteger(wallet?.deuda) || !Number.isInteger(wallet?.saldo))) {
          throw new Error("El alumno debe entrar a BSA para inicializar su monedero.");
        }
        const paid = Math.min(reward, wallet?.deuda ?? 0);
        const grade = {
          puntajes: points, comentario: comment.value.trim(), monedas: reward,
          monedasADueda: paid, profesorId: uid, calificadaEn: serverTimestamp(),
          entregadaEn: delivery.data().entregadaEn
        };
        tx.set(gradeRef(day, row.uid), grade);
        if (reward > 0) tx.update(walletRef, {
          saldo: wallet.saldo + reward - paid, deuda: wallet.deuda - paid,
          ultimaOperacion: String(day), tipoOperacion: "premio_examen", actualizadaEn: serverTimestamp()
        });
        return grade;
      });
      const questions = form.querySelector("ol");
      scores.forEach(score => score.parentElement.remove());
      form.replaceWith(questions, el("p", "Calificación guardada."), gradeSummary(result));
    } catch (error) {
      message.textContent = error.code ? "No se confirmó la calificación. Revisa las reglas y actualiza la lista." : error.message;
      controls.forEach(control => control.disabled = false);
    }
  });
}
