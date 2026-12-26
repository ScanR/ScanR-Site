// Interface mobile du lecteur Cubari, chargée par override.js avec mobile.css : barres escamotables, liste des
// chapitres et réglages en français. Elle pilote les objets globaux de Cubari (Reader, Settings, Loda…).
// Toute modification de ce fichier ou de mobile.css demande d'augmenter MOBILE_VERSION dans override.js.
(() => {
  if (window.scanrMobile || !Reader?._ || !Settings?.get) return;
  window.scanrMobile = true;

  // Téléphone tenu droit (seuil de Cubari) ou couché
  const mq = matchMedia("(max-width: 700px), (max-height: 500px) and (pointer: coarse)");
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
    <dialog class="scanr-sheet" data-el="chaptersSheet" aria-label="Chapitres">
      <header><h2>Chapitres</h2><button class="scanr-icon" type="button" data-close aria-label="Fermer">${icon("close")}</button></header>
      <input class="scanr-filter" type="search" data-el="filter" placeholder="Numéro ou titre" aria-label="Chercher un chapitre" autocomplete="off" enterkeyhint="search">
      <div class="scanr-body scanr-chapters" data-el="chapters"></div>
    </dialog>
    <dialog class="scanr-sheet" data-el="tuneSheet" aria-label="Réglages">
      <header><h2>Réglages</h2><button class="scanr-icon" type="button" data-close aria-label="Fermer">${icon("close")}</button></header>
      <div class="scanr-body"><div data-el="groups"></div><div class="scanr-actions" data-el="actions"></div></div>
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
    ui.classList.toggle("is-hidden-ui", !visible);
  };
  const barsVisible = () => !ui.classList.contains("is-hidden-ui");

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
    $.count.textContent = `${page} / ${total}`;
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
    if (mq.matches) preloadAhead(page, total);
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
      if (e.target === sheet || e.target.closest("[data-close]")) sheet.close();
    });
  });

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
  const openChapters = () => {
    $.filter.value = "";
    $.filter.hidden = Reader.current.chaptersIndex.length <= 12;
    drawChapters();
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
    $.chaptersSheet.close();
    if (id !== String(Reader.SCP.chapter)) goToChapter(() => Reader.initChapter(id, 0));
  });

  // Réglages propres à cette interface, à part de ceux de Cubari
  const OWN_KEY = "scanr-reader";
  let own = { progress: true };
  try {
    own = { ...own, ...JSON.parse(localStorage.getItem(OWN_KEY) || "{}") };
  } catch {
    // localStorage indisponible ou illisible : valeurs par défaut
  }
  const applyOwn = () => ui.classList.toggle("no-progress", !own.progress);
  applyOwn();
  const getSetting = (key) => (key in own ? own[key] : Settings.get(key));
  const setSetting = (key, value) => {
    if (!(key in own)) return Settings.set(key, value);
    own[key] = value;
    applyOwn();
    try {
      localStorage.setItem(OWN_KEY, JSON.stringify(own));
    } catch {
      // Réglage gardé jusqu'à la fermeture de la page
    }
  };

  const GROUPS = [
    { key: "lyt.direction", label: "Sens de lecture", options: [["ltr", "Gauche à droite"], ["rtl", "Droite à gauche"], ["ttb", "Défilement"]] },
    { key: "lyt.fit", label: "Taille des pages", when: () => !isVertical(), options: [["all_limit", "Page entière"], ["width", "Pleine largeur"]] },
    { key: "lyt.gap", label: "Espace entre les pages", when: isVertical, options: [[false, "Avec"], [true, "Sans"]] },
    { key: "bhv.clickTurnPage", label: "Tourner la page en touchant les côtés", when: () => !isVertical(), options: [[true, "Oui"], [false, "Non"]] },
    { key: "progress", label: "Barre de progression en bas", options: [[true, "Affichée"], [false, "Masquée"]] },
    { key: "thm.theme", label: "Couleurs", options: [["Cubari", "Sombre"], ["Light", "Clair"]] },
  ];
  const drawSettings = () => {
    $.groups.replaceChildren(...GROUPS.filter((group) => !group.when || group.when()).map(({ key, label, options }) => {
      const choices = el("div", { className: "scanr-choices" }, ...options.map(([value, text]) => {
        const button = el("button", { type: "button", textContent: text });
        button.setAttribute("aria-pressed", String(getSetting(key) === value));
        button.addEventListener("click", () => {
          const index = [...choices.children].indexOf(button);
          setSetting(key, value);
          drawSettings();
          render();
          [...$.groups.querySelectorAll("fieldset")].find((f) => f.dataset.key === key)?.querySelectorAll("button")[index].focus();
        });
        return button;
      }));
      const group = el("fieldset", { className: "scanr-group" }, el("legend", { textContent: label }), choices);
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
  const openSettings = () => {
    drawSettings();
    $.actions.replaceChildren(action("download", "Télécharger le chapitre", () => {
      $.tuneSheet.close();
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
      $.tuneSheet.close();
      Loda.display("settings");
    }));
    open($.tuneSheet);
  };

  // Progression du téléchargement : Cubari l'écrit dans son menu, masqué ici
  const { download_wrapper: downloadBox, downloading_chapter: downloadText } = Reader._;
  let downloading = false;
  new MutationObserver(() => {
    if (!mq.matches) return;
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
  $.share.addEventListener("click", async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Lien copié");
      }
    } catch (error) {
      if (error.name !== "AbortError") toast("Le lien n'a pas pu être partagé");
    }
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
    if (mq.matches && !this.loadingChapter && String(this.SCP.chapter) === String(this.SCP.lastChapter)) {
      open($.endSheet);
      return;
    }
    return nextChapter.apply(this, args);
  };

  // ── Gestes ──
  const isZoomed = () => (window.visualViewport?.scale || 1) > 1.05;
  // Capture sur <main>, avant les gestionnaires de Cubari posés sur la zone de lecture
  main.addEventListener("click", (e) => {
    if (!mq.matches || !viewer.contains(e.target) || e.target.closest(".nextCha")) return;
    if (isZoomed()) return e.stopPropagation();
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
      if (!mq.matches) return;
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

  // ── Pages ──
  const markLoaded = (image) => {
    if (!image.naturalWidth || image.src.startsWith("data:")) return;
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
    root.classList.toggle("scanr-m", mq.matches);
    // « cover » active env(safe-area-inset-*) sur iPhone
    if (viewport) viewport.content = `width=device-width, initial-scale=1${mq.matches ? ", viewport-fit=cover" : ""}`;
    if (!mq.matches) ui.querySelectorAll("dialog[open]").forEach((sheet) => sheet.close());
  };
  // Cubari choisit l'élément qui défile selon IS_MOBILE : même seuil que nous, téléphone couché compris
  mediaMatcher = mq;
  IS_MOBILE = mq.matches;
  mq.addEventListener("change", apply);
  apply();

  Reader.S.linkAnonymous("SCP", render);
  decorate();
  render();
  hideTimer = setTimeout(() => setBars(false), 3500);
})();
