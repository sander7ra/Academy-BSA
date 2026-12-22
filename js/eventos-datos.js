import {
  collection, doc, getDocFromServer, getDocsFromServer, increment, runTransaction,
  serverTimestamp, Timestamp, updateDoc, writeBatch, addDoc
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";

export const HOUSES = ["Concordia", "Divitiae", "Fatum", "Virtus"];
const DAY = 86400000;
const CDMX_OFFSET = 6 * 3600000;

export function registrationEnd(event) {
  if (event.cierraInscripcionEn) return event.cierraInscripcionEn.toMillis();
  const local = Math.floor((event.creadoEn.toMillis() - CDMX_OFFSET) / DAY);
  const weekday = (local + 3) % 7;
  const days = weekday <= 1 || weekday === 6 ? 3 : weekday === 5 ? 4 : 5;
  return (local + days + 1) * DAY + CDMX_OFFSET;
}

export function registrationScope(event) {
  return event?.inscripcion.alcance ?? (event?.votacion.modo === "casas" ? "casas" : "general");
}

export function mexicoInput(time) {
  return new Date(time - CDMX_OFFSET).toISOString().slice(0, 16);
}

export function mexicoTimestamp(value) {
  return Timestamp.fromDate(new Date(value + ":00-06:00"));
}

function eventRef(id) {
  return doc(db, "eventos", id);
}

function applicationRef(id, uid) {
  return doc(eventRef(id), "postulaciones", uid);
}

function walletRef(uid) {
  return doc(db, "monederos", uid);
}

function ballotRef(id, house, kind, key) {
  return doc(eventRef(id), "boletas", house, kind, key);
}

function rows(snapshot) {
  return snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
}

export async function listEvents() {
  return rows(await getDocsFromServer(collection(db, "eventos")))
    .filter(event => !event.borradoEn)
    .sort((a, b) => b.creadoEn.toMillis() - a.creadoEn.toMillis());
}

export async function getEvent(id) {
  const snapshot = await getDocFromServer(eventRef(id));
  if (!snapshot.exists() || snapshot.data().borradoEn) throw new Error("Ese evento ya no está disponible.");
  return { ...snapshot.data(), id };
}

export async function myApplication(id) {
  return (await getDocFromServer(applicationRef(id, auth.currentUser.uid))).data();
}

export async function listApplications(id) {
  return rows(await getDocsFromServer(collection(eventRef(id), "postulaciones")))
    .sort((a, b) => a.creadaEn.toMillis() - b.creadaEn.toMillis());
}

export async function myBalance() {
  return (await getDocFromServer(walletRef(auth.currentUser.uid))).data()?.saldo ?? 0;
}

export function saveEvent(id, values, profile) {
  const content = { ...values, actualizadoEn: serverTimestamp() };
  if (id) return updateDoc(eventRef(id), content);
  return addDoc(collection(db, "eventos"), {
    ...content,
    autorId: auth.currentUser.uid,
    autorNombre: profile.nombre ?? profile.usuario,
    creadoEn: serverTimestamp(),
    fase: "preparacion",
    votaDesde: null,
    votaHasta: null,
    total: 0,
    pendientes: 0,
    aceptados: Object.fromEntries(["general", ...HOUSES].map(key => [key, []])),
    movimiento: ""
  });
}

function addSeat(event, application, uid) {
  const key = registrationScope(event) === "casas" ? application.casa : "general";
  const seat = key !== "general" || event.votacion.modo === "candidatos" ? { uid, nombre: application.nombre } : true;
  return { ...event.aceptados, [key]: [...event.aceptados[key], seat] };
}

function updateBalance(tx, ref, wallet, amount, id, type) {
  if (!Number.isInteger(wallet?.saldo) || !Number.isInteger(wallet?.deuda)) {
    throw new Error("El monedero todavía no está listo. Pide al alumno que abra Tienda.");
  }
  if (wallet.saldo + amount < 0) throw new Error("No tienes suficientes monedas.");
  tx.update(ref, {
    saldo: wallet.saldo + amount,
    tipoOperacion: type,
    ultimaOperacion: id,
    actualizadaEn: serverTimestamp()
  });
}

export function register(id, profile, evidence) {
  const uid = auth.currentUser.uid;
  return runTransaction(db, async tx => {
    const ref = eventRef(id);
    const application = applicationRef(id, uid);
    const event = (await tx.get(ref)).data();
    const previous = await tx.get(application);
    if (previous.exists()) throw new Error("Ya te postulaste a este evento.");
    if (event?.borradoEn || !event?.inscripcion.activa || event.fase !== "preparacion" || Date.now() >= registrationEnd(event)) {
      throw new Error("Las inscripciones ya cerraron.");
    }

    const { costo, revision } = event.inscripcion;
    const student = {
      nombre: profile.nombre ?? profile.usuario,
      casa: String(profile.casa || "").replace(/^Casa /, "")
    };
    if (registrationScope(event) === "casas" && !HOUSES.includes(student.casa)) {
      throw new Error("Necesitas una casa asignada para postularte a representante.");
    }
    const seats = revision ? event.aceptados : addSeat(event, student, uid);
    if (costo) {
      const ref = walletRef(uid);
      const wallet = (await tx.get(ref)).data();
      updateBalance(tx, ref, wallet, -costo, id, "inscripcion_evento");
    }

    tx.set(application, {
      ...student, costo, poster: evidence, estado: revision ? "pendiente" : "aceptada",
      creadaEn: serverTimestamp(), atendidaEn: null, profesorId: ""
    });
    tx.update(ref, {
      total: event.total + 1,
      pendientes: event.pendientes + Number(revision),
      aceptados: seats,
      movimiento: uid,
      actualizadoEn: serverTimestamp()
    });
  });
}

export function reviewApplication(id, uid, accept) {
  return runTransaction(db, async tx => {
    const ref = eventRef(id);
    const application = applicationRef(id, uid);
    const event = (await tx.get(ref)).data();
    const student = (await tx.get(application)).data();
    if (student?.estado !== "pendiente") throw new Error("Esta postulación ya se revisó.");
    if (event.borradoEn || event.fase !== "preparacion") throw new Error("Las postulaciones ya se cerraron.");

    const seats = accept ? addSeat(event, student, uid) : event.aceptados;
    if (!accept && student.costo) {
      const ref = walletRef(uid);
      const wallet = (await tx.get(ref)).data();
      updateBalance(tx, ref, wallet, student.costo, id, "reembolso_evento");
    }

    tx.update(application, {
      estado: accept ? "aceptada" : "rechazada",
      atendidaEn: serverTimestamp(),
      profesorId: auth.currentUser.uid
    });
    tx.update(ref, {
      pendientes: event.pendientes - 1,
      aceptados: seats,
      movimiento: uid,
      actualizadoEn: serverTimestamp()
    });
  });
}

export function scheduleVote(id, from, to) {
  return updateDoc(eventRef(id), {
    fase: "programada", votaDesde: from, votaHasta: to, votosVisibles: true, actualizadoEn: serverTimestamp()
  });
}

export function getMyVote(id, house) {
  return getDocFromServer(ballotRef(id, house, "votos", auth.currentUser.uid));
}

export function getResults(id, house) {
  return getDocsFromServer(collection(eventRef(id), "boletas", house, "conteos"));
}

export function castVote(id, house, option, disclosed) {
  const batch = writeBatch(db);
  batch.set(ballotRef(id, house, "votos", auth.currentUser.uid), { opcion: option, avisoDocente: disclosed });
  batch.set(ballotRef(id, house, "conteos", option), { votos: increment(1) }, { merge: true });
  return batch.commit();
}

export function currentVoterId() {
  return auth.currentUser.uid;
}

export async function listEventStudents() {
  return rows(await getDocsFromServer(collection(db, "perfilesPublicos")))
    .filter(profile => profile.rol === "alumno")
    .sort((a, b) => (a.nombre || a.usuario).localeCompare(b.nombre || b.usuario, "es"));
}

export async function listVotes(id, ballot) {
  return rows(await getDocsFromServer(collection(eventRef(id), "boletas", ballot, "votos")));
}

export function removeEvent(id) {
  return runTransaction(db, async tx => {
    const ref = eventRef(id);
    const event = (await tx.get(ref)).data();
    if (!event || event.borradoEn) throw new Error("Ese evento ya no está disponible.");
    if (event.pendientes) throw new Error("Primero revisa todas las postulaciones pendientes.");
    tx.update(ref, {
      borradoEn: serverTimestamp(),
      borradoPor: auth.currentUser.uid,
      actualizadoEn: serverTimestamp()
    });
  });
}
