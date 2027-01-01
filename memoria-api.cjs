"use strict";
// A single private encrypted snapshot per account. Mongo's _id index enforces
// uniqueness even if two devices initialize the same diary concurrently.
module.exports = function installMemoria(app, { express, mongoose, auth, User, publicDir }) {
  const path = require("path");
  app.get(/^\/memoria$/, (req, res) => {
    res.redirect(302, "/memoria/");
  });
  app.use(
    "/memoria",
    (req, res, next) => {
      res.set({
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src data: blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
        "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
        "Cache-Control": "no-cache",
        "X-Robots-Tag": "noindex",
      });
      next();
    },
    express.static(path.join(publicDir, "memoria"), { dotfiles: "deny", redirect: false, fallthrough: false })
  );

  const Vault = mongoose.model(
    "MemoriaVault",
    new mongoose.Schema(
      {
        _id: mongoose.Schema.Types.ObjectId,
        revision: { type: Number, required: true },
        salt: String,
        iv: String,
        ciphertext: String,
        deleted: Boolean,
      },
      { versionKey: false }
    )
  );
  const route = "/api/memoria";
  app.use(
    route,
    (req, res, next) => {
      res.set("Cache-Control", "private, no-store");
      res.vary("Authorization");
      if (!/^Bearer [^\s]+$/i.test(req.get("Authorization") || "")) return res.sendStatus(401);
      auth(req, res, next);
    },
    async (req, res, next) => {
      try {
        const id = req.user?.id;
        if (typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id) || !(await User.exists({ _id: id })))
          return res.sendStatus(401);
        res.locals.owner = id;
        next();
      } catch (error) {
        next(error);
      }
    }
  );
  app.get(route, async (req, res, next) => {
    try {
      const owner = res.locals.owner;
      const snapshot = await Vault.findById(owner).select("-_id").lean();
      if (snapshot?.deleted) return res.json({ owner, snapshot: null, deletedRevision: snapshot.revision });
      res.json({ owner, snapshot });
    } catch (error) {
      next(error);
    }
  });
  // Keep a monotonic fence, never a deleted payload. A previous device must
  // not re-create an erased diary by replaying an old revision or first PUT.
  app.delete(route, express.json({ limit: "1kb", inflate: false }), async (req, res, next) => {
    const b = req.body;
    if (
      !b ||
      Object.keys(b).sort().join() !== "confirm,iv,revision" ||
      Object.keys(req.query).length ||
      b.confirm !== "DELETE MEMORIA" ||
      !Number.isSafeInteger(b.revision) ||
      b.revision < 1 ||
      b.revision >= Number.MAX_SAFE_INTEGER ||
      typeof b.iv !== "string" ||
      !/^[a-zA-Z0-9+/]{16}$/.test(b.iv)
    )
      return res.sendStatus(400);
    try {
      const result = await Vault.updateOne(
        { _id: res.locals.owner, revision: b.revision, iv: b.iv, deleted: { $ne: true } },
        { $inc: { revision: 1 }, $set: { deleted: true }, $unset: { salt: 1, iv: 1, ciphertext: 1 } }
      );
      if (!result.matchedCount) return res.sendStatus(409);
      res.json({ deletedRevision: b.revision + 1 });
    } catch (error) {
      next(error);
    }
  });
  app.put(route, express.json({ limit: "15mb", inflate: false }), async (req, res, next) => {
    const b = req.body;
    if (
      !b ||
      Object.keys(b).sort().join() !== "ciphertext,iv,revision,salt" ||
      !Number.isSafeInteger(b.revision) ||
      b.revision < 0 ||
      b.revision >= Number.MAX_SAFE_INTEGER ||
      typeof b.salt !== "string" ||
      !/^[a-zA-Z0-9+/]{22}==$/.test(b.salt) ||
      typeof b.iv !== "string" ||
      !/^[a-zA-Z0-9+/]{16}$/.test(b.iv) ||
      typeof b.ciphertext !== "string" ||
      b.ciphertext.length > 14 * 1024 * 1024 ||
      b.ciphertext.length < 32 ||
      b.ciphertext.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+=*$/.test(b.ciphertext) ||
      b.ciphertext.endsWith("===")
    )
      return res.sendStatus(400);
    const _id = res.locals.owner,
      revision = b.revision + 1;
    const update = { revision, iv: b.iv, salt: b.salt, ciphertext: b.ciphertext };
    try {
      if (b.revision === 0) await Vault.create({ _id, ...update });
      else {
        const restarting = req.get("X-Memoria-Start") === "new";
        const match = restarting ? { deleted: true } : { deleted: { $ne: true }, salt: b.salt };
        const updated = await Vault.updateOne(
          { _id, revision: b.revision, ...match },
          { $set: update, $unset: { deleted: 1 } }
        );
        if (!updated.matchedCount) return res.sendStatus(409);
      }
      res.json({ revision });
    } catch (error) {
      if (error.code === 11000) return res.sendStatus(409);
      next(error);
    }
  });
};
