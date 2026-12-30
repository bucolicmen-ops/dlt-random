(function () {
  "use strict";

  const core = window.DltCore;
  const GAME_IDS = ["dlt", "ssq"];
  const STORAGE_KEY = "lottery-last-results-v1";
  const PREFERENCES_KEY = "lottery-preferences-v1";
  const ARCHIVE_KEY = "lottery-previous-five-v1";
  const FIVE_PERIOD_COUNT = core.FIVE_PERIOD_COUNT;
  const FIVE_PERIOD_UNLOCK_AFTER = core.FIVE_PERIOD_UNLOCK_AFTER;
  const numberEl = document.getElementById("number");
  const statusEl = document.getElementById("status");
  const redrawButton = document.getElementById("redraw");
  const fivePeriodsInput = document.getElementById("five-periods");
  const ticketTagEl = document.querySelector(".ticket-tag");
  const hintEl = document.querySelector(".hint");
  const basisContent = document.getElementById("basis-content");
  const basisDetails = basisContent ? basisContent.closest("details") : null;
  const kickerEl = document.getElementById("kicker");
  const overlineEl = document.getElementById("overline");
  const tabs = Array.from(document.querySelectorAll(".game-tab"));
  const verifyButton = document.getElementById("verify");
  const verifyPanel = document.getElementById("verify-panel");
  const verifyVerdict = document.getElementById("verify-verdict");
  const verifyIssue = document.getElementById("verify-issue");
  const verifyDate = document.getElementById("verify-date");
  const verifyNumbers = document.getElementById("verify-numbers");
  const verifyHits = document.getElementById("verify-hits");
  const verifyPrize = document.getElementById("verify-prize");
  const verifyAmount = document.getElementById("verify-amount");
  const verifyNote = document.getElementById("verify-note");
  const verifySingle = document.getElementById("verify-single");
  const verifyMulti = document.getElementById("verify-multi");
  const verifyMultiSummary = document.getElementById("verify-multi-summary");
  const verifyPeriods = document.getElementById("verify-periods");
  const previousTicketEl = document.getElementById("previous-ticket");
  const previousProgressEl = document.getElementById("previous-progress");
  const previousNumberEl = document.getElementById("previous-number");
  const previousNoteEl = document.getElementById("previous-note");
  const previousDetailsEl = document.getElementById("previous-details");
  const previousPeriodsEl = document.getElementById("previous-periods");
  const nextRoundDialog = document.getElementById("next-round-dialog");
  const nextRoundCancel = document.getElementById("next-round-cancel");
  const nextRoundConfirm = document.getElementById("next-round-confirm");

  let inFlight = false;
  let currentGameId = readInitialGame();
  let savedResults = readStoredResults();
  let archivedResults = readArchivedResults();
  let preferences = readPreferences();
  let nextRoundResolver = null;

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

  function readPreferences() {
    try {
      const raw = window.localStorage.getItem(PREFERENCES_KEY);
      if (!raw) return { fivePeriods: true };
      const parsed = JSON.parse(raw);
      return {
        fivePeriods:
          parsed && typeof parsed.fivePeriods === "boolean"
            ? parsed.fivePeriods
            : true,
      };
    } catch (error) {
      return { fivePeriods: true };
    }
  }

  function persistPreferences() {
    try {
      window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    } catch (error) {
      // Keep the in-memory preference working if storage is unavailable.
    }
  }

  function persistSavedResults() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedResults));
    } catch (error) {
      // Keep the in-memory copy working if storage is unavailable or full.
    }
  }

  function readArchivedResults() {
    try {
      const raw = window.localStorage.getItem(ARCHIVE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch (error) {
      return {};
    }
  }

  function persistArchivedResults() {
    try {
      window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archivedResults));
    } catch (error) {
      // Keep the in-memory copy working if storage is unavailable or full.
    }
  }

  function isUsableSavedResult(saved, game) {
    if (!saved || saved.ticketMode === "uniform") return false;
    const hasTicketAndPools = (
      saved &&
      saved.ticket &&
      Array.isArray(saved.ticket.front) &&
      Array.isArray(saved.ticket.back) &&
      saved.ticket.front.length === game.frontCount &&
      saved.ticket.back.length === game.backCount &&
      Array.isArray(saved.pools) &&
      saved.pools.length === game.poolNames.length
    );
    if (!hasTicketAndPools) return false;
    if (saved.rangeOnly && !saved.dynamicRanges) return true;
    return Boolean(
      Array.isArray(saved.draws) &&
      saved.draws.length === core.DRAW_COUNT &&
      saved.draws[0] &&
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

  function isUsableArchivedResult(archived, game) {
    return Boolean(
      archived &&
        archived.periods === FIVE_PERIOD_COUNT &&
        archived.startAfter &&
        archived.ticket &&
        Array.isArray(archived.ticket.front) &&
        Array.isArray(archived.ticket.back) &&
        archived.ticket.front.length === game.frontCount &&
        archived.ticket.back.length === game.backCount
    );
  }

  function getArchivedResult(gameId) {
    const game = core.GAMES[gameId];
    const archived = archivedResults[gameId];
    if (!isUsableArchivedResult(archived, game)) return null;
    return { ...archived, game };
  }

  function archivedRows(archived) {
    const rows = archived && archived.periodCheck && archived.periodCheck.rows;
    return Array.isArray(rows) ? rows.slice(0, FIVE_PERIOD_COUNT) : [];
  }

  function hasDynamicRangeRule(result) {
    if (result.dynamicRanges) return true;
    const snapshot = result.ruleSnapshot;
    if (
      snapshot &&
      (snapshot.dynamicRanges || (snapshot.dynamicRangeAt || []).length)
    ) {
      return true;
    }
    return Boolean(
      Array.isArray(result.pools) &&
        result.pools.some(
          (pool) => pool.range && Number.isFinite(pool.range.hits)
        )
    );
  }

  function ticketModeLabel(result) {
    if (hasDynamicRangeRule(result)) return "动态范围";
    if (result.rangeOnly) return "固定号码范围";
    return "公开镜像";
  }

  function verifiedPeriodCount(result) {
    return core.verifiedPeriodCount(result);
  }

  function isFivePeriodLocked(result) {
    return core.isFivePeriodLocked(result);
  }

  function isFivePeriodReadyForNextRound(result) {
    return core.isFivePeriodReadyForNextRound(result);
  }

  function ticketStatusText(result, prefix) {
    const latest = result.draws && result.draws[0];
    const modeLabel = ticketModeLabel(result);
    if (result.periods === FIVE_PERIOD_COUNT) {
      const checked = verifiedPeriodCount(result);
      const progress =
        checked >= FIVE_PERIOD_COUNT
          ? "5期票已结束"
          : checked === FIVE_PERIOD_UNLOCK_AFTER
            ? `5期票 · 已开奖 ${checked}/${FIVE_PERIOD_COUNT} · 可开始下一轮`
            : `5期票 · 已开奖 ${checked}/${FIVE_PERIOD_COUNT}`;
      const baseline =
        result.startAfter && result.startAfter.issue
          ? result.startAfter.issue
          : latest.issue;
      return `${prefix} · ${progress} · 第 ${baseline} 期后 · ${modeLabel}`;
    }
    if (result.rangeOnly && !hasDynamicRangeRule(result)) {
      return `${prefix} · 双色球 · 固定号码范围`;
    }
    return latest
      ? `${prefix} · 第 ${latest.issue} 期 · ${latest.date} · ${modeLabel}`
      : `${prefix} · ${modeLabel}`;
  }

  function formatGeneratedTime(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    try {
      return new Intl.DateTimeFormat("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(date);
    } catch (error) {
      return date.toLocaleString("zh-CN");
    }
  }

  function rememberResult(result) {
    savedResults[result.game.id] = {
      ticket: result.ticket,
      draws: result.draws || [],
      rangeDraws: result.rangeDraws || [],
      pools: result.pools,
      source: result.source
        ? {
            id: result.source.id,
            label: result.source.label,
            repo: result.source.repo,
          }
        : null,
      checkedSources: result.checkedSources || [],
      rangeOnly: Boolean(result.rangeOnly),
      dynamicRanges: Boolean(result.dynamicRanges),
      ruleSnapshot: result.ruleSnapshot || null,
      periods: result.periods === FIVE_PERIOD_COUNT ? FIVE_PERIOD_COUNT : 1,
      startAfter: result.startAfter || null,
      periodCheck: result.periodCheck || null,
      formatted: result.formatted,
      generatedAt: result.generatedAt || new Date().toISOString(),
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

  function setActivity(kind) {
    const busy = Boolean(kind);
    const saved = getSavedResult(currentGameId);
    const fivePeriodLocked = isFivePeriodLocked(saved);
    const nextRoundReady = isFivePeriodReadyForNextRound(saved);
    inFlight = busy;
    redrawButton.disabled = busy || fivePeriodLocked;
    fivePeriodsInput.disabled = busy;
    tabs.forEach((tab) => {
      tab.disabled = busy;
    });
    redrawButton.textContent =
      kind === "draw"
        ? "读取中…"
        : fivePeriodLocked
          ? "5期票进行中"
          : nextRoundReady
            ? "开始下一轮"
            : "再抽一注";
    verifyButton.disabled = busy || !getSavedResult(currentGameId);
    verifyButton.textContent = kind === "verify" ? "验奖中…" : "验奖";
    numberEl.setAttribute("aria-busy", String(kind === "draw"));
    if (hintEl) {
      hintEl.textContent = fivePeriodLocked
        ? "5期票进行中：开奖后点「验奖」更新进度；已开奖 4 期即可开始下一轮，旧票会保留。"
        : nextRoundReady
          ? "第 4 期已开奖：点「开始下一轮」生成新号码，上一张票会保留，可继续验奖。"
          : "点「再抽一注」才会换号；「验奖」不会改变当前号码。选项对下一次生成生效。";
    }
  }

  function showIdleState(message) {
    statusEl.classList.remove("is-error");
    statusEl.textContent = message;
    setNumber("点击「再抽一注」", "placeholder");
    basisContent.replaceChildren();
    if (basisDetails) basisDetails.hidden = true;
  }

  function renderTicket(result) {
    const game = result.game;
    if (ticketTagEl) {
      ticketTagEl.textContent =
        result.periods === FIVE_PERIOD_COUNT ? "同一注 · 5 期" : "单式 · 一注";
    }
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

  function appendBasisMeta(fragment, result) {
    const meta = document.createElement("p");
    meta.className = "basis-meta";
    const bits = [];
    const generated = formatGeneratedTime(result.generatedAt);
    if (generated) bits.push("生成时间：" + generated);
    if (result.ruleSnapshot && result.ruleSnapshot.version) {
      bits.push("规则版本：" + result.ruleSnapshot.version);
    } else {
      bits.push("旧版结果：未记录规则快照");
    }
    if (result.periods === FIVE_PERIOD_COUNT) {
      bits.push("同一注号码连续购买 5 期，逐期核验");
    }
    if (bits.length) {
      meta.textContent = bits.join(" · ");
      fragment.appendChild(meta);
    }
  }

  function appendCoverageNote(fragment, game) {
    const note = document.createElement("p");
    note.className = "basis-note";
    const odds = game.id === "dlt" ? "21,425,712" : "17,721,088";
    note.textContent =
      `说明：区间覆盖率只表示最近开奖中该位置号码落在区间内的比例，` +
      `不是下一期的中奖概率；单注一等奖概率约为 1/${odds}，不因选号规则改变。`;
    fragment.appendChild(note);
  }

  function renderRangeOnlyBasis(result) {
    const game = result.game;
    const fragment = document.createDocumentFragment();

    const sourceLine = document.createElement("p");
    sourceLine.append(
      "双色球只按固定号码范围抽号：不再读取最近开奖记录，也不按号码出现次数筛选。开奖号码以"
    );
    addLink(sourceLine, game.officialUrl, "官方开奖公告");
    sourceLine.append("为准。");
    fragment.appendChild(sourceLine);

    const method = document.createElement("p");
    method.textContent =
      "号码范围依据最近 100 期（2026049–2026148）各位置覆盖率约 60% 的连续区间设定。" +
      "每个位置从范围内的全部整数中等概率抽 1 个；红球 6 码不能重复，出现重复则整组重抽。";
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
      kept.textContent = pool.pool
        .map((number) => String(number).padStart(2, "0"))
        .join("  ");

      const removed = document.createElement("div");
      removed.className = "pool-removed";
      removed.textContent =
        "固定范围（" +
        String(pool.range.min).padStart(2, "0") +
        "–" +
        String(pool.range.max).padStart(2, "0") +
        "）· 共 " +
        pool.pool.length +
        " 个号码";

      detail.append(kept, removed);
      row.append(name, detail);
      list.appendChild(row);
    }
    fragment.appendChild(list);
    basisContent.replaceChildren(fragment);
  }

  function renderDynamicRangeBasis(result) {
    const game = result.game;
    const latest = result.draws[0];
    const rangeDraws =
      Array.isArray(result.rangeDraws) && result.rangeDraws.length
        ? result.rangeDraws
        : result.draws;
    const oldest = rangeDraws[rangeDraws.length - 1];
    const rangeCount = rangeDraws.length;
    const targetPercent =
      result.ruleSnapshot && Number.isFinite(result.ruleSnapshot.rangeCoveragePercent)
        ? result.ruleSnapshot.rangeCoveragePercent
        : null;
    const fragment = document.createDocumentFragment();

    const sourceLine = document.createElement("p");
    sourceLine.append("数据截至第 " + latest.issue + " 期（" + latest.date + "）。来源：");
    addLink(sourceLine, result.source.repo, result.source.label);
    sourceLine.append("。");
    if (result.checkedSources.length > 1) {
      sourceLine.append("最新一期已与其他可用镜像交叉核对。");
    }
    sourceLine.append("数据源更新可能有延迟；开奖号码以");
    addLink(sourceLine, game.officialUrl, "官方开奖公告");
    sourceLine.append("为准。");
    fragment.appendChild(sourceLine);

    const method = document.createElement("p");
    const rangeDescription =
      targetPercent === null
        ? "按生成时设定的连续号码区间（旧版未记录目标覆盖率）"
        : `覆盖率最接近 ${targetPercent}% 的连续号码区间`;
    method.textContent =
      `使用最新 ${rangeCount} 期（第 ${oldest.issue}–${rangeDraws[0].issue} 期）。` +
      `双色球每个位置按该位置这 ${rangeCount} 期的号码分布，选取${rangeDescription}（并列时取更短的范围）；` +
      `区间内的全部整数等概率入池，不按出现次数筛选。每次「再抽一注」都会用最新 ${rangeCount} 期重新计算。`;
    fragment.appendChild(method);
    appendCoverageNote(fragment, game);
    appendBasisMeta(fragment, result);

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
      kept.textContent = pool.pool
        .map((number) => String(number).padStart(2, "0"))
        .join("  ");

      const removed = document.createElement("div");
      removed.className = "pool-removed";
      removed.textContent =
        "区间 " +
        String(pool.range.min).padStart(2, "0") +
        "–" +
        String(pool.range.max).padStart(2, "0") +
        " · 近 " +
        pool.range.total +
        " 期覆盖 " +
        pool.range.hits +
        "/" +
        pool.range.total +
        "（" +
        pool.range.percent +
        "%）· 共 " +
        pool.pool.length +
        " 个号码";

      detail.append(kept, removed);
      row.append(name, detail);
      list.appendChild(row);
    }
    fragment.appendChild(list);
    basisContent.replaceChildren(fragment);
  }

  function renderBasis(result) {
    if (basisDetails) basisDetails.hidden = false;
    if (result.rangeOnly) {
      if (result.dynamicRanges) renderDynamicRangeBasis(result);
      else renderRangeOnlyBasis(result);
      return;
    }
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
    sourceLine.append("数据源更新可能有延迟；开奖号码以");
    addLink(sourceLine, game.officialUrl, "官方开奖公告");
    sourceLine.append("为准。");
    fragment.appendChild(sourceLine);

    const method = document.createElement("p");
    const keepAllNames = result.pools
      .filter((pool) => pool.keepSingletons)
      .map((pool) => pool.name);
    const rangedPools = result.pools.filter((pool) => pool.range);
    const frontKeepsSingletons = result.pools
      .slice(0, game.frontCount)
      .every((pool) => pool.keepSingletons);
    const backFiltersSingletons = result.pools
      .slice(game.frontCount)
      .every((pool) => !pool.keepSingletons);
    let filterRule;
    if (keepAllNames.length === result.pools.length && rangedPools.length) {
      filterRule =
        "各位置不再因只出现 1 次而剔除号码，但会按各位置号码范围排除范围外号码。";
    } else if (keepAllNames.length === result.pools.length) {
      filterRule =
        "本彩种各位置不再剔除只出现 1 次的号码，所有出现过的号码都进入随机池。";
    } else if (
      game.id === "dlt" &&
      frontKeepsSingletons &&
      backFiltersSingletons
    ) {
      filterRule =
        "大乐透前区各位置保留只出现 1 次的号码；后区两位只保留出现至少 2 次的号码，出现 1 次的剔除。";
    } else if (keepAllNames.length > 0) {
      filterRule = `${keepAllNames.join("、")}保留只出现 1 次的号码；其余位置只保留出现至少 2 次的号码，出现 1 次的剔除。`;
    } else {
      filterRule = "只保留出现至少 2 次的号码，出现 1 次的剔除。";
    }
    const hasDynamicRange = rangedPools.some(
      (pool) => Number.isFinite(pool.range.hits) && Number.isFinite(pool.range.total)
    );
    const rangePeriods =
      Array.isArray(result.rangeDraws) && result.rangeDraws.length
        ? result.rangeDraws.length
        : result.draws.length;
    const snapshotTarget =
      result.ruleSnapshot && Number.isFinite(result.ruleSnapshot.rangeCoveragePercent)
        ? result.ruleSnapshot.rangeCoveragePercent
        : null;
    const rangeRule = rangedPools.length
      ? "位置号码范围：" +
        rangedPools
          .map(
            (pool) =>
              `${pool.name} ${String(pool.range.min).padStart(2, "0")}–` +
              `${String(pool.range.max).padStart(2, "0")}`
          )
          .join("；") +
        "，范围外的号码剔除。" +
        (hasDynamicRange
          ? snapshotTarget === null
            ? ` 范围按最新 ${rangePeriods} 期该位置的出现分布，动态计算连续区间，每次「再抽一注」都会重新计算。`
            : ` 范围按最新 ${rangePeriods} 期该位置的出现分布，动态计算覆盖率最接近 ${snapshotTarget}% 的连续区间，每次「再抽一注」都会重新计算。`
          : "")
      : "所有位置不设号码范围。";
    method.textContent =
      `使用第 ${oldest.issue}–${latest.issue} 期（共 ${result.draws.length} 期）。` +
      `${game.name}号码按升序分位：${game.frontLabel}取 ${game.frontCount} 位、` +
      `${game.backLabel}取 ${game.backCount} 位，各位置单独计数。` +
      filterRule +
      rangeRule +
      "7 个池各等概率抽 1 个；同一区出现重复号则整注重抽。";
    fragment.appendChild(method);
    appendCoverageNote(fragment, game);
    appendBasisMeta(fragment, result);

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
      const poolSet = new Set(pool.pool);
      kept.textContent = pool.counts
        .filter(([number]) => poolSet.has(number))
        .map(
          ([number, frequency]) =>
            String(number).padStart(2, "0") + "×" + frequency
        )
        .join("  ");

      const removed = document.createElement("div");
      removed.className = "pool-removed";
      const detailBits = [];
      if (pool.range) {
        const rangeText =
          `范围：${String(pool.range.min).padStart(2, "0")}–` +
          `${String(pool.range.max).padStart(2, "0")}`;
        detailBits.push(
          Number.isFinite(pool.range.hits) && Number.isFinite(pool.range.total)
            ? `${rangeText}（近 ${pool.range.total} 期覆盖 ${pool.range.hits}/${pool.range.total}，${pool.range.percent}%）`
            : rangeText
        );
        const removedByRange = pool.removedByRange || [];
        detailBits.push(
          removedByRange.length
            ? "范围外剔除：" +
                removedByRange
                  .map((number) => String(number).padStart(2, "0"))
                  .join(" ")
            : "没有范围外号码"
        );
      }
      if (pool.keepSingletons) {
        const singletons = pool.counts
          .filter(
            ([number, frequency]) =>
              frequency === 1 && pool.pool.includes(number)
          )
          .map(([number]) => String(number).padStart(2, "0"));
        if (singletons.length) {
          detailBits.push("保留（仅出现 1 次）：" + singletons.join(" "));
        } else if (!pool.range) {
          detailBits.push("本位置所有号码均出现至少 2 次");
        }
      } else {
        const removedByFrequency =
          pool.removedByFrequency || pool.removed || [];
        if (removedByFrequency.length) {
          detailBits.push(
            "已剔除（仅 1 次）：" +
              removedByFrequency
                .map((number) => String(number).padStart(2, "0"))
                .join(" ")
          );
        } else {
          detailBits.push("没有只出现 1 次的号码");
        }
      }
      removed.textContent = detailBits.join("；");

      detail.append(kept, removed);
      row.append(name, detail);
      list.appendChild(row);
    }
    fragment.appendChild(list);
    basisContent.replaceChildren(fragment);
  }

  function hideVerification() {
    verifyPanel.hidden = true;
    verifySingle.hidden = false;
    verifyMulti.hidden = true;
    verifyMultiSummary.textContent = "";
    verifyPeriods.replaceChildren();
    verifyVerdict.hidden = true;
    verifyVerdict.className = "verdict";
    verifyVerdict.textContent = "";
    verifyIssue.textContent = "—";
    verifyDate.textContent = "—";
    verifyNumbers.textContent = "—";
    verifyHits.textContent = "";
    verifyPrize.hidden = true;
    verifyPrize.className = "verify-prize";
    verifyPrize.textContent = "";
    verifyAmount.hidden = true;
    verifyAmount.className = "verify-amount";
    verifyAmount.textContent = "";
    verifyNote.classList.remove("is-error");
    verifyNote.textContent = "";
  }

  function showVerificationLoading(game, saved) {
    verifyPanel.hidden = false;
    const isFive = saved && saved.periods === FIVE_PERIOD_COUNT;
    verifySingle.hidden = isFive;
    verifyMulti.hidden = !isFive;
    verifyMultiSummary.textContent = isFive
      ? "正在获取最新开奖结果，按生成时规则逐期核验…"
      : "";
    verifyPeriods.replaceChildren();
    verifyVerdict.hidden = true;
    verifyVerdict.className = "verdict";
    verifyVerdict.textContent = "";
    verifyIssue.textContent = "…";
    verifyDate.textContent = "…";
    verifyNumbers.textContent = "…";
    verifyHits.textContent = "";
    verifyPrize.hidden = true;
    verifyPrize.className = "verify-prize";
    verifyPrize.textContent = "";
    verifyAmount.hidden = true;
    verifyAmount.className = "verify-amount";
    verifyAmount.textContent = "";
    verifyNote.classList.remove("is-error");
    verifyNote.textContent = isFive
      ? "正在获取最新开奖结果，按生成时规则逐期核验…"
      : `正在获取${game.name}最新开奖结果…`;
  }

  function showVerificationResult(latest, outcome, game, prizeAmount) {
    verifyPanel.hidden = false;
    verifySingle.hidden = false;
    verifyMulti.hidden = true;
    verifyMultiSummary.textContent = "";
    verifyPeriods.replaceChildren();
    verifyVerdict.hidden = false;
    verifyVerdict.className =
      "verdict " + (outcome.isWinner ? "is-win" : "is-lose");
    verifyVerdict.textContent = outcome.isWinner ? "中奖" : "未中奖";
    verifyIssue.textContent = "第 " + latest.issue + " 期";
    verifyDate.textContent = latest.date;
    verifyNumbers.textContent = core.formatTicket(latest);
    const joinedMatches = (numbers) =>
      numbers.length
        ? numbers.map((number) => String(number).padStart(2, "0")).join("、")
        : "无";
    verifyHits.textContent =
      `命中号码：${game.frontLabel} ${joinedMatches(outcome.frontMatches)}；` +
      `${game.backLabel} ${joinedMatches(outcome.backMatches)}`;
    verifyPrize.hidden = false;
    verifyPrize.className =
      "verify-prize " + (outcome.isWinner ? "is-win" : "is-lose");
    verifyPrize.textContent = outcome.isWinner
      ? "中奖等级：" + outcome.prizeLabel
      : "中奖等级：未中奖";
    verifyAmount.hidden = false;
    if (!outcome.isWinner) {
      verifyAmount.className = "verify-amount is-lose";
      verifyAmount.textContent = "单注中奖金额：0 元";
    } else if (Number.isFinite(prizeAmount)) {
      verifyAmount.className = "verify-amount is-win";
      verifyAmount.textContent =
        "单注中奖金额：" + prizeAmount.toLocaleString("zh-CN") + " 元";
    } else {
      verifyAmount.className = "verify-amount is-pending";
      verifyAmount.textContent = "单注中奖金额：暂未公布";
    }

    const specialNote =
      game.id === "dlt"
        ? "奖级和金额按基础游戏规则计算（税前），不含追加投注、派奖等特别规定。"
        : "奖级和金额按基础奖级规则计算（税前），不含福运奖等特别规定及派奖活动。";
    verifyNote.classList.remove("is-error");
    verifyNote.textContent =
      "按点击时最新已开奖期核对；" + specialNote + "开奖结果以官方为准。";
    if (outcome.isWinner && !Number.isFinite(prizeAmount)) {
      verifyNote.textContent +=
        " 本期单注奖金明细尚未公布，请稍后再次点「验奖」刷新。";
    }
  }

  function buildPeriodItem(row, index, game) {
    const item = document.createElement("li");
    item.className = "period-item" + (row.outcome.isWinner ? " is-win" : "");

    const head = document.createElement("div");
    head.className = "period-item-head";
    const title = document.createElement("span");
    title.className = "period-item-title";
    title.textContent =
      `第 ${index + 1}/${FIVE_PERIOD_COUNT} 期 · 第 ${row.draw.issue} 期`;
    const verdict = document.createElement("span");
    verdict.className = "period-item-verdict";
    verdict.textContent = row.outcome.isWinner
      ? row.outcome.prizeLabel
      : "未中奖";
    head.append(title, verdict);

    const meta = document.createElement("p");
    meta.className = "period-item-meta";
    meta.textContent =
      `${row.draw.date} · 命中 ${game.frontLabel} ${row.outcome.frontHits} 个，` +
      `${game.backLabel} ${row.outcome.backHits} 个`;

    const numbers = document.createElement("p");
    numbers.className = "period-item-numbers";
    numbers.textContent = "开奖号码：" + core.formatTicket(row.draw);

    item.append(head, meta, numbers);
    return item;
  }

  function showMultiVerificationResult(saved, rows) {
    const game = saved.game;
    const winCount = rows.filter((row) => row.outcome.isWinner).length;
    verifyPanel.hidden = false;
    verifySingle.hidden = true;
    verifyMulti.hidden = false;
    verifyVerdict.hidden = false;
    verifyVerdict.className =
      "verdict " + (winCount > 0 ? "is-win" : "is-lose");
    verifyVerdict.textContent =
      rows.length > 0 ? `已开奖 ${rows.length}/${FIVE_PERIOD_COUNT} 期` : "5期票待开奖";
    verifyMultiSummary.textContent =
      rows.length > 0
        ? `已核验 ${rows.length}/${FIVE_PERIOD_COUNT} 期，其中中奖 ${winCount} 期。`
        : `起买前已开出第 ${saved.startAfter.issue} 期，目前还没有新一期开奖。`;
    verifyPeriods.replaceChildren();
    rows.forEach((row, index) => {
      verifyPeriods.appendChild(buildPeriodItem(row, index, game));
    });
    if (rows.length === FIVE_PERIOD_UNLOCK_AFTER) {
      verifyMultiSummary.textContent +=
        " 第 4 期已开奖，现在可以点「开始下一轮」；开始后这张票仍会保留。";
    }
    verifyNote.classList.remove("is-error");
    verifyNote.textContent =
      "按生成时规则逐期核对，不随之后规则变化；逐期只判断奖级，单注奖金以官方公告为准。";
  }

  function archiveProgressText(archived) {
    const rows = archivedRows(archived);
    const winCount = rows.filter((row) => row.outcome.isWinner).length;
    if (rows.length >= FIVE_PERIOD_COUNT) {
      return `已开奖 ${FIVE_PERIOD_COUNT}/${FIVE_PERIOD_COUNT} · 中奖 ${winCount} 期`;
    }
    if (rows.length === 0) return "待开奖 · 0/5";
    return `已开奖 ${rows.length}/${FIVE_PERIOD_COUNT} · 待第 ${
      rows.length + 1
    } 期 · 中奖 ${winCount} 期`;
  }

  function archiveRecord(saved) {
    return {
      ticket: saved.ticket,
      periods: FIVE_PERIOD_COUNT,
      startAfter: saved.startAfter,
      periodCheck: saved.periodCheck || null,
      generatedAt: saved.generatedAt || null,
      ruleSnapshot: saved.ruleSnapshot || null,
    };
  }

  function renderArchivedTicket(options) {
    if (!previousTicketEl) return;
    const archived = getArchivedResult(currentGameId);
    if (!archived) {
      previousTicketEl.hidden = true;
      previousDetailsEl.hidden = true;
      previousPeriodsEl.replaceChildren();
      return;
    }
    const rows = archivedRows(archived);
    previousTicketEl.hidden = false;
    previousNumberEl.textContent = core.formatTicket(archived.ticket);
    previousProgressEl.textContent = archiveProgressText(archived);
    previousNoteEl.textContent =
      rows.length >= FIVE_PERIOD_COUNT
        ? "上一张 5 期票已全部开奖。"
        : "旧票已保留：点「验奖」会连同这张票一起核验。";
    previousDetailsEl.hidden = rows.length === 0;
    previousPeriodsEl.replaceChildren(
      ...rows.map((row, index) => buildPeriodItem(row, index, archived.game))
    );
    if (options && options.expand) previousDetailsEl.open = true;
  }

  function showVerificationError(error) {
    verifyPanel.hidden = false;
    verifySingle.hidden = false;
    verifyMulti.hidden = true;
    verifyMultiSummary.textContent = "";
    verifyPeriods.replaceChildren();
    verifyVerdict.hidden = true;
    verifyVerdict.className = "verdict";
    verifyVerdict.textContent = "";
    verifyIssue.textContent = "—";
    verifyDate.textContent = "—";
    verifyNumbers.textContent = "—";
    verifyHits.textContent = "";
    verifyPrize.hidden = true;
    verifyPrize.className = "verify-prize";
    verifyPrize.textContent = "";
    verifyAmount.hidden = true;
    verifyAmount.className = "verify-amount";
    verifyAmount.textContent = "";
    verifyNote.classList.add("is-error");
    verifyNote.textContent =
      "验证失败：" +
      ((error && error.message) || "请检查网络") +
      "。请稍后重试，当前号码不会改变。";
  }

  function showSavedOrIdle(gameId) {
    hideVerification();
    renderArchivedTicket();
    const game = core.GAMES[gameId];
    const saved = getSavedResult(gameId);
    if (saved) {
      renderTicket(saved);
      renderBasis(saved);
      statusEl.classList.remove("is-error");
      statusEl.textContent = ticketStatusText(saved, "上次生成");
      return true;
    }
    if (ticketTagEl) {
      ticketTagEl.textContent = preferences.fivePeriods
        ? "同一注 · 5 期"
        : "单式 · 一注";
    }
    showIdleState("尚未抽取 · 点击「再抽一注」开始抽号");
    return false;
  }

  async function draw() {
    if (inFlight) return;
    const gameId = currentGameId;
    const game = core.GAMES[gameId];
    const previous = getSavedResult(gameId);
    if (isFivePeriodLocked(previous)) {
      statusEl.textContent =
        `5期票进行中 · 已核验 ${verifiedPeriodCount(previous)}/` +
        `${FIVE_PERIOD_COUNT}：开奖后点「验奖」更新进度，已开奖 4 期即可开始下一轮`;
      setActivity("");
      return;
    }
    const startsNextRoundEarly = isFivePeriodReadyForNextRound(previous);
    if (startsNextRoundEarly) {
      const confirmed = await confirmNextRound();
      if (!confirmed || inFlight) return;
    }
    const shouldBuyFive = preferences.fivePeriods;
    setActivity("draw");
    hideVerification();
    statusEl.classList.remove("is-error");
    statusEl.textContent =
      game.dynamicRanges || (game.dynamicRangeAt || []).length
        ? `正在获取${game.name}最新 ${
            game.rangeDrawCount || core.RANGE_DRAW_COUNT
          } 期并计算动态范围…`
        : game.rangeOnly
          ? `正在按固定号码范围抽取${game.name}…`
          : `正在获取${game.name}最新 ${
              game.rangeDrawCount || core.RANGE_DRAW_COUNT
            } 期开奖数据…`;
    if (!previous) {
      setNumber("正在读取…", "placeholder");
      basisContent.replaceChildren();
    }

    try {
      const result = await core.generateTicket(gameId);
      result.periods = shouldBuyFive ? FIVE_PERIOD_COUNT : 1;
      result.startAfter =
        shouldBuyFive && result.draws[0]
          ? { issue: result.draws[0].issue, date: result.draws[0].date }
          : null;
      result.periodCheck = null;
      result.generatedAt = new Date().toISOString();
      if (previous && previous.periods === FIVE_PERIOD_COUNT) {
        archivedResults[gameId] = archiveRecord(previous);
        persistArchivedResults();
      }
      rememberResult(result);
      renderTicket(result);
      renderBasis(result);
      renderArchivedTicket();
      statusEl.textContent = ticketStatusText(result, "本次生成");
    } catch (error) {
      console.error(error);
      statusEl.classList.add("is-error");
      const reason = (error && error.message) || "请检查网络";
      const failureLabel =
        game.rangeOnly && !game.dynamicRanges ? "生成失败" : "获取失败";
      if (previous) {
        statusEl.textContent =
          failureLabel + "：" + reason + " · 仍显示上次生成的号码";
      } else {
        statusEl.textContent =
          failureLabel + "：" + reason + "，请点「再抽一注」重试";
        setNumber(failureLabel, "placeholder");
        basisContent.replaceChildren();
      }
    } finally {
      setActivity("");
    }
  }

  function drawIsAfter(draw, start) {
    if (!start) return false;
    if (draw.date !== start.date) return draw.date > start.date;
    return Number(draw.issue) > Number(start.issue);
  }

  function getFivePeriodDraws(saved, latestDraws) {
    return latestDraws
      .filter((draw) => drawIsAfter(draw, saved.startAfter))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || Number(a.issue) - Number(b.issue)
      )
      .slice(0, FIVE_PERIOD_COUNT);
  }

  function buildPeriodRows(saved, draws, gameId) {
    return getFivePeriodDraws(saved, draws).map((draw) => ({
      draw,
      outcome: core.verifyTicket(saved.ticket, draw, gameId),
    }));
  }

  function updateArchivedVerification(gameId, draws) {
    const archived = getArchivedResult(gameId);
    if (!archived) return;
    archivedResults[gameId].periodCheck = {
      checkedAt: new Date().toISOString(),
      rows: buildPeriodRows(archived, draws, gameId),
    };
    persistArchivedResults();
    renderArchivedTicket({ expand: true });
  }

  async function verifyCurrentTicket() {
    if (inFlight) return;
    const gameId = currentGameId;
    const saved = getSavedResult(gameId);
    if (!saved) return;
    const game = core.GAMES[gameId];

    setActivity("verify");
    showVerificationLoading(game, saved);
    try {
      if (saved.periods === FIVE_PERIOD_COUNT) {
        if (!saved.startAfter) {
          throw new Error("5期票缺少起始期记录，无法逐期核验");
        }
        const feed = await core.fetchLatestDraws(
          gameId,
          core.RANGE_DRAW_COUNT
        );
        const rows = buildPeriodRows(saved, feed.draws, gameId);
        savedResults[gameId].periodCheck = {
          checkedAt: new Date().toISOString(),
          rows,
        };
        persistSavedResults();
        showMultiVerificationResult(saved, rows);
        updateArchivedVerification(gameId, feed.draws);
        const current = getSavedResult(gameId);
        statusEl.classList.remove("is-error");
        statusEl.textContent = ticketStatusText(current, "已核验");
        return;
      }
      let latest;
      let prizeAmounts = null;
      try {
        const latestFeed = await core.fetchSinaLatest(gameId);
        latest = latestFeed.draw;
        prizeAmounts = latestFeed.prizeAmounts;
      } catch (primaryError) {
        const fallbackFeed = await core.fetchLatestDraws(gameId);
        latest = fallbackFeed.draws[0];
      }
      const outcome = core.verifyTicket(saved.ticket, latest, gameId);
      const prizeAmount = outcome.isWinner
        ? prizeAmounts && prizeAmounts[outcome.prizeLevel]
        : 0;
      showVerificationResult(latest, outcome, game, prizeAmount);
      if (getArchivedResult(gameId)) {
        try {
          const archivedFeed = await core.fetchLatestDraws(
            gameId,
            core.RANGE_DRAW_COUNT
          );
          updateArchivedVerification(gameId, archivedFeed.draws);
        } catch (archiveError) {
          console.error(archiveError);
          if (previousNoteEl) {
            previousNoteEl.textContent =
              "上一张票这次没有核验成功，请稍后再点「验奖」重试。";
          }
        }
      }
    } catch (error) {
      console.error(error);
      showVerificationError(error);
    } finally {
      setActivity("");
    }
  }

  fivePeriodsInput.addEventListener("change", () => {
    preferences.fivePeriods = fivePeriodsInput.checked;
    persistPreferences();
    if (!getSavedResult(currentGameId) && ticketTagEl) {
      ticketTagEl.textContent = preferences.fivePeriods
        ? "同一注 · 5 期"
        : "单式 · 一注";
    }
  });

  function confirmNextRound() {
    if (!nextRoundDialog || typeof nextRoundDialog.showModal !== "function") {
      return Promise.resolve(
        window.confirm(
          "上一张 5 期票还差第 5 期开奖。开始下一轮会生成新号码，旧票会保留为「上一张 5 期票」，仍可继续验奖。"
        )
      );
    }
    return new Promise((resolve) => {
      nextRoundResolver = resolve;
      nextRoundDialog.returnValue = "";
      nextRoundDialog.showModal();
    });
  }

  if (nextRoundDialog) {
    nextRoundConfirm.addEventListener("click", () => {
      nextRoundDialog.close("confirm");
    });
    nextRoundCancel.addEventListener("click", () => {
      nextRoundDialog.close("cancel");
    });
    nextRoundDialog.addEventListener("click", (event) => {
      if (event.target === nextRoundDialog) nextRoundDialog.close("cancel");
    });
    nextRoundDialog.addEventListener("close", () => {
      const resolve = nextRoundResolver;
      nextRoundResolver = null;
      if (resolve) resolve(nextRoundDialog.returnValue === "confirm");
    });
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const nextGame = tab.dataset.game;
      if (nextGame === currentGameId || inFlight) return;
      updateGameMeta(nextGame);
      showSavedOrIdle(nextGame);
      setActivity("");
    });
  });

  redrawButton.addEventListener("click", draw);
  verifyButton.addEventListener("click", verifyCurrentTicket);
  fivePeriodsInput.checked = preferences.fivePeriods;
  updateGameMeta(currentGameId);
  showSavedOrIdle(currentGameId);
  setActivity("");

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
