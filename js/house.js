import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { academicBadges, getAcademicState } from "./discipline.js";

let profile = null;

const houses = {
  Concordia: {
    symbol: "♥",
    crest: "concordia.png",
    meaning: "Unión y lealtad",
    motto: "«La fuerza nace de los vínculos que construimos.»",
    paragraphs: [
      "Al cruzar las puertas de Concordia, el murmullo de los salones de baile y el aroma de las rosas acompañan a quienes llegan. La luz se refleja en los espejos ornamentados y en las piezas de porcelana, mientras las cintas y los encajes decoran espacios que parecen guardar cartas de amor y recuerdos compartidos.",
      "Su estética Rococó, romántica y vintage refleja la belleza de los vínculos y el cuidado que nace entre las personas. Los tonos rosa palo, rojo vino, marfil y dorado envuelven la casa en una sensación cálida y elegante.",
      "Concordia es para quienes encuentran fuerza en la unión, valoran la cooperación y creen que nadie tiene que crecer en soledad. Aquí, cada persona puede descubrir que los lazos que construimos también nos ayudan a avanzar.",
    ]
  },
  Divitiae: {
    symbol: "♦",
    crest: "divitiae.png",
    meaning: "Ambición y abundancia",
    motto: "«El deseo de alcanzar más nos impulsa hacia adelante.»",
    paragraphs: [
      "Tras las puertas de Divitiae, el mármol, el cristal y los detalles dorados convierten cada pasillo en una declaración de ambición. Las joyas y las piedras preciosas capturan la luz entre terciopelos oscuros y espejos elegantes; el negro, el verde esmeralda y los tonos champagne construyen una atmósfera lujosa y exclusiva.",
      "Inspirada en el Art Déco y el lujo sombrío, su estética expresa el deseo de alcanzar aquello que consideramos valioso. Para Divitiae, la abundancia no se limita al dinero: también puede ser conocimiento, prestigio, poder o la posibilidad de llegar más lejos.",
      "Divitiae es para quienes persiguen sus metas con ingenio y determinación, y no temen aspirar a algo grande. Sus miembros saben que desear más puede ser el primer impulso para transformar su futuro.",
    ]
  },
  Fatum: {
    symbol: "♣",
    crest: "fatum.png",
    meaning: "Destino y fortuna",
    motto: "«El destino puede estar escrito, pero siempre podemos intentar algo nuevo.»",
    paragraphs: [
      "Entre los rincones de Fatum, las plantas trepan por los estantes y las flores secas descansan junto a frascos, velas y grimorios. Sobre las mesas aparecen cartas de tarot y mapas de constelaciones; los cristales capturan destellos entre el verde bosque, el borgoña, el negro y el dorado envejecido.",
      "Su estética Green Witch, Whimsigoth y Dark Academia combina naturaleza, magia y conocimiento oculto. Cada objeto parece conservar una pregunta: qué está escrito, qué depende del azar y qué secretos esperan ser descubiertos.",
      "Fatum es para quienes sienten curiosidad por lo que existe más allá de lo evidente. Para quienes exploran lo desconocido, buscan respuestas y se atreven a cambiar el rumbo, incluso cuando el destino parece decidido.",
    ]
  },
  Virtus: {
    symbol: "♠",
    crest: "virtus.png",
    meaning: "Valor y determinación",
    motto: "«El valor no se hereda: se demuestra",
    paragraphs: [
      "En los salones de Virtus, el sonido de las espadas de práctica acompaña las promesas hechas frente a antiguos escudos. Sus muros de piedra, sus vitrales y sus estandartes recuerdan las historias de quienes se atrevieron a demostrar su valor.",
      "Inspirada en la caballería aristocrática y en la arquitectura gótica y victoriana, Virtus viste sus espacios de negro, azul marino, plata y rojo oscuro. Las capas, las insignias y los uniformes estructurados evocan disciplina, honor y una fortaleza que se demuestra con acciones.",
      "Virtus es para quienes afrontan los desafíos con determinación; para quienes defienden lo que consideran justo y entienden que ser fuerte no significa no caer, sino levantarse y continuar. Aquí, el valor no se recibe como un título: se construye con cada decisión.",
    ]
  }
};

export function setHouseProfile(value) { profile = value; }

function memberSlug(value) {
  return String(value || "integrante").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-");
}

function memberCard(member) {
  const card = document.createElement("article");
  card.className = "house-person";

  const image = document.createElement("img");
  image.src = `./assets/images/members/${memberSlug(member.usuario)}-icon.png`;
  image.alt = `Foto de ${member.nombre || "integrante"}`;
  image.onerror = () => {
    image.onerror = null;
    image.src = "./assets/images/members/default-member.svg";
  };

  const name = document.createElement("h3");
  const badges = academicBadges(member.state);
  name.textContent = `${member.nombre || "Integrante"}${badges.star ? " ⭐" : ""}${badges.warnings ? ` ${"🔖".repeat(badges.warnings)}` : ""}`;

  card.append(image, name);
  return card;
}

function rankingRow(member, index) {
  const row = document.createElement("div");
  row.className = "ranking-row";
  const place = document.createElement("span");
  place.className = "ranking-place";
  place.textContent = `#${index + 1}`;
  const image = document.createElement("img");
  image.className = "avatar small";
  image.src = `./assets/images/members/${memberSlug(member.usuario)}-icon.png`;
  image.alt = "";
  image.onerror = () => { image.onerror = null; image.src = "./assets/images/members/default-member.svg"; };
  const name = document.createElement("strong");
  name.textContent = member.nombre || "Integrante";
  const coins = document.createElement("span");
  coins.className = "ranking-coins";
  const icon = document.createElement("img");
  icon.src = "./assets/images/coin.png";
  icon.alt = "Monedas";
  coins.append(icon, document.createTextNode(Number(member.saldo || 0).toLocaleString("es-MX")));
  row.append(place, image, name, coins);
  return row;
}

export async function initHousePage() {
  const root = document.getElementById("house-page");
  if (!root || !profile) return;
  const storedHouse = String(profile.casa || "").trim();
  const houseName = storedHouse.replace(/^Casa\s+/i, "");
  const house = houses[houseName];
  if (!house) {
    document.getElementById("house-page-intro").textContent = "La dirección todavía no te ha asignado una casa.";
    root.innerHTML = '<div class="empty-house"><span>♠</span><h2>Casa sin asignar</h2><p>Cuando la dirección añada el campo <b>casa</b> a tu perfil, aquí aparecerán tu información y tus compañeros.</p></div>';
    return;
  }

  document.getElementById("house-page-title").textContent = `Casa ${houseName}`;
  document.getElementById("house-page-symbol").textContent = house.symbol;
  document.getElementById("house-page-intro").textContent = house.meaning;
  root.dataset.house = houseName.toLowerCase();
  root.innerHTML = `
    <article class="house-lore-card">
      <img class="house-crest" src="./assets/images/escudos/${house.crest}" alt="Escudo de la Casa ${houseName}">
      <div class="house-lore-copy"><p class="kicker">Lema de la casa</p><h2></h2></div>
    </article>
    <section class="ranking-panel"><p class="kicker">Popularidad</p><h2>Ranking de la casa</h2><div class="ranking-list" id="house-ranking-list"></div></section>
    <div class="house-members-heading"><div><p class="kicker">Compañeros</p><h2>Integrantes de la casa</h2></div><span id="house-members-count">Buscando…</span></div>
    <div class="house-members-grid" id="house-members-grid"></div>`;

  const lore = root.querySelector(".house-lore-copy");
  lore.querySelector("h2").textContent = house.motto;
  for (const text of house.paragraphs) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    lore.append(paragraph);
  }

  const grid = document.getElementById("house-members-grid");
  const count = document.getElementById("house-members-count");
  const ranking = document.getElementById("house-ranking-list");
  try {
    const snapshot = await getDocs(query(collection(db, "perfilesPublicos"), where("casa", "in", [houseName, `Casa ${houseName}`])));
    const baseMembers = snapshot.docs.map(item => ({ id: item.id, ...item.data() })).filter(item => item.rol !== "profesor");
    const members = await Promise.all(baseMembers.map(async member => {
      const [wallet, state] = await Promise.all([
        getDoc(doc(db, "monederos", member.id)),
        getAcademicState(member.id)
      ]);
      return { ...member, saldo: wallet.exists() ? Number(wallet.data().saldo || 0) : 0, state };
    }));
    members.sort((a, b) => String(a.nombre || a.usuario || "").localeCompare(String(b.nombre || b.usuario || ""), "es"));
    members.forEach(member => grid.append(memberCard(member)));
    [...members].sort((a, b) => b.saldo - a.saldo || String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"))
      .forEach((member, index) => ranking.append(rankingRow(member, index)));
    count.textContent = `${members.length} integrante${members.length === 1 ? "" : "s"}`;
    if (!members.length) {
      grid.innerHTML = '<p class="house-members-empty">Todavía no hay integrantes visibles en esta casa.</p>';
      ranking.innerHTML = '<p class="community-empty">Todavía no hay alumnos en el ranking.</p>';
    }
  } catch (error) {
    console.error(error);
    count.textContent = "No disponible";
    grid.innerHTML = '<p class="task-error">No se pudieron cargar los integrantes. Revisa las reglas de Firestore.</p>';
  }
}
