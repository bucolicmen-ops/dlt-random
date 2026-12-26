(function () {
  "use strict";

  const core = window.DltCore;
  const GAME_IDS = ["dlt", "ssq"];
  const STORAGE_KEY = "lottery-last-results-v1";
  const numberEl = document.getElementById("number");
  const statusEl = document.getElementById("status");
  const redrawButton = document.getElementById("redraw");
  const basisContent = document.getElementById("basis-content");
  const kickerEl = document.getElementById("kicker");
  const overlineEl = document.getElementById("overline");
  const tabs = Array.from(document.querySelectorAll(".game-tab"));

  let inFlight = false;
  let currentGameId = readInitialGame();
  let savedResults = readStoredResults();

  function readInitialGame() {
    const fromQuery = new URLSearchParams(window.location.search).get("game");
    if (GAME_IDS.includes(fromQuery)) return fromQuery;
    try {
      const stored = window.localStorage.getItem("lottery-game");
      if (GAME_IDS.includes(stored)) return stored;
    } catch (error) {
      // localStorage can be unavailable in private browsing.
    }
    return "dlt";
  }

  function readStoredResults() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch (error) {
      return {};
    }
  }

  function persistSavedResults() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedResults));
    } catch (error) {
      // Keep the in-memory copy working if storage is unavailable or full.
    }
  }

  function isUsableSavedResult(saved, game) {
    return (
      saved &&
      saved.ticket &&
      Array.isArray(saved.ticket.front) &&
      Array.isArray(saved.ticket.back) &&
      saved.ticket.front.length === game.frontCount &&
      saved.ticket.back.length === game.backCount &&
      Array.isArray(saved.draws) &&
      saved.draws.length === core.DRAW_COUNT &&
      saved.draws[0] &&
      Array.isArray(saved.pools) &&
      saved.pools.length === game.poolNames.length &&
      saved.source &&
      saved.source.label &&
      saved.source.repo
    );
  }

  function getSavedResult(gameId) {
    const game = core.GAMES[gameId];
    const saved = savedResults[gameId];
    if (!isUsableSavedResult(saved, game)) return null;
    return {
      ...saved,
      game,
      checkedSources: Array.isArray(saved.checkedSources)
        ? saved.checkedSources
        : [],
    };
  }

  function rememberResult(result) {
    savedResults[result.game.id] = {
      ticket: result.ticket,
      draws: result.draws,
      pools: result.pools,
      source: {
        id: result.source.id,
        label: result.source.label,
        repo: result.source.repo,
      },
      checkedSources: result.checkedSources,
      formatted: result.formatted,
      generatedAt: new Date().toISOString(),
    };
    persistSavedResults();
  }

  function updateGameMeta(gameId) {
    const game = core.GAMES[gameId];
    currentGameId = gameId;
    document.documentElement.dataset.game = gameId;
    document.title = "随手一注 · " + game.name;
    kickerEl.textContent = game.eyebrow;
    overlineEl.textContent = game.overline;

    tabs.forEach((tab) => {
      const active = tab.dataset.game === gameId;
      tab.setAttribute("aria-pressed", String(active));
    });

    try {
      window.localStorage.setItem("lottery-game", gameId);
    } catch (error) {
      // localStorage can be unavailable in private browsing.
    }

    const url = new URL(window.location.href);
    if (gameId === "dlt") url.searchParams.delete("game");
    else url.searchParams.set("game", gameId);
    window.history.replaceState(null, "", url);
  }

  function setNumber(text, className) {
    numberEl.classList.remove("is-entering");
    numberEl.removeAttribute("aria-label");
    if (className) {
      const placeholder = document.createElement("span");
      placeholder.className = className;
      placeholder.textContent = text;
      numberEl.replaceChildren(placeholder);
    } else {
      numberEl.textContent = text;
    }
    void numberEl.offsetWidth;
    numberEl.classList.add("is-entering");
  }

  function setBusy(busy) {
    inFlight = busy;
    redrawButton.disabled = busy;
    tabs.forEach((tab) => {
      tab.disabled = busy;
    });
    redrawButton.textContent = busy ? "读取中…" : "再抽一注";
    numberEl.setAttribute("aria-busy", String(busy));
  }

  function showIdleState(message) {
    statusEl.classList.remove("is-error");
    statusEl.textContent = message;
    setNumber("点击「再抽一注」", "placeholder");
    basisContent.replaceChildren();
  }

  function renderTicket(result) {
    const game = result.game;
    const frontText = result.ticket.front
      .map((number) => String(number).padStart(2, "0"))
      .join(" ");
    const backText = result.ticket.back
      .map((number) => String(number).padStart(2, "0"))
      .join(" ");

    const front = document.createElement("span");
    front.className = "front";
    front.textContent = frontText;

    const back = document.createElement("span");
    back.className = "back";
    back.textContent = backText;

    numberEl.classList.remove("is-entering");
    numberEl.replaceChildren(front, document.createTextNode("   "), back);
    numberEl.setAttribute(
      "aria-label",
      `${game.frontLabel} ${frontText}，${game.backLabel} ${backText}`
    );
    void numberEl.offsetWidth;
    numberEl.classList.add("is-entering");
  }

  function addLink(parent, href, text) {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.textContent = text;
    parent.appendChild(link);
  }

  function renderBasis(result) {
    const game = result.game;
    const latest = result.draws[0];
    const oldest = result.draws[result.draws.length - 1];
    const fragment = document.createDocumentFragment();

    const sourceLine = document.createElement("p");
    sourceLine.append("数据截至第 " + latest.issue + " 期（" + latest.date + "）。来源：");
    addLink(sourceLine, result.source.repo, result.source.label);
    sourceLine.append("。");
    if (result.checkedSources.length > 1) {
      sourceLine.append("最新一期已与其他可用镜像交叉核对。");
    }
    sourceLine.append("公开镜像按日同步，可能有延迟；开奖号码以");
    addLink(sourceLine, game.officialUrl, "官方开奖公告");
    sourceLine.append("为准。");
    fragment.appendChild(sourceLine);

    const method = document.createElement("p");
    method.textContent =
      `使用第 ${oldest.issue}–${latest.issue} 期（共 ${result.draws.length} 期）。` +
      `${game.name}号码按升序分位：${game.frontLabel}取 ${game.frontCount} 位、` +
      `${game.backLabel}取 ${game.backCount} 位，各位置单独计数。` +
      "只保留出现至少 2 次的号码，出现 1 次的剔除。" +
      "7 个池各等概率抽 1 个；同一区出现重复号则整注重抽。";
    fragment.appendChild(method);

    const list = document.createElement("div");
    list.className = "pool-list";
    for (const pool of result.pools) {
      const row = document.createElement("div");
      row.className = "pool-row";

      const name = document.createElement("div");
      name.className = "pool-name";
      name.textContent = pool.name;

      const detail = document.createElement("div");
      detail.className = "pool-detail";

      const kept = document.createElement("div");
      kept.className = "pool-kept";
      kept.textContent = pool.counts
        .filter(([, frequency]) => frequency >= 2)
        .map(
          ([number, frequency]) =>
            String(number).padStart(2, "0") + "×" + frequency
        )
        .join("  ");

      const removed = document.createElement("div");
      removed.className = "pool-removed";
      removed.textContent = pool.removed.length
        ? "已剔除（仅 1 次）：" +
          pool.removed.map((number) => String(number).padStart(2, "0")).join(" ")
        : "没有只出现 1 次的号码";

      detail.append(kept, removed);
      row.append(name, detail);
      list.appendChild(row);
    }
    fragment.appendChild(list);
    basisContent.replaceChildren(fragment);
  }

  function showSavedOrIdle(gameId) {
    const saved = getSavedResult(gameId);
    if (saved) {
      renderTicket(saved);
      renderBasis(saved);
      statusEl.classList.remove("is-error");
      const latest = saved.draws[0];
      statusEl.textContent =
        "上次生成 · 第 " + latest.issue + " 期 · " + latest.date + " · 公开镜像";
      return true;
    }
    showIdleState("尚未抽取 · 点击「再抽一注」读取最新 20 期并抽号");
    return false;
  }

  async function draw() {
    if (inFlight) return;
    const gameId = currentGameId;
    const game = core.GAMES[gameId];
    const previous = getSavedResult(gameId);
    setBusy(true);
    statusEl.classList.remove("is-error");
    statusEl.textContent = `正在获取${game.name}最新 20 期开奖数据…`;
    if (!previous) {
      setNumber("正在读取…", "placeholder");
      basisContent.replaceChildren();
    }

    try {
      const result = await core.generateTicket(gameId);
      rememberResult(result);
      renderTicket(result);
      renderBasis(result);
      const latest = result.draws[0];
      statusEl.textContent =
        "本次生成 · 第 " + latest.issue + " 期 · " + latest.date + " · 公开镜像";
    } catch (error) {
      console.error(error);
      statusEl.classList.add("is-error");
      const reason = (error && error.message) || "请检查网络";
      if (previous) {
        statusEl.textContent =
          "获取失败：" + reason + " · 仍显示上次生成的号码";
      } else {
        statusEl.textContent =
          "获取失败：" + reason + "，请点「再抽一注」重试";
        setNumber("获取失败", "placeholder");
        basisContent.replaceChildren();
      }
    } finally {
      setBusy(false);
    }
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const nextGame = tab.dataset.game;
      if (nextGame === currentGameId || inFlight) return;
      updateGameMeta(nextGame);
      showSavedOrIdle(nextGame);
    });
  });

  redrawButton.addEventListener("click", draw);
  updateGameMeta(currentGameId);
  showSavedOrIdle(currentGameId);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
