// Интеграционные тесты денежного ядра на настоящем PostgreSQL.
// Запуск: TEST_PG_URL=postgres://postgres@127.0.0.1:55432 bun test backend/tests/sql
// Каждый прогон создаёт чистую базу и применяет все миграции из backend/migrations.

import { SQL } from "bun";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

const BASE = process.env.TEST_PG_URL ?? "postgres://postgres@127.0.0.1:55432";
const DB = `wu_core_test_${process.pid}`;
const MIGRATIONS = join(import.meta.dir, "..", "..", "migrations");
let sql: SQL;

const FEE_SPOT = "0.001";
const FEE_PERP = "0.0005";
const MMR = "0.004";

beforeAll(async () => {
  const admin = new SQL(`${BASE}/postgres`);
  await admin.unsafe(`DROP DATABASE IF EXISTS ${DB}`);
  await admin.unsafe(`CREATE DATABASE ${DB}`);
  await admin.close();
  sql = new SQL({ url: `${BASE}/${DB}`, max: 30 });
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    await sql.begin(async (tx) => tx.unsafe(readFileSync(join(MIGRATIONS, f), "utf8")));
  }
});

afterAll(async () => {
  await sql.close();
  const admin = new SQL(`${BASE}/postgres`);
  await admin.unsafe(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await admin.close();
});

// ---------- помощники ----------

let tgSeq = 1000;
const newAccount = async () => {
  const [{ id }] = await sql`select wu.ensure_paper_account(${++tgSeq}, 'u', 'User') as id`;
  return Number(id);
};
const key = () => crypto.randomUUID();
const bal = async (acc: number, asset: string, kind = "available") => {
  const [r] = await sql`select wu._bal(${acc}, ${asset}, ${kind})::text as v`;
  return Number(r.v);
};
const errnoOf = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e: any) {
    return e.errno as string;
  }
};
const verify = async () => sql`select * from wu.verify_ledger()`;
const call = async (q: Promise<any[]>) => (await q)[0].r;

// ---------- тесты ----------

describe("аккаунт и стартовый портфель", () => {
  test("первый вход выдаёт стартовый портфель один раз", async () => {
    const [{ id: a1 }] = await sql`select wu.ensure_paper_account(555, 'x', 'X') as id`;
    const [{ id: a2 }] = await sql`select wu.ensure_paper_account(555, 'x2', 'X') as id`;
    expect(a1).toBe(a2);
    const acc = Number(a1);
    expect(await bal(acc, "USDT")).toBe(10000);
    expect(await bal(acc, "BTC")).toBe(0.15);
    const [{ n }] = await sql`select count(*)::int as n from wu.operations where account_id = ${acc} and op = 'initial'`;
    expect(n).toBe(1);
  });
});

describe("пополнение тренировочного портфеля и идемпотентность", () => {
  test("+1000 USDT: проводки D issuance / C available", async () => {
    const acc = await newAccount();
    const k = key();
    const r = await call(sql`select wu.paper_fund(${acc}, ${k}, 'h1', 'USDT', 1000, 1) as r`);
    expect(r.type).toBe("add");
    expect(r.paper).toBe(true);
    expect(await bal(acc, "USDT")).toBe(11000);

    const entries = await sql`
      select la.kind, e.side, e.amount::text, e.memo from wu.ledger_entries e
      join wu.ledger_accounts la on la.id = e.ledger_account_id
      join wu.operations o on o.ledger_tx_id = e.tx_id
      where o.account_id = ${acc} and o.idempotency_key = ${k} order by e.id`;
    expect(entries.map((e: any) => `${e.side} ${e.kind} ${Number(e.amount)}`)).toEqual([
      "D system_issuance 1000",
      "C available 1000",
    ]);
  });

  test("повтор того же ключа не меняет баланс и возвращает тот же результат", async () => {
    const acc = await newAccount();
    const k = key();
    const r1 = await call(sql`select wu.paper_fund(${acc}, ${k}, 'same', 'USDT', 500, 1) as r`);
    const r2 = await call(sql`select wu.paper_fund(${acc}, ${k}, 'same', 'USDT', 500, 1) as r`);
    expect(r2.replayed).toBe(true);
    expect(r2.id).toBe(r1.id);
    expect(await bal(acc, "USDT")).toBe(10500);
  });

  test("тот же ключ с другим телом → WU409", async () => {
    const acc = await newAccount();
    const k = key();
    await sql`select wu.paper_fund(${acc}, ${k}, 'a', 'USDT', 10, 1)`;
    expect(await errnoOf(sql`select wu.paper_fund(${acc}, ${k}, 'b', 'USDT', 20, 1)`)).toBe("WU409");
  });

  test("10 параллельных запросов с одним ключом → одно зачисление", async () => {
    const acc = await newAccount();
    const k = key();
    await Promise.allSettled(Array.from({ length: 10 }, () => sql`select wu.paper_fund(${acc}, ${k}, 'p', 'USDT', 100, 1)`));
    expect(await bal(acc, "USDT")).toBe(10100);
  });

  test("валидация суммы: 0, минус, лишние знаки, минимум, максимум", async () => {
    const acc = await newAccount();
    expect(await errnoOf(sql`select wu.paper_fund(${acc}, ${key()}, 'x', 'USDT', 0, 1)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_fund(${acc}, ${key()}, 'x', 'USDT', -5, 1)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_fund(${acc}, ${key()}, 'x', 'USDT', 1.1234567, 1)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_fund(${acc}, ${key()}, 'x', 'USDT', 0.5, 1)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_fund(${acc}, ${key()}, 'x', 'USDT', 2000000, 1)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_fund(${acc}, ${key()}, 'x', 'XYZ', 1, 1)`)).toBe("WU400");
  });
});

describe("убрать из портфеля и гонки", () => {
  test("нельзя убрать больше, чем есть", async () => {
    const acc = await newAccount();
    expect(await errnoOf(sql`select wu.paper_defund(${acc}, ${key()}, 'x', 'BTC', 0.2)`)).toBe("WU402");
    await sql`select wu.paper_defund(${acc}, ${key()}, 'x', 'BTC', 0.15)`;
    expect(await bal(acc, "BTC")).toBe(0);
  });

  test("20 параллельных списаний по 1000 из 10000 → ровно 10 успешных, баланс 0, не минус", async () => {
    const acc = await newAccount();
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () => sql`select wu.paper_defund(${acc}, ${key()}, 'race', 'USDT', 1000)`)
    );
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(10);
    expect(await bal(acc, "USDT")).toBe(0);
  });
});

describe("swap", () => {
  test("BTC → USDT по ценам оракула, комиссия в USDT", async () => {
    const acc = await newAccount();
    const r = await call(sql`select wu.paper_swap(${acc}, ${key()}, 'x', 'BTC', 'USDT', 0.05, 62000, 1, ${FEE_SPOT}) as r`);
    // gross = 3100, fee = 3.1, net = 3096.9
    expect(Number(r.toAmount)).toBe(3096.9);
    expect(await bal(acc, "BTC")).toBe(0.1);
    expect(await bal(acc, "USDT")).toBe(13096.9);
  });

  test("одинаковые активы, нехватка, нет цены", async () => {
    const acc = await newAccount();
    expect(await errnoOf(sql`select wu.paper_swap(${acc}, ${key()}, 'x', 'BTC', 'BTC', 0.01, 1, 1, ${FEE_SPOT})`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_swap(${acc}, ${key()}, 'x', 'BTC', 'USDT', 1, 62000, 1, ${FEE_SPOT})`)).toBe("WU402");
    expect(await errnoOf(sql`select wu.paper_swap(${acc}, ${key()}, 'x', 'BTC', 'USDT', 0.01, null, 1, ${FEE_SPOT})`)).toBe("WU400");
  });
});

describe("paper-спот", () => {
  test("BUY 0,01 BTC @ 62000: reserve → fill → fee, locked после сделки = 0", async () => {
    const acc = await newAccount();
    const k = key();
    const r = await call(sql`select wu.paper_spot_order(${acc}, ${k}, 'x', 'BTC-USDT', 'buy', 0.01, 62000, ${FEE_SPOT}, null) as r`);
    expect(r.type).toBe("spot_buy");
    expect(Number(r.fee)).toBe(0.62);
    expect(await bal(acc, "USDT")).toBe(10000 - 620.62);
    expect(await bal(acc, "USDT", "locked")).toBe(0);
    expect(await bal(acc, "BTC")).toBe(0.16);

    const memos = await sql`
      select e.memo, e.side, la.kind, la.asset from wu.ledger_entries e
      join wu.ledger_accounts la on la.id = e.ledger_account_id
      join wu.operations o on o.ledger_tx_id = e.tx_id
      where o.account_id = ${acc} and o.idempotency_key = ${k} order by e.id`;
    expect(memos.map((m: any) => `${m.memo}:${m.side}:${m.kind}:${m.asset}`)).toEqual([
      "reserve:D:available:USDT",
      "reserve:C:locked:USDT",
      "fill:D:locked:USDT",
      "fill:C:system_counterparty:USDT",
      "fill:D:system_counterparty:BTC",
      "fill:C:available:BTC",
      "fee:D:locked:USDT",
      "fee:C:system_fees:USDT",
    ]);
    const [o] = await sql`select status, intent from wu.orders where account_id = ${acc}`;
    expect(o).toMatchObject({ status: "filled", intent: "spot" });
    const [{ n }] = await sql`select count(*)::int as n from wu.fills where account_id = ${acc}`;
    expect(n).toBe(1);
  });

  test("SELL, минимум, лимит не по рынку, нехватка", async () => {
    const acc = await newAccount();
    await sql`select wu.paper_spot_order(${acc}, ${key()}, 'x', 'BTC-USDT', 'sell', 0.05, 62000, ${FEE_SPOT}, null)`;
    expect(await bal(acc, "BTC")).toBe(0.1);
    expect(await bal(acc, "USDT")).toBe(10000 + 3100 - 3.1);
    expect(await errnoOf(sql`select wu.paper_spot_order(${acc}, ${key()}, 'x', 'BTC-USDT', 'buy', 0.00001, 62000, ${FEE_SPOT}, null)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_spot_order(${acc}, ${key()}, 'x', 'BTC-USDT', 'buy', 0.01, 62000, ${FEE_SPOT}, 1000)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_spot_order(${acc}, ${key()}, 'x', 'DOGE-USDT', 'sell', 100, 0.1, ${FEE_SPOT}, null)`)).toBe("WU402");
  });
});

describe("paper-фьючерсы", () => {
  test("ПОЛНЫЙ СЦЕНАРИЙ: add → swap → open → PNL → close → remove → reset", async () => {
    const acc = await newAccount();
    await sql`select wu.paper_fund(${acc}, ${key()}, 'x', 'USDT', 1000, 1)`;
    await sql`select wu.paper_swap(${acc}, ${key()}, 'x', 'BTC', 'USDT', 0.05, 62000, 1, ${FEE_SPOT})`;
    const usdtBefore = await bal(acc, "USDT"); // 14096.9

    const open = await call(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 10, 1000, 62000, ${FEE_PERP}, ${MMR}, null, null) as r`);
    expect(Number(open.fee)).toBe(5);
    expect(await bal(acc, "USDT")).toBeCloseTo(usdtBefore - 1005, 6);
    expect(await bal(acc, "USDT", "margin")).toBe(1000);
    expect(await bal(acc, "USDT", "locked")).toBe(0);

    // нереализованный PNL считается на лету и не проводится
    const [st] = await sql`select wu.paper_state(${acc}) as s`;
    const pos = st.s.positions[0];
    const mark = 62168;
    const unrealized = (mark - Number(pos.entry)) * Number(pos.qty);
    expect(unrealized).toBeCloseTo(27.1, 1);

    const close = await call(sql`select wu.paper_perp_close(${acc}, ${key()}, 'x', ${pos.id}::uuid, ${mark}, ${FEE_PERP}, 'manual') as r`);
    // gross 27.10, fee закрытия ≈ 5.0136, open fee 5 → итог ≈ +17.09
    expect(Number(close.pnl)).toBeCloseTo(27.1 - 5.0136 - 5, 2);
    expect(await bal(acc, "USDT", "margin")).toBe(0);
    expect(await bal(acc, "USDT")).toBeCloseTo(usdtBefore + Number(close.pnl), 6);

    await sql`select wu.paper_defund(${acc}, ${key()}, 'x', 'USDT', 2000)`;
    const [h] = await sql`select wu.paper_state(${acc}) as s`;
    expect(h.s.history.map((x: any) => x.type)).toEqual(["remove", "fut_close", "fut_open", "swap", "add"]);
    expect(h.s.history.every((x: any) => x.paper === true && x.status === "paper")).toBe(true);

    await sql`select wu.paper_reset(${acc}, ${key()}, 'x')`;
    expect(await bal(acc, "USDT")).toBe(10000);
    expect(await bal(acc, "BTC")).toBe(0.15);
    expect(await bal(acc, "USDT", "margin")).toBe(0);
    expect(await verify()).toEqual([]);
  });

  test("закрытие в убыток и ликвидация", async () => {
    const acc = await newAccount();
    const o1 = await call(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'ETH-USDT-PERP', 'short', 5, 500, 2500, ${FEE_PERP}, ${MMR}, null, null) as r`);
    const c1 = await call(sql`select wu.paper_perp_close(${acc}, ${key()}, 'x', ${o1.positionId}::uuid, 2550, ${FEE_PERP}, 'sl') as r`);
    // qty=1, loss 50, close fee 1.275, open fee 1.25
    expect(Number(c1.pnl)).toBeCloseTo(-50 - 1.275 - 1.25, 6);

    const usdt = await bal(acc, "USDT");
    const o2 = await call(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 50, 100, 62000, ${FEE_PERP}, ${MMR}, null, null) as r`);
    const liq = await call(sql`select wu.paper_perp_close(${acc}, ${key()}, 'x', ${o2.positionId}::uuid, 61000, ${FEE_PERP}, 'liq') as r`);
    expect(liq.reason).toBe("liq");
    // сгорела маржа 100 + комиссия открытия 2.5
    expect(await bal(acc, "USDT")).toBeCloseTo(usdt - 102.5, 6);
    const [p] = await sql`select status from wu.positions where id = ${o2.positionId}::uuid`;
    expect(p.status).toBe("liquidated");
  });

  test("частичное закрытие: маржа и qty уменьшаются, баланс только за закрытую часть", async () => {
    const acc = await newAccount();
    const open = await call(
      sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 10, 1000, 62000, ${FEE_PERP}, ${MMR}, null, null) as r`,
    );
    const usdtBefore = await bal(acc, "USDT");
    const marginBefore = await bal(acc, "USDT", "margin");
    expect(marginBefore).toBeCloseTo(1000, 6);

    const half = await call(
      sql`select wu.paper_perp_close(${acc}, ${key()}, 'x', ${open.positionId}::uuid, 62100, ${FEE_PERP}, 'manual', ${Number(open.qty) / 2}) as r`,
    );
    expect(half.partial).toBe(true);
    expect(Number(half.remainingQty)).toBeCloseTo(Number(open.qty) / 2, 8);
    expect(await bal(acc, "USDT", "margin")).toBeCloseTo(500, 1);

    const [st] = await sql`select wu.paper_state(${acc}) as s`;
    expect(st.s.positions).toHaveLength(1);
    expect(Number(st.s.positions[0].qty)).toBeCloseTo(Number(open.qty) / 2, 8);
    expect(Number(st.s.positions[0].margin)).toBeCloseTo(500, 1);

    const full = await call(
      sql`select wu.paper_perp_close(${acc}, ${key()}, 'x', ${open.positionId}::uuid, 62100, ${FEE_PERP}, 'manual') as r`,
    );
    expect(full.partial).not.toBe(true);
    const [st2] = await sql`select wu.paper_state(${acc}) as s`;
    expect(st2.s.positions).toHaveLength(0);
    expect(await bal(acc, "USDT", "margin")).toBe(0);
    expect(await bal(acc, "USDT")).toBeCloseTo(usdtBefore + Number(half.pnl) + Number(full.pnl), 1);
  });

  test("двойное закрытие: тот же ключ → тот же результат; другой ключ → WU409", async () => {
    const acc = await newAccount();
    const o = await call(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'SOL-USDT-PERP', 'long', 10, 200, 140, ${FEE_PERP}, ${MMR}, null, null) as r`);
    const autoKey = `auto:${o.positionId}`;
    const r1 = await call(sql`select wu.paper_perp_close(${acc}, ${autoKey}, 'auto', ${o.positionId}::uuid, 141, ${FEE_PERP}, 'tp') as r`);
    const r2 = await call(sql`select wu.paper_perp_close(${acc}, ${autoKey}, 'auto', ${o.positionId}::uuid, 141, ${FEE_PERP}, 'tp') as r`);
    expect(r2.replayed).toBe(true);
    expect(r2.pnl).toEqual(r1.pnl);
    expect(await errnoOf(sql`select wu.paper_perp_close(${acc}, ${key()}, 'x', ${o.positionId}::uuid, 141, ${FEE_PERP}, 'manual')`)).toBe("WU409");
  });

  test("TP/SL: идемпотентность и валидация", async () => {
    const acc = await newAccount();
    const open = await call(
      sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 10, 500, 62000, ${FEE_PERP}, ${MMR}, null, null) as r`,
    );
    const k = key();
    const h = "tpsl-hash";
    const r1 = await call(
      sql`select wu.paper_perp_tpsl_update(${acc}, ${k}, ${h}, ${open.positionId}::uuid, 65000, 60000, ${MMR}) as r`,
    );
    expect(r1.type).toBe("fut_tpsl");
    const r2 = await call(
      sql`select wu.paper_perp_tpsl_update(${acc}, ${k}, ${h}, ${open.positionId}::uuid, 65000, 60000, ${MMR}) as r`,
    );
    expect(r2.replayed).toBe(true);
    expect(await errnoOf(sql`select wu.paper_perp_tpsl_update(${acc}, ${k}, 'other', ${open.positionId}::uuid, 65000, 60000, ${MMR})`)).toBe(
      "WU409",
    );
  });

  test("reset отменяет открытые limit-ордера", async () => {
    const acc = await newAccount();
    await call(
      sql`select wu.paper_perp_limit_place(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 10, 100, 50000, ${FEE_PERP}, null, null) as r`,
    );
    const [st1] = await sql`select wu.paper_state(${acc}) as s`;
    expect(st1.s.orders).toHaveLength(1);
    await call(sql`select wu.paper_reset(${acc}, ${key()}, 'x') as r`);
    const [st2] = await sql`select wu.paper_state(${acc}) as s`;
    expect(st2.s.orders).toHaveLength(0);
  });

  test("валидация открытия: плечо, TP/SL, маржа больше баланса, 1000-контракт", async () => {
    const acc = await newAccount();
    expect(await errnoOf(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 500, 100, 62000, ${FEE_PERP}, ${MMR}, null, null)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 10, 100, 62000, ${FEE_PERP}, ${MMR}, 60000, null)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'short', 10, 100, 62000, ${FEE_PERP}, ${MMR}, null, 61000)`)).toBe("WU400");
    expect(await errnoOf(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', 'BTC-USDT-PERP', 'long', 10, 20000, 62000, ${FEE_PERP}, ${MMR}, null, null)`)).toBe("WU402");
    const p = await call(sql`select wu.paper_perp_open(${acc}, ${key()}, 'x', '1000PEPE-USDT-PERP', 'long', 10, 100, 0.0094, ${FEE_PERP}, ${MMR}, null, null) as r`);
    expect(p.symbol).toBe("1000PEPE-USDT-PERP");
  });
});

describe("защита ledger", () => {
  test("прямое изменение баланса запрещено", async () => {
    const acc = await newAccount();
    expect(await errnoOf(sql`update wu.ledger_accounts set balance = 999999 where account_id = ${acc}`)).toBe("WU900");
  });

  test("проводки и журнал нельзя изменить или удалить", async () => {
    expect(await errnoOf(sql`update wu.ledger_entries set amount = 1 where id = (select min(id) from wu.ledger_entries)`)).toBe("WU900");
    expect(await errnoOf(sql`delete from wu.ledger_entries where id = (select min(id) from wu.ledger_entries)`)).toBe("WU900");
    expect(await errnoOf(sql`delete from wu.operations where true`)).toBe("WU900");
  });

  test("несбалансированная проводка отклоняется", async () => {
    const acc = await newAccount();
    const la = (await sql`select wu._la('paper', ${acc}, 'USDT', 'available') as id`)[0].id;
    const entries = JSON.stringify([{ la, side: "C", amount: "100", memo: "hack" }]);
    expect(await errnoOf(sql`select wu._post('paper', ${acc}, 'hack', 'k', '{}'::jsonb, ${entries}::text::jsonb)`)).toBe("WU901");
  });

  test("LIVE-счёт создать нельзя", async () => {
    const [{ id: u }] = await sql`insert into wu.users (telegram_id) values (987654) returning id`;
    expect(await errnoOf(sql`insert into wu.accounts (user_id, book) values (${u}, 'live')`)).toBe("23514");
  });

  test("ledger целостен после всех тестов", async () => {
    expect(await verify()).toEqual([]);
  });
});
