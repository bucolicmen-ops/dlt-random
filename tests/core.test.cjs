const test = require("node:test");
const assert = require("node:assert/strict");

const core = require("../core.js");
const dltRows = require("./official-latest-20.json");
const ssqRows = require("./official-ssq-latest-20.json");
const dltLatest100Rows = require("./official-dlt-latest-100.json");
const ssqLatest100Rows = require("./official-ssq-latest-100.json");

const DLT = core.GAMES.dlt;
const SSQ = core.GAMES.ssq;

function fromOfficialDlt(rows) {
  return rows.map((row) => {
    const numbers = row.lotteryDrawResult.split(" ").map(Number);
    return {
      issue: row.lotteryDrawNum,
      date: row.lotteryDrawTime,
      front: numbers.slice(0, 5),
      back: numbers.slice(5),
    };
  });
}

const dltHistory = core.selectLatestDraws(
  fromOfficialDlt(dltLatest100Rows),
  100,
  DLT
);
const ssqHistory = core.selectLatestDraws(
  ssqLatest100Rows.slice().reverse(),
  100,
  SSQ
);

test("DLT selects exactly the latest 20 draws", () => {
  const draws = core.selectLatestDraws(
    fromOfficialDlt(dltRows).reverse(),
    20,
    DLT
  );
  assert.equal(draws.length, 20);
  assert.equal(draws[0].issue, "26147");
  assert.equal(draws.at(-1).issue, "26128");
  assert.deepEqual(draws[0].front, [2, 17, 18, 23, 32]);
  assert.deepEqual(draws[0].back, [5, 12]);
});

test("DLT derives P2/P4 60% ranges from the latest 100 draws", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(fromOfficialDlt(dltRows), 20, DLT),
    DLT,
    dltHistory
  );
  assert.deepEqual(
    pools.map((pool) => pool.pool),
    [
      [1, 2, 3, 13],
      [11, 12, 13, 15, 16, 17, 23],
      [6, 8, 10, 11, 12, 14, 15, 16, 17, 18, 20, 21, 24, 25, 28],
      [23, 24, 25, 26, 27, 28, 29, 30, 31],
      [29, 31, 32, 33, 34, 35],
      [1, 2, 3, 4, 5, 6, 9],
      [5, 8, 9, 10, 11, 12],
    ]
  );
  assert.deepEqual(
    pools.map((pool) => pool.keepSingletons),
    [false, true, true, true, false, false, false]
  );
  assert.deepEqual(
    pools.map((pool) => pool.range),
    [
      null,
      { min: 10, max: 23, hits: 60, total: 100, percent: 60 },
      null,
      { min: 23, max: 33, hits: 60, total: 100, percent: 60 },
      null,
      null,
      null,
    ]
  );
  assert.deepEqual(
    pools.map((pool) => pool.removedByFrequency),
    [
      [4, 5, 10, 11],
      [],
      [],
      [],
      [19, 25, 26, 27, 28],
      [7, 8],
      [4, 6, 7],
    ]
  );
  assert.deepEqual(
    pools.map((pool) => pool.removedByRange),
    [
      [],
      [2, 4, 6, 7, 8, 9],
      [],
      [17, 18, 19, 21],
      [],
      [],
      [],
    ]
  );
  for (const pool of pools) {
    assert.equal(
      pool.counts.reduce((sum, [, frequency]) => sum + frequency, 0),
      20
    );
    assert.ok(pool.pool.every((number) => pool.counts.some(([value]) => value === number)));
    if (pool.range) {
      assert.ok(
        pool.pool.every(
          (number) => number >= pool.range.min && number <= pool.range.max
        )
      );
    }
  }
});

test("DLT draws, sorts and formats with three spaces", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(fromOfficialDlt(dltRows), 20, DLT),
    DLT,
    dltHistory
  );
  const choices = [0, 6, 11, 7, 5, 6, 5];
  let index = 0;
  const ticket = core.pickTicket(pools, () => choices[index++], DLT);
  assert.equal(index, 7);
  assert.deepEqual(ticket.front, [1, 21, 23, 30, 35]);
  assert.deepEqual(ticket.back, [9, 12]);
  assert.equal(core.formatTicket(ticket), "01 21 23 30 35   09 12");
});

test("DLT rejects the whole attempt when front picks collide", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(fromOfficialDlt(dltRows), 20, DLT),
    DLT,
    dltHistory
  );
  const choices = [
    3, 2, 0, 0, 0, 0, 0, // first attempt: positions 1 and 2 both pick 13
    0, 6, 11, 7, 5, 6, 5, // second attempt: 01 21 23 30 35 + 09 12
  ];
  let index = 0;
  const ticket = core.pickTicket(pools, () => choices[index++], DLT);
  assert.equal(index, 14);
  assert.deepEqual(ticket.front, [1, 21, 23, 30, 35]);
  assert.deepEqual(ticket.back, [9, 12]);
  assert.equal(core.formatTicket(ticket), "01 21 23 30 35   09 12");
});

test("SSQ selects the latest 20 official draws", () => {
  const draws = core.selectLatestDraws(ssqRows.slice().reverse(), 20, SSQ);
  assert.equal(draws.length, 20);
  assert.equal(draws[0].issue, "2026148");
  assert.equal(draws[0].date, "2026-12-24");
  assert.deepEqual(draws[0].front, [4, 13, 19, 22, 23, 29]);
  assert.deepEqual(draws[0].back, [13]);
  assert.equal(draws.at(-1).issue, "2026129");
});

test("SSQ derives 60% ranges from the latest 100 and fills their intervals", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(ssqRows.slice().reverse(), 20, SSQ),
    SSQ,
    ssqHistory
  );
  assert.deepEqual(
    pools.map((pool) => pool.pool),
    [
      [3, 4, 5, 6, 7, 8, 9, 10],
      [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
      [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27],
      [17, 18, 19, 20, 21, 22, 23, 24, 25, 26],
      [20, 21, 22, 23, 24, 25, 26, 27, 28],
      [24, 25, 26, 27, 28, 29, 30, 31],
      [4, 5, 6, 7, 8, 9, 10, 11, 12],
    ]
  );
  assert.ok(pools.every((pool) => pool.rangeOnly));
  assert.deepEqual(
    pools.map((pool) => pool.range),
    [
      { min: 3, max: 10, hits: 60, total: 100, percent: 60 },
      { min: 7, max: 18, hits: 60, total: 100, percent: 60 },
      { min: 14, max: 27, hits: 60, total: 100, percent: 60 },
      { min: 17, max: 26, hits: 60, total: 100, percent: 60 },
      { min: 20, max: 28, hits: 60, total: 100, percent: 60 },
      { min: 24, max: 31, hits: 61, total: 100, percent: 61 },
      { min: 4, max: 12, hits: 60, total: 100, percent: 60 },
    ]
  );
  assert.equal(pools.length, 7);
  assert.equal(pools[6].name, "蓝球");
  for (const pool of pools) {
    assert.deepEqual(
      pool.pool,
      Array.from(
        { length: pool.range.max - pool.range.min + 1 },
        (_, index) => pool.range.min + index
      )
    );
  }
});

test("SSQ draws six reds and one blue, formats correctly", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(ssqRows.slice().reverse(), 20, SSQ),
    SSQ,
    ssqHistory
  );
  const ticket = core.pickTicket(pools, (length) => length - 1, SSQ);
  assert.deepEqual(ticket.front, [10, 18, 26, 27, 28, 31]);
  assert.deepEqual(ticket.back, [12]);
  assert.equal(core.formatTicket(ticket), "10 18 26 27 28 31   12");
});

test("SSQ rejects the whole attempt when red picks collide", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(ssqRows.slice().reverse(), 20, SSQ),
    SSQ,
    ssqHistory
  );
  const choices = [
    4, 0, 0, 0, 0, 0, 0, // first attempt: P1 and P2 both pick 7
    0, 0, 0, 0, 0, 0, 0, // second attempt: 03 07 14 17 20 24 + 04
  ];
  let index = 0;
  const ticket = core.pickTicket(pools, () => choices[index++], SSQ);
  assert.equal(index, 14);
  assert.deepEqual(ticket.front, [3, 7, 14, 17, 20, 24]);
  assert.deepEqual(ticket.back, [4]);
  assert.equal(core.formatTicket(ticket), "03 07 14 17 20 24   04");
});

test("both games: 500 random draws are valid and match the requested format", () => {
  for (const [game, rows] of [
    [DLT, fromOfficialDlt(dltRows)],
    [SSQ, ssqRows.slice().reverse()],
  ]) {
    const history = game === DLT ? dltHistory : ssqHistory;
    const pools = core.buildPools(
      core.selectLatestDraws(rows, 20, game),
      game,
      history
    );
    for (let i = 0; i < 500; i += 1) {
      const ticket = core.pickTicket(pools, core.secureRandomIndex, game);
      const formatted = core.formatTicket(ticket);
      assert.equal(ticket.front.length, game.frontCount);
      assert.equal(ticket.back.length, game.backCount);
      assert.equal(new Set(ticket.front).size, game.frontCount);
      assert.equal(new Set(ticket.back).size, game.backCount);
      assert.ok(ticket.front.every((n) => n >= 1 && n <= game.frontMax));
      assert.ok(ticket.back.every((n) => n >= 1 && n <= game.backMax));
      const twoDigits = (number) => String(number).padStart(2, "0");
      assert.equal(
        formatted,
        ticket.front.map(twoDigits).join(" ") +
          "   " +
          ticket.back.map(twoDigits).join(" ")
      );
    }
  }
});

test("大乐透 2026 seven-tier prize table matches the official 13 winning conditions", () => {
  const expected = {
    "5,2": "一等奖",
    "5,1": "二等奖",
    "5,0": "三等奖",
    "4,2": "三等奖",
    "4,1": "四等奖",
    "4,0": "五等奖",
    "3,2": "五等奖",
    "3,1": "六等奖",
    "3,0": "七等奖",
    "2,2": "六等奖",
    "2,1": "七等奖",
    "2,0": null,
    "1,2": "七等奖",
    "1,1": null,
    "1,0": null,
    "0,2": "七等奖",
    "0,1": null,
    "0,0": null,
  };
  for (const [key, prize] of Object.entries(expected)) {
    const [frontHits, backHits] = key.split(",").map(Number);
    assert.equal(core.dltPrize(frontHits, backHits), prize, key);
  }
});

test("双色球 base prize table matches the official winning conditions", () => {
  const expected = {
    "6,1": "一等奖",
    "6,0": "二等奖",
    "5,1": "三等奖",
    "5,0": "四等奖",
    "4,1": "四等奖",
    "4,0": "五等奖",
    "3,1": "五等奖",
    "3,0": null,
    "2,1": "六等奖",
    "2,0": null,
    "1,1": "六等奖",
    "1,0": null,
    "0,1": "六等奖",
    "0,0": null,
  };
  for (const [key, prize] of Object.entries(expected)) {
    const [redHits, blueHits] = key.split(",").map(Number);
    assert.equal(core.ssqPrize(redHits, blueHits), prize, key);
  }
});

test("verifyTicket counts hits and decides the prize for both games", () => {
  const draw = {
    issue: "26148",
    date: "2026-12-26",
    front: [1, 2, 3, 4, 5],
    back: [1, 2],
  };
  const dlt = core.verifyTicket(
    { front: [1, 2, 3, 10, 11], back: [2, 9] },
    draw,
    "dlt"
  );
  assert.deepEqual(dlt, {
    frontHits: 3,
    backHits: 1,
    frontMatches: [1, 2, 3],
    backMatches: [2],
    prizeLabel: "六等奖",
    prizeLevel: 6,
    isWinner: true,
  });

  const ssqDraw = {
    issue: "2026149",
    date: "2026-12-27",
    front: [1, 2, 3, 4, 5, 6],
    back: [7],
  };
  const ssq = core.verifyTicket(
    { front: [1, 2, 3, 20, 21, 22], back: [1] },
    ssqDraw,
    "ssq"
  );
  assert.deepEqual(ssq, {
    frontHits: 3,
    backHits: 0,
    frontMatches: [1, 2, 3],
    backMatches: [],
    prizeLabel: null,
    prizeLevel: null,
    isWinner: false,
  });
});

test("Sina parsing reads the latest draw from its list payload", () => {
  const payload = {
    result: {
      data: [
        {
          issueNo: "26148",
          openTime: "2026-12-26 21:25:00",
          redResults: ["04", "10", "23", "28", "33"],
          blueResults: ["04", "09"],
        },
        {
          issueNo: "26147",
          openTime: "2026-12-23 21:25:00",
          redResults: ["02", "17", "18", "23", "32"],
          blueResults: ["05", "12"],
        },
      ],
    },
  };
  const draw = core.parseSinaLatestList(payload, "dlt");
  assert.equal(draw.issue, "26148");
  assert.equal(draw.date, "2026-12-26");
  assert.deepEqual(draw.front, [4, 10, 23, 28, 33]);
  assert.deepEqual(draw.back, [4, 9]);
});

test("Sina prize list maps each exact prize label to its single-bet amount", () => {
  const amounts = core.readSinaPrizeAmounts({
    prizeList: [
      { prizeDesc: "一等奖", prizeMoney: "7709196" },
      { prizeDesc: "二等奖", prizeMoney: "113312" },
      { prizeDesc: "三等奖", prizeMoney: "5000" },
      { prizeDesc: "追加一等奖", prizeMoney: "0" },
      { prizeDesc: "六等奖翻番奖", prizeMoney: "5" },
      { prizeDesc: "七等奖", prizeMoney: "5" },
    ],
  });
  assert.deepEqual(amounts, {
    1: 7709196,
    2: 113312,
    3: 5000,
    7: 5,
  });
});

test("Sina prize amounts can be empty before the prize notice is published", () => {
  assert.deepEqual(core.readSinaPrizeAmounts({ prizeList: [] }), {});
});
