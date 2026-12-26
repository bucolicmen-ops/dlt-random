(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.DltCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DRAW_COUNT = 20;
  const POOL_NAMES = [
    "前区第 1 位",
    "前区第 2 位",
    "前区第 3 位",
    "前区第 4 位",
    "前区第 5 位",
    "后区第 1 位",
    "后区第 2 位",
  ];

  // These public JSON mirrors send Access-Control-Allow-Origin: * and are
  // refreshed from official draw data by their maintainers. The official
  // webapi.sporttery.cn endpoint does not send CORS headers to this site,
  // so a static PWA cannot read it directly.
  const SOURCES = [
    {
      id: "announcement",
      label: "公告核对镜像",
      repo: "https://github.com/dorgunsheep-cloud/dlt-pages",
      urls: [
        "https://raw.githubusercontent.com/dorgunsheep-cloud/dlt-pages/main/public/data/draws.json",
        "https://cdn.jsdelivr.net/gh/dorgunsheep-cloud/dlt-pages@main/public/data/draws.json",
      ],
      extract(payload) {
        return Array.isArray(payload) ? payload : null;
      },
      convert(row) {
        return {
          issue: row.issue,
          date: row.date,
          front: row.front,
          back: row.back,
        };
      },
    },
    {
      id: "musketeer",
      label: "每日开奖镜像",
      repo: "https://github.com/musketeer0/lottery-data",
      urls: [
        "https://raw.githubusercontent.com/musketeer0/lottery-data/main/lottery_data.json",
        "https://cdn.jsdelivr.net/gh/musketeer0/lottery-data@main/lottery_data.json",
      ],
      extract(payload) {
        return payload && payload.dlt && Array.isArray(payload.dlt.list)
          ? payload.dlt.list
          : null;
      },
      convert(row) {
        return {
          issue: row.q,
          date: row.d,
          front: row.f,
          back: row.b,
        };
      },
    },
    {
      id: "terry",
      label: "全量开奖镜像",
      repo: "https://github.com/terry2010/china-lottery-caipiao-data",
      urls: [
        "https://raw.githubusercontent.com/terry2010/china-lottery-caipiao-data/main/data/dlt.json",
        "https://cdn.jsdelivr.net/gh/terry2010/china-lottery-caipiao-data@main/data/dlt.json",
      ],
      extract(payload) {
        return payload && Array.isArray(payload.data) ? payload.data : null;
      },
      convert(row) {
        return {
          issue: row.issue,
          date: row.date,
          front: row.front,
          back: row.back,
        };
      },
    },
  ];

  function fail(message) {
    throw new Error(message);
  }

  function normalizeDraw(raw) {
    const issue = String(raw.issue ?? "").trim();
    const date = String(raw.date ?? "").trim();
    const front = raw.front.map(Number).sort((a, b) => a - b);
    const back = raw.back.map(Number).sort((a, b) => a - b);

    if (
      !/^\d{5}$/.test(issue) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(new Date(`${date}T00:00:00Z`).getTime())
    ) {
      fail("开奖数据的期号或日期格式无效");
    }
    if (
      front.length !== 5 ||
      new Set(front).size !== 5 ||
      front.some((n) => !Number.isInteger(n) || n < 1 || n > 35) ||
      back.length !== 2 ||
      new Set(back).size !== 2 ||
      back.some((n) => !Number.isInteger(n) || n < 1 || n > 12)
    ) {
      fail("开奖数据包含不合法号码");
    }

    return { issue, date, front, back };
  }

  function selectLatestDraws(rawRows, count = DRAW_COUNT) {
    if (!Array.isArray(rawRows) || rawRows.length < count) {
      fail(`开奖镜像不足 ${count} 期`);
    }

    const draws = rawRows
      .map(normalizeDraw)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || Number(b.issue) - Number(a.issue)
      )
      .slice(0, count);

    if (new Set(draws.map((draw) => draw.issue)).size !== count) {
      fail("开奖镜像中存在重复期号");
    }
    return draws;
  }

  function buildPools(draws) {
    if (!Array.isArray(draws) || draws.length === 0) {
      fail("没有可用于建池的开奖记录");
    }

    const counters = POOL_NAMES.map(() => new Map());
    for (const draw of draws) {
      draw.front.concat(draw.back).forEach((number, index) => {
        counters[index].set(number, (counters[index].get(number) || 0) + 1);
      });
    }

    return POOL_NAMES.map((name, index) => {
      const counts = Array.from(counters[index].entries()).sort(
        (a, b) => a[0] - b[0]
      );
      const pool = counts
        .filter(([, frequency]) => frequency >= 2)
        .map(([number]) => number);
      const removed = counts
        .filter(([, frequency]) => frequency === 1)
        .map(([number]) => number);

      if (pool.length === 0) fail(`“${name}”过滤后没有号码，停止生成`);
      return { name, counts, pool, removed };
    });
  }

  function secureRandomIndex(length) {
    if (!Number.isInteger(length) || length <= 0) fail("随机池长度无效");
    if (!globalThis.crypto || !globalThis.crypto.getRandomValues) {
      fail("当前浏览器不支持安全随机数");
    }

    // Rejection sampling removes the small modulo bias.
    const range = 0x100000000;
    const limit = Math.floor(range / length) * length;
    const buffer = new Uint32Array(1);
    do {
      globalThis.crypto.getRandomValues(buffer);
    } while (buffer[0] >= limit);
    return buffer[0] % length;
  }

  function pickTicket(pools, randomIndex = secureRandomIndex) {
    if (!Array.isArray(pools) || pools.length !== 7) {
      fail("需要前区 5 个池和后区 2 个池");
    }

    for (let attempt = 0; attempt < 10000; attempt += 1) {
      const picks = pools.map((poolObject) => {
        const index = randomIndex(poolObject.pool.length);
        if (!Number.isInteger(index) || index < 0 || index >= poolObject.pool.length) {
          fail("随机数超出随机池范围");
        }
        return poolObject.pool[index];
      });
      const front = picks.slice(0, 5).sort((a, b) => a - b);
      const back = picks.slice(5).sort((a, b) => a - b);
      if (new Set(front).size === 5 && new Set(back).size === 2) {
        return { front, back };
      }
    }
    fail("多次抽取仍未得到不重复的合法号码");
  }

  function formatTicket(ticket) {
    const pad = (number) => String(number).padStart(2, "0");
    return ticket.front.map(pad).join(" ") + "   " + ticket.back.map(pad).join(" ");
  }

  async function fetchJsonWithTimeout(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(
        `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`,
        {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        }
      );
      if (!response.ok) fail(`HTTP ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadSource(source) {
    let lastError = null;
    for (const url of source.urls) {
      try {
        const payload = await fetchJsonWithTimeout(url, 12000);
        const rows = source.extract(payload);
        if (!Array.isArray(rows)) fail("数据格式不符合预期");
        const draws = selectLatestDraws(rows.map(source.convert), DRAW_COUNT);
        return { source, draws, succeededUrl: url };
      } catch (error) {
        lastError = error;
      }
    }
    throw new Error(
      `${source.label}读取失败${lastError && lastError.message ? `：${lastError.message}` : ""}`
    );
  }

  function compareSameIssue(candidates) {
    const top = candidates[0];
    const issue = top.draws[0].issue;
    const matching = candidates.filter(
      (candidate) => candidate.draws[0].issue === issue
    );
    for (const candidate of matching.slice(1)) {
      const a = top.draws[0];
      const b = candidate.draws[0];
      if (
        a.date !== b.date ||
        a.front.join(",") !== b.front.join(",") ||
        a.back.join(",") !== b.back.join(",")
      ) {
        fail("不同镜像的最新一期号码不一致，请稍后重试");
      }
    }
  }

  async function fetchLatestDraws() {
    const settled = await Promise.allSettled([
      loadSource(SOURCES[0]),
      loadSource(SOURCES[1]),
    ]);
    let candidates = settled
      .filter((result) => result.status === "fulfilled")
      .map((result) => result.value);

    // Only pay for the 1.9 MB full-history mirror when both light mirrors fail.
    if (candidates.length === 0) {
      try {
        candidates = [await loadSource(SOURCES[2])];
      } catch (error) {
        fail("没有可用的开奖镜像，请检查网络后重试");
      }
    }

    candidates.sort((a, b) => {
      const byDate = b.draws[0].date.localeCompare(a.draws[0].date);
      if (byDate !== 0) return byDate;
      const byIssue = Number(b.draws[0].issue) - Number(a.draws[0].issue);
      if (byIssue !== 0) return byIssue;
      return SOURCES.indexOf(a.source) - SOURCES.indexOf(b.source);
    });
    compareSameIssue(candidates);

    const best = candidates[0];
    return {
      draws: best.draws,
      source: best.source,
      sourceUrl: best.succeededUrl,
      checkedSources: candidates.map((candidate) => candidate.source.label),
    };
  }

  async function generateTicket() {
    const feed = await fetchLatestDraws();
    const pools = buildPools(feed.draws);
    const ticket = pickTicket(pools);
    const formatted = formatTicket(ticket);
    return { ...feed, pools, ticket, formatted };
  }

  return {
    DRAW_COUNT,
    POOL_NAMES,
    SOURCES,
    normalizeDraw,
    selectLatestDraws,
    buildPools,
    secureRandomIndex,
    pickTicket,
    formatTicket,
    loadSource,
    fetchLatestDraws,
    generateTicket,
  };
});
