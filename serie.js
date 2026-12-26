// serie.js – affiche la fiche d’une série à partir du slug de l’URL
// Exemple : https://teamscanr.fr/kaguya-sama
import {
  loadSerie, getStatusLabel, coverImg, readProgress, initHeader, normalizeText, timeAgo, formatCredit, icon,
  escapeAttr, thumbUrl,
} from "./common.js?v=5";

// Lien vers la publication originale (fan comics, doujins…) : champ « source » du JSON de la série.
// Seuls les liens http(s) sont acceptés ; X/Twitter garde son icône.
function sourceLink(serie) {
  let url;
  try {
    url = new URL(serie.source);
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  const isX = /(^|\.)(x|twitter)\.com$/.test(url.hostname);
  return { href: url.href, isX };
}

// Groupes partenaires (collabs) : nom affiché dans le JSON → site du groupe.
// Ce sont de vrais liens, posés au-dessus du lien du chapitre (pas de lien dans un lien).
const GROUP_LINKS = {
  "Manga-Corporation": "https://manga-corporation.com/",
};

const renderGroups = groups => Object.keys(groups || {})
  .flatMap(key => key.split(","))
  .map(name => name.trim())
  .filter(Boolean)
  .map(name => GROUP_LINKS[name]
    ? `<a class="c-group-link" href="${GROUP_LINKS[name]}" target="_blank" rel="noopener noreferrer">${name}</a>`
    : name)
  .join(", ");

document.addEventListener("DOMContentLoaded", async () => {
  /* ----------------------------------------------------------------
   * 1. En-tête (thème, menu mobile)
   * ---------------------------------------------------------------- */
  initHeader();

  /* ----------------------------------------------------------------
   * 2. Récupération des données de la série
   * ---------------------------------------------------------------- */
  const getSlug = url => new URL(url).pathname.match(/[^\/]+/g)
  const slugs = getSlug(window.location);
  const slug = slugs[0];
  if (!slug) return showError("Paramètre « slug » manquant dans l’URL.");

  let serie;
  try {
    serie = await loadSerie(slug);
  } catch (err) {
    console.error("Erreur de chargement :", err);
    return showError("Impossible de charger la série pour le moment.");
  }
  if (!serie) return showError("Cette série n’existe pas.");

  /* ---------------------------------------------------------------- 
   * 3. Affichage
   * ---------------------------------------------------------------- */
  updateSeo(serie);
  buildPage(serie);
});

/* ===== Fonctions utilitaires ===================================== */
function showError(msg) {
  document.getElementById("serie-page").innerHTML = `
    <div class="not-found">
      <h1>${msg}</h1>
      <a class="button" href="/">${icon("home")} Retour à l’accueil</a>
    </div>`;
}

const setMeta = (selector, create, value) => {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  el.setAttribute(el.tagName === "LINK" ? "href" : "content", value);
};

// Titre, description, canonique et données structurées propres à la série
function updateSeo(serie) {
  const url = `https://teamscanr.fr/${serie.slug}`;
  const description = (serie.description || `Lisez ${serie.title} en français sur ScanR.`)
    .replace(/\s+/g, " ")
    .trim();
  const shortDescription = description.length > 160
    ? `${description.slice(0, 157).trimEnd()}…`
    : description;

  document.title = `${serie.title} – Lire en français | ScanR`;
  setMeta('meta[name="description"]', () => {
    const meta = document.createElement("meta");
    meta.name = "description";
    return meta;
  }, shortDescription);
  setMeta('link[rel="canonical"]', () => {
    const link = document.createElement("link");
    link.rel = "canonical";
    return link;
  }, url);

  const people = (val) => (Array.isArray(val) ? val : String(val || "").split(/,|&| et /))
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ "@type": "Person", name }));

  const jsonLd = document.createElement("script");
  jsonLd.type = "application/ld+json";
  jsonLd.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": serie.os ? "Book" : "ComicSeries",
    name: serie.title,
    url,
    image: serie.cover,
    description,
    inLanguage: "fr",
    author: people(serie.author),
    ...(serie.artist && serie.artist !== serie.author ? { illustrator: people(serie.artist) } : {}),
    translator: { "@type": "Organization", name: "ScanR", url: "https://teamscanr.fr/" },
    ...(sourceLink(serie) ? { translationOfWork: { "@type": "CreativeWork", url: sourceLink(serie).href } } : {}),
  });
  document.head.appendChild(jsonLd);
}

function buildPage(serie) {
  const main = document.getElementById("serie-page");
  main.innerHTML = ""; // vide l’ancien contenu

  // 1) Conteneur global
  const container = document.createElement("div");
  container.className = "serie-container";

  // 2) Aside
  const aside = document.createElement("aside");
  aside.className = "serie-aside";
  aside.innerHTML = `
    <div class="cover">
      ${coverImg(serie.cover, `Couverture de ${serie.title}`, {
        width: 400,
        sizes: "(max-width: 768px) 116px, 300px",
        eager: true,
      })}
    </div>

    <div class="meta-list">
      ${formatCredit(serie.author, 'Auteur', 'Auteurs')}
      ${serie.artist && serie.artist!==serie.author
                     ? formatCredit(serie.artist, 'Artiste', 'Artistes') : ""}
      ${serie.year    ? `<span><strong>Année :</strong> ${serie.year}</span>`     : ""}
      <span><strong>Statut :</strong> ${getStatusLabel(serie)}</span>
    </div>

    ${Array.isArray(serie.tags)
      ? `<div class="tags">${serie.tags.map(t=>`<span class="tag">${t}</span>`).join("")}</div>`
      : ""}
  `;

  // 3) Contenu principal
  const source = sourceLink(serie);
  const content = document.createElement("div");
  content.className = "serie-content";
  content.innerHTML = `
    <div class="serie-header">
      <h1 class="section-title">${serie.title}</h1>
      <div class="synopsis-block">
        <p class="synopsis" id="synopsis">${serie.description||"Pas de synopsis."}</p>
        <button class="synopsis-toggle" type="button" aria-expanded="false" aria-controls="synopsis" hidden>Lire la suite</button>
      </div>
    </div>
    <div class="serie-button">
      <a id="commencer" class="button">${icon("play")} Commencer</a>
      <a id="continuer" class="button button-disabled" aria-disabled="true"
         title="Ouvrez un chapitre pour pouvoir reprendre votre lecture ici">
        ${icon("circle-play")} Continuer
      </a>
      ${source ? `
      <a class="button button-secondary" href="${escapeAttr(source.href)}" target="_blank" rel="noopener noreferrer"
         title="Voir la publication originale${source.isX ? " sur X" : ""} (nouvel onglet)">
        ${icon(source.isX ? "x" : "external")} Voir l’original
      </a>` : ""}
    </div>
    <div class="chapters-section">
      <div class="chapters-header">
        <h2 class="section-title">Chapitres</h2>
        <div class="chapters-tools">
          <div class="chapter-filter" hidden>
            <label class="sr-only" for="chapter-filter-input">Aller au chapitre (numéro ou titre)</label>
            ${icon("search")}
            <input id="chapter-filter-input" type="search" placeholder="Aller au chapitre…" autocomplete="off">
          </div>
          <button id="toggle-order" class="toggle-order" aria-label="Inverser l’ordre des chapitres">
              ${icon("sort-up")}
          </button>
        </div>
      </div>
      <div class="chapters-list"></div>
    </div>
  `;



  // Couverture floutée derrière le haut de la fiche, sur mobile seulement
  const backdrop = document.createElement("div");
  backdrop.className = "serie-backdrop";
  backdrop.setAttribute("aria-hidden", "true");
  backdrop.innerHTML = `<img src="${thumbUrl(serie.cover, 400)}" alt="">`;

  container.append(backdrop, aside, content);
  main.appendChild(container);

  // Sur mobile le synopsis est coupé (CSS) : « Lire la suite » n'apparaît que s'il dépasse
  const synopsis = content.querySelector(".synopsis");
  const synopsisToggle = content.querySelector(".synopsis-toggle");
  new ResizeObserver(() => {
    if (synopsis.classList.contains("is-open")) return;
    synopsisToggle.hidden = synopsis.scrollHeight <= synopsis.clientHeight + 1;
  }).observe(synopsis);
  synopsisToggle.addEventListener("click", () => {
    const open = synopsis.classList.toggle("is-open");
    synopsisToggle.setAttribute("aria-expanded", String(open));
    synopsisToggle.textContent = open ? "Réduire" : "Lire la suite";
  });

  // 4) Préparez vos données + état de tri
  const chaptersArray = Object.entries(serie.chapters).map(e => ({num:e[0],data:e[1]}));
  // Un one-shot en un seul chapitre (souvent numéroté 0) s’affiche « One-shot » plutôt que « Chap. 0 »
  const singleOneShot = serie.os && chaptersArray.length === 1;
  const progress = readProgress(serie.slug);
  const readChapters = new Set(progress?.read || []);
  let ascending = false;
  let query = "";
  const listEl   = content.querySelector(".chapters-list");
  const btnOrder = content.querySelector("#toggle-order");
  const filterInput = content.querySelector("#chapter-filter-input");
  const chapterUrl = num => `/${serie.slug}/${num}/1/`;

  // Les longues séries sont regroupées par tome (repliables) ; les chapitres sans tome
  // (souvent les plus récents, pas encore reliés) forment un groupe « Hors tome ».
  const groupByVolume = new Set(chaptersArray.map(c => c.data.volume).filter(Boolean)).size > 1;
  const volumeKey = c => String(c.data.volume || "");
  // Tomes ouverts : celui des derniers chapitres et celui de la lecture en cours
  const openVolumes = new Set();
  const latestChapter = chaptersArray.reduce(
    (max, curr) => (parseFloat(curr.num) > parseFloat(max.num) ? curr : max)
  );
  openVolumes.add(volumeKey(latestChapter));
  if (progress?.chapter && serie.chapters[progress.chapter]) {
    openVolumes.add(String(serie.chapters[progress.chapter].volume || ""));
  }

  // « 150 » trouve les chapitres 150, 150.5, 151…; du texte cherche dans les titres
  const matchesQuery = ({num, data}) => {
    if (!query) return true;
    const q = normalizeText(query).replace(/^chap(itre)?\.?\s*/, "").replace(",", ".");
    return num.startsWith(q) || normalizeText(data.title).includes(q);
  };

  const renderChapterRow = ({num, data}) => {
    const grp  = renderGroups(data.groups);
    const date = new Date(data.last_updated*1000)
      .toLocaleDateString("fr-FR", {day:"2-digit",month:"2-digit",year:"numeric"});
    const vol  = data.volume ? `Tome ${data.volume}` : "";

    // Le lien du numéro couvre toute la ligne (::after), le lien du groupe passe au-dessus
    const isRead = readChapters.has(num);
    const card = document.createElement("div");
    card.className = `chapter-card-vertical${isRead ? " is-read" : ""}`;
    if (isRead) card.title = "Déjà lu";
    card.innerHTML = `
      <a class="c-num chapter-link" href="${chapterUrl(num)}">${singleOneShot ? "One-shot" : `Chap. ${num}`}${
        isRead ? '<span class="sr-only"> (déjà lu)</span>' : ""
      }</a>
      <span class="c-vol">${vol}</span>
      <span class="c-title">${data.title||""}</span>
      <span class="c-group">${grp}</span>
      <span class="c-date">${date}</span>
    `;
    return card;
  };

  const renderVolumeGroup = (key, chapters) => {
    const nums = chapters.map(c => parseFloat(c.num));
    const first = chapters.find(c => parseFloat(c.num) === Math.min(...nums)).num;
    const last = chapters.find(c => parseFloat(c.num) === Math.max(...nums)).num;
    const details = document.createElement("details");
    details.className = "volume-group";
    details.open = openVolumes.has(key);
    details.innerHTML = `
      <summary>
        ${icon("chevron-right", "volume-chevron")}
        <span class="volume-name">${key ? `Tome ${key}` : "Hors tome"}</span>
        <span class="volume-range">${first === last ? `Chap. ${first}` : `Chap. ${first} à ${last}`}
          · ${chapters.length} chapitre${chapters.length > 1 ? "s" : ""}</span>
      </summary>
      <div class="volume-chapters"></div>
    `;
    details.querySelector(".volume-chapters").append(...chapters.map(renderChapterRow));
    details.addEventListener("toggle", () => {
      if (details.open) openVolumes.add(key);
      else openVolumes.delete(key);
    });
    return details;
  };

  // 5) Fonction de rendu
  function renderChapters() {
    const sorted = chaptersArray
      .filter(matchesQuery)
      .sort((a,b) => ascending
        ? parseFloat(a.num) - parseFloat(b.num)
        : parseFloat(b.num) - parseFloat(a.num)
      );
    listEl.innerHTML = "";

    if (!sorted.length) {
      const empty = document.createElement("p");
      empty.className = "chapters-empty";
      empty.textContent = `Aucun chapitre ne correspond à « ${query} ».`;
      listEl.appendChild(empty);
      return;
    }

    // Pendant une recherche, liste à plat des résultats
    if (!groupByVolume || query) {
      listEl.append(...sorted.map(renderChapterRow));
      return;
    }

    // Les tomes arrivent dans l'ordre de leur premier chapitre, donc dans le sens du tri
    const volumes = new Map();
    sorted.forEach(c => {
      const key = volumeKey(c);
      if (!volumes.has(key)) volumes.set(key, []);
      volumes.get(key).push(c);
    });
    listEl.append(...[...volumes].map(([key, chapters]) => renderVolumeGroup(key, chapters)));
  }

  // Recherche « Aller au chapitre » : utile dès qu'il y a un peu de chapitres
  if (chaptersArray.length > 10) {
    content.querySelector(".chapter-filter").hidden = false;
    filterInput.addEventListener("input", () => {
      query = filterInput.value.trim();
      renderChapters();
    });
    // Entrée ouvre le chapitre exact s'il existe, sinon le premier résultat
    filterInput.addEventListener("keydown", e => {
      if (e.key !== "Enter" || !query) return;
      e.preventDefault();
      const exact = serie.chapters[query.replace(",", ".")] ? query.replace(",", ".") : null;
      const href = exact ? chapterUrl(exact) : listEl.querySelector(".chapter-link")?.getAttribute("href");
      if (href) window.location.href = href;
    });
  }
  const firstChapter = chaptersArray.reduce(
    (min, curr) => (parseFloat(curr.num) < parseFloat(min.num) ? curr : min)
  );
  content.querySelector("#commencer").href = `/${serie.slug}/${firstChapter.num}/1/`;

  // « Continuer » reprend au dernier chapitre/page ouvert dans le lecteur (voir cubari/override.js)
  if (progress?.chapter && serie.chapters[progress.chapter]) {
    const btnContinue = content.querySelector("#continuer");
    btnContinue.classList.remove("button-disabled");
    btnContinue.removeAttribute("aria-disabled");
    btnContinue.removeAttribute("title");
    btnContinue.href = `/${serie.slug}/${progress.chapter}/${progress.page || 1}/`;
    btnContinue.innerHTML = singleOneShot
      ? `${icon("circle-play")} Continuer`
      : `${icon("circle-play")} Continuer · Chap. ${progress.chapter}`;
  }

  // 6) Écouteur sur le bouton
    btnOrder.addEventListener("click", () => {
    ascending = !ascending;
    btnOrder.innerHTML = icon(ascending ? "sort-down" : "sort-up");
    // Le tome qui arrive en tête de liste s'ouvre
    openVolumes.add(volumeKey(ascending ? firstChapter : latestChapter));
    renderChapters();
    });

  // 7) Premier rendu + animation
  renderChapters();
  requestAnimationFrame(()=>{
    container.style.opacity = "1";
    container.style.transform = "translateY(0)";
  });
}
