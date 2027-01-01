import { validate } from "./model.js";
const utf8 = new TextEncoder();
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
function base64(buffer) {
  const bytes = new Uint8Array(buffer);
  const pieces = [];
  for (let i = 0; i < bytes.length; i += 24576)
    pieces.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  return pieces.join("");
}
const binary = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
async function derive(phrase, salt) {
  const key = await crypto.subtle.importKey("raw", utf8.encode(phrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: binary(salt), hash: "SHA-256", iterations: 600000 },
    key,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
const algorithm = (iv, scope) => ({
  name: "AES-GCM",
  iv: binary(iv),
  additionalData: utf8.encode("memoria/1/" + scope),
});
async function seal(db, key, salt, scope) {
  const iv = base64(random(12));
  const plain = utf8.encode(JSON.stringify(validate(db)));
  if (plain.length > 10 * 1024 * 1024)
    throw Error("Дневник больше 10 МиБ. Скачайте копию и уменьшите вложения.");
  const cipher = await crypto.subtle.encrypt(algorithm(iv, scope), key, plain);
  return { salt, iv, ciphertext: base64(cipher) };
}
async function decrypt(s, key, scope) {
  const plain = await crypto.subtle.decrypt(algorithm(s.iv, scope), key, binary(s.ciphertext));
  return validate(JSON.parse(new TextDecoder().decode(plain)));
}
export async function restore(file, phrase) {
  try {
    const b = JSON.parse(file);
    if (b.format !== "MEMORIA/1" || b.salt?.length !== 24 || b.iv?.length !== 16) throw Error();
    return await decrypt(b, await derive(phrase, b.salt), "backup");
  } catch {
    throw Error("Проверьте файл MEMORIA и фразу резервной копии.");
  }
}
let conn;
function local() {
  return (conn ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("archive-memoria-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("vaults");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(Error("Нет доступа к IndexedDB."));
  }));
}
// Compare-and-swap inside the same transaction also protects two tabs on one device.
async function record(id, value, expected) {
  const store = await local();
  return new Promise((ok, fail) => {
    const tx = store.transaction("vaults", value ? "readwrite" : "readonly");
    const table = tx.objectStore("vaults"),
      read = table.get(id);
    read.onsuccess = () => {
      if (!value) return;
      if (expected !== false && read.result?.stamp !== expected) return tx.abort();
      table.put(value, id);
    };
    tx.oncomplete = () => ok(value || read.result);
    tx.onabort = () =>
      fail(Error("Изменения не записаны. Проверьте место и другие вкладки, затем откройте дневник заново."));
  });
}
// One transaction removes only this diary and its offline login mappings.
async function purge(owner, stamp, active) {
  const store = await local();
  active();
  return new Promise((resolve, reject) => {
    const tx = store.transaction("vaults", "readwrite");
    const table = tx.objectStore("vaults");
    const current = table.get(owner);
    current.onsuccess = () => {
      if (!stamp || current.result?.stamp !== stamp) return tx.abort();
      table.delete(owner);
      if (owner !== "guest") {
        const refs = table.openCursor(IDBKeyRange.bound("session:", "session;"));
        refs.onsuccess = () => {
          const c = refs.result;
          if (!c) return;
          if (c.value.owner === owner) c.delete();
          c.continue();
        };
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(Error("Копия на устройстве изменилась или недоступна. Откройте дневник заново."));
  });
}
export const token = () => localStorage.getItem("rated_token") || "";
async function request(t, body, method = body ? "PUT" : "GET", restart = false) {
  if (t !== token()) throw Error("Сменился аккаунт.");
  const response = await fetch("/api/memoria", {
    method,
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout?.(15000),
    headers: {
      ...(restart ? { "X-Memoria-Start": "new" } : {}),
      Authorization: "Bearer " + t,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw Object.assign(Error("Сервер недоступен."), { status: response.status });
  return response.json();
}
export async function connect(account, onState) {
  const t = token();
  let owner = "guest",
    remote,
    deletedRevision = 0,
    detached = false,
    online = false;
  if (account) {
    if (!t) throw Error("Войдите в THE ARCHIVE.");
    const ref = "session:" + base64(await crypto.subtle.digest("SHA-256", utf8.encode(t)));
    try {
      const reply = await request(t);
      if (!/^[a-f0-9]{24}$/i.test(reply.owner)) throw Error();
      owner = reply.owner;
      remote = reply.snapshot;
      deletedRevision = reply.deletedRevision || 0;
      if (!Number.isSafeInteger(deletedRevision) || deletedRevision < 0 || (remote && deletedRevision))
        throw Error();
      online = true;
      await record(ref, { owner }, false);
    } catch (error) {
      if (error.status === 401) throw Error("Войдите в аккаунт ещё раз.");
      owner = (await record(ref))?.owner;
      if (!owner) throw Error("Для первого входа на устройстве нужна сеть.");
    }
  }
  let row = await record(owner),
    conflict = false,
    key,
    closed = false,
    incoming;
  const active = () => {
    if (closed || token() !== t) throw Error("Откройте дневник заново.");
  };
  const update = async (recordData) => {
    active();
    row = await record(owner, { ...recordData, stamp: crypto.randomUUID() }, row?.stamp);
  };
  if (online) {
    if (
      row &&
      ((deletedRevision && !(row.restart && row.snapshot.revision === deletedRevision)) ||
        (remote && remote.salt !== row.snapshot.salt))
    ) {
      // Other devices can retain independent or unsent edits. Offer backup
      // and local discard only. Never upload these into a different diary.
      detached = conflict = true;
    } else if (row?.dirty) {
      if (
        remote &&
        remote.ciphertext === row.snapshot.ciphertext &&
        remote.iv === row.snapshot.iv &&
        remote.salt === row.snapshot.salt
      )
        await update({ snapshot: remote, dirty: false });
      else conflict = row.snapshot.revision !== (remote?.revision || deletedRevision);
    } else if (remote && (!row || remote.revision > row.snapshot.revision)) incoming = remote;
    else if (
      row &&
      (!remote || remote.revision !== row.snapshot.revision || remote.ciphertext !== row.snapshot.ciphertext)
    )
      conflict = true;
  }
  if (account && !online && !row) throw Error("Сначала подключитесь к сети.");
  const salt = incoming?.salt || row?.snapshot.salt || base64(random(16));
  let queue = Promise.resolve();
  function enqueue(fn) {
    const work = queue.then(() => {
      active();
      return fn();
    });
    queue = work.catch(() => {});
    return work;
  }
  const status = () =>
    onState(
      !account
        ? "Гость · только этот браузер"
        : conflict
          ? "Разные версии · откройте настройки"
          : row?.dirty
            ? "На устройстве · ждёт отправки"
            : online
              ? "Аккаунт · синхронизировано"
              : "Без сети · копия устройства",
      conflict
    );
  async function push() {
    active();
    if (!account || !row?.dirty || conflict) {
      if (account && !online && !conflict && navigator.onLine)
        onState("Копия устройства · обновите в настройках");
      else status();
      return;
    }
    try {
      const { revision } = await request(t, row.snapshot, "PUT", row.restart);
      active();
      await update({ snapshot: { ...row.snapshot, revision }, dirty: false });
      online = true;
    } catch (e) {
      online = false;
      if (e.status === 409) conflict = true;
      if (e.status === 401) {
        onState("Сеанс истёк · войдите снова", false, true);
        return;
      }
    }
    if (!closed) status();
  }
  return {
    account,
    exists: !!(row || incoming),
    get conflict() {
      return conflict;
    },
    get detached() {
      return detached;
    },
    get dirty() {
      return !!row?.dirty;
    },
    get identity() {
      return salt;
    },
    async unlock(phrase) {
      const k = await derive(phrase, salt);
      let db;
      try {
        if (incoming || row) db = await decrypt(incoming || row.snapshot, k, owner);
      } catch {
        throw Error("Не удалось открыть. Проверьте фразу и целостность копии.");
      }
      // Never replace a known-good local copy until authentication succeeds.
      if (incoming) {
        await update({ snapshot: incoming, dirty: false });
        incoming = undefined;
      }
      active();
      key = k;
      return db;
    },
    save(db) {
      return enqueue(async () => {
        if (!key) throw Error("Дневник закрыт.");
        if (detached)
          throw Error("Дневник на сервере удалён или заменён. Сохраните местную копию в настройках.");
        const snapshot = {
          ...(await seal(db, key, salt, owner)),
          revision: row?.snapshot.revision ?? deletedRevision,
        };
        await update({ snapshot, dirty: account, restart: row ? !!row.restart : !!deletedRevision });
        active();
        status();
      });
    },
    sync() {
      return enqueue(push);
    },
    async backup(db) {
      active();
      return JSON.stringify({ format: "MEMORIA/1", ...(await seal(db, key, salt, "backup")) });
    },
    erase(scope, confirmation) {
      return enqueue(async () => {
        if (!key || !row || confirmation !== "УДАЛИТЬ" || !["device", "both"].includes(scope))
          throw Error("Подтвердите удаление MEMORIA.");
        if ((await record(owner))?.stamp !== row.stamp)
          throw Error("Копия изменилась в другой вкладке. Откройте дневник заново.");
        active();
        if (scope === "both") {
          if (!account || conflict || row.dirty || !row.snapshot.revision)
            throw Error("Сначала сверьте версии дневника с сервером. Удаление не выполнено.");
          const { revision, iv } = row.snapshot;
          try {
            const reply = await request(t, { revision, iv, confirm: "DELETE MEMORIA" }, "DELETE");
            if (reply.deletedRevision !== revision + 1) throw Error();
          } catch (error) {
            if (error.status === 409) {
              conflict = true;
              status();
              throw Error("Другая версия на сервере. Ничего не удалено. Сверьте версии.");
            }
            if (error.status === 401) throw Error("Войдите заново. Ничего не удалено.");
            throw Error(
              "Нет подтверждения от сервера. Местная копия сохранена. Откройте дневник заново и проверьте статус."
            );
          }
        }
        try {
          await purge(owner, row.stamp, active);
        } catch (error) {
          if (scope === "both") {
            detached = conflict = true;
            throw Error(
              "Серверная копия удалена. На устройстве остались данные. Откройте дневник заново и очистите местную копию."
            );
          }
          throw error;
        }
        closed = true;
        key = null;
        row = null;
      });
    },
    // Explicit conflict resolution requires the caller to confirm discarding one side.
    resolve(useLocal) {
      return enqueue(async () => {
        const fresh = await request(t);
        if (fresh.owner !== owner) throw Error("Сменился аккаунт.");
        if (
          !key ||
          !row ||
          !conflict ||
          detached ||
          !fresh.snapshot ||
          fresh.snapshot.salt !== row.snapshot.salt
        )
          throw Error("Дневник удалён или заменён. Откройте его заново.");
        if (useLocal) {
          await update({
            snapshot: { ...row.snapshot, revision: fresh.snapshot?.revision || 0 },
            dirty: true,
          });
          conflict = false;
          await push();
          if (row.dirty) throw Error("Отправка не подтверждена.");
        } else {
          if (!fresh.snapshot) throw Error("На сервере нет копии.");
          await decrypt(fresh.snapshot, key, owner);
          await update({ snapshot: fresh.snapshot, dirty: false });
        }
      });
    },
    close() {
      closed = true;
      key = null;
    },
  };
}
