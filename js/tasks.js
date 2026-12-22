import { collection, addDoc, setDoc, doc, getDocs, query, where, updateDoc, serverTimestamp, Timestamp, runTransaction } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";

const CLOUD_NAME = "djbnw9tl";
const UPLOAD_PRESET = "tareas_team";
const MAX_TASK_REWARD = 1000;
const MAX_TASK_RESPONSE = 4000;
const DELIVERY_METHODS = {
  foto: "Subir una foto",
  whatsapp: "Ya la entregué por WhatsApp",
  texto: "Responder con texto"
};
const DELIVERY_LABELS = { foto: "Foto enviada", whatsapp: "Entregada por WhatsApp", texto: "Respuesta escrita" };
let profile = null;
const VALID_HOUSES = ["Concordia", "Divitiae", "Fatum", "Virtus"];

export function setTaskProfile(value) { profile = value; }

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function dateValue(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  if (value.seconds) return new Date(value.seconds * 1000);
  return new Date(value);
}

function formatDate(value) {
  const date = dateValue(value);
  if (!date || Number.isNaN(date.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function taskSort(a, b) {
  return (dateValue(b.creadaEn)?.getTime() || 0) - (dateValue(a.creadaEn)?.getTime() || 0);
}

function normalizeGrade(value) {
  const grade = String(value || "").trim().toLowerCase().replace(/^grado\s+/, "");
  if (["todos", "todos los grados", "todos los rangos", "todas", "all"].includes(grade)) return "Todos";
  if (["a", "b", "s"].includes(grade)) return grade.toUpperCase();
  return String(value || "").trim();
}

function messageBox(text) {
  return el("div", "task-error", text);
}

function emptyBox(text) {
  return el("div", "empty-tasks", text);
}

function taskHeader(task) {
  const head = el("div", "task-card-head");
  const title = el("div");
  title.append(el("h3", "", task.titulo || "Tarea sin título"));
  const meta = el("div", "task-meta");
  const grade = normalizeGrade(task.grado);
  meta.append(el("span", "task-chip", grade === "Todos" ? "Todos los grados" : `Grado ${grade}`));
  (Array.isArray(task.casasDestino) ? task.casasDestino : []).forEach(house => meta.append(el("span", "task-chip house", house)));
  meta.append(el("span", `task-chip${task.estado === "cerrada" ? " closed" : ""}`, task.estado === "cerrada" ? "Cerrada" : "Activa"));
  title.append(meta);
  head.append(title, el("span", "task-chip", formatDate(task.fechaLimite)));
  return head;
}

function taskDescription(task) {
  return el("p", "", task.instrucciones || "Sin instrucciones.");
}

async function createTask(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const status = form.querySelector(".form-status");
  const button = form.querySelector("button[type=submit]");
  const data = new FormData(form);
  const assignedHouses = Array.isArray(profile.casasACargo) ? profile.casasACargo.filter(house => VALID_HOUSES.includes(house)) : [];
  const targetHouses = data.getAll("casas").map(String).filter(house => assignedHouses.includes(house));
  const dueDate = new Date(data.get("fechaLimite"));
  if (!targetHouses.length) {
    status.textContent = "Selecciona al menos una de tus casas asignadas.";
    return;
  }
  if (Number.isNaN(dueDate.getTime()) || dueDate <= new Date()) {
    status.textContent = "Selecciona una fecha futura.";
    return;
  }
  button.disabled = true;
  status.textContent = "Publicando tarea…";
  try {
    await addDoc(collection(db, "tareas"), {
      titulo: String(data.get("titulo")).trim(),
      instrucciones: String(data.get("instrucciones")).trim(),
      grado: normalizeGrade(data.get("grado")),
      casasDestino: targetHouses,
      fechaLimite: Timestamp.fromDate(dueDate),
      estado: "activa",
      profesorId: auth.currentUser.uid,
      profesorNombre: String(profile.nombre || profile.usuario || "Profesor"),
      creadaEn: serverTimestamp()
    });
    form.reset();
    form.hidden = true;
    status.textContent = "";
    await renderTeacherPanel();
  } catch (error) {
    console.error(error);
    status.textContent = "No se pudo publicar. Revisa las reglas de Firestore.";
  } finally { button.disabled = false; }
}

function teacherTaskCard(task, submissions) {
  const card = el("article", "task-card");
  card.append(taskHeader(task), taskDescription(task));
  const count = submissions.length;
  const graded = submissions.filter(item => item.estado === "calificada").length;
  card.append(el("p", "", `${count} entrega${count === 1 ? "" : "s"} · ${graded} calificada${graded === 1 ? "" : "s"}`));
  const actions = el("div", "task-actions");
  const toggle = el("button", "tasks-button secondary", count ? "Ver entregas" : "Sin entregas");
  toggle.type = "button";
  toggle.disabled = count === 0;
  const list = el("div", "submission-list");
  list.hidden = true;
  toggle.addEventListener("click", () => {
    list.hidden = !list.hidden;
    toggle.textContent = list.hidden ? "Ver entregas" : "Ocultar entregas";
  });
  actions.append(toggle);
  if (task.estado === "activa") {
    const close = el("button", "tasks-button secondary", "Cerrar tarea");
    close.type = "button";
    close.addEventListener("click", async () => {
      close.disabled = true;
      try { await updateDoc(doc(db, "tareas", task.id), { estado: "cerrada" }); await renderTeacherPanel(); }
      catch { close.disabled = false; close.textContent = "No se pudo cerrar"; }
    });
    actions.append(close);
  }
  card.append(actions);
  submissions.forEach(submission => list.append(teacherSubmission(submission)));
  card.append(list);
  return card;
}

function taskRewardFor(grade, late) {
  if (grade === 0) return 0;
  const base = grade === 100 ? 25 : grade >= 90 ? 20 : grade >= 80 ? 15 : grade >= 70 ? 10 : 5;
  return base + (late ? 0 : 5);
}

function deliveryEvidence(delivery, forTeacher) {
  if (delivery.metodo === "texto") return el("p", "task-text-response", delivery.respuesta);
  if (delivery.metodo === "whatsapp") return el("div", "whatsapp-evidence", "WhatsApp");

  const image = el("img");
  image.src = delivery.fotoUrl;
  image.alt = forTeacher ? `Entrega de ${delivery.alumnoNombre || "alumno"}` : "Tu entrega";
  if (!forTeacher) return image;
  const link = el("a");
  link.href = delivery.fotoUrl;
  link.target = "_blank";
  link.rel = "noopener";
  link.append(image);
  return link;
}

function deliveryMeta(delivery) {
  return `${DELIVERY_LABELS[delivery.metodo] || DELIVERY_LABELS.foto} · ${formatDate(delivery.fechaEntrega)}${delivery.entregadaTarde ? " · Tarde" : ""}`;
}

function rewardSummary(delivery) {
  const bonus = delivery.monedasBonus > 0 ? ` · incluye ${delivery.monedasBonus} de bonus` : "";
  return `${delivery.monedasOtorgadas} monedas otorgadas${bonus}`;
}

function saveTaskGrade(submission, grade, comment, mode, amount) {
  return runTransaction(db, async transaction => {
    const deliveryRef = doc(db, "entregas", submission.id);
    const delivery = (await transaction.get(deliveryRef)).data();
    if (delivery?.estado !== "pendiente") throw new Error("Esta entrega ya fue calificada.");

    const bonus = mode === "calificacion" ? amount : 0;
    const reward = mode === "calificacion" ? taskRewardFor(grade, delivery.entregadaTarde) + bonus : amount;
    if (!Number.isInteger(reward) || reward < 0 || reward > MAX_TASK_REWARD) {
      throw new Error(`El total debe quedar entre 0 y ${MAX_TASK_REWARD} monedas.`);
    }

    const walletRef = doc(db, "monederos", delivery.alumnoId);
    const wallet = reward > 0 ? (await transaction.get(walletRef)).data() : null;
    if (reward > 0 && (!Number.isInteger(wallet?.saldo) || !Number.isInteger(wallet?.deuda))) {
      throw new Error("El alumno debe abrir Tienda una vez para preparar su monedero.");
    }
    const paidToDebt = Math.min(wallet?.deuda ?? 0, reward);
    const toWallet = reward - paidToDebt;
    transaction.update(deliveryRef, {
      calificacion: grade,
      comentario: comment,
      estado: "calificada",
      calificadaEn: serverTimestamp(),
      modoMonedas: mode,
      monedasBonus: bonus,
      monedasOtorgadas: reward,
      monedasADueda: paidToDebt,
      monedasAlMonedero: toWallet
    });
    if (wallet) {
      transaction.update(walletRef, {
        saldo: wallet.saldo + toWallet,
        deuda: wallet.deuda - paidToDebt,
        ultimaOperacion: submission.id,
        tipoOperacion: "calificacion",
        actualizadaEn: serverTimestamp()
      });
    }
  });
}

function taskGradeForm(submission) {
  const form = el("form", "grade-form");
  const scoreLabel = el("label", "", "Calificación");
  const score = el("input");
  score.type = "number"; score.name = "calificacion"; score.min = "0"; score.max = "100"; score.required = true;
  scoreLabel.append(score);

  const modeLabel = el("label", "", "Recompensa");
  const mode = el("select");
  mode.name = "modoMonedas";
  for (const [value, title] of [["calificacion", "Según calificación"], ["personalizado", "Total personalizado"]]) {
    const option = el("option", "", title);
    option.value = value;
    mode.append(option);
  }
  modeLabel.append(mode);

  const amountLabel = el("label");
  const amountTitle = el("span");
  const amount = el("input");
  amount.type = "number"; amount.name = "monedas"; amount.min = "0"; amount.step = "1"; amount.value = "0";
  amountLabel.append(amountTitle, amount);
  const summary = el("output", "task-reward-summary");
  summary.setAttribute("aria-live", "polite");

  const commentLabel = el("label", "task-grade-comment", "Comentario");
  const comment = el("textarea");
  comment.name = "comentario"; comment.maxLength = 500; comment.placeholder = "Comentario opcional";
  commentLabel.append(comment);

  const status = el("p", "form-status");
  status.setAttribute("role", "status");
  const button = el("button", "tasks-button", "Calificar");
  button.type = "submit";
  form.append(scoreLabel, modeLabel, amountLabel, summary, commentLabel, status, button);

  function updateReward() {
    const automatic = mode.value === "calificacion";
    const hasGrade = score.value !== "" && score.validity.valid;
    const base = automatic && hasGrade ? taskRewardFor(Number(score.value), submission.entregadaTarde) : 0;
    amountTitle.textContent = automatic ? "Monedas de bonus (opcional)" : "Monedas totales";
    amount.required = !automatic;
    amount.max = String(MAX_TASK_REWARD - base);
    summary.textContent = automatic && !hasGrade ? "Escribe la calificación para calcular las monedas."
      : amount.validity.valid ? `Total: ${base + Number(amount.value)} monedas${automatic ? ` · ${base} por calificación y puntualidad + ${Number(amount.value)} de bonus` : ""}`
      : `Escribe un número entero entre 0 y ${amount.max}.`;
  }
  let previousMode = mode.value;
  mode.addEventListener("change", () => {
    form.dataset[previousMode] = amount.value;
    amount.value = form.dataset[mode.value] ?? "0";
    previousMode = mode.value;
    updateReward();
  });
  score.addEventListener("input", updateReward);
  amount.addEventListener("input", updateReward);
  updateReward();

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    button.disabled = true;
    status.textContent = "Guardando calificación…";
    try {
      await saveTaskGrade(submission, Number(score.value), comment.value.trim(), mode.value, Number(amount.value));
      await renderTeacherPanel();
    } catch (error) {
      console.error(error);
      status.textContent = error.code === "permission-denied"
        ? "Firestore no autorizó la calificación. Comprueba que las reglas actualizadas estén publicadas."
        : error.message || "No se pudo guardar la calificación.";
    } finally { button.disabled = false; }
  });
  return form;
}

function teacherSubmission(submission) {
  const written = submission.metodo === "texto";
  const item = el("article", written ? "submission task-written" : "submission");
  const body = el("div");
  body.append(el("h4", "", submission.alumnoNombre || "Alumno"));
  body.append(el("p", "", deliveryMeta(submission)));
  if (written) body.append(deliveryEvidence(submission, true));
  if (submission.estado === "calificada") {
    body.append(el("div", "score", `${submission.calificacion}/100`));
    if (Number.isInteger(submission.monedasOtorgadas)) body.append(el("p", "coins-earned", rewardSummary(submission)));
    if (Number(submission.monedasADueda || 0) > 0) body.append(el("p", "coins-earned", `${submission.monedasADueda} aplicadas a su deuda · ${Number(submission.monedasAlMonedero || 0)} al monedero`));
    if (submission.comentario) body.append(el("p", "", submission.comentario));
  } else {
    body.append(taskGradeForm(submission));
  }
  if (!written) item.append(deliveryEvidence(submission, true));
  item.append(body);
  return item;
}

async function renderTeacherPanel() {
  const root = document.getElementById("tasks-app");
  if (!root) return;
  root.replaceChildren();
  const toolbar = el("div", "tasks-toolbar");
  toolbar.append(el("h2", "", "Mis tareas publicadas"));
  const addButton = el("button", "tasks-button", "+ Nueva tarea");
  addButton.type = "button";
  toolbar.append(addButton);
  const form = document.createElement("form");
  form.className = "task-form paper-card";
  form.hidden = true;
  const assignedHouses = Array.isArray(profile.casasACargo) ? profile.casasACargo.filter(house => VALID_HOUSES.includes(house)) : [];
  form.innerHTML = `<label>Título<input name="titulo" maxlength="100" required placeholder="Ej. Teoría de pociones"></label><label>Instrucciones<textarea name="instrucciones" maxlength="2000" required placeholder="Explica qué deben realizar…"></textarea></label><fieldset class="house-targets"><legend>Casas destinatarias</legend>${assignedHouses.map(house => `<label><input type="checkbox" name="casas" value="${house}" checked> ${house}</label>`).join("")}</fieldset><div class="task-form-row"><label>Dirigida a<select name="grado" required><option value="Todos">Todos los grados</option><option value="B">Grado B</option><option value="A">Grado A</option><option value="S">Grado S</option></select></label><label>Fecha límite<input name="fechaLimite" type="datetime-local" required></label></div><p class="form-status" role="status"></p><button class="tasks-button" type="submit">Publicar tarea</button>`;
  if (!assignedHouses.length) {
    addButton.disabled = true;
    addButton.textContent = "Sin casas asignadas";
  }
  addButton.addEventListener("click", () => { form.hidden = !form.hidden; if (!form.hidden) form.querySelector("input").focus(); });
  form.addEventListener("submit", createTask);
  root.append(toolbar, form);
  if (!assignedHouses.length) root.append(messageBox("Dirección debe añadir el campo casasACargo a tu perfil antes de que publiques tareas."));
  const list = el("div", "task-list");
  root.append(list);
  try {
    const [taskSnapshot, submissionSnapshot] = await Promise.all([
      getDocs(query(collection(db, "tareas"), where("profesorId", "==", auth.currentUser.uid))),
      getDocs(query(collection(db, "entregas"), where("profesorId", "==", auth.currentUser.uid)))
    ]);
    const tasks = taskSnapshot.docs.map(item => ({ id: item.id, ...item.data() })).sort(taskSort);
    const submissions = submissionSnapshot.docs.map(item => ({ id: item.id, ...item.data() }));
    if (!tasks.length) { list.append(emptyBox("Todavía no has publicado ninguna tarea.")); return; }
    tasks.forEach(task => list.append(teacherTaskCard(task, submissions.filter(item => item.tareaId === task.id))));
  } catch (error) {
    console.error(error);
    list.append(messageBox("No se pudieron cargar tus tareas. Revisa que las reglas nuevas estén publicadas."));
  }
}

async function compressImage(file) {
  if (!file.type.startsWith("image/")) throw new Error("Selecciona una imagen.");
  if (file.size > 15 * 1024 * 1024) throw new Error("La imagen original no puede superar 15 MB.");
  const bitmap = await createImageBitmap(file);
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", .78));
  if (!blob) throw new Error("No se pudo preparar la imagen.");
  return blob;
}

async function uploadToCloudinary(file) {
  const blob = await compressImage(file);
  const body = new FormData();
  body.append("file", blob, "entrega.webp");
  body.append("upload_preset", UPLOAD_PRESET);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, { method: "POST", body });
  if (!response.ok) throw new Error("Cloudinary rechazó la imagen.");
  const result = await response.json();
  return { fotoUrl: result.secure_url, publicId: result.public_id };
}

function studentTaskCard(task, delivery) {
  const card = el("article", "task-card");
  card.append(taskHeader(task), taskDescription(task));
  card.append(el("p", "", `Profesor: ${task.profesorNombre || "Sin asignar"}`));
  if (delivery) {
    const box = el("div", "delivery-box");
    const written = delivery.metodo === "texto";
    const preview = el("div", written ? "delivery-preview task-written" : "delivery-preview");
    const details = el("div");
    details.append(el("strong", delivery.estado === "calificada" ? "status-graded" : "status-pending", delivery.estado === "calificada" ? "Calificada" : "Pendiente de calificar"));
    details.append(el("p", "", deliveryMeta(delivery)));
    if (written) details.append(deliveryEvidence(delivery, false));
    if (delivery.estado === "calificada") {
      details.append(el("div", "score", `${delivery.calificacion}/100`));
      if (Number.isInteger(delivery.monedasOtorgadas)) details.append(el("p", "coins-earned", rewardSummary(delivery)));
      if (Number(delivery.monedasADueda || 0) > 0) details.append(el("p", "coins-earned", `${delivery.monedasADueda} pagaron tu deuda · ${Number(delivery.monedasAlMonedero || 0)} llegaron a tu monedero`));
      if (delivery.comentario) details.append(el("p", "", `Comentario: ${delivery.comentario}`));
    }
    if (!written) preview.append(deliveryEvidence(delivery, false));
    preview.append(details); box.append(preview); card.append(box);
  } else if (task.estado === "activa") {
    const form = el("form", "delivery-box");
    const methods = el("fieldset", "delivery-methods");
    methods.append(el("legend", "", "¿Cómo entregarás la tarea?"));
    for (const [value, title] of Object.entries(DELIVERY_METHODS)) {
      const option = el("label", "method-option");
      const radio = el("input");
      radio.type = "radio"; radio.name = "metodo"; radio.value = value; radio.checked = value === "foto";
      option.append(radio, document.createTextNode(` ${title}`));
      methods.append(option);
    }
    const label = el("label", "upload-label", "Seleccionar foto de la tarea");
    const input = el("input"); input.type = "file"; input.accept = "image/jpeg,image/png,image/webp"; input.required = true;
    label.append(input);
    const selected = el("p", "selected-file", "JPG, PNG o WebP · máximo 15 MB antes de comprimir");
    input.addEventListener("change", () => { selected.textContent = input.files[0]?.name || "Ninguna imagen seleccionada"; });
    const answerLabel = el("label", "task-answer-label", "Tu respuesta");
    const answer = el("textarea");
    answer.name = "respuesta"; answer.rows = 5; answer.maxLength = MAX_TASK_RESPONSE;
    answer.placeholder = "Escribe tu respuesta aquí…";
    answerLabel.append(answer);
    answerLabel.hidden = true;
    methods.addEventListener("change", () => {
      const method = form.elements.metodo.value;
      const photo = method === "foto";
      label.hidden = selected.hidden = !photo;
      input.required = photo;
      input.disabled = !photo;
      answerLabel.hidden = method !== "texto";
      answer.required = method === "texto";
      answer.disabled = !answer.required;
    });
    const status = el("p", "form-status"); status.setAttribute("role", "status");
    const button = el("button", "tasks-button", "Entregar tarea"); button.type = "submit";
    form.append(methods, label, selected, answerLabel, status, button);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const method = form.elements.metodo.value;
      const file = input.files[0];
      const writtenAnswer = answer.value.trim();
      if (method === "foto" && !file) return;
      if (method === "texto" && !writtenAnswer) {
        status.textContent = "Escribe tu respuesta antes de entregar.";
        answer.focus();
        return;
      }
      button.disabled = true; button.textContent = method === "foto" ? "Subiendo foto…" : "Registrando entrega…"; status.textContent = "";
      try {
        const upload = method === "foto" ? await uploadToCloudinary(file) : { fotoUrl: "", publicId: "" };
        const late = (dateValue(task.fechaLimite)?.getTime() || Infinity) < Date.now();
        await setDoc(doc(db, "entregas", `${task.id}_${auth.currentUser.uid}`), {
          tareaId: task.id,
          tareaTitulo: task.titulo,
          profesorId: task.profesorId,
          alumnoId: auth.currentUser.uid,
          alumnoNombre: String(profile.nombre || profile.usuario || "Alumno"),
          metodo: method,
          ...(method === "texto" ? { respuesta: writtenAnswer } : {}),
          fotoUrl: upload.fotoUrl,
          publicId: upload.publicId,
          fechaEntrega: serverTimestamp(),
          entregadaTarde: late,
          estado: "pendiente",
          calificacion: null,
          comentario: ""
        });
        await renderStudentPanel();
      } catch (error) {
        console.error(error); status.textContent = error.message || "No se pudo entregar.";
        button.disabled = false; button.textContent = "Reintentar entrega";
      }
    });
    card.append(form);
  } else card.append(el("p", "status-pending", "Esta tarea está cerrada."));
  return card;
}

async function renderStudentPanel() {
  const root = document.getElementById("tasks-app");
  if (!root) return;
  root.replaceChildren();
  const profileGrade = normalizeGrade(profile.grado);
  const toolbar = el("div", "tasks-toolbar");
  toolbar.append(el("h2", "", `Tareas del grado ${profileGrade}`));
  root.append(toolbar);
  const list = el("div", "task-list"); root.append(list);
  if (!["A", "B", "S"].includes(profileGrade)) { list.append(messageBox("Tu perfil no tiene un grado válido. Dirección debe asignarte A, B o S.")); return; }
  const studentHouse = String(profile.casa || "").trim().replace(/^Casa\s+/i, "");
  if (!VALID_HOUSES.includes(studentHouse)) { list.append(messageBox("Tu perfil no tiene una casa válida. Dirección debe asignarte una casa.")); return; }
  try {
    let taskSnapshot;
    let deliverySnapshot;
    try {
      taskSnapshot = await getDocs(query(collection(db, "tareas"), where("casasDestino", "array-contains", studentHouse)));
    } catch (error) {
      console.error("Firestore rechazó la consulta de tareas:", error);
      throw new Error(error.code === "permission-denied"
        ? "No se autorizó la consulta de tareas de tu casa. Dirección debe revisar tu perfil y las reglas actuales de Firestore."
        : "No se pudieron cargar las tareas. Revisa tu conexión y vuelve a intentar.");
    }
    try {
      deliverySnapshot = await getDocs(query(collection(db, "entregas"), where("alumnoId", "==", auth.currentUser.uid)));
    } catch (error) {
      console.error("Firestore rechazó la consulta de entregas:", error);
      throw new Error(error.code === "permission-denied"
        ? "No se autorizó la consulta de tus entregas. Contacta a Dirección."
        : "No se pudieron cargar tus entregas. Revisa tu conexión y vuelve a intentar.");
    }
    const tasks = taskSnapshot.docs.map(item => ({ id: item.id, ...item.data() }))
      .filter(task => normalizeGrade(task.grado) === profileGrade || normalizeGrade(task.grado) === "Todos").sort(taskSort);
    const deliveries = new Map(deliverySnapshot.docs.map(item => [item.data().tareaId, { id: item.id, ...item.data() }]));
    if (!tasks.length) { list.append(emptyBox("No hay tareas publicadas para tu grado.")); return; }
    tasks.forEach(task => list.append(studentTaskCard(task, deliveries.get(task.id))));
  } catch (error) {
    console.error(error);
    list.append(messageBox(error.message || "No se pudieron cargar las tareas."));
  }
}

export async function initTasksPage() {
  const root = document.getElementById("tasks-app");
  if (!root || !profile || !auth.currentUser) return;
  const intro = document.getElementById("tasks-intro");
  if (profile.rol === "profesor") {
    intro.textContent = "Publica actividades y califica únicamente las entregas de tus propias tareas.";
    await renderTeacherPanel();
  } else if (profile.rol === "alumno") {
    intro.textContent = "Consulta las actividades de tu grado, entrégalas con foto, por WhatsApp o con una respuesta escrita y revisa tus calificaciones.";
    await renderStudentPanel();
  } else {
    root.replaceChildren(messageBox("Este rol todavía no tiene acceso al módulo de tareas."));
  }
}
