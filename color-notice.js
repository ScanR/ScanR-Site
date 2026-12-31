// color-notice.js – annonce « existe aussi en couleur », sur la fiche série (serie.js) et dans le lecteur (cubari/override.js)
// Fermée, ou suivie jusqu'à la version couleur, elle ne revient plus, ni sur la fiche ni dans le lecteur.
// Comme les autres fichiers : 4 h en cache, changer le ?v= dans serie.js et cubari/override.js à chaque modification.
import { loadSerie, readProgress } from "./common.js?v=5";

// Série → sa version couleur
const COLOR_VERSIONS = {
  "kaguya-sama": { slug: "kaguya-sama-couleur" },
};

// Le badge « Nouveau » disparaît ce délai après la dernière mise en ligne d'un chapitre en couleur
const NEW_DURATION = 60 * 24 * 60 * 60 * 1000;

// { [slug]: { closed: true, chapter: "1" } } ; chapter : seul chapitre où le lecteur affiche l'annonce
const NOTICES_KEY = "scanr-notices";
const readNotices = () => {
  try {
    return JSON.parse(localStorage.getItem(NOTICES_KEY) || "{}") || {};
  } catch {
    return {};
  }
};
const saveNotice = (slug, values) => {
  try {
    const all = readNotices();
    all[slug] = { ...all[slug], ...values };
    localStorage.setItem(NOTICES_KEY, JSON.stringify(all));
  } catch {
    // localStorage indisponible : l'annonce reviendra à la prochaine visite
  }
};

// Données de la version couleur, ou null s'il n'y a rien à annoncer (pas de version couleur, annonce fermée,
// version couleur déjà commencée). readerChapter : chapitre ouvert, dans le lecteur seulement.
export async function loadColorVersion(slug, readerChapter) {
  const color = Object.hasOwn(COLOR_VERSIONS, slug) ? COLOR_VERSIONS[slug] : null;
  if (!color || readProgress(color.slug)) return null;
  const notice = readNotices()[slug] || {};
  if (notice.closed) return null;
  if (readerChapter && notice.chapter && notice.chapter !== readerChapter) return null;
  try {
    const serie = await loadSerie(color.slug);
    return serie && { ...color, chapters: serie.chapters };
  } catch {
    return null;
  }
}

// chapters : numéros des chapitres de la version normale
export function createColorNotice(slug, color, chapters, readerChapter) {
  const inColor = Object.keys(color.chapters).sort((a, b) => a - b);
  if (!inColor.length) return null;
  const complete = chapters.every((num) => num in color.chapters);
  const sameChapter = readerChapter && readerChapter in color.chapters;

  const updatedAt = Math.max(...Object.values(color.chapters).map((c) => Number(c.last_updated) || 0)) * 1000;
  const isNew = Date.now() - updatedAt < NEW_DURATION;

  let title = "Existe aussi en couleur";
  const text = `Couleurs officielles, chapitres ${inColor[0]} à ${inColor.at(-1)}`;
  if (complete) title = "L’intégrale existe en couleur";
  if (sameChapter) title = "Ce chapitre en couleur";

  const notice = document.createElement("aside");
  notice.className = "color-notice";
  notice.setAttribute("aria-label", "Version couleur");
  notice.innerHTML = `
    <p><strong>${isNew ? "<em>Nouveau</em>" : ""}<b></b></strong><span></span></p>
    <a>Voir</a>
    <button type="button" aria-label="Fermer et ne plus afficher">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
    </button>`;
  notice.querySelector("b").textContent = title;
  notice.querySelector("span").textContent = text;

  const link = notice.querySelector("a");
  link.href = sameChapter ? `/${color.slug}/${readerChapter}/1/` : `/${color.slug}`;
  link.setAttribute("aria-label", "Voir la version couleur");
  link.addEventListener("click", () => saveNotice(slug, { closed: true }));
  notice.querySelector("button").addEventListener("click", () => {
    saveNotice(slug, { closed: true });
    notice.remove();
  });
  if (readerChapter) saveNotice(slug, { chapter: readerChapter });
  return notice;
}
