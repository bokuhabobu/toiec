(() => {
  "use strict";

  const STORAGE_KEY = "toeic-study-hub-v3";
  const SKILLS = ["Listening", "Reading", "Speaking", "Writing"];

  const emptyState = {
    goals: { currentScore: "", targetScore: "" },
    quickMemo: "",
    resources: []
  };

  const clone = (value) => JSON.parse(JSON.stringify(value));

  function loadState() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return clone(emptyState);

      const parsed = JSON.parse(stored);
      return {
        ...clone(emptyState),
        ...parsed,
        goals: { ...clone(emptyState).goals, ...(parsed.goals || {}) },
        resources: Array.isArray(parsed.resources) ? parsed.resources : []
      };
    } catch {
      return clone(emptyState);
    }
  }

  let state = loadState();
  let activeFilter = "All";
  let selectedSkill = "Listening";
  let selectedResourceId = null;
  let undoQuickMemo = null;
  let undoTimer = null;
  let toastTimer = null;

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const el = {
    currentScore: $("#currentScore"),
    targetScore: $("#targetScore"),
    scoreRing: $("#scoreRing"),
    scoreProgress: $("#scoreProgress"),
    scoreCaption: $("#scoreCaption"),
    quickMemo: $("#quickMemo"),
    resourceSearch: $("#resourceSearch"),
    resourceList: $("#resourceList"),
    resourceCardTemplate: $("#resourceCardTemplate"),
    addLinkDialog: $("#addLinkDialog"),
    addLinkForm: $("#addLinkForm"),
    addLinkSkillLabel: $("#addLinkSkillLabel"),
    linkTitle: $("#linkTitle"),
    linkUrl: $("#linkUrl"),
    linkMemo: $("#linkMemo"),
    addMemoDialog: $("#addMemoDialog"),
    addMemoForm: $("#addMemoForm"),
    addMemoResourceTitle: $("#addMemoResourceTitle"),
    newMemoText: $("#newMemoText"),
    settingsDialog: $("#settingsDialog"),
    toast: $("#toast"),
    toastMessage: $("#toastMessage"),
    undoButton: $("#undoButton"),
    scoreSaveState: $("#scoreSaveState"),
    quickSaveState: $("#quickSaveState")
  };

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function setSavedStatus(target) {
    if (!target) return;
    target.textContent = "Saved";
    target.animate(
      [
        { opacity: 0.36, transform: "translateY(1px)" },
        { opacity: 1, transform: "translateY(0)" }
      ],
      { duration: 220, easing: "ease-out" }
    );
  }

  function safeUUID() {
    return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function validScore(value) {
    const score = Number(value);
    return Number.isFinite(score) && score >= 0 && score <= 990 ? score : null;
  }

  function scoreStateText(current, target) {
    if (target === null) return "Add your scores to see your progress.";
    if (current === null) return `Your target is ${target}. Add your current score to track your progress.`;
    const difference = target - current;
    if (difference > 0) return `${difference} points to your ${target} target.`;
    if (difference === 0) return "You reached your current target. Set the next one.";
    return `${Math.abs(difference)} points beyond your ${target} target.`;
  }

  function updateScoreUI() {
    const current = validScore(state.goals.currentScore);
    const target = validScore(state.goals.targetScore);

    const progress = current !== null && target !== null && target > 0
      ? Math.max(0, Math.min(100, Math.round((current / target) * 100)))
      : 0;

    el.scoreRing.style.setProperty("--score-progress", `${progress * 3.6}deg`);
    el.scoreProgress.textContent = target !== null ? `${progress}%` : "—";
    el.scoreCaption.textContent = scoreStateText(current, target);
  }

  function dateLabel(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric"
    }).format(parsed);
  }

  function dateTimeLabel(iso) {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric"
    }).format(parsed);
  }

  function updateLinkCounts() {
    SKILLS.forEach((skill) => {
      const count = state.resources.filter((resource) => resource.skill === skill).length;
      $$(`[data-count="${skill}"]`).forEach((node) => {
        node.textContent = `${count} ${count === 1 ? "link" : "links"}`;
      });
    });
  }

  function resourceSearchHaystack(resource) {
    const laterMemos = Array.isArray(resource.memos)
      ? resource.memos.map((memo) => memo.text || "").join(" ")
      : "";

    return [resource.title, resource.url, resource.memo, resource.skill, laterMemos]
      .join(" ")
      .toLowerCase();
  }

  function filteredResources() {
    const query = el.resourceSearch.value.trim().toLowerCase();

    return state.resources
      .filter((resource) => {
        const matchesFilter =
          activeFilter === "All" ||
          (activeFilter === "Favorites" && resource.favorite) ||
          resource.skill === activeFilter;

        return matchesFilter && (!query || resourceSearchHaystack(resource).includes(query));
      })
      .sort((a, b) => {
        if (Boolean(a.favorite) !== Boolean(b.favorite)) return Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }

  function renderAdditionalMemos(container, resource) {
    container.innerHTML = "";
    const memos = Array.isArray(resource.memos) ? resource.memos : [];

    memos.forEach((memo) => {
      const item = document.createElement("div");
      item.className = "resource-memo-item";
      item.textContent = memo.text;

      const time = document.createElement("time");
      time.dateTime = memo.createdAt;
      time.textContent = `Added ${dateTimeLabel(memo.createdAt)}`;
      item.appendChild(time);

      container.appendChild(item);
    });
  }

  function renderResources() {
    const list = filteredResources();
    el.resourceList.innerHTML = "";

    if (list.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = state.resources.length === 0
        ? "No links yet. Add the first resource you actually want to open during TOEIC study."
        : "No resources match the current search or filter.";
      el.resourceList.appendChild(empty);
      return;
    }

    list.forEach((resource) => {
      const fragment = el.resourceCardTemplate.content.cloneNode(true);
      const card = fragment.querySelector(".resource-card");
      const skill = fragment.querySelector(".resource-skill");
      const date = fragment.querySelector(".resource-date");
      const title = fragment.querySelector(".resource-title");
      const initialMemo = fragment.querySelector(".resource-initial-memo");
      const openLink = fragment.querySelector(".resource-open-button");
      const favorite = fragment.querySelector(".favorite-button");
      const memoList = fragment.querySelector(".memo-list");
      const addMemo = fragment.querySelector(".add-memo-button");
      const deleteResource = fragment.querySelector(".delete-resource-button");

      card.dataset.resourceId = resource.id;
      skill.textContent = resource.skill;
      date.textContent = dateLabel(resource.createdAt);
      title.textContent = resource.title;
      initialMemo.textContent = resource.memo || "No memo added yet.";
      openLink.href = resource.url;

      favorite.classList.toggle("is-favorite", Boolean(resource.favorite));
      favorite.textContent = resource.favorite ? "★" : "☆";
      favorite.setAttribute(
        "aria-label",
        resource.favorite ? `Remove ${resource.title} from saved links` : `Save ${resource.title}`
      );

      renderAdditionalMemos(memoList, resource);

      favorite.addEventListener("click", () => {
        resource.favorite = !resource.favorite;
        saveState();
        renderResources();
      });

      addMemo.addEventListener("click", () => openAddMemoDialog(resource.id));

      deleteResource.addEventListener("click", () => {
        if (!window.confirm(`Delete “${resource.title}”?`)) return;
        state.resources = state.resources.filter((item) => item.id !== resource.id);
        saveState();
        updateLinkCounts();
        renderResources();
      });

      el.resourceList.appendChild(fragment);
    });
  }

  function setActiveFilter(filter) {
    activeFilter = filter;
    $$(".filter-chip").forEach((chip) => {
      chip.classList.toggle("is-active", chip.dataset.filter === filter);
    });
    renderResources();
  }

  function openAddLinkDialog(skill = "") {
    selectedSkill = skill || "Listening";
    el.addLinkForm.reset();
    el.addLinkSkillLabel.textContent = selectedSkill.toUpperCase();
    el.addLinkDialog.showModal();
    window.setTimeout(() => el.linkTitle.focus(), 50);
  }

  function closeDialog(dialog) {
    if (dialog.open) dialog.close();
  }

  function openAddMemoDialog(resourceId) {
    const resource = state.resources.find((item) => item.id === resourceId);
    if (!resource) return;

    selectedResourceId = resourceId;
    el.addMemoForm.reset();
    el.addMemoResourceTitle.textContent = resource.title;
    el.addMemoDialog.showModal();
    window.setTimeout(() => el.newMemoText.focus(), 50);
  }

  function ensureHttpUrl(value) {
    const candidate = value.trim();
    const parsed = new URL(candidate);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Unsupported protocol.");
    return parsed.href;
  }

  function addResource(event) {
    event.preventDefault();

    let normalizedUrl = "";
    try {
      normalizedUrl = ensureHttpUrl(el.linkUrl.value);
      el.linkUrl.setCustomValidity("");
    } catch {
      el.linkUrl.setCustomValidity("Enter a valid http or https link.");
      el.linkUrl.reportValidity();
      return;
    }

    const title = el.linkTitle.value.trim();
    if (!title) {
      el.linkTitle.reportValidity();
      return;
    }

    state.resources.push({
      id: safeUUID(),
      skill: selectedSkill,
      title,
      url: normalizedUrl,
      memo: el.linkMemo.value.trim(),
      memos: [],
      favorite: false,
      createdAt: new Date().toISOString()
    });

    saveState();
    updateLinkCounts();
    setActiveFilter(selectedSkill);
    closeDialog(el.addLinkDialog);
    renderResources();

    $("#library").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function addMemo(event) {
    event.preventDefault();

    const text = el.newMemoText.value.trim();
    if (!text) {
      el.newMemoText.reportValidity();
      return;
    }

    const resource = state.resources.find((item) => item.id === selectedResourceId);
    if (!resource) return;

    if (!Array.isArray(resource.memos)) resource.memos = [];
    resource.memos.push({
      id: safeUUID(),
      text,
      createdAt: new Date().toISOString()
    });

    saveState();
    closeDialog(el.addMemoDialog);
    renderResources();
  }

  function showToast(message, showUndo = false) {
    window.clearTimeout(toastTimer);

    el.toastMessage.textContent = message;
    el.undoButton.hidden = !showUndo;
    el.toast.classList.add("is-visible");

    toastTimer = window.setTimeout(() => {
      el.toast.classList.remove("is-visible");
      undoQuickMemo = null;
      el.undoButton.hidden = true;
    }, showUndo ? 6500 : 3400);
  }

  function clearQuickMemo() {
    if (!el.quickMemo.value) {
      showToast("Quick memo is already empty.");
      return;
    }

    undoQuickMemo = el.quickMemo.value;
    state.quickMemo = "";
    el.quickMemo.value = "";
    saveState();
    setSavedStatus(el.quickSaveState);
    showToast("Quick memo cleared.", true);
  }

  function restoreQuickMemo() {
    if (!undoQuickMemo) return;

    state.quickMemo = undoQuickMemo;
    el.quickMemo.value = undoQuickMemo;
    undoQuickMemo = null;
    saveState();
    setSavedStatus(el.quickSaveState);

    window.clearTimeout(toastTimer);
    el.toast.classList.remove("is-visible");
    el.undoButton.hidden = true;
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);

    link.href = href;
    link.download = `toeic-study-hub-v3-backup-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(href);

    showToast("Backup exported.");
  }

  function resetAll() {
    const confirmed = window.confirm(
      "Reset all scores, links, and memos stored in this browser? This cannot be undone unless you exported a backup."
    );
    if (!confirmed) return;

    state = clone(emptyState);
    saveState();
    el.currentScore.value = "";
    el.targetScore.value = "";
    el.quickMemo.value = "";
    updateScoreUI();
    updateLinkCounts();
    renderResources();
    closeDialog(el.settingsDialog);
    showToast("All local data was reset.");
  }

  function initializeFormValues() {
    el.currentScore.value = state.goals.currentScore || "";
    el.targetScore.value = state.goals.targetScore || "";
    el.quickMemo.value = state.quickMemo || "";
    updateScoreUI();
  }

  function bindEvents() {
    [[el.currentScore, "currentScore"], [el.targetScore, "targetScore"]].forEach(([input, key]) => {
      const persistScore = () => {
        state.goals[key] = input.value;
        saveState();
        updateScoreUI();
        setSavedStatus(el.scoreSaveState);
      };
      input.addEventListener("input", persistScore);
      input.addEventListener("change", persistScore);
    });

    el.quickMemo.addEventListener("input", () => {
      state.quickMemo = el.quickMemo.value;
      saveState();
      setSavedStatus(el.quickSaveState);
    });

    $("#clearQuickMemoButton").addEventListener("click", clearQuickMemo);
    el.undoButton.addEventListener("click", restoreQuickMemo);

    $$(".add-link-button").forEach((button) => {
      button.addEventListener("click", () => openAddLinkDialog(button.dataset.skill));
    });

    $$(".browse-skill-button").forEach((button) => {
      button.addEventListener("click", () => {
        setActiveFilter(button.dataset.skill);
        $("#library").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    $(".filter-row").addEventListener("click", (event) => {
      const chip = event.target.closest(".filter-chip");
      if (!chip) return;
      setActiveFilter(chip.dataset.filter);
    });

    el.resourceSearch.addEventListener("input", renderResources);

    el.addLinkForm.addEventListener("submit", addResource);
    el.addMemoForm.addEventListener("submit", addMemo);

    $("#closeAddLinkDialog").addEventListener("click", () => closeDialog(el.addLinkDialog));
    $("#cancelAddLinkDialog").addEventListener("click", () => closeDialog(el.addLinkDialog));
    $("#closeAddMemoDialog").addEventListener("click", () => closeDialog(el.addMemoDialog));
    $("#cancelAddMemoDialog").addEventListener("click", () => closeDialog(el.addMemoDialog));

    $("#settingsButton").addEventListener("click", () => el.settingsDialog.showModal());
    $("#closeSettingsDialog").addEventListener("click", () => closeDialog(el.settingsDialog));

    $("#exportButton").addEventListener("click", exportBackup);
    $("#exportFromSettingsButton").addEventListener("click", exportBackup);
    $("#resetButton").addEventListener("click", resetAll);
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {
          // The app still works normally when service workers are unavailable.
        });
      });
    }
  }

  function init() {
    initializeFormValues();
    updateLinkCounts();
    renderResources();
    bindEvents();
    registerServiceWorker();
  }

  init();
})();