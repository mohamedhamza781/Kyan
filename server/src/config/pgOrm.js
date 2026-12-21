const crypto = require("crypto");
const { pool, ensureCollectionTable } = require("./db");

function generateObjectId() {
  return crypto.randomBytes(12).toString("hex");
}

class ObjectId extends String {
  constructor(val) {
    super(val ? String(val) : generateObjectId());
  }
  toHexString() {
    return this.toString();
  }
  equals(other) {
    return String(this) === String(other);
  }
}

function isValidObjectId(val) {
  return typeof val === "string" && /^[a-fA-F0-9]{24}$/.test(val);
}

function getByPath(obj, path) {
  if (!obj || !path) return undefined;
  if (path === "_id" && obj._id !== undefined) return obj._id;
  const parts = String(path).split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

function setByPath(obj, path, value) {
  const parts = String(path).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (cur[p] == null || typeof cur[p] !== "object") cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

function deleteByPath(obj, path) {
  const parts = String(path).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur == null) return;
    cur = cur[parts[i]];
  }
  if (cur && typeof cur === "object") delete cur[parts[parts.length - 1]];
}

function normalizeCmp(v) {
  if (v instanceof Date) return v.getTime();
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    const t = Date.parse(v);
    if (!Number.isNaN(t)) return t;
  }
  return v;
}

function matchesCondition(doc, cond) {
  if (!cond || typeof cond !== "object") return true;
  for (const [key, expected] of Object.entries(cond)) {
    if (key === "$or") {
      if (!Array.isArray(expected) || !expected.some((sub) => matchesCondition(doc, sub))) return false;
      continue;
    }
    if (key === "$and") {
      if (!Array.isArray(expected) || !expected.every((sub) => matchesCondition(doc, sub))) return false;
      continue;
    }
    if (key === "$nor") {
      if (Array.isArray(expected) && expected.some((sub) => matchesCondition(doc, sub))) return false;
      continue;
    }
    const actual = getByPath(doc, key);
    if (expected && typeof expected === "object" && !Array.isArray(expected) && !(expected instanceof Date) && !(expected instanceof RegExp)) {
      const ops = Object.entries(expected);
      const isOp = ops.some(([k]) => k.startsWith("$"));
      if (isOp) {
        for (const [op, val] of ops) {
          if (op === "$eq" && String(actual) !== String(val)) return false;
          if (op === "$ne" && String(actual) === String(val)) return false;
          if (op === "$gt" && !(normalizeCmp(actual) > normalizeCmp(val))) return false;
          if (op === "$gte" && !(normalizeCmp(actual) >= normalizeCmp(val))) return false;
          if (op === "$lt" && !(normalizeCmp(actual) < normalizeCmp(val))) return false;
          if (op === "$lte" && !(normalizeCmp(actual) <= normalizeCmp(val))) return false;
          if (op === "$in") {
            const list = Array.isArray(val) ? val.map(String) : [];
            if (Array.isArray(actual)) {
              if (!actual.some((a) => list.includes(String(a)))) return false;
            } else if (!list.includes(String(actual))) {
              return false;
            }
          }
          if (op === "$nin") {
            const list = Array.isArray(val) ? val.map(String) : [];
            if (list.includes(String(actual))) return false;
          }
          if (op === "$exists") {
            const exists = actual !== undefined;
            if (Boolean(val) !== exists) return false;
          }
          if (op === "$regex") {
            const re = val instanceof RegExp ? val : new RegExp(val, expected.$options || "i");
            if (!re.test(String(actual ?? ""))) return false;
          }
        }
        continue;
      }
    }
    if (expected instanceof RegExp) {
      if (!expected.test(String(actual ?? ""))) return false;
    } else if (expected === null) {
      if (actual !== null && actual !== undefined) return false;
    } else if (Array.isArray(actual)) {
      if (!actual.map(String).includes(String(expected))) return false;
    } else if (String(actual) !== String(expected)) {
      return false;
    }
  }
  return true;
}

function applyUpdate(doc, update) {
  if (!update || typeof update !== "object") return doc;
  const next = JSON.parse(JSON.stringify(doc));
  const hasDollar = Object.keys(update).some((k) => k.startsWith("$"));
  if (!hasDollar) {
    Object.assign(next, update);
  } else {
    if (update.$set) {
      for (const [k, v] of Object.entries(update.$set)) setByPath(next, k, v);
    }
    if (update.$setOnInsert && !doc._id) {
      for (const [k, v] of Object.entries(update.$setOnInsert)) setByPath(next, k, v);
    }
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) deleteByPath(next, k);
    }
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        const cur = Number(getByPath(next, k) ?? 0);
        setByPath(next, k, cur + Number(v));
      }
    }
    if (update.$push) {
      for (const [k, v] of Object.entries(update.$push)) {
        const arr = Array.isArray(getByPath(next, k)) ? [...getByPath(next, k)] : [];
        if (v && typeof v === "object" && Array.isArray(v.$each)) arr.push(...v.$each);
        else arr.push(v);
        setByPath(next, k, arr);
      }
    }
    if (update.$addToSet) {
      for (const [k, v] of Object.entries(update.$addToSet)) {
        const arr = Array.isArray(getByPath(next, k)) ? [...getByPath(next, k)] : [];
        if (!arr.some((item) => JSON.stringify(item) === JSON.stringify(v))) arr.push(v);
        setByPath(next, k, arr);
      }
    }
    if (update.$pull) {
      for (const [k, v] of Object.entries(update.$pull)) {
        const arr = Array.isArray(getByPath(next, k)) ? getByPath(next, k) : [];
        setByPath(next, k, arr.filter((item) => String(item) !== String(v)));
      }
    }
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

class Schema {
  constructor(definition = {}, options = {}) {
    this.definition = definition;
    this.options = options;
    this.methods = {};
    this.statics = {};
    this.preHooks = [];
    this.postHooks = [];
    this.indexes = [];
    this.virtuals = {};
  }
  index(fields, opts) {
    this.indexes.push({ fields, opts });
    return this;
  }
  pre(hook, fn) {
    this.preHooks.push({ hook, fn });
    return this;
  }
  post(hook, fn) {
    this.postHooks.push({ hook, fn });
    return this;
  }
  virtual(name) {
    const v = {
      get: (fn) => {
        this.virtuals[name] = fn;
        return v;
      },
    };
    return v;
  }
}

Schema.Types = {
  ObjectId,
  Mixed: Object,
  String,
  Number,
  Boolean,
  Date,
  Array,
};

const modelsRegistry = new Map();

function applyDefaults(schema, input, isNew) {
  const out = { ...input };
  if (!out._id) out._id = generateObjectId();
  for (const [key, spec] of Object.entries(schema.definition || {})) {
    const def = spec && typeof spec === "object" && !Array.isArray(spec) ? spec : { type: spec };
    if (out[key] === undefined && def.default !== undefined) {
      out[key] = typeof def.default === "function" ? def.default() : JSON.parse(JSON.stringify(def.default));
    }
    if (typeof out[key] === "string") {
      if (def.trim) out[key] = out[key].trim();
      if (def.lowercase) out[key] = out[key].toLowerCase();
    }
  }
  const now = new Date().toISOString();
  if (schema.options?.timestamps !== false) {
    if (isNew && !out.createdAt) out.createdAt = now;
    out.updatedAt = now;
  }
  return out;
}

function hydrateDateFields(doc, schema) {
  if (!doc || !schema) return doc;
  for (const [key, spec] of Object.entries(schema.definition || {})) {
    const fieldType = spec && typeof spec === "object" && !Array.isArray(spec) ? spec.type : spec;
    if (fieldType === Date && doc[key] != null && !(doc[key] instanceof Date)) {
      const parsed = new Date(doc[key]);
      if (!Number.isNaN(parsed.getTime())) doc[key] = parsed;
    }
  }
  if (schema.options?.timestamps !== false) {
    for (const tsKey of ["createdAt", "updatedAt"]) {
      if (doc[tsKey] != null && !(doc[tsKey] instanceof Date)) {
        const parsed = new Date(doc[tsKey]);
        if (!Number.isNaN(parsed.getTime())) doc[tsKey] = parsed;
      }
    }
  }
  return doc;
}

function applySelect(doc, schema, selectExpr, isLean) {
  const copy = { ...doc };
  const hiddenByDefault = Object.entries(schema.definition || {})
    .filter(([, spec]) => spec && spec.select === false)
    .map(([k]) => k);

  if (!selectExpr) {
    for (const k of hiddenByDefault) delete copy[k];
  } else {
    const tokens = String(selectExpr).trim().split(/\s+/);
    const includes = tokens.filter((t) => !t.startsWith("-") && !t.startsWith("+"));
    const excludes = tokens.filter((t) => t.startsWith("-")).map((t) => t.slice(1));
    const forceIncludes = tokens.filter((t) => t.startsWith("+")).map((t) => t.slice(1));
    if (includes.length > 0) {
      const picked = { _id: copy._id };
      for (const f of includes) picked[f] = copy[f];
      return hydrateDateFields(picked, schema);
    }
    for (const k of hiddenByDefault) {
      if (!forceIncludes.includes(k)) delete copy[k];
    }
    for (const k of excludes) delete copy[k];
  }
  return hydrateDateFields(isLean ? copy : copy, schema);
}

function wrapDocument(ModelClass, raw, originalSnapshot) {
  const doc = hydrateDateFields({ ...raw }, ModelClass?.schema);
  Object.defineProperty(doc, "_model", { value: ModelClass, enumerable: false });
  Object.defineProperty(doc, "_orig", { value: originalSnapshot || { ...raw }, enumerable: false });
  Object.defineProperty(doc, "id", { get() { return String(this._id); }, enumerable: false });
  Object.defineProperty(doc, "isModified", {
    value(field) {
      if (!field) return JSON.stringify(this) !== JSON.stringify(this._orig);
      return JSON.stringify(this[field]) !== JSON.stringify(this._orig[field]);
    },
    enumerable: false,
  });
  Object.defineProperty(doc, "toObject", {
    value() { return { ...this }; },
    enumerable: false,
  });
  Object.defineProperty(doc, "toJSON", {
    value() { return { ...this }; },
    enumerable: false,
  });
  Object.defineProperty(doc, "save", {
    value: async function () {
      return ModelClass._saveInstance(this);
    },
    enumerable: false,
  });
  for (const [mName, fn] of Object.entries(ModelClass.schema.methods || {})) {
    Object.defineProperty(doc, mName, { value: fn, enumerable: false });
  }
  return doc;
}

class QueryBuilder {
  constructor(executor) {
    this._executor = executor;
    this._sort = null;
    this._limit = null;
    this._skip = 0;
    this._select = null;
    this._populates = [];
    this._lean = false;
  }
  sort(s) { this._sort = s; return this; }
  limit(n) { this._limit = Number(n); return this; }
  skip(n) { this._skip = Number(n); return this; }
  select(s) { this._select = s; return this; }
  lean() { this._lean = true; return this; }
  populate(path, select) {
    if (typeof path === "string") this._populates.push({ path, select });
    else if (path && typeof path === "object") this._populates.push(path);
    return this;
  }
  exec() {
    return this._executor(this);
  }
  then(resolve, reject) {
    return this.exec().then(resolve, reject);
  }
}

function evalExpr(doc, expr) {
  if (typeof expr === "string" && expr.startsWith("$")) return getByPath(doc, expr.slice(1));
  if (expr && typeof expr === "object" && !Array.isArray(expr)) {
    if (expr.$hour) {
      const d = new Date(evalExpr(doc, expr.$hour));
      return Number.isNaN(d.getTime()) ? 0 : d.getUTCHours();
    }
    if (expr.$dateToString) {
      const d = new Date(evalExpr(doc, expr.$dateToString.date));
      return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
    }
    if (expr.$ifNull) {
      const a = evalExpr(doc, expr.$ifNull[0]);
      return a !== undefined && a !== null ? a : evalExpr(doc, expr.$ifNull[1]);
    }
    if (expr.$cond) {
      const [cond, tVal, fVal] = Array.isArray(expr.$cond) ? expr.$cond : [expr.$cond.if, expr.$cond.then, expr.$cond.else];
      return evalExpr(doc, cond) ? evalExpr(doc, tVal) : evalExpr(doc, fVal);
    }
  }
  return expr;
}

function model(name, schema) {
  const tableName = (schema?.options?.collection || `${name.toLowerCase()}s`).replace(/[^a-zA-Z0-9_]/g, "_");

  class PgModel {
    constructor(data = {}) {
      const prepared = applyDefaults(schema, data, true);
      return wrapDocument(PgModel, prepared, {});
    }

    static async _allRows() {
      await ensureCollectionTable(tableName);
      const res = await pool.query(`SELECT data FROM "${tableName}"`);
      return res.rows.map((r) => r.data);
    }

    static async _saveInstance(instance) {
      await ensureCollectionTable(tableName);
      for (const h of schema.preHooks.filter((x) => x.hook === "save")) {
        await new Promise((resolve, reject) => {
          const maybe = h.fn.call(instance, (err) => (err ? reject(err) : resolve()));
          if (maybe && typeof maybe.then === "function") maybe.then(resolve, reject);
        });
      }
      const clean = applyDefaults(schema, { ...instance }, !instance._orig?._id);
      await pool.query(
        `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
         VALUES ($1, $2::jsonb, COALESCE($3::timestamptz, NOW()), NOW())
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
        [String(clean._id), JSON.stringify(clean), clean.createdAt || null],
      );
      return wrapDocument(PgModel, clean, clean);
    }

    static async _resolvePopulates(docs, populates) {
      if (!populates || populates.length === 0 || docs.length === 0) return docs;
      for (const pop of populates) {
        const refName = schema.definition?.[pop.path]?.ref || pop.model;
        const RefModel = refName ? modelsRegistry.get(refName) : null;
        if (!RefModel) continue;
        const ids = [...new Set(docs.map((d) => d[pop.path]).filter(Boolean).map(String))];
        if (ids.length === 0) continue;
        const related = await RefModel.find({ _id: { $in: ids } }).select(pop.select).lean();
        const byId = new Map(related.map((r) => [String(r._id), r]));
        for (const d of docs) {
          if (d[pop.path] != null) d[pop.path] = byId.get(String(d[pop.path])) ?? d[pop.path];
        }
      }
      return docs;
    }

    static find(filter = {}) {
      return new QueryBuilder(async (qb) => {
        let rows = (await PgModel._allRows()).filter((d) => matchesCondition(d, filter));
        if (qb._sort) {
          const entries = Object.entries(qb._sort);
          rows.sort((a, b) => {
            for (const [k, dir] of entries) {
              const va = normalizeCmp(getByPath(a, k));
              const vb = normalizeCmp(getByPath(b, k));
              if (va < vb) return dir === -1 || dir === "desc" ? 1 : -1;
              if (va > vb) return dir === -1 || dir === "desc" ? -1 : 1;
            }
            return 0;
          });
        }
        if (qb._skip) rows = rows.slice(qb._skip);
        if (qb._limit != null) rows = rows.slice(0, qb._limit);
        rows = rows.map((r) => applySelect(r, schema, qb._select, qb._lean));
        await PgModel._resolvePopulates(rows, qb._populates);
        return qb._lean ? rows : rows.map((r) => wrapDocument(PgModel, r, r));
      });
    }

    static findOne(filter = {}) {
      return new QueryBuilder(async (qb) => {
        const list = await PgModel.find(filter).sort(qb._sort).select(qb._select).limit(1).lean();
        if (!list[0]) return null;
        await PgModel._resolvePopulates(list, qb._populates);
        return qb._lean ? list[0] : wrapDocument(PgModel, list[0], list[0]);
      });
    }

    static findById(id) {
      return PgModel.findOne({ _id: String(id) });
    }

    static async exists(filter = {}) {
      const doc = await PgModel.findOne(filter).select("_id").lean();
      return doc ? { _id: doc._id } : null;
    }

    static async create(payload) {
      if (Array.isArray(payload)) {
        const out = [];
        for (const item of payload) out.push(await PgModel._saveInstance(new PgModel(item)));
        return out;
      }
      return PgModel._saveInstance(new PgModel(payload));
    }

    static async insertMany(items) {
      return PgModel.create(items);
    }

    static findOneAndUpdate(filter, update, options = {}) {
      return new QueryBuilder(async (qb) => {
        const existing = await PgModel.findOne(filter).lean();
        if (!existing && !options.upsert) return null;
        const base = existing || applyDefaults(schema, { ...filter }, true);
        const updated = applyUpdate(base, update);
        await ensureCollectionTable(tableName);
        await pool.query(
          `INSERT INTO "${tableName}" (id, data, created_at, updated_at)
           VALUES ($1, $2::jsonb, COALESCE($3::timestamptz, NOW()), NOW())
           ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
          [String(updated._id), JSON.stringify(updated), updated.createdAt || null],
        );
        const resultDoc = options.new === false && existing ? existing : updated;
        const out = applySelect(resultDoc, schema, qb._select, qb._lean);
        await PgModel._resolvePopulates([out], qb._populates);
        return qb._lean ? out : wrapDocument(PgModel, out, out);
      });
    }

    static findByIdAndUpdate(id, update, options = {}) {
      return PgModel.findOneAndUpdate({ _id: String(id) }, update, options);
    }

    static async updateOne(filter, update, options = {}) {
      const res = await PgModel.findOneAndUpdate(filter, update, options);
      return { matchedCount: res ? 1 : 0, modifiedCount: res ? 1 : 0 };
    }

    static async updateMany(filter, update) {
      const rows = await PgModel.find(filter).lean();
      for (const r of rows) await PgModel.findByIdAndUpdate(r._id, update);
      return { matchedCount: rows.length, modifiedCount: rows.length };
    }

    static async deleteOne(filter) {
      const row = await PgModel.findOne(filter).lean();
      if (!row) return { deletedCount: 0 };
      await ensureCollectionTable(tableName);
      await pool.query(`DELETE FROM "${tableName}" WHERE id = $1`, [String(row._id)]);
      return { deletedCount: 1 };
    }

    static async deleteMany(filter = {}) {
      const rows = await PgModel.find(filter).lean();
      if (rows.length === 0) return { deletedCount: 0 };
      await ensureCollectionTable(tableName);
      await pool.query(`DELETE FROM "${tableName}" WHERE id = ANY($1::text[])`, [rows.map((r) => String(r._id))]);
      return { deletedCount: rows.length };
    }

    static findByIdAndDelete(id) {
      return new QueryBuilder(async () => {
        const doc = await PgModel.findById(id).lean();
        if (!doc) return null;
        await PgModel.deleteOne({ _id: String(id) });
        return doc;
      });
    }

    static findOneAndDelete(filter) {
      return new QueryBuilder(async () => {
        const doc = await PgModel.findOne(filter).lean();
        if (!doc) return null;
        await PgModel.deleteOne({ _id: String(doc._id) });
        return doc;
      });
    }

    static async countDocuments(filter = {}) {
      const rows = (await PgModel._allRows()).filter((d) => matchesCondition(d, filter));
      return rows.length;
    }

    static async distinct(field, filter = {}) {
      const rows = (await PgModel._allRows()).filter((d) => matchesCondition(d, filter));
      return [...new Set(rows.map((r) => getByPath(r, field)).filter((v) => v !== undefined))];
    }

    static async bulkWrite(ops = []) {
      for (const op of ops) {
        if (op.insertOne) await PgModel.create(op.insertOne.document);
        else if (op.updateOne) await PgModel.updateOne(op.updateOne.filter, op.updateOne.update, { upsert: op.updateOne.upsert });
        else if (op.deleteOne) await PgModel.deleteOne(op.deleteOne.filter);
      }
      return { ok: 1 };
    }

    static async aggregate(pipeline = []) {
      let rows = await PgModel._allRows();
      for (const stage of pipeline) {
        if (stage.$match) {
          rows = rows.filter((r) => matchesCondition(r, stage.$match));
        } else if (stage.$unwind) {
          const field = typeof stage.$unwind === "string" ? stage.$unwind.slice(1) : stage.$unwind.path.slice(1);
          const next = [];
          for (const r of rows) {
            const arr = getByPath(r, field);
            if (Array.isArray(arr)) {
              for (const item of arr) next.push({ ...r, [field]: item });
            }
          }
          rows = next;
        } else if (stage.$group) {
          const groups = new Map();
          const { _id: idSpec, ...accSpecs } = stage.$group;
          for (const r of rows) {
            const isOperatorObj =
              idSpec &&
              typeof idSpec === "object" &&
              !Array.isArray(idSpec) &&
              Object.keys(idSpec).some((k) => k.startsWith("$"));
            const groupKeyVal =
              idSpec === null
                ? null
                : typeof idSpec === "object" && !isOperatorObj
                  ? Object.fromEntries(Object.entries(idSpec).map(([k, v]) => [k, evalExpr(r, v)]))
                  : evalExpr(r, idSpec);
            const mapKey = JSON.stringify(groupKeyVal);
            if (!groups.has(mapKey)) {
              const init = { _id: groupKeyVal };
              for (const [field, opObj] of Object.entries(accSpecs)) {
                const [op] = Object.keys(opObj);
                init[field] = op === "$min" ? Infinity : op === "$max" ? -Infinity : op === "$push" || op === "$addToSet" ? [] : 0;
              }
              groups.set(mapKey, { out: init, count: 0 });
            }
            const g = groups.get(mapKey);
            g.count += 1;
            for (const [field, opObj] of Object.entries(accSpecs)) {
              const [[op, arg]] = Object.entries(opObj);
              const val = evalExpr(r, arg);
              if (op === "$sum") g.out[field] += Number(val ?? 0);
              else if (op === "$avg") g.out[field] += Number(val ?? 0);
              else if (op === "$min" && val != null && val < g.out[field]) g.out[field] = val;
              else if (op === "$max" && val != null && val > g.out[field]) g.out[field] = val;
              else if (op === "$first" && g.count === 1) g.out[field] = val;
              else if (op === "$last") g.out[field] = val;
              else if (op === "$push") g.out[field].push(val);
              else if (op === "$addToSet" && !g.out[field].includes(val)) g.out[field].push(val);
            }
          }
          rows = [...groups.values()].map(({ out, count }) => {
            for (const [field, opObj] of Object.entries(accSpecs)) {
              if (opObj.$avg && count > 0) out[field] = out[field] / count;
            }
            return out;
          });
        } else if (stage.$sort) {
          const entries = Object.entries(stage.$sort);
          rows.sort((a, b) => {
            for (const [k, dir] of entries) {
              const va = normalizeCmp(getByPath(a, k));
              const vb = normalizeCmp(getByPath(b, k));
              if (va < vb) return dir === -1 ? 1 : -1;
              if (va > vb) return dir === -1 ? -1 : 1;
            }
            return 0;
          });
        } else if (stage.$skip) {
          rows = rows.slice(stage.$skip);
        } else if (stage.$limit) {
          rows = rows.slice(0, stage.$limit);
        } else if (stage.$project) {
          rows = rows.map((r) => {
            const out = {};
            for (const [k, v] of Object.entries(stage.$project)) {
              if (v === 1) out[k] = getByPath(r, k);
              else if (v && typeof v !== "number") out[k] = evalExpr(r, v);
            }
            if (stage.$project._id !== 0 && out._id === undefined && r._id !== undefined) out._id = r._id;
            return out;
          });
        } else if (stage.$count) {
          rows = [{ [stage.$count]: rows.length }];
        }
      }
      return rows;
    }
  }

  PgModel.schema = schema;
  PgModel.modelName = name;
  for (const [sName, fn] of Object.entries(schema.statics || {})) {
    PgModel[sName] = fn;
  }
  modelsRegistry.set(name, PgModel);
  return PgModel;
}

module.exports = {
  Schema,
  model,
  models: modelsRegistry,
  Types: { ObjectId },
  isValidObjectId,
  set: () => {},
  connect: async () => {},
  connection: { on: () => {}, host: "localhost", name: "kyan_lota" },
};
