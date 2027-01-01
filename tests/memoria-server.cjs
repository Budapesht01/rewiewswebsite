// Temporary test process: a fresh MongoDB on loopback and no production environment or .env.
const { MongoMemoryServer } = require("mongodb-memory-server");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const port = "31467";
const host = "http://127.0.0.1:" + port;
const httpFetch = global.fetch;
(async () => {
  const dbPath = fs.mkdtempSync(path.resolve("node_modules", "memoria-test-"));
  const mongo = await MongoMemoryServer.create({
    binary: { version: "7.0.24" },
    instance: { dbPath, ip: "127.0.0.1", args: ["--nounixsocket"] },
  });
  const app = spawn(
    process.execPath,
    [
      "-e",
      `
    const http=require('node:http');
    const listen=http.Server.prototype.listen;
    http.Server.prototype.listen=function(port,cb){return listen.call(this,Number(port),'127.0.0.1',cb)};
    require("dotenv").config = () => ({}); require("./server.js");
  `,
    ],
    {
      env: {
        PATH: process.env.PATH,
        PORT: port,
        DOTENV_CONFIG_PATH: "/dev/null",
        MONGODB_URI: mongo.getUri(),
        JWT_SECRET: randomBytes(32).toString("hex"),
      },
      stdio: ["ignore", "pipe", "inherit"],
    }
  );
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    app.kill();
    await mongo.stop();
    fs.rmSync(dbPath, { recursive: true, force: true });
  }
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  app.on("exit", stop);
  try {
    await new Promise((ok, err) => {
      app.stdout.on("data", (d) => {
        if (d.toString().includes("MongoDB connected")) ok();
      });
      app.on("exit", () => err(Error("server unavailable")));
    });
    const read = async (route, token, body, method = body ? "PUT" : "GET") => {
      const response = await httpFetch(host + route, {
        method,
        headers: {
          ...(token ? { Authorization: "Bearer " + token } : {}),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      if (route.startsWith("/api/memoria")) assert.match(response.headers.get("cache-control"), /no-store/);
      const data = await response.text();
      return { status: response.status, data: data.startsWith("{") ? JSON.parse(data) : data };
    };
    async function register(username) {
      const response = await read(
        "/api/auth/register",
        "",
        { username, email: username + "@example.invalid", password: "only-test-pass", sealAccepted: true },
        "POST"
      );
      assert.equal(response.status, 200);
      return response.data.token;
    }
    const a = await register("TestA"),
      b = await register("TestB");
    const route = "/api/memoria";
    const snap = {
      revision: 0,
      iv: randomBytes(12).toString("base64"),
      salt: randomBytes(16).toString("base64"),
      ciphertext: randomBytes(100000).toString("base64"),
    };
    assert.equal((await read(route)).status, 401);
    assert.equal((await read(route, "", snap)).status, 401);
    assert.equal((await read(route, a, { ...snap, owner: "foreign" })).status, 400);
    assert.equal((await read(route, a, snap)).status, 200);
    assert.equal((await read(route, a, snap)).status, 409);
    const mine = (await read(route, a)).data;
    assert.equal(mine.snapshot.ciphertext, snap.ciphertext);
    assert.equal((await read(route + "?owner=" + mine.owner, b)).data.snapshot, null);
    assert.equal((await read(route, b, { ...snap, revision: 1 })).status, 409);
    assert.equal((await read(route, a, { ...snap, revision: 1 })).data.revision, 2);
    for (const [url, key] of [
      ["/api/profile/TestA", b],
      ["/api/auth/me", a],
      ["/api/profile/archive", a],
    ]) {
      const res = await read(url, key);
      assert.equal(res.status, 200, url);
      assert(!JSON.stringify(res.data).includes(snap.ciphertext.slice(0, 40)));
    }
    for (const url of ["/personal.html", "/memoria/", "/personal-wing.html"])
      assert.equal((await read(url)).status, 200, url);
    const { initial, today } = await import("../memoria/model.js");
    const { IDBFactory } = require("fake-indexeddb");
    const clientOne = await import("../memoria/vault.js?device1");
    const clientTwo = await import("../memoria/vault.js?device2");
    const test = await register("DeviceQA");
    global.localStorage = { getItem: () => test };
    global.fetch = (url, options) => {
      assert.equal(url, route);
      assert(!options.body?.includes("Fixture-only journal"));
      return httpFetch(host + url, options);
    };
    global.IDBKeyRange = require("fake-indexeddb").IDBKeyRange;
    global.indexedDB = new IDBFactory();
    const first = await clientOne.connect(true, () => {});
    const phrase = "long test passphrase";
    await first.unlock(phrase);
    const data = initial();
    data.entries.push({
      id: "demo",
      date: today(),
      time: "07:59",
      mood: 5,
      emotions: [],
      activities: [],
      note: "Fixture-only journal",
      important: true,
      media: [],
    });
    await first.save(data);
    await first.sync();
    const readBack = await read(route, test);
    assert.equal(readBack.data.snapshot.revision, 1);
    assert(!JSON.stringify(readBack.data).includes("Fixture-only journal"));
    global.indexedDB = new IDBFactory();
    const second = await clientTwo.connect(true, () => {});
    assert.deepEqual(await second.unlock(phrase), data);
    data.entries[0].note = "Changed from second device";
    await second.save(data);
    await second.sync();
    const reopened = await clientOne.connect(true, () => {});
    assert.deepEqual(await reopened.unlock(phrase), data);
    console.log("PASS two isolated stores and real API + MongoDB round trip");
    console.log("PASS auth, owner, guest, CAS, profiles, 100KB+, routes", host);
    const erase = { revision: 2, iv: snap.iv, confirm: "DELETE MEMORIA" };
    assert.equal((await read(route, "", erase, "DELETE")).status, 401);
    assert.equal((await read(route, b, erase, "DELETE")).status, 409);
    assert.equal((await read(route, a, { ...erase, owner: mine.owner }, "DELETE")).status, 400);
    assert.equal((await read(route, a, { ...erase, confirm: "" }, "DELETE")).status, 400);
    assert.equal((await read(route, a, { ...erase, revision: 1 }, "DELETE")).status, 409);
    assert.equal((await read(route, a, { ...erase, iv: "x".repeat(16) }, "DELETE")).status, 409);
    assert.equal((await read(route, a)).data.snapshot.ciphertext, snap.ciphertext);
    assert.equal((await read(route, a, erase, "DELETE")).data.deletedRevision, 3);
    assert.equal((await read(route, a, erase, "DELETE")).status, 409);
    assert.equal((await read(route, a, snap)).status, 409);
    assert.equal((await read(route, a, { ...snap, revision: 3 })).status, 409);
    const { MongoClient, ObjectId } = require("mongoose").mongo;
    const audit = new MongoClient(mongo.getUri());
    try {
      await audit.connect();
      const marker = await audit
        .db()
        .collection("memoriavaults")
        .findOne({ _id: new ObjectId(mine.owner) });
      assert.deepEqual(Object.keys(marker).sort(), ["_id", "deleted", "revision"]);
      assert.equal(marker.deleted, true);
      assert.equal(marker.revision, 3);
    } finally {
      await audit.close();
    }
    assert.equal((await read("/api/auth/me", a)).data.username, "TestA");
    assert.equal((await read(route, b)).data.snapshot, null);
    console.log("PASS explicit deletion, actor scope, stale delete, marker contents, preserved account");
    // A saved change from another device invalidates the revision displayed in settings.
    const copy = await reopened.backup(data);
    await second.save(data);
    await second.sync();
    await assert.rejects(reopened.erase("both", "УДАЛИТЬ"), /Другая версия/);
    assert(reopened.conflict);
    assert.equal((await read(route, test)).data.snapshot.revision, 3);
    await reopened.resolve(false);
    const current = await clientOne.connect(true, () => {});
    await current.unlock(phrase);
    await assert.rejects(current.erase("both", ""), /Подтвердите/);
    await current.erase("both", "УДАЛИТЬ");
    assert.deepEqual(await clientOne.restore(copy, phrase), data);
    const gone = (await read(route, test)).data;
    assert.equal(gone.snapshot, null);
    assert.equal(gone.deletedRevision, 4);
    const old = await clientTwo.connect(true, () => {});
    assert(old.detached);
    await old.unlock(phrase);
    await assert.rejects(old.resolve(true));
    await assert.rejects(old.save(data));
    assert.equal((await read(route, test)).data.snapshot, null);
    const replacement = await clientOne.connect(true, () => {});
    assert(!replacement.exists);
    await replacement.unlock("new phrase after erase");
    await replacement.save(initial());
    await replacement.sync();
    assert.equal((await read(route, test)).data.snapshot.revision, 5);
    await old.erase("device", "УДАЛИТЬ");
    const clean = await clientTwo.connect(true, () => {});
    assert.deepEqual((await clean.unlock("new phrase after erase")).entries, []);
    assert.equal((await read(route, test)).data.snapshot.revision, 5);
    console.log(
      "PASS conflict, backup, erase, stale client isolation, explicit recreation and local discard"
    );
    if (!process.argv.includes("--serve")) await stop();
  } catch (e) {
    await stop();
    throw e;
  }
})();
