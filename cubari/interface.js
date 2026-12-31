// Interface ScanR du lecteur Cubari, chargée par override.js avec interface.css. Elle pilote les objets globaux de
// Cubari (Reader, Settings, Loda…). Un seul balisage, deux dispositions choisies par interface.css :
//   - téléphone (html.scanr-m) : barres escamotables en haut et en bas, chapitres et réglages dans des panneaux ;
//   - PC et tablette (html.scanr-d) : menu latéral repliable, où ces deux panneaux deviennent des onglets.
// Toute modification de ce fichier ou de interface.css demande d'augmenter INTERFACE_VERSION dans override.js.
(() => {
  if (window.scanrInterface || !Reader?._ || !Settings?.get) return;
  window.scanrInterface = true;

  // Téléphone tenu droit (seuil de Cubari) ou couché
  const mq = matchMedia("(max-width: 700px), (max-height: 500px) and (pointer: coarse)");
  // Fenêtre étroite ou tablette : le menu latéral passe par-dessus la page au lieu de la pousser
  const narrow = matchMedia("(max-width: 1000px)");
  const root = document.documentElement;
  const main = document.getElementById("rdr-main");
  const viewer = Reader._.image_viewer;
  const pagesBox = Reader._.image_container;
  const isVertical = () => Settings.get("lyt.direction") === "ttb";

  const ICONS = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    tune: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
    share: '<path d="M12 15V4M8 7l4-4 4 4M6 11H5v9h14v-9h-1"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    download: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>',
    side: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M9.5 5v14"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    keys: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8"/>',
    link: '<path d="M14 5h5v5M19 5l-8 8M10 6H5v13h13v-5"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  // ── Structure ──
  const ui = el("div", { className: "scanr-ui" });
  ui.innerHTML = `
    <div class="scanr-bar scanr-top">
      <a class="scanr-icon" data-el="back" aria-label="Retour à la fiche de la série">${icon("back")}</a>
      <button class="scanr-heading" type="button" data-el="heading"><b data-el="title"></b><span data-el="chapter"></span></button>
      <button class="scanr-icon" type="button" data-el="share" aria-label="Partager cette page">${icon("share")}</button>
      <button class="scanr-icon" type="button" data-el="fold" aria-label="Masquer le menu" title="Masquer le menu (M)">${icon("side")}</button>
    </div>
    <div class="scanr-bar scanr-bottom">
      <div class="scanr-pages">
        <input type="range" min="1" value="1" data-el="slider" aria-label="Page">
        <output data-el="count"></output>
      </div>
      <div class="scanr-nav">
        <button type="button" data-el="prev" aria-label="Chapitre précédent">${icon("back")}Précédent</button>
        <button type="button" data-el="list">${icon("list")}Chapitres</button>
        <button type="button" data-el="tune">${icon("tune")}Réglages</button>
        <button type="button" data-el="next" aria-label="Chapitre suivant">${icon("next")}Suivant</button>
      </div>
    </div>
    <div class="scanr-progress"></div>
    <button class="scanr-unfold" type="button" data-el="unfold" aria-label="Afficher le menu" title="Afficher le menu (M)">${icon("side")}<span data-el="unfoldCount"></span></button>
    <div class="scanr-edge is-left" aria-hidden="true">${icon("back")}</div>
    <div class="scanr-edge is-right" aria-hidden="true">${icon("next")}</div>
    <dialog class="scanr-sheet" data-el="chaptersSheet" aria-label="Chapitres">
      <header><h2>Chapitres</h2><button class="scanr-icon" type="button" data-close aria-label="Fermer">${icon("close")}</button></header>
      <input class="scanr-filter" type="search" data-el="filter" placeholder="Numéro ou titre" aria-label="Chercher un chapitre" autocomplete="off" enterkeyhint="search">
      <div class="scanr-body scanr-chapters" data-el="chapters"></div>
    </dialog>
    <dialog class="scanr-sheet" data-el="tuneSheet" aria-label="Réglages">
      <header><h2>Réglages</h2><button class="scanr-icon" type="button" data-close aria-label="Fermer">${icon("close")}</button></header>
      <div class="scanr-body"><div data-el="groups"></div><div class="scanr-actions" data-el="actions"></div></div>
    </dialog>
    <div class="scanr-foot">
      <button type="button" data-el="footShare">${icon("share")}Partager</button>
      <button type="button" data-el="full" title="Plein écran (F)">${icon("full")}Plein écran</button>
      <button type="button" data-el="keys" title="Raccourcis clavier (?)">${icon("keys")}Raccourcis</button>
    </div>
    <dialog class="scanr-sheet" data-el="keysSheet" aria-label="Raccourcis clavier">
      <header><h2>Raccourcis clavier</h2><button class="scanr-icon" type="button" data-close aria-label="Fermer">${icon("close")}</button></header>
      <dl class="scanr-body scanr-keys">
        <div><dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Changer de page</dd></div>
        <div><dt><kbd>Espace</kbd></dt><dd>Descendre, puis page suivante</dd></div>
        <div><dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Défiler dans la page</dd></div>
        <div><dt><kbd>N</kbd> <kbd>P</kbd></dt><dd>Chapitre suivant, précédent</dd></div>
        <div><dt><kbd>D</kbd></dt><dd>Une ou deux pages à la fois</dd></div>
        <div><dt><kbd>+</kbd> <kbd>−</kbd></dt><dd>Élargir, réduire la page</dd></div>
        <div><dt><kbd>M</kbd></dt><dd>Afficher ou masquer le menu</dd></div>
        <div><dt><kbd>F</kbd></dt><dd>Plein écran</dd></div>
      </dl>
    </dialog>
    <dialog class="scanr-sheet" data-el="endSheet" aria-label="Fin de la série">
      <header><h2>Tu es à jour</h2><button class="scanr-icon" type="button" data-close aria-label="Fermer">${icon("close")}</button></header>
      <div class="scanr-body scanr-end">
        <p>C'était le dernier chapitre disponible.</p>
        <a class="is-main" data-el="endSerie">Retour à la fiche</a>
        <a href="/">Voir les autres séries</a>
      </div>
    </dialog>
    <div class="scanr-toast" role="status" data-el="toast"></div>`;
  const $ = {};
  ui.querySelectorAll("[data-el]").forEach((node) => ($[node.dataset.el] = node));
  document.body.append(ui);

  // Cubari écoute le clavier sur <body> (F, D, S…) : taper dans la recherche ne doit pas changer ses réglages
  ui.addEventListener("keydown", (e) => e.stopPropagation());
  // PC : un bouton cliqué à la souris rend la main au lecteur, sinon les flèches ne tourneraient plus les pages
  ui.addEventListener("click", (e) => {
    if (!mq.matches && e.detail && !e.target.closest("dialog:modal, input[type=search]")) document.activeElement?.blur();
  });

  const firstSegment = location.pathname.split("/")[1];
  const seriesUrl = firstSegment && firstSegment !== "prive" ? `/${firstSegment}` : "/";
  $.back.href = $.endSerie.href = seriesUrl;

  let toastTimer;
  const toast = (text, duration = 2200) => {
    clearTimeout(toastTimer);
    $.toast.textContent = text;
    $.toast.classList.add("is-on");
    if (duration) toastTimer = setTimeout(() => $.toast.classList.remove("is-on"), duration);
  };

  // ── Barres ──
  let hideTimer;
  const setBars = (visible) => {
    clearTimeout(hideTimer);
    if (!mq.matches) {
      if (!visible && narrow.matches) setSide(false);
      return;
    }
    ui.classList.toggle("is-hidden-ui", !visible);
  };
  const barsVisible = () => !ui.classList.contains("is-hidden-ui");

  // ── Menu latéral (PC) ──
  const sideOpen = () => !root.classList.contains("scanr-closed");
  const setSide = (visible) => root.classList.toggle("scanr-closed", !visible);
  const toggleSide = () => {
    setSide(!sideOpen());
    // Le choix n'est retenu que là où le menu ne recouvre pas la page
    if (!narrow.matches && !document.fullscreenElement) setSetting("side", sideOpen());
  };

  const chapterOf = (id) => Reader.current.chapters[id];
  const chapterAt = (offset) => {
    const ids = Reader.current.chaptersIndex;
    return ids[ids.indexOf(String(Reader.SCP.chapter)) + offset];
  };
  const chapterLabel = (id) => {
    const title = chapterOf(id)?.title?.trim();
    return `Chapitre ${id}${title ? ` · ${title}` : ""}`;
  };

  const showPage = (page) => {
    const total = Reader.SCP.pageCount || 1;
    $.count.textContent = $.unfoldCount.textContent = `${page} / ${total}`;
    $.slider.setAttribute("aria-valuetext", `Page ${page} sur ${total}`);
    $.slider.style.setProperty("--fill", `${total > 1 ? ((page - 1) / (total - 1)) * 100 : 100}%`);
  };

  let keepBarsUntil = 0;
  let sliding = false;
  let slideTimer;
  let shownChapter = null;
  let shownPage = null;
  const render = () => {
    const { chapter, page, pageCount } = Reader.SCP;
    if (!Reader.current?.chapters || !pageCount) return;
    const total = pageCount;
    if (String(chapter) !== shownChapter) {
      const isFirst = shownChapter === null;
      shownChapter = String(chapter);
      $.title.textContent = Reader.current.title || "";
      $.chapter.textContent = chapterLabel(shownChapter);
      $.prev.disabled = !chapterAt(-1);
      $.next.disabled = !chapterAt(1);
      // Changement demandé depuis les barres : elles restent. En tournant les pages : elles se masquent.
      if (!isFirst) setBars(Date.now() < keepBarsUntil);
      keepBarsUntil = 0;
      if (!mq.matches && $.chaptersSheet.open) showPanel($.chaptersSheet);
    } else if (page !== shownPage && !isVertical() && !sliding) {
      setBars(false);
    }
    shownPage = page;
    $.slider.max = total;
    $.slider.dir = Settings.get("lyt.direction") === "rtl" ? "rtl" : "ltr";
    if (!sliding) {
      $.slider.value = page + 1;
      showPage(page + 1);
    }
    ui.style.setProperty("--done", (page + 1) / total);
    preloadAhead(page, total);
  };

  // ── Préchargement : quelques pages d'avance, puis le début du chapitre suivant ──
  const preloadAhead = (page, total) => {
    Reader.imageView.imageList?.slice(page + 1, page + 5).forEach((image) => image.load());
    if (page >= total - 4) preloadNextChapter();
  };
  const preloadNextChapter = async () => {
    const id = chapterAt(1);
    const chapter = id && chapterOf(id);
    if (!chapter) return;
    const group = Reader.getGroup(id);
    if (!chapter.loaded[group]) {
      const request = chapter.pageRequest?.[group];
      if (!request || request.scanr) return;
      // Cubari peut demander la même liste pendant ce temps : une seule requête partagée, sinon pages en double
      let pending;
      const shared = () => (pending ??= request());
      shared.scanr = true;
      chapter.pageRequest[group] = shared;
      if (!(await shared())) {
        if (chapter.pageRequest[group] === shared) chapter.pageRequest[group] = request;
        return;
      }
      chapter.loaded[group] = true;
      delete chapter.pageRequest[group];
    }
    if (chapter.scanrPreloaded) return;
    chapter.scanrPreloaded = true;
    chapter.images[group].slice(0, 2).forEach((url) => (new Image().src = url));
  };

  // ── Panneaux ──
  const open = (sheet) => {
    if (!sheet.open) sheet.showModal();
  };
  ui.querySelectorAll("dialog").forEach((sheet) => {
    sheet.addEventListener("click", (e) => {
      if (sheet.matches(":modal") && (e.target === sheet || e.target.closest("[data-close]"))) sheet.close();
    });
  });
  // PC : chapitres et réglages restent ouverts dans le menu, l'un ou l'autre. « open » plutôt que show(), qui
  // déplacerait le focus.
  const showPanel = (sheet) => {
    $.chaptersSheet.open = sheet === $.chaptersSheet;
    $.tuneSheet.open = sheet === $.tuneSheet;
    $.list.setAttribute("aria-pressed", String($.chaptersSheet.open));
    $.tune.setAttribute("aria-pressed", String($.tuneSheet.open));
    if ($.chaptersSheet.open) prepareChapters();
    else prepareSettings();
  };

  const readChapters = () => {
    try {
      return new Set(JSON.parse(localStorage.getItem("scanr-progress") || "{}")[Reader.current.slug]?.read);
    } catch {
      return new Set();
    }
  };
  const normalize = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const drawChapters = () => {
    const query = normalize($.filter.value.trim());
    const read = readChapters();
    const rows = [...Reader.current.chaptersIndex].reverse().filter((id) =>
      !query || String(id).startsWith(query) || (isNaN(query) && normalize(chapterOf(id).title || "").includes(query)));
    $.chapters.replaceChildren(...rows.map((id) => {
      const button = el("button", { type: "button" }, el("b", { textContent: id }), el("span", { textContent: chapterOf(id).title || `Chapitre ${id}` }));
      button.dataset.chapter = id;
      if (String(id) === String(Reader.SCP.chapter)) button.setAttribute("aria-current", "true");
      else if (read.has(String(id))) {
        button.className = "is-read";
        button.insertAdjacentHTML("beforeend", icon("check"));
        button.setAttribute("aria-label", `Chapitre ${id}, déjà ouvert`);
      }
      return button;
    }));
    if (!rows.length) $.chapters.append(el("p", { className: "scanr-empty", textContent: "Aucun chapitre trouvé." }));
  };
  const prepareChapters = () => {
    if (!Reader.current?.chaptersIndex) return;
    $.filter.value = "";
    $.filter.hidden = Reader.current.chaptersIndex.length <= 12;
    drawChapters();
    const current = $.chapters.querySelector("[aria-current]");
    if (current) $.chapters.scrollTop = current.offsetTop - $.chapters.offsetTop - ($.chapters.clientHeight - current.offsetHeight) / 2;
  };
  const openChapters = () => {
    if (!mq.matches) return showPanel($.chaptersSheet);
    prepareChapters();
    // Le premier élément focalisable serait la recherche, ce qui ouvrirait le clavier : on vise le chapitre en cours
    const current = $.chapters.querySelector("[aria-current]");
    if (current) current.autofocus = true;
    open($.chaptersSheet);
    current?.scrollIntoView({ block: "center" });
  };
  $.filter.addEventListener("input", drawChapters);
  $.chapters.addEventListener("click", (e) => {
    const id = e.target.closest("[data-chapter]")?.dataset.chapter;
    if (!id) return;
    if (mq.matches) $.chaptersSheet.close();
    if (id !== String(Reader.SCP.chapter)) goToChapter(() => Reader.initChapter(id, 0));
  });

  // Réglages propres à cette interface, à part de ceux de Cubari
  const OWN_KEY = "scanr-reader";
  // width : largeur des pages sur PC, en % de la zone de lecture (null : selon la fenêtre) ; side : menu latéral ouvert
  let own = { progress: true, side: true, width: null, desktop: false };
  try {
    own = { ...own, ...JSON.parse(localStorage.getItem(OWN_KEY) || "{}") };
  } catch {
    // localStorage indisponible ou illisible : valeurs par défaut
  }
  const pageWidth = () => own.width ?? (narrow.matches ? 100 : 60);
  const applyOwn = () => {
    ui.classList.toggle("no-progress", !own.progress);
    root.style.setProperty("--scanr-width", `${pageWidth()}%`);
  };
  applyOwn();
  const getSetting = (key) => (key in own ? own[key] : Settings.get(key));
  const setSetting = (key, value) => {
    if (!(key in own)) {
      // Les pages côte à côte n'ont pas de sens en défilement
      if (value === "ttb" && Settings.get("lyt.spread") !== "1") Settings.set("lyt.spread", "1");
      return Settings.set(key, value);
    }
    const resized = key === "width" && !mq.matches;
    if (resized) Reader.imageView.updateScrollPosition(); // Cubari garde l'endroit lu pendant le redimensionnement
    own[key] = value;
    applyOwn();
    if (resized) Reader.imageView.updateWides();
    try {
      localStorage.setItem(OWN_KEY, JSON.stringify(own));
    } catch {
      // Réglage gardé jusqu'à la fermeture de la page
    }
  };

  const isResizable = () => !mq.matches && (isVertical() || Settings.get("lyt.fit") === "width");
  const WIDTHS = { min: 30, max: 100, step: 10 };
  const resize = (direction) => {
    const width = Math.min(WIDTHS.max, Math.max(WIDTHS.min, pageWidth() + direction * WIDTHS.step));
    if (width !== pageWidth()) setSetting("width", width);
  };
  const GROUPS = [
    { key: "lyt.direction", label: "Sens de lecture", options: [["ltr", "Gauche à droite"], ["rtl", "Droite à gauche"], ["ttb", "Défilement"]] },
    { key: "lyt.fit", label: "Taille des pages", when: () => !isVertical(), options: [["all_limit", "Page entière"], ["width", () => (mq.matches ? "Pleine largeur" : "En largeur")]] },
    { key: "width", label: "Largeur des pages", when: isResizable, stepper: true },
    { key: "lyt.spread", label: "Pages affichées", when: () => !mq.matches && !isVertical(), options: [["1", "Une"], ["2", "Deux"], ["2-odd", "Deux, 1re seule"]] },
    { key: "lyt.gap", label: "Espace entre les pages", when: isVertical, options: [[false, "Avec"], [true, "Sans"]] },
    { key: "bhv.clickTurnPage", label: () => `Tourner la page en ${mq.matches ? "touchant" : "cliquant sur"} les côtés`, when: () => !isVertical(), options: [[true, "Oui"], [false, "Non"]] },
    { key: "progress", label: () => (mq.matches ? "Barre de progression en bas" : "Barre de progression, menu masqué"), options: [[true, "Affichée"], [false, "Masquée"]] },
    { key: "thm.theme", label: "Couleurs", options: [["Cubari", "Sombre"], ["Light", "Clair"]] },
  ];
  const textOf = (text) => (typeof text === "function" ? text() : text);
  const drawStepper = () => {
    const step = (direction, sign, name, limit) => el("button", {
      type: "button", textContent: sign, ariaLabel: name, disabled: pageWidth() === limit,
      onclick: () => {
        resize(direction);
        drawSettings();
      },
    });
    return el("div", { className: "scanr-choices scanr-stepper" },
      step(-1, "−", "Réduire", WIDTHS.min), el("output", { textContent: `${pageWidth()} %` }), step(1, "+", "Élargir", WIDTHS.max));
  };
  const drawSettings = () => {
    $.groups.replaceChildren(...GROUPS.filter((group) => !group.when || group.when()).map(({ key, label, options, stepper }) => {
      const choices = stepper ? drawStepper() : el("div", { className: "scanr-choices" }, ...options.map(([value, text]) => {
        const button = el("button", { type: "button", textContent: textOf(text) });
        button.setAttribute("aria-pressed", String(getSetting(key) === value));
        button.addEventListener("click", () => {
          const index = [...choices.children].indexOf(button);
          setSetting(key, value);
          drawSettings();
          render();
          [...$.groups.querySelectorAll("fieldset")].find((f) => f.dataset.key === key)?.querySelectorAll("button")[index].focus({ preventScroll: true });
        });
        return button;
      }));
      const group = el("fieldset", { className: "scanr-group" }, el("legend", { textContent: textOf(label) }), choices);
      group.dataset.key = key;
      return group;
    }));
  };
  const action = (name, text, onclick) => {
    const button = el("button", { type: "button", onclick });
    button.innerHTML = icon(name);
    button.append(text);
    return button;
  };
  const closeSettings = () => mq.matches && $.tuneSheet.close();
  const prepareSettings = () => {
    drawSettings();
    $.actions.replaceChildren(action("download", "Télécharger le chapitre", () => {
      closeSettings();
      DownloadManagerObj.downloadChapter();
    }));
    // Lien posé par override.js quand la série a un champ « source »
    const source = document.querySelector("a.scanr-original");
    if (source) {
      const link = el("a", { href: source.href, target: "_blank", rel: "noopener noreferrer" });
      link.innerHTML = icon("link");
      link.append("Voir la publication originale");
      $.actions.append(link);
    }
    $.actions.append(action("tune", "Tous les réglages de Cubari (en anglais)", () => {
      closeSettings();
      Loda.display("settings");
    }));
  };
  const openSettings = () => {
    if (!mq.matches) return showPanel($.tuneSheet);
    prepareSettings();
    open($.tuneSheet);
  };

  // Progression du téléchargement : Cubari l'écrit dans son menu, masqué ici
  const { download_wrapper: downloadBox, downloading_chapter: downloadText } = Reader._;
  let downloading = false;
  new MutationObserver(() => {
    const active = !downloadBox.classList.contains("hidden");
    if (active) toast(`Téléchargement : ${downloadText.textContent.split(":").pop().trim()}`, 0);
    else if (downloading) toast("Téléchargement terminé");
    downloading = active;
  }).observe(downloadBox, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });

  // ── Commandes ──
  const goToChapter = (move) => {
    // Limité dans le temps : la liste des pages du chapitre peut se faire attendre, ou ne jamais arriver
    keepBarsUntil = Date.now() + 15000;
    setBars(true);
    move();
  };
  $.prev.addEventListener("click", () => goToChapter(() => Reader.prevChapter()));
  $.next.addEventListener("click", () => goToChapter(() => Reader.nextChapter()));
  $.heading.addEventListener("click", openChapters);
  $.list.addEventListener("click", openChapters);
  $.tune.addEventListener("click", openSettings);
  const share = async () => {
    const url = location.href;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Lien copié");
      }
    } catch (error) {
      if (error.name !== "AbortError") toast("Le lien n'a pas pu être partagé");
    }
  };
  $.share.addEventListener("click", share);
  $.footShare.addEventListener("click", share);
  $.fold.addEventListener("click", toggleSide);
  $.unfold.addEventListener("click", toggleSide);
  $.keys.addEventListener("click", () => open($.keysSheet));

  // Plein écran : on y entre pour lire, le menu se masque et revient à la sortie
  $.full.hidden = !document.fullscreenEnabled;
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.fullscreenEnabled) root.requestFullscreen().catch(() => {});
  };
  $.full.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    const active = Boolean(document.fullscreenElement);
    $.full.lastChild.textContent = active ? "Quitter" : "Plein écran";
    if (!mq.matches) setSide(!active && own.side && !narrow.matches);
  });
  $.slider.addEventListener("input", () => {
    clearTimeout(slideTimer);
    clearTimeout(hideTimer);
    sliding = true;
    showPage(Number($.slider.value));
  });
  $.slider.addEventListener("change", () => {
    Reader.displayPage(Number($.slider.value) - 1);
    render();
    // Le défilement déclenché par ce saut ne doit pas masquer les barres : on peut vouloir ajuster
    clearTimeout(slideTimer);
    slideTimer = setTimeout(() => (sliding = false), 400);
  });

  // Dernière page du dernier chapitre : Cubari ne fait rien, on propose la suite
  const nextChapter = Reader.nextChapter;
  Reader.nextChapter = function (...args) {
    if (!this.loadingChapter && String(this.SCP.chapter) === String(this.SCP.lastChapter)) {
      open($.endSheet);
      return;
    }
    return nextChapter.apply(this, args);
  };

  // ── Gestes ──
  const isZoomed = () => (window.visualViewport?.scale || 1) > 1.05;
  // Capture sur <main>, avant les gestionnaires de Cubari posés sur la zone de lecture
  main.addEventListener("click", (e) => {
    if (!viewer.contains(e.target) || e.target.closest(".nextCha")) return;
    if (isZoomed()) return e.stopPropagation();
    if (!mq.matches) {
      // Menu par-dessus la page : cliquer à côté le ferme, sans tourner la page
      if (narrow.matches && sideOpen()) {
        e.stopPropagation();
        return setSide(false);
      }
      // Cubari tourne la page sur les côtés et ne fait rien au centre
      const touched = e.pointerType === "touch";
      if (zoneOf(e.clientX) === "center" || (touched && isVertical())) {
        if (touched || !isVertical()) toggleSide();
      }
      return;
    }
    const x = e.clientX / innerWidth;
    if (isVertical() || !Settings.get("bhv.clickTurnPage") || (x > 0.35 && x < 0.65)) {
      e.stopPropagation();
      setBars(!barsVisible());
    }
  }, true);
  // Pincer pour zoomer puis se déplacer dans l'image : Cubari y voyait un glissement et tournait la page
  let pinching = false;
  for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
    main.addEventListener(type, (e) => {
      if (e.touches.length > 1 && !pinching) {
        pinching = true;
        Reader.imageView.touch.affectedWrappers?.forEach((wrapper) => (wrapper.$.style = ""));
        Reader.imageView.touch.affectedWrappers = null;
      }
      if (pinching || isZoomed()) e.stopPropagation();
      if (!e.touches.length) pinching = false;
    }, { capture: true, passive: true });
  }
  // Page par page : glisser vers le haut affiche les barres. Sur une page plus haute que l'écran, le geste sert
  // d'abord à la faire défiler et n'affiche les barres qu'une fois en bas.
  let swipeStart = null;
  main.addEventListener("touchstart", (e) => {
    swipeStart = null;
    if (!mq.matches || isVertical() || isZoomed() || e.touches.length > 1 || !viewer.contains(e.target)) return;
    const page = e.target.closest(".ReaderImageWrapper");
    if (page && page.scrollHeight - page.scrollTop - page.clientHeight > 4) return;
    swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { capture: true, passive: true });
  const onSwipeUp = (e) => {
    if (!swipeStart) return;
    if (e.touches.length > 1) return (swipeStart = null);
    const { clientX, clientY } = e.changedTouches[0];
    const up = swipeStart.y - clientY;
    // Android annule le geste dès les premiers pixels quand il le prend pour un défilement
    if (up < (e.type === "touchcancel" ? 10 : 30) || up < Math.abs(clientX - swipeStart.x) * 2) return;
    swipeStart = null;
    setBars(true);
  };
  main.addEventListener("touchmove", onSwipeUp, { capture: true, passive: true });
  main.addEventListener("touchcancel", onSwipeUp, { capture: true, passive: true });

  let lastY = scrollY;
  addEventListener("scroll", () => {
    if (!mq.matches || !isVertical()) return;
    if (scrollY > lastY + 12 && barsVisible() && !sliding) setBars(false);
    lastY = scrollY;
  }, { passive: true });

  // ── Souris (PC) ──
  // Mêmes zones que Cubari : 35 % de chaque côté
  const zoneOf = (clientX) => {
    const { left, width } = viewer.getBoundingClientRect();
    const x = (clientX - left) / width;
    return x < 0.35 ? "left" : x > 0.65 ? "right" : "center";
  };
  // Flèches, bouton du menu et curseur n'apparaissent que quand la souris bouge
  let idleTimer;
  addEventListener("pointermove", (e) => {
    if (mq.matches || e.pointerType !== "mouse" || !(e.movementX || e.movementY)) return;
    const turns = viewer.contains(e.target) && !isVertical() && Settings.get("bhv.clickTurnPage");
    ui.dataset.zone = turns ? zoneOf(e.clientX) : "";
    root.classList.remove("scanr-idle");
    ui.classList.add("is-awake");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      ui.classList.remove("is-awake");
      root.classList.add("scanr-idle");
    }, 1800);
  }, { passive: true });

  // ── Clavier (PC) ──
  const advance = (direction) => {
    const box = Reader.imageView.getScrollElement();
    const left = direction > 0 ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
    if (left > 4) box.scrollBy({ top: direction * box.clientHeight * 0.85, behavior: "smooth" });
    else if (direction > 0) Reader.nextPage();
    else Reader.prevPage();
  };
  const afterSetting = () => $.tuneSheet.open && drawSettings();
  const KEYS = {
    " ": (e) => advance(e.shiftKey ? -1 : 1),
    n: () => $.next.click(),
    p: () => $.prev.click(),
    m: toggleSide,
    s: toggleSide, // touche de Cubari pour son menu
    f: toggleFullscreen,
    d: () => {
      if (isVertical()) return;
      setSetting("lyt.spread", Settings.get("lyt.spread") === "1" ? "2" : "1");
      afterSetting();
    },
    "?": () => open($.keysSheet),
  };
  KEYS["+"] = KEYS["="] = () => {
    if (isResizable()) resize(1);
    afterSetting();
  };
  KEYS["-"] = () => {
    if (isResizable()) resize(-1);
    afterSetting();
  };
  // En capture : les autres lettres changeaient des réglages de Cubari sans rien afficher d'utile (H cachait la page)
  document.addEventListener("keydown", (e) => {
    if (mq.matches || Loda.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.("input, textarea, select") || ui.querySelector("dialog:modal")) return;
    if (e.key === " " && ui.contains(e.target)) return; // Espace active le bouton visé
    if (e.key === "Escape" && narrow.matches) return setSide(false);
    if (e.key.length !== 1 || e.code.startsWith("Bracket")) return;
    e.stopPropagation();
    const run = KEYS[e.key.toLowerCase()];
    if (!run) return;
    e.preventDefault();
    if (!e.repeat || e.key === " ") run(e);
  }, true);
  // Curseur de page lâché à la souris : les flèches reviennent au lecteur
  $.slider.addEventListener("pointerup", () => !mq.matches && setTimeout(() => $.slider.blur()));

  // ── Pages ──
  const markLoaded = (image) => {
    if (!image.naturalWidth) return;
    if (image.src.startsWith("data:")) {
      // Image d'erreur de Cubari : fin de l'animation de chargement
      if (image.src.startsWith("data:image/png")) image.closest(".ReaderImageWrapper")?.classList.add("scanr-ok");
      return;
    }
    image.closest(".ReaderImageWrapper")?.classList.add("scanr-ok");
    // Les doubles pages (plus larges que hautes) ne représentent pas le chapitre
    const ratio = image.naturalWidth / image.naturalHeight;
    if (ratio < 1) root.style.setProperty("--scanr-ratio", ratio.toFixed(4));
  };
  // « load » ne remonte pas : on l'écoute en capture
  pagesBox.addEventListener("load", (e) => e.target.tagName === "IMG" && markLoaded(e.target), true);
  const decorate = () => {
    pagesBox.querySelectorAll(".ReaderImageWrapper:not(.scanr-ok) img").forEach((image) => image.complete && markLoaded(image));
    const button = pagesBox.querySelector(".nextCha:not([data-scanr])");
    if (!button || !Reader.current) return;
    const next = chapterAt(1);
    button.dataset.scanr = "";
    button.append(
      el("small", { textContent: next ? "Chapitre suivant" : "Tu es à jour" }),
      el("strong", { textContent: next ? chapterLabel(next) : "Que lire ensuite ?" }),
    );
  };
  new MutationObserver(decorate).observe(pagesBox, { childList: true });

  // Question posée par Cubari devant des images très longues
  const webtoon = Loda.library?.webtoon?.$;
  if (webtoon) {
    webtoon.querySelector("header").textContent = "Pages très longues";
    webtoon.querySelector("content").textContent = "Passer en défilement vertical ? Tu pourras changer dans les réglages.";
    webtoon.querySelector(".yes").textContent = " Oui";
    webtoon.querySelector(".no").textContent = " Non";
  }

  // ── Activation ──
  const viewport = document.querySelector('meta[name="viewport"]');
  const apply = () => {
    root.classList.add("scanr");
    root.classList.toggle("scanr-m", mq.matches);
    root.classList.toggle("scanr-d", !mq.matches);
    // « cover » active env(safe-area-inset-*) sur iPhone
    if (viewport) viewport.content = `width=device-width, initial-scale=1${mq.matches ? ", viewport-fit=cover" : ""}`;
    ui.querySelectorAll("dialog[open]").forEach((sheet) => sheet.close());
    IS_MOBILE = mq.matches;
    if (mq.matches) return;
    ui.classList.remove("is-hidden-ui");
    setSide(own.side && !narrow.matches);
    showPanel($.chaptersSheet);
  };
  // Première ouverture sur PC : le réglage d'origine de Cubari étale la page sur toute la largeur et oblige à défiler
  // dans chacune. On part d'une page entière, une seule fois : le choix fait ensuite est conservé.
  if (!mq.matches && !own.desktop) {
    if (Settings.get("lyt.fit") !== "all_limit") Settings.set("lyt.fit", "all_limit");
    Settings.set("bhv.arrowTurnPage", true);
    setSetting("desktop", true);
  }
  // Cubari choisit l'élément qui défile selon IS_MOBILE : même seuil que nous, téléphone couché compris
  mediaMatcher = mq;
  mq.addEventListener("change", apply);
  narrow.addEventListener("change", () => {
    applyOwn();
    if (!mq.matches) setSide(own.side && !narrow.matches);
  });
  apply();

  Reader.S.linkAnonymous("SCP", render);
  decorate();
  render();
  if (mq.matches) hideTimer = setTimeout(() => setBars(false), 3500);
})();
