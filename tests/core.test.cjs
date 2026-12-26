const test = require("node:test");
const assert = require("node:assert/strict");

const core = require("../core.js");
const officialRows = require("./official-latest-20.json");

function fromOfficialFixture(rows) {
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

test("selects exactly the latest 20 draws", () => {
  const rows = fromOfficialFixture(officialRows).reverse();
  const draws = core.selectLatestDraws(rows);
  assert.equal(draws.length, 20);
  assert.equal(draws[0].issue, "26147");
  assert.equal(draws.at(-1).issue, "26128");
  assert.deepEqual(draws[0].front, [2, 17, 18, 23, 32]);
  assert.deepEqual(draws[0].back, [5, 12]);
});

test("builds seven position pools and keeps only frequency >= 2", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(fromOfficialFixture(officialRows))
  );
  assert.deepEqual(
    pools.map((pool) => pool.pool),
    [
      [1, 2, 3, 13],
      [4, 6, 11, 12, 13, 23],
      [17, 18, 20, 24],
      [17, 18, 24, 25, 26],
      [29, 31, 32, 33, 34, 35],
      [1, 2, 3, 4, 5, 6, 9],
      [5, 8, 9, 10, 11, 12],
    ]
  );
  assert.deepEqual(pools[0].removed, [4, 5, 10, 11]);
  for (const pool of pools) {
    assert.equal(
      pool.counts.reduce((sum, [, frequency]) => sum + frequency, 0),
      20
    );
    assert.ok(pool.pool.every((n) => pool.counts.find(([v]) => v === n)[1] >= 2));
    assert.ok(pool.removed.every((n) => pool.counts.find(([v]) => v === n)[1] === 1));
  }
});

test("draws one number from every pool, sorts, and formats with three spaces", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(fromOfficialFixture(officialRows))
  );
  const ticket = core.pickTicket(pools, (length) => length - 1);
  assert.deepEqual(ticket.front, [13, 23, 24, 26, 35]);
  assert.deepEqual(ticket.back, [9, 12]);
  assert.equal(core.formatTicket(ticket), "13 23 24 26 35   09 12");
});

test("rejects the whole attempt when front picks collide", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(fromOfficialFixture(officialRows))
  );
  const choices = [
    0, 1, 0, 0, 1, 1, 1, // first attempt: position 3 and 4 both 17
    0, 1, 0, 3, 1, 1, 1, // second attempt: valid
  ];
  let index = 0;
  const ticket = core.pickTicket(pools, () => choices[index++]);
  assert.equal(index, 14);
  assert.deepEqual(ticket.front, [1, 6, 17, 25, 31]);
  assert.deepEqual(ticket.back, [2, 8]);
  assert.equal(core.formatTicket(ticket), "01 06 17 25 31   02 08");
});

test("500 random draws are valid and match the requested format", () => {
  const pools = core.buildPools(
    core.selectLatestDraws(fromOfficialFixture(officialRows))
  );
  for (let i = 0; i < 500; i += 1) {
    const ticket = core.pickTicket(pools);
    assert.match(
      core.formatTicket(ticket),
      /^\d{2} \d{2} \d{2} \d{2} \d{2} {3}\d{2} \d{2}$/
    );
    assert.equal(new Set(ticket.front).size, 5);
    assert.equal(new Set(ticket.back).size, 2);
    assert.ok(ticket.front.every((n) => n >= 1 && n <= 35));
    assert.ok(ticket.back.every((n) => n >= 1 && n <= 12));
  }
});
