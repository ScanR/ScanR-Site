// Overrides du lecteur Cubari servi sous teamscanr.fr (injecté par le Worker Cloudflare,
// avec override.css). Cubari ne remet pas le titre de l'onglet à jour en changeant de chapitre.
// On y enregistre aussi la progression de lecture, lue par le bouton « Continuer » de la fiche série,
// et on compte les lectures de chapitres (POST /api/lecture, enregistré par le Worker dans la base D1 scanr-stats).
(() => {
  const SITE_NAME = "ScanR";
  // Même clé que common.js : { [slug]: { chapter, page, read: [chapitres ouverts], at } }
  const PROGRESS_KEY = "scanr-progress";
  // { day: "AAAA-MM-JJ", chapters: ["slug/chapitre", …] } : un chapitre n'est compté qu'une fois par jour et par navigateur
  const COUNTED_KEY = "scanr-counted";
  const countedThisPage = new Set();

  // À la toute première visite, Cubari vide localStorage (globalHistoryHandler.toggle.enable) et efface au passage
  // le thème du site et la progression : on pose nous-mêmes ses deux marqueurs avant l'événement « load ».
  try {
    if (localStorage.getItem("storageOnce") !== "1") {
      localStorage.setItem("proxyHistory", "true");
      localStorage.setItem("storageOnce", "1");
    }
  } catch {
    // localStorage indisponible
  }

  const countRead = (slug, chapter) => {
    const id = `${slug}/${chapter}`;
    if (countedThisPage.has(id)) return;
    countedThisPage.add(id);
    try {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
      const stored = JSON.parse(localStorage.getItem(COUNTED_KEY) || "{}");
      const chapters = stored.day === today ? stored.chapters : [];
      if (chapters.includes(id)) return;
      chapters.push(id);
      localStorage.setItem(COUNTED_KEY, JSON.stringify({ day: today, chapters }));
    } catch {
      // localStorage indisponible : on compte quand même, une fois par chargement de page
    }
    try {
      navigator.sendBeacon("/api/lecture", JSON.stringify({ slug, chapter: String(chapter) }));
    } catch {
      // sendBeacon indisponible : lecture non comptée
    }
  };

  const saveProgress = (slug, chapter) => {
    try {
      const all = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
      const entry = all[slug] || { read: [] };
      entry.chapter = String(chapter);
      entry.page = (Number(Reader.SCP.page) || 0) + 1;
      entry.at = Date.now();
      if (!entry.read.includes(entry.chapter)) entry.read.push(entry.chapter);
      all[slug] = entry;
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch {
      // localStorage indisponible (navigation privée, quota…)
    }
  };

  const add = (tag, props) => new Promise((resolve, reject) => {
    document.head.append(Object.assign(document.createElement(tag), props, { onload: resolve, onerror: reject }));
  });

  // Annonce de la version couleur (color-notice.js), sur le premier chapitre ouvert seulement. Elle s'efface au
  // changement de chapitre ou après quelques pages. Fichiers gardés 4 h en cache : augmenter COLOR_NOTICE_VERSION.
  const COLOR_NOTICE_VERSION = 1;
  let colorNotice = null; // { chapter, page, node, gone } : une seule tentative par chargement de page
  const updateColorNotice = async (slug, chapter, page) => {
    if (colorNotice) {
      colorNotice.gone ||= chapter !== colorNotice.chapter || Math.abs(page - colorNotice.page) > 2;
      if (colorNotice.gone) colorNotice.node?.remove();
      return;
    }
    colorNotice = { chapter, page };
    if (location.pathname.split("/")[1] === "prive") return;
    try {
      const { loadColorVersion, createColorNotice } = await import(`/color-notice.js?v=${COLOR_NOTICE_VERSION}`);
      const color = await loadColorVersion(slug, chapter);
      if (!color) return;
      await add("link", { rel: "stylesheet", href: `/cubari/color-notice.css?v=${COLOR_NOTICE_VERSION}` });
      if (colorNotice.gone) return;
      colorNotice.node = createColorNotice(slug, color, Object.keys(Reader.current.chapters), chapter);
      if (colorNotice.node) document.body.append(colorNotice.node);
    } catch {
      // Fichier ou CDN injoignable : pas d'annonce
    }
  };

  const updateTitle = () => {
    try {
      const series = Reader.current && Reader.current.title;
      const chapter = Reader.SCP && Reader.SCP.chapter;
      if (series && chapter !== undefined) {
        document.title = `${series} | Chapitre ${chapter} | ${SITE_NAME}`;
        if (Reader.current.slug) {
          saveProgress(Reader.current.slug, chapter);
          countRead(Reader.current.slug, chapter);
          updateColorNotice(Reader.current.slug, String(chapter), Number(Reader.SCP.page) || 0);
        }
      }
    } catch {
      // Reader pas encore prêt
    }
  };

  // Cubari change l'URL via pushState/replaceState puis écrit son propre titre : on repasse après.
  for (const method of ["pushState", "replaceState"]) {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      setTimeout(updateTitle, 0);
      return result;
    };
  }
  window.addEventListener("popstate", () => setTimeout(updateTitle, 0));
  updateTitle();

  // Bouton « Voir l'original » à côté de « Download chapter », pour les séries dont le JSON a un champ
  // « source » (fan comics, doujins…). L'API du lecteur ne transmet pas ce champ : on lit le JSON sur le CDN.
  const ICONS = {
    // Font Awesome Free 6.5 (CC BY 4.0), comme les icônes du site
    x: '<svg viewBox="0 0 512 512" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M389.2 48h70.6L305.6 224.2 487 464H345L233.7 318.6 106.5 464H35.8L200.7 275.5 26.8 48H172.4L272.9 180.9 389.2 48zM364.4 421.8h39.1L151.1 88h-42L364.4 421.8z"/></svg>',
    external: '<svg viewBox="0 0 512 512" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M320 0c-17.7 0-32 14.3-32 32s14.3 32 32 32h82.7L201.4 265.4c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L448 109.3V192c0 17.7 14.3 32 32 32s32-14.3 32-32V32c0-17.7-14.3-32-32-32H320zM80 32C35.8 32 0 67.8 0 112V432c0 44.2 35.8 80 80 80H400c44.2 0 80-35.8 80-80V320c0-17.7-14.3-32-32-32s-32 14.3-32 32V432c0 8.8-7.2 16-16 16H80c-8.8 0-16-7.2-16-16V112c0-8.8 7.2-16 16-16H192c17.7 0 32-14.3 32-32s-14.3-32-32-32H80z"/></svg>',
  };
  const addSourceButton = async () => {
    // /<slug>/<chapitre>/<page>/ ; les liens privés (/prive/…) n'ont pas de fiche publique
    const slug = decodeURIComponent(location.pathname.split("/")[1] || "");
    if (!slug || slug === "prive") return;
    try {
      const CDN = "https://cdn.teamscanr.fr/";
      const index = await (await fetch(`${CDN}index.json`)).json();
      if (!index[slug]) return;
      const serie = await (await fetch(`${CDN}${index[slug]}`)).json();
      const url = new URL(serie.source);
      if (!["http:", "https:"].includes(url.protocol)) return;
      const download = document.querySelector('[data-bind="download_chapter"]');
      if (!download || document.querySelector(".scanr-original")) return;
      const isX = /(^|\.)(x|twitter)\.com$/.test(url.hostname);
      const link = document.createElement("a");
      link.className = "ico-btn scanr-original";
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const tip = `Voir l'original${isX ? " sur X" : ""}`;
      link.setAttribute("aria-label", `Voir la publication originale${isX ? " sur X" : ""}`);
      // Infobulle de Cubari (comme « Download chapter »), sinon celle du navigateur
      if (window.Tooltippy?.attach) Tooltippy.attach(link, tip);
      else link.title = tip;
      link.innerHTML = ICONS[isX ? "x" : "external"];
      // Après le menu de téléchargement, qui reste accroché à son bouton
      const anchor = download.nextElementSibling?.classList.contains("download-anchor")
        ? download.nextElementSibling
        : download;
      anchor.after(link);
    } catch {
      // Pas de champ « source », CDN injoignable ou lecteur Cubari modifié : pas de bouton
    }
  };
  addSourceButton();

  // Couleurs du site (style.css) à la place des thèmes « Cubari » (par défaut) et « Light ».
  // Cubari applique ses thèmes en JS (styles inline sur <html>) : on intercepte ThemeManager.setTheme.
  // Arguments : (interface, fond du lecteur, accent, texte), comme les thèmes de Cubari.
  const THEMES = {
    "#28292B": ["#1e2024", "#15171a", "#8f9aff", "#eceff4"], // Cubari → ScanR sombre
    "#F1F4FF": ["#ffffff", "#f7f8fc", "#745cf7", "#222831"], // Light → ScanR clair
  };
  try {
    const setTheme = ThemeManager.setTheme;
    ThemeManager.setTheme = (sidebar, ...rest) => {
      const theme = Settings.get("thm.theme") === "Custom" ? null : THEMES[sidebar];
      setTheme(...(theme || [sidebar, ...rest]));
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
        meta.content = theme ? theme[0] : sidebar;
      });
    };
    ThemeManager.themeUpdated();
  } catch {
    // Lecteur Cubari modifié : on garde ses couleurs
  }

  // Interface ScanR (interface.js + interface.css), téléphone et PC. Ces fichiers restent 4 h en cache : augmenter
  // INTERFACE_VERSION à chaque modification. En cas d'échec de chargement, l'interface de Cubari réapparaît.
  const INTERFACE_VERSION = 3;
  // Pas d'aperçu de l'ancien menu pendant le chargement. Sur PC il garde sa place, la page ne bouge donc pas, sauf si la
  // barre du haut est choisie (réglage « layout » de interface.js) : il n'y a alors rien sur le côté.
  let topBar = false;
  try {
    topBar = JSON.parse(localStorage.getItem("scanr-reader") || "{}").layout === "top";
  } catch {
    // localStorage indisponible ou illisible : menu latéral
  }
  const aside = document.querySelector("#rdr-main > aside");
  if (aside) aside.style.cssText = topBar || matchMedia("(max-width: 700px)").matches ? "display: none" : "visibility: hidden";
  add("link", { rel: "stylesheet", href: `/cubari/interface.css?v=${INTERFACE_VERSION}` })
    .then(() => add("script", { src: `/cubari/interface.js?v=${INTERFACE_VERSION}` }))
    .catch(() => {})
    .finally(() => aside?.removeAttribute("style"));
})();
