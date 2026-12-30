(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.DltCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DRAW_COUNT = 20;
  const RANGE_DRAW_COUNT = 100;
  const RULE_VERSION = "2026-12-29.1";
  const MIRROR_GRACE_MS = 1200;
  const FIVE_PERIOD_COUNT = 5;
  const FIVE_PERIOD_UNLOCK_AFTER = 4;
  const PRIZE_NAMES = [
    "一等奖",
    "二等奖",
    "三等奖",
    "四等奖",
    "五等奖",
    "六等奖",
    "七等奖",
    "八等奖",
    "九等奖",
  ];

  // Public JSON mirrors that send Access-Control-Allow-Origin: *. The
  // official webapi.sporttery.cn endpoint does not send CORS headers to this
  // site, so a static PWA cannot read it directly.
  const DLT_SOURCES = [
    {
      id: "dlt-announcement",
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
      id: "dlt-musketeer",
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
      id: "dlt-terry",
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

  const SSQ_SOURCES = [
    {
      id: "ssq-xbsheng",
      label: "近期开奖镜像",
      repo: "https://github.com/xbsheng/lottery",
      urls: [
        "https://raw.githubusercontent.com/xbsheng/lottery/data/data/ssq.json",
        "https://cdn.jsdelivr.net/gh/xbsheng/lottery@data/data/ssq.json",
      ],
      extract(payload) {
        return Array.isArray(payload) ? payload : null;
      },
      convert(row) {
        return {
          issue: row.issue,
          date: row.date,
          front: row.balls,
          back: row.special,
        };
      },
    },
    {
      id: "ssq-terry",
      label: "全量开奖镜像",
      repo: "https://github.com/terry2010/china-lottery-caipiao-data",
      urls: [
        "https://raw.githubusercontent.com/terry2010/china-lottery-caipiao-data/main/data/ssq.json",
        "https://cdn.jsdelivr.net/gh/terry2010/china-lottery-caipiao-data@main/data/ssq.json",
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
    {
      id: "ssq-musketeer",
      label: "每日开奖镜像",
      repo: "https://github.com/musketeer0/lottery-data",
      urls: [
        "https://raw.githubusercontent.com/musketeer0/lottery-data/main/lottery_data.json",
        "https://cdn.jsdelivr.net/gh/musketeer0/lottery-data@main/lottery_data.json",
      ],
      extract(payload) {
        return payload && payload.ssq && Array.isArray(payload.ssq.list)
          ? payload.ssq.list
          : null;
      },
      convert(row) {
        return {
          issue: row.q,
          date: row.d,
          front: row.f,
          back: Array.isArray(row.b) ? row.b : [row.b],
        };
      },
    },
  ];

  const GAMES = {
    dlt: {
      id: "dlt",
      name: "大乐透",
      eyebrow: "超级大乐透",
      frontLabel: "前区",
      backLabel: "后区",
      frontCount: 5,
      backCount: 2,
      frontMax: 35,
      backMax: 12,
      overline: "前区 5 个 · 后区 2 个",
      officialUrl: "https://www.lottery.gov.cn/kj/kjlb.html?dlt",
      keepSingletonsAt: [1, 2, 3],
      dynamicRangeAt: [1, 3],
      rangeDrawCount: 100,
      rangeCoveragePercent: 60,
      primarySourceCount: 2,
      poolNames: [
        "前区第 1 位",
        "前区第 2 位",
        "前区第 3 位",
        "前区第 4 位",
        "前区第 5 位",
        "后区第 1 位",
        "后区第 2 位",
      ],
      sources: DLT_SOURCES,
    },
    ssq: {
      id: "ssq",
      name: "双色球",
      eyebrow: "福彩双色球",
      frontLabel: "红球",
      backLabel: "蓝球",
      frontCount: 6,
      backCount: 1,
      frontMax: 33,
      backMax: 16,
      overline: "红球 6 个 · 蓝球 1 个",
      officialUrl: "https://www.cwl.gov.cn/ygkj/wqkjgg/ssq/",
      rangeOnly: true,
      dynamicRanges: true,
      rangeDrawCount: 20,
      rangeCoveragePercent: 65,
      primarySourceCount: 2,
      poolNames: [
        "红球第 1 位",
        "红球第 2 位",
        "红球第 3 位",
        "红球第 4 位",
        "红球第 5 位",
        "红球第 6 位",
        "蓝球",
      ],
      sources: SSQ_SOURCES,
    },
  };

  const SINA_API = "https://mix.lottery.sina.com.cn/gateway/index/entry";
  const SINA_LOTTO_TYPE = {
    dlt: 201,
    ssq: 101,
  };
  const SINA_SOURCE = {
    id: "sina",
    label: "新浪开奖数据",
    repo: "https://lottery.sina.com.cn/",
  };

  function fail(message) {
    throw new Error(message);
  }

  function resolveGame(game) {
    if (typeof game === "string") {
      return GAMES[game] || fail("不支持的彩种");
    }
    if (game && GAMES[game.id]) return game;
    return GAMES.dlt;
  }

  function getRuleSnapshot(gameInput = GAMES.dlt) {
    const game = resolveGame(gameInput);
    return {
      version: RULE_VERSION,
      rangeOnly: Boolean(game.rangeOnly),
      dynamicRanges: Boolean(game.dynamicRanges),
      rangeDrawCount: game.rangeDrawCount || RANGE_DRAW_COUNT,
      rangeCoveragePercent: game.rangeCoveragePercent || 60,
      dynamicRangeAt: [...(game.dynamicRangeAt || [])],
      keepSingletonsAt: [...(game.keepSingletonsAt || [])],
    };
  }

  function validateDraw(draw, game) {
    return (
      draw.front.length === game.frontCount &&
      new Set(draw.front).size === game.frontCount &&
      draw.front.every((n) => Number.isInteger(n) && n >= 1 && n <= game.frontMax) &&
      draw.back.length === game.backCount &&
      new Set(draw.back).size === game.backCount &&
      draw.back.every((n) => Number.isInteger(n) && n >= 1 && n <= game.backMax)
    );
  }

  function normalizeDraw(raw, gameInput = GAMES.dlt) {
    const game = resolveGame(gameInput);
    const issue = String(raw.issue ?? "").trim();
    const date = String(raw.date ?? "").trim();
    const front = raw.front.map(Number).sort((a, b) => a - b);
    const back = raw.back.map(Number).sort((a, b) => a - b);

    if (
      !/^\d{5,7}$/.test(issue) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(new Date(`${date}T00:00:00Z`).getTime())
    ) {
      fail("开奖数据的期号或日期格式无效");
    }
    if (!validateDraw({ front, back }, game)) {
      fail("开奖数据包含不合法号码");
    }

    return { issue, date, front, back };
  }

  function issueSequenceParts(issue) {
    const value = String(issue);
    if (/^\d{5}$/.test(value)) {
      return { year: Number(value.slice(0, 2)), sequence: Number(value.slice(2)) };
    }
    if (/^\d{7}$/.test(value)) {
      return { year: Number(value.slice(0, 4)), sequence: Number(value.slice(4)) };
    }
    return null;
  }

  function assertChronologicalIssues(draws) {
    for (let index = 0; index < draws.length - 1; index += 1) {
      const newer = issueSequenceParts(draws[index].issue);
      const older = issueSequenceParts(draws[index + 1].issue);
      if (!newer || !older) fail("开奖期号格式无效");
      if (newer.year === older.year) {
        if (newer.sequence - older.sequence !== 1) {
          fail("开奖期号不连续");
        }
      } else if (newer.year !== older.year + 1) {
        fail("开奖期号跨年顺序异常");
      }
    }
  }

  function selectLatestDraws(rawRows, count = DRAW_COUNT, gameInput = GAMES.dlt) {
    const game = resolveGame(gameInput);
    if (!Array.isArray(rawRows) || rawRows.length < count) {
      fail(`开奖镜像不足 ${count} 期`);
    }

    const draws = rawRows
      .map((row) => normalizeDraw(row, game))
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || Number(b.issue) - Number(a.issue)
      )
      .slice(0, count);

    if (new Set(draws.map((draw) => draw.issue)).size !== count) {
      fail("开奖镜像中存在重复期号");
    }
    if (new Set(draws.map((draw) => draw.date)).size !== count) {
      fail("开奖镜像中存在重复开奖日期");
    }
    assertChronologicalIssues(draws);
    return draws;
  }

  function chooseDynamicRange(counter, total, maxNumber, targetPercent = 60) {
    let best = null;
    for (let min = 1; min <= maxNumber; min += 1) {
      let hits = 0;
      for (let max = min; max <= maxNumber; max += 1) {
        hits += counter.get(max) || 0;
        const deviation = Math.abs(hits * 100 - total * targetPercent);
        const width = max - min + 1;
        if (
          !best ||
          deviation < best.deviation ||
          (deviation === best.deviation &&
            (width < best.width ||
              (width === best.width && min < best.min)))
        ) {
          best = { min, max, hits, deviation, width };
        }
      }
    }
    if (!best) fail("无法根据最近开奖数据计算号码范围");
    return {
      min: best.min,
      max: best.max,
      hits: best.hits,
      total,
      percent: Math.round((best.hits / total) * 100),
    };
  }

  function buildPools(draws, gameInput = GAMES.dlt, rangeDraws = draws) {
    const game = resolveGame(gameInput);
    if (!Array.isArray(draws) || draws.length === 0) {
      fail("没有可用于建池的开奖记录");
    }

    const counters = game.poolNames.map(() => new Map());
    for (const draw of draws) {
      draw.front.concat(draw.back).forEach((number, index) => {
        counters[index].set(number, (counters[index].get(number) || 0) + 1);
      });
    }

    const needsDynamicRanges =
      Boolean(game.dynamicRanges) || (game.dynamicRangeAt || []).length > 0;
    let rangeCounters = counters;
    let rangeTotal = draws.length;
    if (needsDynamicRanges && rangeDraws !== draws) {
      if (!Array.isArray(rangeDraws) || rangeDraws.length === 0) {
        fail("没有可用于计算号码范围的开奖记录");
      }
      rangeCounters = game.poolNames.map(() => new Map());
      for (const draw of rangeDraws) {
        draw.front.concat(draw.back).forEach((number, index) => {
          rangeCounters[index].set(
            number,
            (rangeCounters[index].get(number) || 0) + 1
          );
        });
      }
      rangeTotal = rangeDraws.length;
    }

    if (game.rangeOnly) {
      const ranges = game.dynamicRanges
        ? rangeCounters.map((counter, index) =>
            chooseDynamicRange(
              counter,
              rangeTotal,
              index < game.frontCount ? game.frontMax : game.backMax,
              game.rangeCoveragePercent || 60
            )
          )
        : game.allowedRanges || [];
      return game.poolNames.map((name, index) => {
        const range = ranges[index];
        if (!range) fail(`“${name}”没有号码范围，停止生成`);
        const pool = [];
        for (let number = range.min; number <= range.max; number += 1) {
          pool.push(number);
        }
        if (pool.length === 0) fail(`“${name}”号码范围为空，停止生成`);
        return { name, pool, range, rangeOnly: true };
      });
    }

    return game.poolNames.map((name, index) => {
      const counts = Array.from(counters[index].entries()).sort(
        (a, b) => a[0] - b[0]
      );
      const keepSingletons = (game.keepSingletonsAt || []).includes(index);
      const basePool = keepSingletons
        ? counts.map(([number]) => number)
        : counts
            .filter(([, frequency]) => frequency >= 2)
            .map(([number]) => number);
      const range = (game.dynamicRangeAt || []).includes(index)
        ? chooseDynamicRange(
            rangeCounters[index],
            rangeTotal,
            index < game.frontCount ? game.frontMax : game.backMax,
            game.rangeCoveragePercent || 60
          )
        : (game.allowedRanges || [])[index] || null;
      const pool = range
        ? basePool.filter(
            (number) => number >= range.min && number <= range.max
          )
        : basePool;
      const removedByFrequency = keepSingletons
        ? []
        : counts
            .filter(([, frequency]) => frequency === 1)
            .map(([number]) => number);
      const removedByRange = range
        ? counts
            .map(([number]) => number)
            .filter((number) => number < range.min || number > range.max)
        : [];
      const removed = Array.from(
        new Set(removedByFrequency.concat(removedByRange))
      ).sort((a, b) => a - b);

      if (pool.length === 0) fail(`“${name}”过滤后没有号码，停止生成`);
      return {
        name,
        counts,
        pool,
        removed,
        removedByFrequency,
        removedByRange,
        keepSingletons,
        range,
      };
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

  function pickTicket(
    pools,
    randomIndex = secureRandomIndex,
    gameInput = GAMES.dlt
  ) {
    const game = resolveGame(gameInput);
    if (!Array.isArray(pools) || pools.length !== game.poolNames.length) {
      fail(`需要 ${game.poolNames.length} 个位置池`);
    }

    for (let attempt = 0; attempt < 10000; attempt += 1) {
      const picks = pools.map((poolObject) => {
        const index = randomIndex(poolObject.pool.length);
        if (
          !Number.isInteger(index) ||
          index < 0 ||
          index >= poolObject.pool.length
        ) {
          fail("随机数超出随机池范围");
        }
        return poolObject.pool[index];
      });
      const front = picks.slice(0, game.frontCount).sort((a, b) => a - b);
      const back = picks.slice(game.frontCount).sort((a, b) => a - b);
      if (
        new Set(front).size === game.frontCount &&
        new Set(back).size === game.backCount
      ) {
        return { front, back };
      }
    }
    fail("多次抽取仍未得到不重复的合法号码");
  }

  function formatTicket(ticket) {
    const pad = (number) => String(number).padStart(2, "0");
    return ticket.front.map(pad).join(" ") + "   " + ticket.back.map(pad).join(" ");
  }

  function dltPrize(frontHits, backHits) {
    const f = frontHits;
    const b = backHits;
    if (f === 5 && b === 2) return "一等奖";
    if (f === 5 && b === 1) return "二等奖";
    if ((f === 5 && b === 0) || (f === 4 && b === 2)) return "三等奖";
    if (f === 4 && b === 1) return "四等奖";
    if ((f === 4 && b === 0) || (f === 3 && b === 2)) return "五等奖";
    if ((f === 3 && b === 1) || (f === 2 && b === 2)) return "六等奖";
    if (
      (f === 3 && b === 0) ||
      (f === 2 && b === 1) ||
      (f === 1 && b === 2) ||
      (f === 0 && b === 2)
    ) {
      return "七等奖";
    }
    return null;
  }

  function ssqPrize(redHits, blueHits) {
    const r = redHits;
    const b = blueHits;
    if (r === 6 && b === 1) return "一等奖";
    if (r === 6 && b === 0) return "二等奖";
    if (r === 5 && b === 1) return "三等奖";
    if ((r === 5 && b === 0) || (r === 4 && b === 1)) return "四等奖";
    if ((r === 4 && b === 0) || (r === 3 && b === 1)) return "五等奖";
    if (b === 1) return "六等奖";
    return null;
  }

  function verifyTicket(ticket, draw, gameInput = "dlt") {
    const game = resolveGame(gameInput);
    const frontSet = new Set(draw.front);
    const backSet = new Set(draw.back);
    const frontMatches = ticket.front
      .filter((number) => frontSet.has(number))
      .sort((a, b) => a - b);
    const backMatches = ticket.back
      .filter((number) => backSet.has(number))
      .sort((a, b) => a - b);
    const frontHits = frontMatches.length;
    const backHits = backMatches.length;
    const prizeLabel =
      game.id === "dlt"
        ? dltPrize(frontHits, backHits)
        : ssqPrize(frontHits, backHits);
    return {
      frontHits,
      backHits,
      frontMatches,
      backMatches,
      prizeLabel,
      prizeLevel: prizeLabel ? PRIZE_NAMES.indexOf(prizeLabel) + 1 : null,
      isWinner: Boolean(prizeLabel),
    };
  }

  // A five-period ticket is bought for all five draws upfront. Once the first
  // four draws have been verified, the fifth is already paid for, so a new
  // round may begin before that last draw happens.
  function verifiedPeriodCount(result) {
    const rows = result && result.periodCheck && result.periodCheck.rows;
    return Array.isArray(rows) ? Math.min(rows.length, FIVE_PERIOD_COUNT) : 0;
  }

  function isFivePeriodLocked(result) {
    return Boolean(
      result &&
        result.periods === FIVE_PERIOD_COUNT &&
        verifiedPeriodCount(result) < FIVE_PERIOD_UNLOCK_AFTER
    );
  }

  function isFivePeriodReadyForNextRound(result) {
    return Boolean(
      result &&
        result.periods === FIVE_PERIOD_COUNT &&
        verifiedPeriodCount(result) === FIVE_PERIOD_UNLOCK_AFTER
    );
  }

  function requestJsonp(url, timeoutMs = 12000) {
    return new Promise((resolve, reject) => {
      if (typeof document === "undefined") {
        reject(new Error("当前环境不支持 JSONP"));
        return;
      }

      const callbackName =
        "__lottery_jsonp_" +
        Date.now().toString(36) +
        "_" +
        Math.random().toString(36).slice(2);
      const script = document.createElement("script");
      let settled = false;

      function cleanup() {
        clearTimeout(timer);
        try {
          delete window[callbackName];
        } catch (error) {
          window[callbackName] = undefined;
        }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("新浪开奖数据请求超时"));
      }, timeoutMs);

      window[callbackName] = function (payload) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(payload);
      };
      script.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("新浪开奖数据请求失败"));
      };
      script.src =
        url +
        (url.includes("?") ? "&" : "?") +
        "callback=" +
        encodeURIComponent(callbackName);
      document.head.appendChild(script);
    });
  }

  function readSinaPrizeAmounts(detail) {
    const amounts = {};
    const list =
      detail && Array.isArray(detail.prizeList) ? detail.prizeList : [];
    for (const prize of list) {
      const level = PRIZE_NAMES.indexOf(String(prize.prizeDesc || "").trim()) + 1;
      const amount = Number(String(prize.prizeMoney ?? "").replace(/,/g, ""));
      if (level > 0 && Number.isFinite(amount) && amount > 0) {
        amounts[level] = amount;
      }
    }
    return amounts;
  }

  function sinaRecordToDraw(record, game) {
    if (
      !record ||
      !Array.isArray(record.redResults) ||
      !Array.isArray(record.blueResults)
    ) {
      fail("新浪开奖数据格式异常");
    }
    return normalizeDraw(
      {
        issue: record.issueNo,
        date: String(record.openTime || "").slice(0, 10),
        front: record.redResults.map(Number),
        back: record.blueResults.map(Number),
      },
      game
    );
  }

  function parseSinaList(payload, gameInput = "dlt") {
    const game = resolveGame(gameInput);
    const rows =
      payload && payload.result && Array.isArray(payload.result.data)
        ? payload.result.data
        : null;
    if (!rows || rows.length === 0) {
      fail("新浪开奖数据格式异常");
    }
    const draws = rows
      .map((record) => sinaRecordToDraw(record, game))
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || Number(b.issue) - Number(a.issue)
      );
    if (new Set(draws.map((draw) => draw.issue)).size !== draws.length) {
      fail("新浪开奖数据中存在重复期号");
    }
    return draws;
  }

  function parseSinaLatestList(payload, gameInput = "dlt") {
    return parseSinaList(payload, gameInput)[0];
  }

  async function fetchSinaRecent(gameInput = "dlt", count = DRAW_COUNT) {
    const game = resolveGame(gameInput);
    const lottoType = SINA_LOTTO_TYPE[game.id];
    if (!lottoType) fail("不支持的彩种");
    const base =
      `${SINA_API}?format=json&__caller__=wap&__version__=1.0.0` +
      "&__verno__=10000&dpc=1";
    const listUrl =
      `${base}&cat1=gameOpenList&lottoType=${lottoType}` +
      `&paginationType=1&page=1&pageSize=${Math.max(30, count)}&_=${Date.now()}`;
    const draws = parseSinaList(await requestJsonp(listUrl, 12000), game).slice(
      0,
      count
    );
    if (draws.length < count) fail(`新浪开奖数据不足 ${count} 期`);
    return {
      game,
      draws,
      source: SINA_SOURCE,
      succeededUrl: listUrl,
      checkedSources: [SINA_SOURCE.label],
    };
  }

  async function fetchSinaLatest(gameInput = "dlt") {
    const game = resolveGame(gameInput);
    const lottoType = SINA_LOTTO_TYPE[game.id];
    if (!lottoType) fail("不支持的彩种");
    const base =
      `${SINA_API}?format=json&__caller__=wap&__version__=1.0.0` +
      "&__verno__=10000&dpc=1";
    const listUrl =
      `${base}&cat1=gameOpenList&lottoType=${lottoType}` +
      `&paginationType=1&page=1&pageSize=1&_=${Date.now()}`;
    const latest = parseSinaLatestList(await requestJsonp(listUrl, 12000), game);

    let detail = null;
    try {
      const detailUrl =
        `${base}&cat1=gameOpenInfo&lottoType=${lottoType}` +
        `&issueNo=${encodeURIComponent(latest.issue)}&_=${Date.now()}`;
      const detailPayload = await requestJsonp(detailUrl, 12000);
      detail =
        detailPayload &&
        detailPayload.result &&
        detailPayload.result.data
          ? detailPayload.result.data
          : null;
    } catch (error) {
      // The list already gave us valid draw numbers; prize details can wait.
    }

    let draw = latest;
    if (detail) {
      try {
        const detailDraw = sinaRecordToDraw(detail, game);
        if (detailDraw.issue === latest.issue) draw = detailDraw;
      } catch (error) {
        // Keep the valid draw from the list.
      }
    }
    return { draw, prizeAmounts: readSinaPrizeAmounts(detail) };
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

  async function loadSource(source, gameInput = GAMES.dlt, count = DRAW_COUNT) {
    const game = resolveGame(gameInput);
    let lastError = null;
    for (const url of source.urls) {
      try {
        const payload = await fetchJsonWithTimeout(url, 12000);
        const rows = source.extract(payload);
        if (!Array.isArray(rows)) fail("数据格式不符合预期");
        const draws = selectLatestDraws(
          rows.map(source.convert),
          count,
          game
        );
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

  async function fetchLatestDraws(gameInput = "dlt", count = DRAW_COUNT) {
    const game = resolveGame(gameInput);
    const primary = game.sources.slice(0, game.primarySourceCount);
    let candidates = [];
    const tasks = [
      fetchSinaRecent(game, count),
      ...primary.map((source) => loadSource(source, game, count)),
    ];
    const tracked = tasks.map((task) =>
      task.then((candidate) => {
        candidates.push(candidate);
        return candidate;
      })
    );
    const settled = Promise.allSettled(tracked);

    // Wait for the first successful primary source, or for every primary
    // source to fail. This prevents one slow mirror from blocking the draw.
    await new Promise((resolve) => {
      let finished = false;
      let rejected = 0;
      tracked.forEach((task) => {
        task.then(
          () => {
            if (!finished) {
              finished = true;
              resolve();
            }
          },
          () => {
            rejected += 1;
            if (!finished && rejected === tracked.length) {
              finished = true;
              resolve();
            }
          }
        );
      });
    });

    if (candidates.length > 0) {
      // Let already-running mirrors finish briefly so the latest issue can
      // still be cross-checked, but do not wait indefinitely for them.
      await Promise.race([
        settled,
        new Promise((resolve) => setTimeout(resolve, MIRROR_GRACE_MS)),
      ]);
    } else {
      // Only load the remaining (usually larger) mirrors when all primaries fail.
      for (const source of game.sources.slice(game.primarySourceCount)) {
        try {
          candidates = [await loadSource(source, game, count)];
          break;
        } catch (error) {
          // Try the next fallback.
        }
      }
      if (candidates.length === 0) {
        fail("没有可用的开奖镜像，请检查网络后重试");
      }
    }

    candidates.sort((a, b) => {
      const byDate = b.draws[0].date.localeCompare(a.draws[0].date);
      if (byDate !== 0) return byDate;
      const byIssue = Number(b.draws[0].issue) - Number(a.draws[0].issue);
      if (byIssue !== 0) return byIssue;
      const aIndex = a.source === SINA_SOURCE ? -1 : game.sources.indexOf(a.source);
      const bIndex = b.source === SINA_SOURCE ? -1 : game.sources.indexOf(b.source);
      return aIndex - bIndex;
    });
    compareSameIssue(candidates);

    const best = candidates[0];
    const matchingLabels = candidates
      .filter(
        (candidate) => candidate.draws[0].issue === best.draws[0].issue
      )
      .map((candidate) => candidate.source.label);
    return {
      game,
      draws: best.draws,
      source: best.source,
      sourceUrl: best.succeededUrl,
      checkedSources: matchingLabels,
    };
  }

  async function generateTicket(gameInput = "dlt") {
    const game = resolveGame(gameInput);
    const history = await fetchLatestDraws(
      gameInput,
      game.rangeDrawCount || RANGE_DRAW_COUNT
    );
    const draws = history.draws.slice(0, DRAW_COUNT);
    const pools = buildPools(draws, game, history.draws);
    const ticket = pickTicket(pools, secureRandomIndex, game);
    const formatted = formatTicket(ticket);
    return {
      ...history,
      draws,
      rangeDraws: history.draws,
      rangeOnly: Boolean(game.rangeOnly),
      dynamicRanges: Boolean(game.dynamicRanges),
      ruleSnapshot: getRuleSnapshot(game),
      pools,
      ticket,
      formatted,
    };
  }

  return {
    DRAW_COUNT,
    RANGE_DRAW_COUNT,
    RULE_VERSION,
    FIVE_PERIOD_COUNT,
    FIVE_PERIOD_UNLOCK_AFTER,
    GAMES,
    getRuleSnapshot,
    normalizeDraw,
    selectLatestDraws,
    buildPools,
    secureRandomIndex,
    pickTicket,
    formatTicket,
    dltPrize,
    ssqPrize,
    verifyTicket,
    verifiedPeriodCount,
    isFivePeriodLocked,
    isFivePeriodReadyForNextRound,
    parseSinaList,
    parseSinaLatestList,
    readSinaPrizeAmounts,
    fetchSinaRecent,
    fetchSinaLatest,
    loadSource,
    fetchLatestDraws,
    generateTicket,
  };
});
