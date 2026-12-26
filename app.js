(function () {
  "use strict";

  const core = window.DltCore;
  const numberEl = document.getElementById("number");
  const statusEl = document.getElementById("status");
  const redrawButton = document.getElementById("redraw");
  const basisContent = document.getElementById("basis-content");

  let inFlight = false;
  let lastFetchAt = 0;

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
    redrawButton.textContent = busy ? "读取中…" : "再抽一注";
    numberEl.setAttribute("aria-busy", String(busy));
  }

  function renderTicket(result) {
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
      `前区 ${frontText}，后区 ${backText}`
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
    addLink(
      sourceLine,
      "https://www.lottery.gov.cn/kj/kjlb.html?dlt",
      "中国体彩网"
    );
    sourceLine.append("为准。");
    fragment.appendChild(sourceLine);

    const method = document.createElement("p");
    method.textContent =
      `使用第 ${oldest.issue}–${latest.issue} 期（共 ${result.draws.length} 期）。` +
      "先按号码升序分位，再对每个位置单独计数；只保留出现至少 2 次的号码，出现 1 次的剔除。" +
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

  async function draw() {
    if (inFlight) return;
    setBusy(true);
    statusEl.classList.remove("is-error");
    statusEl.textContent = "正在核验最新 20 期开奖数据…";
    setNumber("正在读取…", "placeholder");

    try {
      const result = await core.generateTicket();
      renderTicket(result);
      renderBasis(result);
      lastFetchAt = Date.now();
      const latest = result.draws[0];
      statusEl.textContent =
        "第 " + latest.issue + " 期 · " + latest.date + " · 公开镜像";
    } catch (error) {
      console.error(error);
      statusEl.classList.add("is-error");
      statusEl.textContent =
        "获取失败：" +
        ((error && error.message) || "请检查网络") +
        "，请点「再抽一注」重试";
      setNumber("获取失败", "placeholder");
      basisContent.replaceChildren();
    } finally {
      setBusy(false);
    }
  }

  redrawButton.addEventListener("click", draw);
  draw();

  // When an installed iPhone web app resumes after a while, fetch again so
  // "open it" still means "latest 20 draws" even if iOS kept the page alive.
  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      !inFlight &&
      lastFetchAt &&
      Date.now() - lastFetchAt > 5 * 60 * 1000
    ) {
      draw();
    }
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
