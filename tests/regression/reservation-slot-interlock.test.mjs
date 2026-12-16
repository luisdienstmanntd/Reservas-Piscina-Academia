import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const socketDirectory = "/run/reservation-interlock-test/socket";
const psqlArgs = [
  "-X", "-w", "-qAt", "-h", socketDirectory, "-p", "55431",
  "-U", "postgres", "-d", "reservation_interlock_test",
];
const psqlEnv = { PATH: process.env.PATH, HOME: "/nonexistent", LC_ALL: "C" };

function query(sql) {
  const result = spawnSync("psql", [...psqlArgs, "-v", "ON_ERROR_STOP=1"], {
    input: sql + "\n", env: psqlEnv, encoding: "utf8", timeout: 5000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function assertIsolatedDatabase() {
  assert.equal(process.platform, "linux", "Use the Linux isolated test runner");
  assert.equal(process.env.RESERVATION_INTERLOCK_TEST, "1", "Explicit opt-in required");
  assert.ok(
    !Object.keys(process.env).some((key) => /^(PG|SUPABASE|NEXT_PUBLIC_SUPABASE|VERCEL)|PROXY/i.test(key)),
    "Inherited connection or proxy configuration found",
  );
  const interfaces = readFileSync("/proc/net/dev", "utf8").trim().split("\n").slice(2)
    .map((line) => line.split(":")[0].trim());
  assert.deepEqual(interfaces, ["lo"], "A loopback-only network namespace is required");
  assert.ok(lstatSync(socketDirectory + "/.s.PGSQL.55431").isSocket(), "Expected local Unix socket");
  assert.equal(
    query(`
      SELECT current_database() = 'reservation_interlock_test'
         AND current_user = 'postgres'
         AND inet_server_addr() IS NULL
         AND current_setting('port') = '55431'
         AND current_setting('listen_addresses') = ''
         AND current_setting('data_directory') = '/run/reservation-interlock-test/data'
         AND current_setting('reservation_interlock.disposable', true) = 'yes';
    `),
    "t",
    "Database identity did not match the disposable fixture cluster",
  );
}

function openSession() {
  const child = spawn("psql", psqlArgs, { env: psqlEnv, stdio: ["pipe", "pipe", "pipe"] });
  const lines = createInterface({ input: child.stdout });
  let pending;
  const errorText = [];
  child.stderr.setEncoding("utf8").on("data", (line) => errorText.push(line));
  const fail = (error) => {
    pending?.reject(error);
    pending = undefined;
  };
  child.on("error", fail);
  child.on("exit", () => fail(Error("psql exited: " + errorText.join("").slice(-300))));
  child.stdin.on("error", fail);
  lines.on("line", (line) => {
    if (!pending) return;
    if (line.startsWith("__reservation_test_end__ ")) {
      pending.resolve({ state: line.split(" ")[1], output: pending.lines.join("\n") });
      pending = undefined;
    } else {
      pending.lines.push(line);
    }
  });

  return {
    async run(sql) {
      assert.equal(pending, undefined, "Only one command per psql session");
      const result = new Promise((resolve, reject) => {
        pending = { resolve, reject, lines: [] };
        child.stdin.write(sql + ";\n\\echo __reservation_test_end__ :SQLSTATE\n");
      });
      const abort = new AbortController();
      try {
        return await Promise.race([
          result,
          delay(8000, undefined, { signal: abort.signal }).then(() => {
            child.kill();
            throw Error("psql command deadline expired");
          }),
        ]);
      } finally {
        abort.abort();
      }
    },
    close() {
      child.stdin.end();
      lines.close();
      if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
      return new Promise((resolve) => {
        child.once("close", resolve);
        child.kill();
      });
    },
  };
}

async function waitForLock(waiterPid, holderPid) {
  assert.match(waiterPid, /^\d+$/);
  assert.match(holderPid, /^\d+$/);
  const deadline = Date.now() + 2500;
  while (Date.now() < deadline) {
    if (query(`SELECT ${holderPid} = ANY (pg_blocking_pids(${waiterPid}));`) === "t") return true;
    await delay(10);
  }
  return false;
}

const pool = "'pool'";
const destination = "'15:00'";
const source = "'14:00'";

async function verifyRace({ day, changeSlot, blockFirst }) {
  const reservationId = randomUUID();
  const blockId = randomUUID();
  const reserve = (time) => `
    INSERT INTO public.reservations (id, facility, reservation_date, slot_start, apartment_number, created_by)
    VALUES ('${reservationId}', ${pool}, '${day}', ${time}, '101', 'guest')
  `;
  const createBlock = `
    INSERT INTO public.slot_blocks (id, facility, block_date, slot_start)
    VALUES ('${blockId}', ${pool}, '${day}', ${destination})
  `;
  const reservationWrite = changeSlot
    ? `UPDATE public.reservations SET slot_start = ${destination} WHERE id = '${reservationId}'`
    : reserve(destination);

  const holder = openSession();
  const waiter = openSession();
  try {
    assert.equal(
      query(`SELECT
        (SELECT count(*) FROM public.reservations WHERE facility = ${pool} AND reservation_date = '${day}')
        + (SELECT count(*) FROM public.slot_blocks WHERE facility = ${pool} AND block_date = '${day}');`),
      "0",
      "The fixture day must be empty",
    );
    if (changeSlot) query(reserve(source) + ";");
    for (const session of [holder, waiter]) {
      assert.equal((await session.run("SET ROLE service_role")).state, "00000");
      assert.equal((await session.run("SET statement_timeout = '5s'")).state, "00000");
    }
    const holderPid = (await holder.run("SELECT pg_backend_pid()")).output;
    const waiterPid = (await waiter.run("SELECT pg_backend_pid()")).output;
    assert.equal((await holder.run("BEGIN ISOLATION LEVEL READ COMMITTED")).state, "00000");
    assert.equal((await holder.run(blockFirst ? createBlock : reservationWrite)).state, "00000");
    const secondWrite = waiter.run(blockFirst ? reservationWrite : createBlock)
      .catch((error) => ({ error }));
    const waited = await waitForLock(waiterPid, holderPid);
    const firstCommit = await holder.run("COMMIT");
    const second = await secondWrite;
    assert.equal(firstCommit.state, "00000");
    const final = query(`
      SELECT
        (SELECT count(*) FROM public.reservations WHERE id = '${reservationId}'
         AND status = 'active' AND slot_start = ${destination}) || '|' ||
        (SELECT count(*) FROM public.slot_blocks WHERE id = '${blockId}' AND released_at IS NULL) || '|' ||
        (SELECT count(*) FROM public.reservations WHERE id = '${reservationId}'
         AND status = 'active' AND slot_start = ${source});
    `);
    const expected = blockFirst ? "0|1|" + (changeSlot ? "1" : "0") : "1|0|0";
    assert.equal(final, expected, "Final active reservation, block and source counts");
    assert.ok(waited, "The competing write must wait for the specific holder");
    if (second.error) throw second.error;
    assert.equal(second.state, "P0001");
  } finally {
    await Promise.all([holder.close(), waiter.close()]);
    query(`BEGIN;
      DELETE FROM public.reservations WHERE id = '${reservationId}';
      DELETE FROM public.slot_blocks WHERE id = '${blockId}';
      COMMIT;`);
  }
}

test("C04 and C05: a block and a reservation cannot occupy the same slot", async (context) => {
  assertIsolatedDatabase();
  for (const changeSlot of [false, true]) {
    for (const blockFirst of [true, false]) {
      const day = "2499-01-0" + (1 + Number(changeSlot) * 2 + Number(blockFirst));
      await context.test(
        (changeSlot ? "C05" : "C04") + (blockFirst ? " block first" : " reservation first"),
        () => verifyRace({ day, changeSlot, blockFirst }),
      );
    }
  }
});
