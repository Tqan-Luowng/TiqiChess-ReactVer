import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
// server/mvcs/utils/http.ts
async function readJsonBody(req) {
	if ("body" in req && req.body !== void 0) {
		if (typeof req.body === "string") return JSON.parse(req.body);
		return req.body;
	}
	const stream = req;
	const chunks = [];
	for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
	const raw = Buffer.concat(chunks).toString("utf8").trim();
	if (!raw) return {};
	return JSON.parse(raw);
}
function createNodeResponseAdapter(res) {
	let statusCode = 200;
	const adapter = {
		status(code) {
			statusCode = code;
			return adapter;
		},
		setHeader(name, value) {
			res.setHeader(name, value);
		},
		json(data) {
			if (!res.headersSent) {
				res.statusCode = statusCode;
				res.setHeader("Content-Type", "application/json; charset=utf-8");
			}
			res.end(JSON.stringify(data));
		}
	};
	return adapter;
}
function sendError(res, status, code, error) {
	res.status(status).json({
		error,
		code
	});
}
async function parseValidatedBody(req, res, schema) {
	try {
		const raw = await readJsonBody(req);
		const parsed = schema.safeParse(raw);
		if (!parsed.success) {
			sendError(res, 400, "VALIDATION_ERROR", parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "));
			return null;
		}
		return parsed.data;
	} catch (err) {
		sendError(res, 400, "INVALID_JSON", err instanceof Error ? err.message : "JSON payload không hợp lệ");
		return null;
	}
}
function withServerlessHandler(controller) {
	return async function handler(req, res) {
		const safeRes = typeof res.status === "function" && typeof res.json === "function" ? res : createNodeResponseAdapter(res);
		try {
			await controller(req, safeRes);
		} catch (err) {
			sendError(safeRes, 500, "INTERNAL_ERROR", err instanceof Error ? err.message : "Internal Server Error");
		}
	};
}
function handleCorsAndMethod(req, res, allowedMethod) {
	res.setHeader("Access-Control-Allow-Origin", "*");
	res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
	res.setHeader("Access-Control-Allow-Headers", "Content-Type");
	if (req.method === "OPTIONS") {
		res.status(204).json({});
		return false;
	}
	if (req.method !== allowedMethod) {
		sendError(res, 405, "METHOD_NOT_ALLOWED", `Chỉ hỗ trợ ${allowedMethod}`);
		return false;
	}
	return true;
}
// node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
	const numericValues = Object.values(entries).filter((v) => typeof v === "number");
	return Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
}
function joinValues(array, separator = "|") {
	return array.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
	if (typeof value === "bigint") return value.toString();
	return value;
}
var Cached = class {
	constructor(getter) {
		this._getter = getter;
		this._value = void 0;
	}
	get value() {
		const getter = this._getter;
		if (getter !== void 0) {
			this._value = getter();
			this._getter = void 0;
		}
		return this._value;
	}
};
function cached(getter) {
	return new Cached(getter);
}
function nullish(input) {
	return input === null || input === void 0;
}
function cleanRegex(source) {
	const start = source.startsWith("^") ? 1 : 0;
	const end = source.endsWith("$") ? source.length - 1 : source.length;
	return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
	const ratio = val / step;
	const roundedRatio = Math.round(ratio);
	const tolerance = 4 * Number.EPSILON * Math.max(Math.abs(ratio), 1);
	if (Math.abs(ratio - roundedRatio) < tolerance) return 0;
	return ratio - roundedRatio;
}
function assignProp(target, prop, value) {
	Object.defineProperty(target, prop, {
		value,
		writable: true,
		enumerable: true,
		configurable: true
	});
}
/**
* Whichever object a def's `shape` currently answers from: the one the caller passed until the first read, the frozen copy after it.
*
* Its keys and descriptors read without invoking anything, which is what lets a discriminated union check its discriminator, and the cycle walk read a shape, without resolving a getter that references the schema being constructed. A def that answers `shape` from an accessor of its own has none.
*/
function rawShape(def) {
	const desc = Object.getOwnPropertyDescriptor(def, "shape");
	return desc?.get ? desc.get.raw : desc?.value;
}
function sourceShape(schema) {
	return rawShape(schema._zod.def) ?? schema._zod.def.shape;
}
function deferProp(target, key, getter) {
	Object.defineProperty(target, key, {
		get() {
			const value = getter();
			assignProp(this, key, value);
			return value;
		},
		enumerable: true,
		configurable: true
	});
}
function putProp(target, key, value) {
	if (key in target) assignProp(target, key, value);
	else target[key] = value;
}
/**
* Copies `keys` of `source`'s shape onto `target`, each value passed through `wrap`.
*
* A key the source has resolved is copied through now, so the derived shape states it outright and nothing has to resolve it to learn what it holds. A key the source still defers stays deferred, and reads back through the source's own `shape`, so it resolves once and both shapes get that one schema.
*/
function mirrorShape(target, source, keys, wrap) {
	const raw = sourceShape(source);
	for (const key of keys) {
		const desc = Object.getOwnPropertyDescriptor(raw, key);
		if (!desc.enumerable) continue;
		if (desc.get) deferProp(target, key, () => {
			const value = source._zod.def.shape[key];
			return wrap ? wrap(value, key) : value;
		});
		else putProp(target, key, wrap ? wrap(desc.value, key) : desc.value);
	}
}
function mirrorProps(target, source) {
	for (const key of Reflect.ownKeys(source)) {
		const desc = Object.getOwnPropertyDescriptor(source, key);
		if (!desc.enumerable) continue;
		if (desc.get) deferProp(target, key, () => source[key]);
		else putProp(target, key, desc.value);
	}
}
function mergeDefs(...defs) {
	const mergedDescriptors = {};
	for (const def of defs) {
		const descriptors = Object.getOwnPropertyDescriptors(def);
		Object.assign(mergedDescriptors, descriptors);
	}
	return Object.defineProperties({}, mergedDescriptors);
}
function esc(str) {
	return JSON.stringify(str);
}
function slugify(input) {
	return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
	return typeof data === "object" && data !== null && !Array.isArray(data);
}
var allowsEval = /* @__PURE__*/ cached(() => {
	if (globalConfig.jitless) return false;
	if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) return false;
	try {
		new Function("");
		return true;
	} catch (_) {
		return false;
	}
});
function isPlainObject(o) {
	if (isObject(o) === false) return false;
	const ctor = o.constructor;
	if (ctor === void 0) return true;
	if (typeof ctor !== "function") return true;
	const prot = ctor.prototype;
	if (isObject(prot) === false) return false;
	if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) return false;
	return true;
}
function shallowClone(o) {
	if (isPlainObject(o)) return { ...o };
	if (Array.isArray(o)) return [...o];
	if (o instanceof Map) return new Map(o);
	if (o instanceof Set) return new Set(o);
	return o;
}
var propertyKeyTypes = /* @__PURE__*/ new Set([
	"string",
	"number",
	"symbol"
]);
function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
	const cl = new inst._zod.constr(def ?? inst._zod.def);
	if (!def || params?.parent) cl._zod.parent = inst;
	return cl;
}
function normalizeParams(_params) {
	const params = _params;
	if (!params) return {};
	if (typeof params === "string") return { error: () => params };
	if (params?.message !== void 0) {
		if (params?.error !== void 0) throw new Error("Cannot specify both `message` and `error` params");
		params.error = params.message;
	}
	delete params.message;
	if (typeof params.error === "string") return {
		...params,
		error: () => params.error
	};
	return params;
}
function stringifyPrimitive(value) {
	if (typeof value === "bigint") return value.toString() + "n";
	if (typeof value === "string") return `"${value}"`;
	return `${value}`;
}
function optionalKeys(shape) {
	return Object.keys(shape).filter((k) => {
		return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
	});
}
var NUMBER_FORMAT_RANGES = /*@__PURE__*/ (() => ({
	safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
	int32: [-0x80000000, 0x7fffffff],
	uint32: [0, 0xffffffff],
	float32: [-34028234663852886e22, 34028234663852886e22],
	float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
}))();
var BIGINT_FORMAT_RANGES = {
	int64: [/* @__PURE__*/ BigInt("-9223372036854775808"), /* @__PURE__*/ BigInt("9223372036854775807")],
	uint64: [/* @__PURE__*/ BigInt(0), /* @__PURE__*/ BigInt("18446744073709551615")]
};
function pick(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".pick() cannot be used on object schemas containing refinements");
	const newShape = {};
	mirrorShape(newShape, schema, maskedKeys(schema, mask));
	return clone(schema, mergeDefs(currDef, {
		shape: newShape,
		checks: []
	}));
}
function maskedKeys(schema, mask) {
	const raw = sourceShape(schema);
	const keys = [];
	for (const key of Reflect.ownKeys(mask)) {
		if (!Object.getOwnPropertyDescriptor(raw, key)?.enumerable) throw new Error(`Unrecognized key: "${String(key)}"`);
		if (mask[key]) keys.push(key);
	}
	return keys;
}
function omit(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".omit() cannot be used on object schemas containing refinements");
	const omitted = new Set(maskedKeys(schema, mask));
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)).filter((key) => !omitted.has(key)));
	return clone(schema, mergeDefs(currDef, {
		shape: newShape,
		checks: []
	}));
}
function extend(schema, shape) {
	if (!isPlainObject(shape)) throw new Error("Invalid input to extend: expected a plain object");
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) {
		const existingShape = sourceShape(schema);
		for (const key of Reflect.ownKeys(shape)) if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
	}
	return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function extended(schema, shape) {
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)));
	mirrorProps(newShape, shape);
	return newShape;
}
function safeExtend(schema, shape) {
	if (!isPlainObject(shape)) throw new Error("Invalid input to safeExtend: expected a plain object");
	return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function merge(a, b) {
	if (!b?._zod?.def) throw new Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");
	if (a._zod.def.checks?.length) throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
	const newShape = {};
	mirrorShape(newShape, a, Reflect.ownKeys(sourceShape(a)));
	mirrorShape(newShape, b, Reflect.ownKeys(sourceShape(b)));
	return clone(a, mergeDefs(a._zod.def, {
		shape: newShape,
		get catchall() {
			return b._zod.def.catchall;
		},
		checks: b._zod.def.checks ?? []
	}));
}
function partial(Class, schema, mask, name = "partial") {
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) throw new Error(`.${name}() cannot be used on object schemas containing refinements`);
	const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), Class && ((value, key) => selected && !selected.has(key) ? value : new Class({
		type: "optional",
		innerType: value
	})));
	return clone(schema, mergeDefs(schema._zod.def, {
		shape: newShape,
		checks: []
	}));
}
function required(Class, schema, mask) {
	const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
	const newShape = {};
	mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), (value, key) => selected && !selected.has(key) ? value : new Class({
		type: "nonoptional",
		innerType: value
	}));
	return clone(schema, mergeDefs(schema._zod.def, { shape: newShape }));
}
function aborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue !== true) return true;
	return false;
}
function explicitlyAborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue === false) return true;
	return false;
}
function prefixIssues(path, issues) {
	return issues.map((iss) => {
		var _a;
		(_a = iss).path ?? (_a.path = []);
		iss.path.unshift(path);
		return iss;
	});
}
function unwrapMessage(message) {
	return typeof message === "string" ? message : message?.message;
}
/** The leading size checks of `defChecks` that set an upper bound, each paired with it. */
function sizeCaps(defChecks) {
	const caps = [];
	for (const ch of defChecks ?? []) {
		const d = ch._zod.def;
		if (!/_(length|size)$|_equals$/.test(d.check)) break;
		const max = d.maximum ?? d.length ?? d.size;
		if (max >= 0) caps.push([max, ch]);
	}
	return caps;
}
function attachSchema(issues, start, inst) {
	var _a;
	for (let i = start; i < issues.length; i++) (_a = issues[i]).schema ?? (_a.schema = inst);
}
function finalizeIssue(iss, ctx, config) {
	var _a;
	const traits = iss.inst?._zod?.traits;
	if (traits?.has("$ZodType")) {
		if (traits.has("$ZodCheck")) (_a = iss).schema ?? (_a.schema = iss.inst);
		else iss.schema = iss.inst;
	}
	const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
	const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
	const full = {};
	for (const k of Object.keys(iss)) {
		if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__") continue;
		full[k] = iss[k];
	}
	full.path ?? (full.path = []);
	full.message = message;
	if (ctx?.reportInput) full.input = iss.input;
	return full;
}
var highSurrogate = /[\uD800-\uDBFF]/;
function codePointLength(str) {
	const units = str.length;
	if (!highSurrogate.test(str)) return units;
	let count = units;
	for (let i = 0; i < units - 1; i++) if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
		count--;
		i++;
	}
	return count;
}
function getLengthableOrigin(input) {
	if (Array.isArray(input)) return "array";
	if (typeof input === "string") return "string";
	return "unknown";
}
function parsedType(data) {
	const t = typeof data;
	switch (t) {
		case "number": return Number.isNaN(data) ? "nan" : "number";
		case "object": {
			if (data === null) return "null";
			if (Array.isArray(data)) return "array";
			const obj = data;
			if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) return obj.constructor.name;
		}
	}
	return t;
}
function issue(...args) {
	const [iss, input, inst] = args;
	if (typeof iss === "string") return {
		message: iss,
		code: "custom",
		input,
		inst
	};
	return { ...iss };
}
/**
* Installs a trait's members on its prototype. Each value builds that member for the instance on first read; the built value shadows the accessor as an own property, so a detached `const { parse } = schema` keeps working.
*
* Call this from a `proto` initializer, which runs once per prototype — never per instance.
*/
function members(proto, table) {
	for (const key in table) {
		const desc = Object.getOwnPropertyDescriptor(table, key);
		if (desc.get) Object.defineProperty(proto, key, {
			...desc,
			enumerable: false
		});
		else defineBound(proto, key, desc.value);
	}
}
/** Shadows a prototype member with an own value, so a getter that builds from the instance runs once. */
function own(inst, key, value, enumerable = true) {
	Object.defineProperty(inst, key, {
		configurable: true,
		writable: true,
		enumerable,
		value
	});
	return value;
}
/** Like {@link own}, for a member that was never an own data property and has to stay out of `Object.keys`. */
function hide(inst, key, value) {
	return own(inst, key, value, false);
}
/** Adds members a table derives from the instance: each builds on first read and shadows as own data, and assignment shadows the same way, as when these were own properties. */
/* @__NO_SIDE_EFFECTS__ */
function derived(computes, table) {
	for (const key in computes) {
		const compute = computes[key];
		Object.defineProperty(table, key, {
			configurable: true,
			enumerable: true,
			get() {
				return own(this, key, compute(this));
			},
			set(value) {
				own(this, key, value);
			}
		});
	}
	return table;
}
function defineBound(proto, key, fn) {
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			return this == null ? fn : own(this, key, fn.bind(this));
		},
		set(value) {
			own(this, key, value);
		}
	});
}
/** Returns the prototype to install on, or `undefined` if this group is already installed on it. */
function claim(inst, sentinel) {
	const proto = Object.getPrototypeOf(inst);
	return sentinel in proto ? void 0 : proto;
}
var installing;
var broke = false;
var breaker = {
	configurable: true,
	get() {
		broke = true;
	}
};
/**
* Installs a lazily-derived internal on the `_zod` prototype of `inst`'s
* constructor, computed from the internals object itself and cached there on
* first read. One accessor per constructor rather than one per instance.
*/
function defineLazyInternal(inst, key, compute) {
	const proto = Object.getPrototypeOf(inst._zod);
	if (key in proto && installing !== inst._zod) {
		installing = void 0;
		return;
	}
	installing = inst._zod;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			Object.defineProperty(this, key, breaker);
			const outer = broke;
			broke = false;
			try {
				const value = compute(this);
				if (broke) delete this[key];
				else Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					value
				});
				broke = broke || outer;
				return value;
			} catch (err) {
				delete this[key];
				broke = broke || outer;
				throw err;
			}
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				value
			});
		}
	});
}
/**
* Installs `key` on `inst`'s prototype, computed by `make` on first read and cached there as an own
* data property. One accessor per constructor rather than one per instance, because an own accessor
* puts every instance after the first into v8 dictionary mode. The key doubles as the sentinel.
*/
function installLazyProp(inst, key, make, enumerable) {
	const proto = claim(inst, key);
	if (!proto) return;
	Object.defineProperty(proto, key, {
		configurable: true,
		get() {
			const desc = {
				configurable: true,
				writable: true,
				enumerable,
				value: void 0
			};
			Object.defineProperty(this, key, desc);
			desc.value = make(this);
			Object.defineProperty(this, key, desc);
			return desc.value;
		},
		set(value) {
			Object.defineProperty(this, key, {
				configurable: true,
				writable: true,
				enumerable,
				value
			});
		}
	});
}
/** Marks the thunk `_catch` synthesises for a constant catch value. `Function.length` cannot tell that thunk from a user callback — rest and defaulted parameters both report arity 0 — and a user callback reads `ctx.error`, whose issues only finalize correctly against the caller's per-parse error map. Provenance can say what arity cannot. A plain string key rather than `Symbol.for`, whose call at module scope no bundler can prove pure — the same shape that anchored `urlCanParse` into every build. */
var CONSTANT_CATCH = "~constantCatch";
/** Wraps a constant catch value in a thunk tagged with {@link CONSTANT_CATCH}. */
function constantCatch(value) {
	const fn = () => value;
	fn[CONSTANT_CATCH] = true;
	return fn;
}
// node_modules/zod/v4/core/core.js
var _a$1;
var _zodDesc = {
	value: void 0,
	enumerable: false
};
var _E = "captureStackTrace" in Error ? Error : null;
function newError(Definition) {
	const E = _E;
	if (E) {
		const saved = E.stackTraceLimit;
		if (typeof saved === "number") {
			try {
				E.stackTraceLimit = 0;
			} catch {
				_E = null;
				return new Definition();
			}
			try {
				return new Definition();
			} finally {
				E.stackTraceLimit = saved;
			}
		}
	}
	return new Definition();
}
/* @__NO_SIDE_EFFECTS__ */
function $constructor(name, initializer, proto, params) {
	const zodProto = {};
	function Internals(def) {
		this.def = def;
		this.constr = _;
		this.traits = /* @__PURE__ */ new Set();
	}
	Internals.prototype = zodProto;
	const protoMembers = proto;
	const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
	function init(inst, def) {
		if (!inst._zod) {
			_zodDesc.value = new Internals(def);
			try {
				Object.defineProperty(inst, "_zod", _zodDesc);
			} finally {
				_zodDesc.value = void 0;
			}
		} else if (inst._zod.traits.has(name)) return;
		inst._zod.traits.add(name);
		initializer(inst, def);
		if (initialized) {
			const own = Object.getPrototypeOf(inst);
			const ctorProto = inst._zod.constr.prototype;
			let up = own;
			while (up && up !== ctorProto) up = Object.getPrototypeOf(up);
			const target = up ?? own;
			if (!initialized.has(target)) {
				initialized.add(target);
				members(target, protoMembers);
			}
		}
		const proto = _.prototype;
		for (const k in proto) {
			if (!Object.prototype.hasOwnProperty.call(proto, k)) continue;
			if (!(k in inst)) inst[k] = proto[k].bind(inst);
		}
	}
	const Parent = params?.Parent ?? Object;
	class Definition extends Parent {}
	Object.defineProperty(Definition, "name", { value: name });
	function _(def) {
		const inst = params?.Parent ? newError(Definition) : this;
		init(inst, def);
		const deferred = inst._zod.deferred;
		if (deferred) {
			for (const fn of deferred) fn();
			inst._zod.deferred = void 0;
		}
		const pp = globalThis.__zod_globalConfig?.postProcessor;
		if (pp) pp(inst);
		return inst;
	}
	Object.defineProperty(_, "init", { value: init });
	Object.defineProperty(_, Symbol.hasInstance, { value: (inst) => {
		if (params?.Parent && inst instanceof params.Parent) return true;
		return inst?._zod?.traits?.has(name);
	} });
	Object.defineProperty(_, "name", { value: name });
	return _;
}
var $ZodAsyncError = class extends Error {
	constructor() {
		super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
	}
};
var $ZodEncodeError = class extends Error {
	constructor(name) {
		super(`Encountered unidirectional transform during encode: ${name}`);
		this.name = "ZodEncodeError";
	}
};
(_a$1 = globalThis).__zod_globalConfig ?? (_a$1.__zod_globalConfig = {});
var globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
	if (newConfig) Object.assign(globalConfig, newConfig);
	return globalConfig;
}
// node_modules/zod/v4/core/errors.js
function _getMessage() {
	const internals = this._zod;
	internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
	return internals.message;
}
function _setMessage(value) {
	this._zod.message = value;
}
var _messageDesc = {
	get: _getMessage,
	set: _setMessage,
	enumerable: true,
	configurable: true
};
var _issuesDesc = {
	value: void 0,
	enumerable: false
};
var _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
var initializer$1 = (inst, def) => {
	inst.name = "$ZodError";
	_issuesDesc.value = def;
	Object.defineProperty(inst, "issues", _issuesDesc);
	_issuesDesc.value = void 0;
	Object.defineProperty(inst, "message", _messageDesc);
	const proto = Object.getPrototypeOf(inst);
	if (!_installedToString.has(proto)) {
		_installedToString.add(proto);
		Object.defineProperty(proto, "toString", {
			configurable: true,
			enumerable: false,
			get() {
				const value = () => this.message;
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
				return value;
			},
			set(value) {
				Object.defineProperty(this, "toString", {
					value,
					configurable: true,
					writable: true
				});
			}
		});
	}
};
var $ZodError = /* @__PURE__ */ $constructor("$ZodError", initializer$1);
/** Get-or-create `obj[key]` as an own data property. A path segment naming an inherited member
* ("toString", "constructor") would otherwise read through to the prototype, and assigning
* "__proto__" would hit the setter instead of creating a key. */
function node(obj, key, make) {
	if (!Object.prototype.hasOwnProperty.call(obj, key)) {
		if (key === "__proto__") Object.defineProperty(obj, key, {
			value: make(),
			writable: true,
			enumerable: true,
			configurable: true
		});
		else obj[key] = make();
	}
	return obj[key];
}
function flattenError(error, mapper = (issue) => issue.message) {
	const fieldErrors = {};
	const formErrors = [];
	for (const sub of error.issues) if (sub.path.length > 0) node(fieldErrors, sub.path[0], () => []).push(mapper(sub));
	else formErrors.push(mapper(sub));
	return {
		formErrors,
		fieldErrors
	};
}
function formatError(error, mapper = (issue) => issue.message) {
	const fieldErrors = { _errors: [] };
	const processError = (error, path = []) => {
		for (const issue of error.issues) if (issue.code === "invalid_union" && issue.errors.length) issue.errors.map((issues) => processError({ issues }, [...path, ...issue.path]));
		else if (issue.code === "invalid_key") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else if (issue.code === "invalid_element") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else {
			const fullpath = [...path, ...issue.path];
			if (fullpath.length === 0) fieldErrors._errors.push(mapper(issue));
			else {
				let curr = fieldErrors;
				let i = 0;
				while (i < fullpath.length) {
					const el = fullpath[i];
					const terminal = i === fullpath.length - 1;
					if (el === "_errors") {
						if (terminal) curr._errors.push(mapper(issue));
						i++;
						continue;
					}
					if (!Object.prototype.hasOwnProperty.call(curr, el)) Object.defineProperty(curr, el, {
						value: { _errors: [] },
						enumerable: true,
						writable: true,
						configurable: true
					});
					const node = curr[el];
					if (terminal) node._errors.push(mapper(issue));
					curr = node;
					i++;
				}
			}
		}
	};
	processError(error);
	return fieldErrors;
}
// node_modules/zod/v4/core/parse.js
function finalizeParams(callee, params) {
	return {
		callee: params?.callee ?? callee,
		Err: params?.Err
	};
}
var _parse = (_Err) => {
	const fn = (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: false
		} : { async: false };
		const result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) throw new $ZodAsyncError();
		if (result.issues.length) {
			const e = new ((_params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, _params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
var _parseAsync = (_Err) => {
	const fn = async (schema, value, _ctx, params) => {
		const ctx = _ctx ? {
			..._ctx,
			async: true
		} : { async: true };
		let result = schema._zod.run({
			value,
			issues: []
		}, ctx);
		if (result instanceof Promise) result = await result;
		if (result.issues.length) {
			const e = new ((params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
			captureStackTrace(e, params?.callee ?? fn);
			throw e;
		}
		return result.value;
	};
	return fn;
};
var _safeParse = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: false
	} : { async: false };
	const result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	return result.issues.length ? failure(_Err, result.issues, ctx) : {
		success: true,
		data: result.value
	};
};
function failure(Err, issues, ctx) {
	let error;
	return {
		success: false,
		get error() {
			if (!error) {
				error = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
				issues = void 0;
				ctx = void 0;
			}
			return error;
		},
		set error(e) {
			error = e;
			issues = void 0;
			ctx = void 0;
		}
	};
}
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true
	} : { async: true };
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	return result.issues.length ? failure(_Err, result.issues, ctx) : {
		success: true,
		data: result.value
	};
};
var COMPILE_INVALID = /* @__PURE__ */ Symbol.for("zod.compile.invalid");
var COMPILE_FALLBACK = /* @__PURE__ */ Symbol.for("zod.compile.fallback");
var validate = ((schema, value, _ctx) => {
	const validator = schema._zod.bag.validator;
	if (validator !== void 0) {
		if (validator(value) !== COMPILE_INVALID) return true;
		if (validator.definite === true && _ctx === void 0) return false;
	}
	return validateFallback(schema, value, _ctx);
});
function validateFallback(schema, value, _ctx) {
	const ctx = _ctx ? {
		..._ctx,
		async: false,
		abortEarly: true
	} : {
		async: false,
		abortEarly: true
	};
	const fallbackRun = schema._zod.bag.fallbackRun;
	let result;
	if (fallbackRun) {
		ctx[COMPILE_FALLBACK] = true;
		result = fallbackRun({
			value,
			issues: []
		}, ctx);
	} else result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	return result.issues.length === 0;
}
var validateAsync$1 = async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true,
		abortEarly: true
	} : {
		async: true,
		abortEarly: true
	};
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	return result.issues.length === 0;
};
var _encode = (_Err) => {
	const parse = _parse(_Err);
	const fn = (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			direction: "backward"
		} : { direction: "backward" };
		return parse(schema, value, ctx, finalizeParams(fn, _params));
	};
	return fn;
};
var _decode = (_Err) => {
	const parse = _parse(_Err);
	const fn = (schema, value, _ctx, _params) => {
		return parse(schema, value, _ctx, finalizeParams(fn, _params));
	};
	return fn;
};
var _encodeAsync = (_Err) => {
	const parseAsync = _parseAsync(_Err);
	const fn = async (schema, value, _ctx, _params) => {
		const ctx = _ctx ? {
			..._ctx,
			direction: "backward"
		} : { direction: "backward" };
		return await parseAsync(schema, value, ctx, finalizeParams(fn, _params));
	};
	return fn;
};
var _decodeAsync = (_Err) => {
	const parseAsync = _parseAsync(_Err);
	const fn = async (schema, value, _ctx, _params) => {
		return await parseAsync(schema, value, _ctx, finalizeParams(fn, _params));
	};
	return fn;
};
var _safeEncode = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParse(_Err)(schema, value, ctx);
};
var _safeDecode = (_Err) => (schema, value, _ctx) => {
	return _safeParse(_Err)(schema, value, _ctx);
};
var _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParseAsync(_Err)(schema, value, ctx);
};
var _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
	return _safeParseAsync(_Err)(schema, value, _ctx);
};
// node_modules/zod/v4/core/regexes.js
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
var cuid = /^[cC][0-9a-z]{6,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
function nanoidOfLength(length) {
	return new RegExp(`^[a-zA-Z0-9_-]{${length}}$`);
}
/** ISO 8601-1 duration regex. Does not support the 8601-2 extensions like negative durations or fractional/negative components. */
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
/** A regex for any UUID-like identifier: 8-4-4-4-12 hex pattern */
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
/** Returns a regex for validating an RFC 9562/4122 UUID.
*
* @param version Optionally specify a version 1-8. If no version is specified, all versions are supported. */
var uuid = (version) => {
	if (!version) return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
	return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
/** Practical email validation */
var email = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji$1 = `^(?=[\\s\\S]*[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3])[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$`;
function emoji() {
	return new RegExp(_emoji$1, "u");
}
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/;
var httpProtocol = /^https?$/;
var e164 = /^\+[1-9]\d{6,14}$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
/** Anchors a pattern source. The interpolation lives here rather than at the call site because
* esbuild will not drop a `@__PURE__` call whose own argument interpolates a variable, but it
* will drop `anchor(dateSource)`. Keeping it inline pinned `date` into every bundle. */
function anchor(source) {
	return new RegExp(`^${source}$`);
}
var date = /*@__PURE__*/ anchor(dateSource);
function timeSource(args) {
	const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
	return typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : args.seconds ? `${hhmm}:[0-5]\\d(?:\\.\\d+)?` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
}
function time(args) {
	return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
	const opts = ["Z"];
	if (args.offset) opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
	const qualified = `${timeSource({
		precision: args.precision,
		seconds: true
	})}(?:${opts.join("|")})`;
	const timeRegex = args.local ? `${qualified}|${timeSource({ precision: args.precision })}` : qualified;
	return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
var anyString = /^[\s\S]{0,}$/;
var number$1 = /^-?\d+(?:\.\d+)?$/;
var boolean$1 = /^(?:true|false)$/i;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;
// node_modules/zod/v4/core/checks.js
var $ZodCheck = /*@__PURE__*/ $constructor("$ZodCheck", (inst, def) => {
	var _a;
	inst._zod ?? (inst._zod = {});
	inst._zod.def = def;
	(_a = inst._zod).onattach ?? (_a.onattach = []);
});
/** Default `when` for length-based checks: run only on non-nullish values with a `length`. */
var _whenHasLength = (payload) => {
	const val = payload.value;
	return !nullish(val) && val.length !== void 0;
};
var numericOriginMap = {
	number: "number",
	bigint: "bigint",
	object: "date"
};
var $ZodCheckLessThan = /*@__PURE__*/ $constructor("$ZodCheckLessThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value <= def.value : payload.value < def.value) return;
		payload.issues.push({
			origin: numericOriginMap[typeof payload.value] ?? origin,
			code: "too_big",
			maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckGreaterThan = /*@__PURE__*/ $constructor("$ZodCheckGreaterThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value >= def.value : payload.value > def.value) return;
		payload.issues.push({
			origin: numericOriginMap[typeof payload.value] ?? origin,
			code: "too_small",
			minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckMultipleOf = /*@__PURE__*/ $constructor("$ZodCheckMultipleOf", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.check = (payload) => {
		if (typeof payload.value !== typeof def.value) throw new Error("Cannot mix number and bigint in multiple_of check.");
		if (typeof payload.value === "bigint" ? def.value !== BigInt(0) && payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0) return;
		payload.issues.push({
			origin: typeof payload.value,
			code: "not_multiple_of",
			divisor: def.value,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckNumberFormat = /*@__PURE__*/ $constructor("$ZodCheckNumberFormat", (inst, def) => {
	$ZodCheck.init(inst, def);
	def.format = def.format || "float64";
	const isInt = def.format?.includes("int");
	const origin = isInt ? "int" : "number";
	const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (isInt) {
			if (!Number.isInteger(input)) {
				payload.issues.push({
					expected: origin,
					format: def.format,
					code: "invalid_type",
					continue: false,
					input,
					inst
				});
				return;
			}
			if (!Number.isSafeInteger(input)) {
				if (input > 0) payload.issues.push({
					input,
					code: "too_big",
					maximum: Number.MAX_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				else payload.issues.push({
					input,
					code: "too_small",
					minimum: Number.MIN_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				return;
			}
		}
		if (input < minimum) payload.issues.push({
			origin: "number",
			input,
			code: "too_small",
			minimum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
		if (input > maximum) payload.issues.push({
			origin: "number",
			input,
			code: "too_big",
			maximum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckMaxLength = /*@__PURE__*/ $constructor("$ZodCheckMaxLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units > def.maximum ? codePointLength(input) : units) <= def.maximum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_big",
			maximum: def.maximum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckMinLength = /*@__PURE__*/ $constructor("$ZodCheckMinLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		if ((typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units) >= def.minimum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_small",
			minimum: def.minimum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckLengthEquals = /*@__PURE__*/ $constructor("$ZodCheckLengthEquals", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = _whenHasLength);
	inst._zod.check = (payload) => {
		const input = payload.value;
		const units = input.length;
		const length = typeof input === "string" && units >= def.length && units <= def.length * 2 ? codePointLength(input) : units;
		if (length === def.length) return;
		const origin = getLengthableOrigin(input);
		const tooBig = length > def.length;
		payload.issues.push({
			origin,
			...tooBig ? {
				code: "too_big",
				maximum: def.length
			} : {
				code: "too_small",
				minimum: def.length
			},
			inclusive: true,
			exact: true,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckStringFormat = /*@__PURE__*/ $constructor("$ZodCheckStringFormat", (inst, def) => {
	var _a, _b;
	$ZodCheck.init(inst, def);
	if (def.pattern) (_a = inst._zod).check ?? (_a.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: def.format,
			input: payload.value,
			...def.pattern ? { pattern: def.pattern.toString() } : {},
			inst,
			continue: !def.abort
		});
	});
	else (_b = inst._zod).check ?? (_b.check = () => {});
});
var $ZodCheckRegex = /*@__PURE__*/ $constructor("$ZodCheckRegex", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "regex",
			input: payload.value,
			pattern: def.pattern.toString(),
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckLowerCase = /*@__PURE__*/ $constructor("$ZodCheckLowerCase", (inst, def) => {
	def.pattern ?? (def.pattern = lowercase);
	$ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /*@__PURE__*/ $constructor("$ZodCheckUpperCase", (inst, def) => {
	def.pattern ?? (def.pattern = uppercase);
	$ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /*@__PURE__*/ $constructor("$ZodCheckIncludes", (inst, def) => {
	$ZodCheck.init(inst, def);
	const escapedRegex = escapeRegex(def.includes);
	def.pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position},}${escapedRegex}` : escapedRegex);
	inst._zod.check = (payload) => {
		if (payload.value.includes(def.includes, def.position)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "includes",
			includes: def.includes,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckStartsWith = /*@__PURE__*/ $constructor("$ZodCheckStartsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.check = (payload) => {
		if (payload.value.startsWith(def.prefix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "starts_with",
			prefix: def.prefix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckEndsWith = /*@__PURE__*/ $constructor("$ZodCheckEndsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.check = (payload) => {
		if (payload.value.endsWith(def.suffix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "ends_with",
			suffix: def.suffix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCheckOverwrite = /*@__PURE__*/ $constructor("$ZodCheckOverwrite", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.check = (payload) => {
		payload.value = def.tx(payload.value);
	};
});
// node_modules/zod/v4/core/doc.js
var Doc = class {
	constructor(args = [], closed = {}) {
		this.content = [];
		this.indent = 0;
		this.args = args;
		this.closed = closed;
	}
	indented(fn) {
		this.indent += 1;
		try {
			fn(this);
		} finally {
			this.indent -= 1;
		}
	}
	write(arg) {
		if (typeof arg === "function") {
			arg(this, { execution: "sync" });
			arg(this, { execution: "async" });
			return;
		}
		const lines = arg.split("\n").filter((x) => x);
		const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
		const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
		for (const line of dedented) this.content.push(line);
	}
	compile() {
		const F = Function;
		const content = this?.content ?? [``];
		return new F(...Object.keys(this.closed), `return function (${this.args.join(", ")}) {\n${content.join("\n")}\n};`)(...Object.values(this.closed));
	}
};
// node_modules/zod/v4/core/versions.js
var version = {
	major: 4,
	minor: 6,
	patch: 7
};
// node_modules/zod/v4/core/schemas.js
var $ZodType = /*@__PURE__*/ $constructor("$ZodType", (inst, def) => {
	var _a;
	inst ?? (inst = {});
	inst._zod.def = def;
	inst._zod.bag = inst._zod.bag || {};
	inst._zod.version = version;
	const defChecks = inst._zod.def.checks;
	const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
	for (const ch of checks) for (const fn of ch._zod.onattach) fn(inst);
	if (checks.length === 0) {
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred?.push(() => {
			inst._zod.run = inst._zod.parse;
		});
	} else {
		const runChecks = (payload, checks, ctx) => {
			if (payload.memo) return payload;
			let isAborted = aborted(payload);
			let asyncResult;
			for (const ch of checks) {
				if (ch._zod.def.when) {
					if (explicitlyAborted(payload)) continue;
					if (!ch._zod.def.when(payload)) continue;
				} else if (isAborted) continue;
				const currLen = payload.issues.length;
				const _ = ch._zod.check(payload);
				if (_ instanceof Promise && ctx?.async === false) throw new $ZodAsyncError();
				if (asyncResult || _ instanceof Promise) asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
					await _;
					if (payload.issues.length === currLen) return;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				});
				else {
					if (payload.issues.length === currLen) continue;
					attachSchema(payload.issues, currLen, inst);
					if (!isAborted) isAborted = aborted(payload, currLen);
				}
			}
			if (asyncResult) return asyncResult.then(() => {
				return payload;
			});
			return payload;
		};
		const handleCanaryResult = (canary, payload, ctx) => {
			if (aborted(canary)) {
				canary.aborted = true;
				return canary;
			}
			const checkResult = runChecks(payload, checks, ctx);
			if (checkResult instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
			}
			return inst._zod.parse(checkResult, ctx);
		};
		inst._zod.run = (payload, ctx) => {
			if (ctx.skipChecks) return inst._zod.parse(payload, ctx);
			if (ctx.direction === "backward") {
				const canary = inst._zod.parse({
					value: payload.value,
					issues: []
				}, {
					...ctx,
					skipChecks: true
				});
				if (canary instanceof Promise) return canary.then((canary) => {
					return handleCanaryResult(canary, payload, ctx);
				});
				return handleCanaryResult(canary, payload, ctx);
			}
			const result = inst._zod.parse(payload, ctx);
			if (result instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return result.then((result) => runChecks(result, checks, ctx));
			}
			return runChecks(result, checks, ctx);
		};
	}
}, {
	get "~standard"() {
		return hide(this, "~standard", standardProps(this));
	},
	set "~standard"(value) {
		own(this, "~standard", value);
	}
});
/** The Standard Schema surface for `inst`. Shared so wrappers can extend it without forcing it. */
var toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
async function validateAsync(inst, value) {
	const ctx = { async: true };
	return toStandardResult(await inst._zod.run({
		value,
		issues: []
	}, ctx), ctx);
}
function standardProps(inst) {
	return {
		validate: (value) => {
			const ctx = { async: false };
			try {
				const r = inst._zod.run({
					value,
					issues: []
				}, ctx);
				if (!(r instanceof Promise)) return toStandardResult(r, ctx);
			} catch (_) {}
			return validateAsync(inst, value);
		},
		vendor: "zod",
		version: 1
	};
}
var $ZodString = /*@__PURE__*/ $constructor("$ZodString", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = def.pattern ?? anyString;
	inst._zod.parse = (payload, _) => {
		if (def.coerce) try {
			payload.value = String(payload.value);
		} catch (_) {}
		if (typeof payload.value === "string") return payload;
		payload.issues.push({
			expected: "string",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
var $ZodStringFormat = /*@__PURE__*/ $constructor("$ZodStringFormat", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	$ZodString.init(inst, def);
});
var $ZodGUID = /*@__PURE__*/ $constructor("$ZodGUID", (inst, def) => {
	def.pattern ?? (def.pattern = guid);
	$ZodStringFormat.init(inst, def);
});
var $ZodUUID = /*@__PURE__*/ $constructor("$ZodUUID", (inst, def) => {
	if (def.version) {
		const v = {
			v1: 1,
			v2: 2,
			v3: 3,
			v4: 4,
			v5: 5,
			v6: 6,
			v7: 7,
			v8: 8
		}[def.version];
		if (v === void 0) throw new Error(`Invalid UUID version: "${def.version}"`);
		def.pattern ?? (def.pattern = uuid(v));
	} else def.pattern ?? (def.pattern = uuid());
	$ZodStringFormat.init(inst, def);
});
var $ZodEmail = /*@__PURE__*/ $constructor("$ZodEmail", (inst, def) => {
	def.pattern ?? (def.pattern = email);
	$ZodStringFormat.init(inst, def);
});
function canParseURL(input) {
	try {
		if (typeof URL !== "undefined" && typeof URL.canParse === "function") return URL.canParse(input);
		new URL(input);
		return true;
	} catch {
		return false;
	}
}
function validateURL(trimmed, def) {
	if (!("normalize" in def) && !("hostname" in def) && !("protocol" in def)) return canParseURL(trimmed) || 2;
	return parseURLObject(trimmed, def);
}
/** Parses a URL while preserving the non-normalizing HTTP guard. */
function parseURLObject(trimmed, def) {
	if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed)) return 1;
	try {
		if (typeof URL !== "undefined") {
			const URLStatic = URL;
			if (typeof URLStatic.parse === "function") return URLStatic.parse(trimmed) ?? 2;
		}
		return new URL(trimmed);
	} catch {
		return 2;
	}
}
var asciiTabOrNewline = /[\t\n\r]/g;
/** The URL parser deletes every ASCII tab, LF and CR from its input before it parses, so `new URL("https://exa\nmple.com")` reports on `example.com`. Applying the same deletion to the returned value closes the half of that divergence which can move the host; the parser's other rewrite, stripping C0 controls at the edges, cannot. */
function stripTabAndNewline(value) {
	return value.replace(asciiTabOrNewline, "");
}
function urlHostnameOk(url, hostname) {
	hostname.lastIndex = 0;
	return hostname.test(url.hostname);
}
function urlProtocolOk(url, protocol) {
	protocol.lastIndex = 0;
	return protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol);
}
var $ZodURL = /*@__PURE__*/ $constructor("$ZodURL", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		try {
			const trimmed = payload.value.trim();
			const url = validateURL(trimmed, def);
			if (url === 1) {
				payload.issues.push({
					code: "invalid_format",
					format: "url",
					note: "Invalid URL format",
					input: payload.value,
					inst,
					continue: !def.abort
				});
				return;
			}
			if (url === 2) {
				payload.issues.push({
					code: "invalid_format",
					format: "url",
					input: payload.value,
					inst,
					continue: !def.abort
				});
				return;
			}
			if (url === true) {
				payload.value = stripTabAndNewline(trimmed);
				return;
			}
			if (def.hostname && !urlHostnameOk(url, def.hostname)) payload.issues.push({
				code: "invalid_format",
				format: "url",
				note: "Invalid hostname",
				pattern: def.hostname.source,
				input: payload.value,
				inst,
				continue: !def.abort
			});
			if (def.protocol && !urlProtocolOk(url, def.protocol)) payload.issues.push({
				code: "invalid_format",
				format: "url",
				note: "Invalid protocol",
				pattern: def.protocol.source,
				input: payload.value,
				inst,
				continue: !def.abort
			});
			payload.value = def.normalize ? url.href : stripTabAndNewline(trimmed);
			return;
		} catch (_) {
			payload.issues.push({
				code: "invalid_format",
				format: "url",
				input: payload.value,
				inst,
				continue: !def.abort
			});
		}
	};
});
var $ZodEmoji = /*@__PURE__*/ $constructor("$ZodEmoji", (inst, def) => {
	def.pattern ?? (def.pattern = emoji());
	$ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /*@__PURE__*/ $constructor("$ZodNanoID", (inst, def) => {
	if (def.length !== void 0 && (!Number.isInteger(def.length) || def.length < 1)) throw new Error(`Invalid nanoid length: ${def.length}`);
	def.pattern ?? (def.pattern = def.length === void 0 ? nanoid : nanoidOfLength(def.length));
	$ZodStringFormat.init(inst, def);
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link $ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
var $ZodCUID = /*@__PURE__*/ $constructor("$ZodCUID", (inst, def) => {
	def.pattern ?? (def.pattern = cuid);
	$ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /*@__PURE__*/ $constructor("$ZodCUID2", (inst, def) => {
	def.pattern ?? (def.pattern = cuid2);
	$ZodStringFormat.init(inst, def);
});
var $ZodULID = /*@__PURE__*/ $constructor("$ZodULID", (inst, def) => {
	def.pattern ?? (def.pattern = ulid);
	$ZodStringFormat.init(inst, def);
});
var $ZodXID = /*@__PURE__*/ $constructor("$ZodXID", (inst, def) => {
	def.pattern ?? (def.pattern = xid);
	$ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /*@__PURE__*/ $constructor("$ZodKSUID", (inst, def) => {
	def.pattern ?? (def.pattern = ksuid);
	$ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /*@__PURE__*/ $constructor("$ZodISODateTime", (inst, def) => {
	def.pattern ?? (def.pattern = datetime(def));
	$ZodStringFormat.init(inst, def);
});
var $ZodISODate = /*@__PURE__*/ $constructor("$ZodISODate", (inst, def) => {
	def.pattern ?? (def.pattern = date);
	$ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /*@__PURE__*/ $constructor("$ZodISOTime", (inst, def) => {
	def.pattern ?? (def.pattern = time(def));
	$ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /*@__PURE__*/ $constructor("$ZodISODuration", (inst, def) => {
	def.pattern ?? (def.pattern = duration);
	$ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /*@__PURE__*/ $constructor("$ZodIPv4", (inst, def) => {
	def.pattern ?? (def.pattern = ipv4);
	$ZodStringFormat.init(inst, def);
});
/** An IPv6 address is written with hex digits, colons and dots, and nothing else. The guard is what makes the check below an IPv6 check: `new URL("http://[...]")` parses an authority, not an address, so `@` and `\` re-delimit it and `"::@1\\"` validates against the host `0.0.0.1`. The URL parser also deletes ASCII tab, LF and CR rather than failing, which is how `"::1\n"` validated as `::1`. */
var ipv6Alphabet = /^[0-9a-fA-F:.]+$/;
function isValidIPv6(value) {
	if (!ipv6Alphabet.test(value)) return false;
	return canParseURL(`http://[${value}]`);
}
var $ZodIPv6 = /*@__PURE__*/ $constructor("$ZodIPv6", (inst, def) => {
	def.pattern ?? (def.pattern = ipv6);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (!isValidIPv6(payload.value)) payload.issues.push({
			code: "invalid_format",
			format: "ipv6",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodCIDRv4 = /*@__PURE__*/ $constructor("$ZodCIDRv4", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv4);
	$ZodStringFormat.init(inst, def);
});
function isValidCIDRv6(value) {
	const parts = value.split("/");
	if (parts.length !== 2) return false;
	const [address, prefix] = parts;
	if (!prefix) return false;
	const prefixNum = Number(prefix);
	if (`${prefixNum}` !== prefix) return false;
	if (prefixNum < 0 || prefixNum > 128) return false;
	return isValidIPv6(address);
}
var $ZodCIDRv6 = /*@__PURE__*/ $constructor("$ZodCIDRv6", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv6);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (!isValidCIDRv6(payload.value)) payload.issues.push({
			code: "invalid_format",
			format: "cidrv6",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
function isValidBase64(data) {
	if (data === "") return true;
	if (/\s/.test(data)) return false;
	if (data.length % 4 !== 0) return false;
	try {
		atob(data);
		return true;
	} catch {
		return false;
	}
}
var base64Charset = /^[0-9a-zA-Z+/]*={0,2}$/;
var $ZodBase64 = /*@__PURE__*/ $constructor("$ZodBase64", (inst, def) => {
	def.pattern ?? (def.pattern = base64Charset);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidBase64(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var base64urlCharset = /^[A-Za-z0-9_-]*$/;
function isValidBase64URL(data) {
	if (!base64urlCharset.test(data)) return false;
	const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
	return isValidBase64(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
}
var $ZodBase64URL = /*@__PURE__*/ $constructor("$ZodBase64URL", (inst, def) => {
	def.pattern ?? (def.pattern = base64urlCharset);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidBase64URL(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64url",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodE164 = /*@__PURE__*/ $constructor("$ZodE164", (inst, def) => {
	def.pattern ?? (def.pattern = e164);
	$ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
	try {
		const tokensParts = token.split(".");
		if (tokensParts.length !== 3) return false;
		const [header] = tokensParts;
		if (!header) return false;
		const parsedHeader = JSON.parse(atob(header));
		if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT") return false;
		if (!parsedHeader.alg) return false;
		if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm)) return false;
		return true;
	} catch {
		return false;
	}
}
var $ZodJWT = /*@__PURE__*/ $constructor("$ZodJWT", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidJWT(payload.value, def.alg)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "jwt",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
var $ZodNumber = /*@__PURE__*/ $constructor("$ZodNumber", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = number$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Number(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) return payload;
		const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
		payload.issues.push({
			expected: "number",
			code: "invalid_type",
			input,
			inst,
			...received ? { received } : {}
		});
		return payload;
	};
});
var $ZodNumberFormat = /*@__PURE__*/ $constructor("$ZodNumberFormat", (inst, def) => {
	$ZodCheckNumberFormat.init(inst, def);
	$ZodNumber.init(inst, def);
});
var $ZodBoolean = /*@__PURE__*/ $constructor("$ZodBoolean", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = boolean$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Boolean(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "boolean") return payload;
		payload.issues.push({
			expected: "boolean",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
var $ZodUnknown = /*@__PURE__*/ $constructor("$ZodUnknown", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload) => payload;
});
var $ZodNever = /*@__PURE__*/ $constructor("$ZodNever", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		payload.issues.push({
			expected: "never",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
function capSize(inst, size) {
	const caps = sizeCaps(inst._zod.def.checks);
	if (!caps.length) return;
	const cap = Math.min(...caps.map((c) => c[0]));
	const parse = inst._zod.parse;
	inst._zod.parse = (payload, ctx) => {
		const n = size(payload.value);
		if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
			for (const [max, ch] of sizeCaps(inst._zod.def.checks)) if (n > max && ch._zod.def.when(payload)) {
				const start = payload.issues.length;
				ch._zod.check(payload);
				payload.issues[start].continue = false;
				attachSchema(payload.issues, start, inst);
				return payload;
			}
		}
		return parse(payload, ctx);
	};
}
var arraySize = (input) => Array.isArray(input) ? input.length : -1;
function handleArrayResult(result, final, index) {
	if (result.issues.length) final.issues.push(...prefixIssues(index, result.issues));
	final.value[index] = result.value;
}
var $ZodArray = /*@__PURE__*/ $constructor("$ZodArray", (inst, def) => {
	$ZodType.init(inst, def);
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!Array.isArray(input)) {
			payload.issues.push({
				expected: "array",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
		const proms = [];
		const abortEarly = ctx?.abortEarly;
		for (let i = 0; i < input.length; i++) {
			const item = input[i];
			const result = def.element._zod.run({
				value: item,
				issues: []
			}, ctx);
			if (result instanceof Promise) proms.push(result.then((result) => handleArrayResult(result, payload, i)));
			else {
				handleArrayResult(result, payload, i);
				if (abortEarly && result.issues.length !== 0 && aborted(result)) break;
			}
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
	capSize(inst, arraySize);
});
function handlePropertyResult(result, final, key, input, optin, optout) {
	const isPresent = key in input;
	const isOptionalOut = optout === "optional";
	if (!isPresent && isOptionalOut && optin === "optional") return;
	if (result.issues.length) {
		if (optin !== void 0 && isOptionalOut && !isPresent) return;
		final.issues.push(...prefixIssues(key, result.issues));
	}
	if (!isPresent && optin === void 0) {
		if (!result.issues.length) final.issues.push({
			code: "invalid_type",
			expected: "nonoptional",
			input: void 0,
			path: [key]
		});
		return;
	}
	if (result.value === void 0) {
		if (isPresent || optin === "defaulted" && !isOptionalOut) final.value[key] = void 0;
	} else final.value[key] = result.value;
}
var NO_SYMBOL_KEYS = [];
function normalizeDef(def) {
	const keys = Object.keys(def.shape);
	const ownSymbols = Object.getOwnPropertySymbols(def.shape);
	const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
	const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
	for (const k of allKeys) if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
	const okeys = optionalKeys(def.shape);
	return {
		...def,
		allKeys,
		symbolKeys,
		keySet: new Set(keys),
		numKeys: keys.length,
		optionalKeys: new Set(okeys)
	};
}
function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
	const unrecognized = [];
	const keySet = def.keySet;
	const _catchall = def.catchall._zod;
	const t = _catchall.def.type;
	const optin = _catchall.optin;
	const optout = _catchall.optout;
	let seen = 0;
	for (const key in input) {
		if (abortEarly && payload.issues.length !== seen) {
			if (aborted(payload, seen)) break;
			seen = payload.issues.length;
		}
		if (keySet.has(key)) continue;
		if (key === "__proto__") {
			if (t === "never") unrecognized.push(key);
			continue;
		}
		if (t === "never") {
			unrecognized.push(key);
			continue;
		}
		const r = _catchall.run({
			value: input[key],
			issues: []
		}, ctx);
		if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
		else handlePropertyResult(r, payload, key, input, optin, optout);
	}
	if (unrecognized.length) payload.issues.push({
		code: "unrecognized_keys",
		keys: unrecognized,
		input,
		inst,
		continue: true
	});
	if (!proms.length) return payload;
	return Promise.all(proms).then(() => {
		return payload;
	});
}
var $ZodObject = /*@__PURE__*/ $constructor("$ZodObject", (inst, def) => {
	$ZodType.init(inst, def);
	const desc = Object.getOwnPropertyDescriptor(def, "shape");
	const sh = desc?.get ? desc.get.raw : def.shape ?? {};
	if (sh) {
		const get = () => {
			const newSh = { ...sh };
			Object.defineProperty(def, "shape", { value: newSh });
			get.raw = newSh;
			return newSh;
		};
		get.raw = sh;
		Object.defineProperty(def, "shape", { get });
	}
	const _normalized = cached(() => normalizeDef(def));
	defineLazyInternal(inst, "propValues", (zod) => {
		const shape = zod.def.shape;
		const propValues = {};
		for (const key in shape) {
			const field = shape[key]._zod;
			if (field.values) {
				if (!Object.prototype.hasOwnProperty.call(propValues, key)) assignProp(propValues, key, /* @__PURE__ */ new Set());
				for (const v of field.values) propValues[key].add(v);
				if (field.optin !== void 0) propValues[key].add(void 0);
			}
		}
		return propValues;
	});
	const isObject$1 = isObject;
	const catchall = def.catchall;
	let value;
	const memo = globalConfig.memoizer;
	memo?.attach(inst);
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$1(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = memo ? memo.alloc(inst, payload, {}, ctx) : {};
		const proms = [];
		const shape = value.shape;
		const abortEarly = ctx?.abortEarly;
		let seen = payload.issues.length;
		for (const key of value.allKeys) {
			if (abortEarly && payload.issues.length !== seen) {
				if (aborted(payload, seen)) break;
				seen = payload.issues.length;
			}
			if (key === "__proto__") continue;
			const el = shape[key];
			const optin = el._zod.optin;
			const optout = el._zod.optout;
			const r = el._zod.run({
				value: input[key],
				issues: []
			}, ctx);
			if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, optin, optout)));
			else handlePropertyResult(r, payload, key, input, optin, optout);
		}
		if (!catchall) return proms.length ? Promise.all(proms).then(() => payload) : payload;
		return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
	};
});
var $ZodObjectJIT = /*@__PURE__*/ $constructor("$ZodObjectJIT", (inst, def) => {
	$ZodObject.init(inst, def);
	const superParse = inst._zod.parse;
	const _normalized = cached(() => normalizeDef(def));
	const memo = globalConfig.memoizer;
	const generateFastpass = (shape) => {
		const normalized = _normalized.value;
		const syms = normalized.symbolKeys;
		const doc = new Doc(["payload", "ctx"], {
			shape,
			inst,
			memo,
			syms
		});
		const parseStr = (k) => `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
		const prefixStr = (id, k) => `
          let ${id}_ab = false;
          for (let i = 0; i < ${id}.issues.length; i++) {
            const iss = ${id}.issues[i];
            iss.path = iss.path ? [${k}, ...iss.path] : [${k}];
            payload.issues.push(iss);
            if (iss.continue !== true) ${id}_ab = true;
          }
          if (${id}_ab && ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }`;
		doc.write(`const input = payload.value;`);
		const ids = Object.create(null);
		let counter = 0;
		for (const key of normalized.allKeys) ids[key] = `key_${counter++}`;
		doc.write(memo ? `const newResult = memo.alloc(inst, payload, {}, ctx);` : `const newResult = {};`);
		for (const key of normalized.allKeys) {
			if (key === "__proto__") continue;
			const id = ids[key];
			const k = typeof key === "symbol" ? `syms[${syms.indexOf(key)}]` : esc(key);
			const isPresent = `${k} in input`;
			const schema = shape[key];
			const optin = schema?._zod?.optin;
			const isOptionalIn = optin !== void 0;
			const isOptionalOut = schema?._zod?.optout === "optional";
			doc.write(`const ${id} = ${parseStr(k)};`);
			if (isOptionalIn && isOptionalOut) {
				const assign = optin === "optional" ? `${id}_present` : `${id}.value !== undefined || ${id}_present`;
				doc.write(`
        const ${id}_present = ${isPresent};
        if (!${id}.issues.length || ${id}_present) {
          if (${id}.issues.length) {${prefixStr(id, k)}
          }

          if (${assign}) {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
			} else if (!isOptionalIn) doc.write(`
        const ${id}_present = ${isPresent};
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
          if (ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }
        }

        if (${id}_present) {
          newResult[${k}] = ${id}.value;
        }

      `);
			else {
				doc.write(`
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
      `);
				if (optin === "defaulted") doc.write(`newResult[${k}] = ${id}.value;`);
				else doc.write(`
        if (${id}.value !== undefined || ${isPresent}) {
          newResult[${k}] = ${id}.value;
        }
      `);
			}
		}
		doc.write(`payload.value = newResult;`);
		doc.write(`return payload;`);
		return doc.compile();
	};
	let fastpass;
	const isObject$2 = isObject;
	const jit = !globalConfig.jitless;
	const fastEnabled = jit && allowsEval.value;
	const catchall = def.catchall;
	let value;
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$2(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
			if (!fastpass) fastpass = generateFastpass(def.shape);
			payload = fastpass(payload, ctx);
			if (!catchall) return payload;
			return handleCatchall([], input, payload, ctx, value, inst, ctx?.abortEarly === true);
		}
		return superParse(payload, ctx);
	};
});
function handleUnionResults(results, final, inst, ctx) {
	for (const result of results) if (result.issues.length === 0) {
		final.value = result.value;
		return final;
	}
	const nonaborted = results.filter((r) => !aborted(r));
	if (nonaborted.length === 1) {
		final.value = nonaborted[0].value;
		return nonaborted[0];
	}
	final.issues.push({
		code: "invalid_union",
		input: final.value,
		inst,
		errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	});
	return final;
}
var $ZodUnion = /*@__PURE__*/ $constructor("$ZodUnion", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
	defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
	defineLazyInternal(inst, "values", (zod) => {
		if (zod.def.options.every((o) => o._zod.values)) return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
	});
	defineLazyInternal(inst, "pattern", (zod) => {
		if (zod.def.options.every((o) => o._zod.pattern)) {
			const patterns = zod.def.options.map((o) => o._zod.pattern);
			return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
		}
	});
	const first = def.options.length === 1 ? def.options[0]._zod.run : null;
	inst._zod.parse = (payload, ctx) => {
		if (first) return first(payload, ctx);
		let async = false;
		const results = [];
		for (const option of def.options) {
			const result = option._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) {
				results.push(result);
				async = true;
			} else {
				if (result.issues.length === 0) return result;
				results.push(result);
			}
		}
		if (!async) return handleUnionResults(results, payload, inst, ctx);
		return Promise.all(results).then((results) => {
			return handleUnionResults(results, payload, inst, ctx);
		});
	};
});
var $ZodIntersection = /*@__PURE__*/ $constructor("$ZodIntersection", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		const left = def.left._zod.run({
			value: input,
			issues: []
		}, ctx);
		const right = def.right._zod.run({
			value: input,
			issues: []
		}, ctx);
		if (left instanceof Promise || right instanceof Promise) return Promise.all([left, right]).then(([left, right]) => {
			return handleIntersectionResults(payload, left, right);
		});
		return handleIntersectionResults(payload, left, right);
	};
});
function mergeValues(a, b) {
	if (a === b) return {
		valid: true,
		data: a
	};
	if (a instanceof Date && b instanceof Date && +a === +b) return {
		valid: true,
		data: a
	};
	if (isPlainObject(a) && isPlainObject(b)) {
		const bKeys = Object.keys(b);
		const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
		const newObj = {
			...a,
			...b
		};
		if (Object.prototype.hasOwnProperty.call(newObj, "__proto__")) delete newObj.__proto__;
		for (const key of sharedKeys) {
			if (key === "__proto__") continue;
			const sharedValue = mergeValues(a[key], b[key]);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
			};
			newObj[key] = sharedValue.data;
		}
		return {
			valid: true,
			data: newObj
		};
	}
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return {
			valid: false,
			mergeErrorPath: []
		};
		const newArray = [];
		for (let index = 0; index < a.length; index++) {
			const sharedValue = mergeValues(a[index], b[index]);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
			};
			newArray.push(sharedValue.data);
		}
		return {
			valid: true,
			data: newArray
		};
	}
	return {
		valid: false,
		mergeErrorPath: []
	};
}
function handleIntersectionResults(result, left, right) {
	const unrecKeys = /* @__PURE__ */ new Map();
	let unrecIssue;
	const keyIssues = /* @__PURE__ */ new Map();
	const collect = (iss, side) => {
		let keys;
		if (iss.code === "unrecognized_keys" && !iss.path?.length) {
			unrecIssue ?? (unrecIssue = iss);
			keys = iss.keys;
		} else if (iss.code === "invalid_key" && iss.origin === "record" && iss.path?.length === 1) {
			const k = String(iss.path[0]);
			if (!keyIssues.has(k)) keyIssues.set(k, iss);
			keys = [k];
		} else return false;
		for (const k of keys) {
			if (!unrecKeys.has(k)) unrecKeys.set(k, {});
			unrecKeys.get(k)[side] = true;
		}
		return true;
	};
	for (const iss of left.issues) if (!collect(iss, "l")) result.issues.push(iss);
	for (const iss of right.issues) if (!collect(iss, "r")) result.issues.push(iss);
	const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
	if (bothKeys.length) {
		const aggregated = unrecIssue ? bothKeys.filter((k) => unrecIssue.keys.includes(k)) : [];
		if (aggregated.length) result.issues.push({
			...unrecIssue,
			keys: aggregated
		});
		for (const k of bothKeys) if (!aggregated.includes(k) && keyIssues.has(k)) result.issues.push(keyIssues.get(k));
	}
	const merged = mergeValues(left.value, right.value);
	if (!merged.valid) {
		if (aborted(result)) return result;
		throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
	}
	result.value = merged.data;
	return result;
}
var $ZodEnum = /*@__PURE__*/ $constructor("$ZodEnum", (inst, def) => {
	$ZodType.init(inst, def);
	const values = getEnumValues(def.entries);
	const valuesSet = new Set(values);
	inst._zod.values = valuesSet;
	defineLazyInternal(inst, "pattern", (zod) => {
		const patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
		return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
	});
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (valuesSet.has(input)) return payload;
		payload.issues.push({
			code: "invalid_value",
			values,
			input,
			inst
		});
		return payload;
	};
});
var $ZodTransform = /*@__PURE__*/ $constructor("$ZodTransform", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	globalConfig.memoizer?.guard(inst);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		const _out = def.transform(payload.value, payload);
		if (ctx.async) return (_out instanceof Promise ? _out : Promise.resolve(_out)).then((output) => {
			payload.value = output;
			return payload;
		});
		if (_out instanceof Promise) throw new $ZodAsyncError();
		payload.value = _out;
		return payload;
	};
});
function handleOptionalResult(payload, result) {
	payload.value = result.issues.length ? void 0 : result.value;
	return payload;
}
var $ZodOptional = /*@__PURE__*/ $constructor("$ZodOptional", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
	inst._zod.optout = "optional";
	defineLazyInternal(inst, "values", (zod) => {
		const values = zod.def.innerType._zod.values;
		return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
	});
	defineLazyInternal(inst, "pattern", (zod) => {
		const pattern = zod.def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === void 0) {
			if (def.innerType._zod.optin !== "defaulted") return payload;
			const result = def.innerType._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) return result.then((result) => handleOptionalResult(payload, result));
			return handleOptionalResult(payload, result);
		}
		return def.innerType._zod.run(payload, ctx);
	};
});
var $ZodExactOptional = /*@__PURE__*/ $constructor("$ZodExactOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	defineLazyInternal(inst, "pattern", (zod) => zod.def.innerType._zod.pattern);
	inst._zod.parse = (payload, ctx) => {
		return def.innerType._zod.run(payload, ctx);
	};
});
var $ZodNullable = /*@__PURE__*/ $constructor("$ZodNullable", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
	defineLazyInternal(inst, "pattern", (zod) => {
		const pattern = zod.def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
	});
	defineLazyInternal(inst, "values", (zod) => {
		return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === null) return payload;
		return def.innerType._zod.run(payload, ctx);
	};
});
var $ZodDefault = /*@__PURE__*/ $constructor("$ZodDefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "defaulted";
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) {
			payload.value = def.defaultValue;
			/**
			* $ZodDefault returns the default value immediately in forward direction.
			* It doesn't pass the default value into the validator ("prefault"). There's no reason to pass the default value through validation. The validity of the default is enforced by TypeScript statically. Otherwise, it's the responsibility of the user to ensure the default is valid. In the case of pipes with divergent in/out types, you can specify the default on the `in` schema of your ZodPipe to set a "prefault" for the pipe.   */
			return payload;
		}
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleDefaultResult(result, def));
		return handleDefaultResult(result, def);
	};
});
function handleDefaultResult(payload, def) {
	if (payload.value === void 0) payload.value = def.defaultValue;
	return payload;
}
var $ZodPrefault = /*@__PURE__*/ $constructor("$ZodPrefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "defaulted";
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) payload.value = def.defaultValue;
		return def.innerType._zod.run(payload, ctx);
	};
});
var $ZodNonOptional = /*@__PURE__*/ $constructor("$ZodNonOptional", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => {
		const v = zod.def.innerType._zod.values;
		return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleNonOptionalResult(result, inst));
		return handleNonOptionalResult(result, inst);
	};
});
function handleNonOptionalResult(payload, inst) {
	if (!payload.issues.length && payload.value === void 0) payload.issues.push({
		code: "invalid_type",
		expected: "nonoptional",
		input: payload.value,
		inst
	});
	return payload;
}
function handleCatchResult(payload, result, def, ctx) {
	if (!result.issues.length) {
		payload.value = result.value;
		if (result.memo) payload.memo = true;
		return payload;
	}
	payload.value = def.catchValue({
		...result,
		value: payload.value,
		error: { issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config())) },
		input: payload.value
	});
	return payload;
}
var $ZodCatch = /*@__PURE__*/ $constructor("$ZodCatch", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run({
			value: payload.value,
			issues: []
		}, ctx);
		if (result instanceof Promise) return result.then((result) => handleCatchResult(payload, result, def, ctx));
		return handleCatchResult(payload, result, def, ctx);
	};
});
var $ZodPipe = /*@__PURE__*/ $constructor("$ZodPipe", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values);
	defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout);
	defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") {
			const right = def.out._zod.run(payload, ctx);
			if (right instanceof Promise) return right.then((right) => handlePipeResult(right, def.in, ctx));
			return handlePipeResult(right, def.in, ctx);
		}
		const left = def.in._zod.run(payload, ctx);
		if (left instanceof Promise) return left.then((left) => handlePipeResult(left, def.out, ctx));
		return handlePipeResult(left, def.out, ctx);
	};
});
function handlePipeResult(left, next, ctx) {
	if (left.issues.some((iss) => iss.code !== "unrecognized_keys")) {
		left.aborted = true;
		return left;
	}
	return next._zod.run({
		value: left.value,
		issues: left.issues
	}, ctx);
}
var $ZodReadonly = /*@__PURE__*/ $constructor("$ZodReadonly", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazyInternal(inst, "propValues", (zod) => zod.def.innerType._zod.propValues);
	defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
	defineLazyInternal(inst, "optin", (zod) => zod.def.innerType?._zod?.optin);
	defineLazyInternal(inst, "optout", (zod) => zod.def.innerType?._zod?.optout);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then(handleReadonlyResult);
		return handleReadonlyResult(result);
	};
});
function handleReadonlyResult(payload) {
	if (!payload.memo) payload.value = Object.freeze(payload.value);
	return payload;
}
var $ZodCustom = /*@__PURE__*/ $constructor("$ZodCustom", (inst, def) => {
	$ZodCheck.init(inst, def);
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _) => {
		return payload;
	};
	inst._zod.check = (payload) => {
		const input = payload.value;
		const r = def.fn(input);
		if (r instanceof Promise) return r.then((r) => handleRefineResult(r, payload, input, inst));
		handleRefineResult(r, payload, input, inst);
	};
});
function handleRefineResult(result, payload, input, inst) {
	if (!result) {
		const _iss = {
			code: "custom",
			input,
			inst,
			path: [...inst._zod.def.path ?? []],
			continue: !inst._zod.def.abort
		};
		if (inst._zod.def.params) _iss.params = inst._zod.def.params;
		payload.issues.push(issue(_iss));
	}
}
// node_modules/zod/v4/core/memoizer.js
var $ZodCyclicError = class extends Error {
	constructor() {
		super(`Cannot parse a reference cycle that closes through a transform`);
		this.name = "ZodCyclicError";
	}
};
/** Keyed off the context object every schema in one parse call already shares. */
var STATE = "~memo";
var NO_ISSUES = [];
function isRef(value) {
	return value !== null && typeof value === "object";
}
function cloneIssues(issues) {
	return issues.map((iss) => iss.path ? {
		...iss,
		path: iss.path.slice()
	} : { ...iss });
}
var recursive = /*@__PURE__*/ new WeakMap();
/** What the walk established, in order of certainty: ordered so the strongest answer among children wins. */
var NONE = 0;
var ASSUMED = 1;
var PROVEN = 2;
/** Whether this schema's subtree contains a cycle, so one parse can re-enter it. */
function isRecursive(inst, stack, resolve) {
	const cached = recursive.get(inst);
	if (cached !== void 0) return cached ? PROVEN : NONE;
	if (stack.has(inst)) return PROVEN;
	stack.add(inst);
	let result = NONE;
	const check = (child) => {
		if (result !== PROVEN && child?._zod) {
			const answer = isRecursive(child, stack, resolve);
			if (answer > result) result = answer;
		}
	};
	const shape = (sh, spread) => {
		let answer = NONE;
		for (const key of Reflect.ownKeys(sh)) {
			const desc = Object.getOwnPropertyDescriptor(sh, key);
			if (spread && !desc.enumerable) continue;
			const child = desc.get ? ASSUMED : desc.value?._zod ? isRecursive(desc.value, stack, resolve) : NONE;
			if (child > answer) answer = child;
		}
		return answer;
	};
	const merge = (answer) => {
		if (answer > result) result = answer;
	};
	const def = inst._zod.def;
	switch (def.type) {
		case "object": {
			const raw = rawShape(def);
			merge(raw ? shape(raw, true) : ASSUMED);
			check(def.catchall);
			break;
		}
		case "array":
			check(def.element);
			break;
		case "tuple":
			for (const el of def.items) check(el);
			check(def.rest);
			break;
		case "record":
		case "map":
			check(def.keyType);
			check(def.valueType);
			break;
		case "set":
			check(def.valueType);
			break;
		case "union":
			for (const el of def.options) check(el);
			break;
		case "intersection":
			check(def.left);
			check(def.right);
			break;
		case "optional":
		case "nullable":
		case "default":
		case "prefault":
		case "catch":
		case "readonly":
		case "nonoptional":
		case "promise":
		case "success":
			check(def.innerType);
			break;
		case "pipe":
			check(def.in);
			check(def.out);
			break;
		case "function":
			check(def.input);
			check(def.output);
			break;
		case "lazy": {
			const inner = def._cachedInner ?? (resolve ? inst._zod.innerType : void 0);
			merge(inner ? isRecursive(inner, stack, false) : ASSUMED);
			break;
		}
		case "template_literal":
		case "string":
		case "number":
		case "int":
		case "boolean":
		case "bigint":
		case "symbol":
		case "undefined":
		case "null":
		case "void":
		case "never":
		case "any":
		case "unknown":
		case "date":
		case "nan":
		case "enum":
		case "literal":
		case "file":
		case "transform":
		case "custom": break;
		default: for (const key in def) {
			const desc = Object.getOwnPropertyDescriptor(def, key);
			if (!desc || desc.get) continue;
			const value = desc.value;
			if (!value || typeof value !== "object") continue;
			if (value._zod) check(value);
			else if (Array.isArray(value)) for (const el of value) check(el);
		}
	}
	stack.delete(inst);
	return settle(inst, result);
}
/** An assumed answer must not outlive the resolution that settles it, so only a certain one is cached. */
function settle(inst, answer) {
	if (answer !== ASSUMED) recursive.set(inst, answer === PROVEN);
	return answer;
}
function bucketFor(state, inst) {
	let bucket = state.buckets.get(inst);
	if (!bucket) {
		bucket = /* @__PURE__ */ new WeakMap();
		state.buckets.set(inst, bucket);
	}
	return bucket;
}
var handoff;
var open = [];
var memo = {
	alloc(_inst, payload, empty) {
		const bucket = handoff;
		if (!bucket) return empty;
		handoff = void 0;
		const entry = {
			value: empty,
			issues: null
		};
		bucket.set(payload.value, entry);
		open.push(entry);
		return empty;
	},
	guard(inst) {
		var _a;
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred.push(() => {
			const base = inst._zod.parse;
			const wrapped = (payload, ctx) => {
				if (ctx.direction !== "backward" && isBackEdge(ctx, payload.value)) throw new $ZodCyclicError();
				return base(payload, ctx);
			};
			inst._zod.parse = wrapped;
			if (inst._zod.run === base) inst._zod.run = wrapped;
		});
	},
	attach(inst) {
		var _a;
		let isRecursiveInst;
		let rechecked = false;
		let lastCtx;
		let lastBucket;
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred.push(() => {
			const base = inst._zod.parse;
			const wrapped = (payload, ctx) => {
				if (isRecursiveInst === void 0) {
					const walked = isRecursive(inst, /* @__PURE__ */ new Set(), false);
					if (walked === NONE) {
						inst._zod.parse = base;
						if (inst._zod.run === wrapped) inst._zod.run = base;
						return base(payload, ctx);
					}
					if (walked === PROVEN || rechecked) isRecursiveInst = true;
					else rechecked = true;
				}
				const input = payload.value;
				if (!isRef(input)) return base(payload, ctx);
				let state = ctx[STATE];
				if (!state) {
					state = {
						buckets: /* @__PURE__ */ new WeakMap(),
						backEdges: void 0
					};
					ctx[STATE] = state;
				}
				let bucket;
				if (lastCtx === ctx) bucket = lastBucket;
				else {
					bucket = bucketFor(state, inst);
					lastCtx = ctx;
					lastBucket = bucket;
				}
				const hit = bucket.get(input);
				if (hit) {
					payload.value = hit.value;
					if (hit.issues) {
						if (hit.issues.length) payload.issues.push(...cloneIssues(hit.issues));
					} else {
						payload.memo = true;
						state.backEdges ?? (state.backEdges = /* @__PURE__ */ new WeakSet());
						state.backEdges.add(hit.value);
					}
					return payload;
				}
				handoff = bucket;
				const depth = open.length;
				const result = base(payload, ctx);
				handoff = void 0;
				const entry = open.length > depth ? open.pop() : void 0;
				if (result instanceof Promise) return result.then((r) => {
					if (entry) entry.issues = r.issues.length ? cloneIssues(r.issues) : NO_ISSUES;
					return r;
				});
				if (entry) entry.issues = result.issues.length ? cloneIssues(result.issues) : NO_ISSUES;
				return result;
			};
			inst._zod.parse = wrapped;
			if (inst._zod.run === base) inst._zod.run = wrapped;
		});
	}
};
/** The memoizer that gives containers cycle support. `zod` installs it by default; `zod/mini` opts in with `config({ memoizer: memoizer() })`. */
function memoizer() {
	return memo;
}
/** Whether this value is a node a back-edge resolved to before it finished. */
function isBackEdge(ctx, value) {
	const backEdges = ctx[STATE]?.backEdges;
	return backEdges !== void 0 && isRef(value) && backEdges.has(value);
}
// node_modules/zod/v4/locales/en.js
var error = () => {
	const Sizable = {
		string: {
			unit: "characters",
			verb: "to have"
		},
		file: {
			unit: "bytes",
			verb: "to have"
		},
		array: {
			unit: "items",
			verb: "to have"
		},
		set: {
			unit: "items",
			verb: "to have"
		},
		map: {
			unit: "entries",
			verb: "to have"
		}
	};
	function getSizing(origin) {
		return Sizable[origin] ?? null;
	}
	const FormatDictionary = {
		regex: "input",
		email: "email address",
		url: "URL",
		emoji: "emoji",
		uuid: "UUID",
		uuidv4: "UUIDv4",
		uuidv6: "UUIDv6",
		nanoid: "nanoid",
		guid: "GUID",
		cuid: "cuid",
		cuid2: "cuid2",
		ulid: "ULID",
		xid: "XID",
		ksuid: "KSUID",
		datetime: "ISO datetime",
		date: "ISO date",
		time: "ISO time",
		duration: "ISO duration",
		ipv4: "IPv4 address",
		ipv6: "IPv6 address",
		mac: "MAC address",
		cidrv4: "IPv4 range",
		cidrv6: "IPv6 range",
		base64: "base64-encoded string",
		base64url: "base64url-encoded string",
		json_string: "JSON string",
		e164: "E.164 number",
		currency_code: "currency code",
		credit_card: "credit card number",
		iban: "IBAN",
		jwt: "JWT",
		template_literal: "input"
	};
	const TypeDictionary = { nan: "NaN" };
	function getTypeName(type, input) {
		if (type === "number" && typeof input === "number" && !Number.isFinite(input)) return String(input);
		return TypeDictionary[type] ?? type;
	}
	return (issue) => {
		switch (issue.code) {
			case "invalid_type": return `Invalid input: expected ${getTypeName(issue.expected)}, received ${getTypeName(parsedType(issue.input), issue.input)}`;
			case "invalid_value":
				if (issue.values.length === 1) return `Invalid input: expected ${stringifyPrimitive(issue.values[0])}`;
				return `Invalid option: expected one of ${joinValues(issue.values, "|")}`;
			case "too_big": {
				const adj = issue.exact ? "exactly " : issue.inclusive ? "<=" : "<";
				const sizing = getSizing(issue.origin);
				if (sizing) return `Too big: expected ${issue.origin ?? "value"} to have ${adj}${issue.maximum.toString()} ${sizing.unit ?? "elements"}`;
				return `Too big: expected ${issue.origin ?? "value"} to be ${adj}${issue.maximum.toString()}`;
			}
			case "too_small": {
				const adj = issue.exact ? "exactly " : issue.inclusive ? ">=" : ">";
				const sizing = getSizing(issue.origin);
				if (sizing) return `Too small: expected ${issue.origin} to have ${adj}${issue.minimum.toString()} ${sizing.unit}`;
				return `Too small: expected ${issue.origin} to be ${adj}${issue.minimum.toString()}`;
			}
			case "invalid_format": {
				const _issue = issue;
				if (_issue.format === "starts_with") return `Invalid string: must start with "${_issue.prefix}"`;
				if (_issue.format === "ends_with") return `Invalid string: must end with "${_issue.suffix}"`;
				if (_issue.format === "includes") return `Invalid string: must include "${_issue.includes}"`;
				if (_issue.format === "regex") return `Invalid string: must match pattern ${_issue.pattern}`;
				return `Invalid ${FormatDictionary[_issue.format] ?? issue.format}`;
			}
			case "not_multiple_of": return `Invalid number: must be a multiple of ${issue.divisor}`;
			case "unrecognized_keys": return `Unrecognized key${issue.keys.length > 1 ? "s" : ""}: ${joinValues(issue.keys, ", ")}`;
			case "invalid_key": return `Invalid key in ${issue.origin}`;
			case "invalid_union":
				if (issue.options && Array.isArray(issue.options) && issue.options.length > 0) return `Invalid discriminator value. Expected ${issue.options.map((o) => `'${o}'`).join(" | ")}`;
				if (issue.inclusive === false) return "Invalid input: more than one option matched";
				return "Invalid input";
			case "invalid_element": return `Invalid value in ${issue.origin}`;
			default: return `Invalid input`;
		}
	};
};
function en_default() {
	return { localeError: error() };
}
// node_modules/zod/v4/core/registries.js
var _a;
var $ZodRegistry = class {
	constructor() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
	}
	add(schema, ..._meta) {
		const meta = _meta[0];
		this._map.set(schema, meta);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.set(meta.id, schema);
		return this;
	}
	clear() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
		return this;
	}
	remove(schema) {
		const meta = this._map.get(schema);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.delete(meta.id);
		this._map.delete(schema);
		return this;
	}
	get(schema) {
		const p = schema._zod.parent;
		if (p) {
			const pm = { ...this.get(p) ?? {} };
			delete pm.id;
			const f = {
				...pm,
				...this._map.get(schema)
			};
			return Object.keys(f).length ? f : void 0;
		}
		return this._map.get(schema);
	}
	has(schema) {
		return this._map.has(schema);
	}
};
function registry() {
	return new $ZodRegistry();
}
(_a = globalThis).__zod_globalRegistry ?? (_a.__zod_globalRegistry = registry());
var globalRegistry = globalThis.__zod_globalRegistry;
// node_modules/zod/v4/core/api.js
function snapshotChecks(def) {
	if (def.checks) def.checks = [...def.checks];
	return def;
}
// @__NO_SIDE_EFFECTS__
function _string(Class, params) {
	return new Class(snapshotChecks({
		type: "string",
		...normalizeParams(params)
	}));
}
// @__NO_SIDE_EFFECTS__
function _email(Class, params) {
	return new Class({
		type: "string",
		format: "email",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _guid(Class, params) {
	return new Class({
		type: "string",
		format: "guid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuid(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv4(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v4",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv6(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v6",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv7(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v7",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _url(Class, params) {
	return new Class({
		type: "string",
		format: "url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _emoji(Class, params) {
	return new Class({
		type: "string",
		format: "emoji",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _nanoid(Class, params) {
	return new Class({
		type: "string",
		format: "nanoid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link _cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
// @__NO_SIDE_EFFECTS__
function _cuid(Class, params) {
	return new Class({
		type: "string",
		format: "cuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cuid2(Class, params) {
	return new Class({
		type: "string",
		format: "cuid2",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ulid(Class, params) {
	return new Class({
		type: "string",
		format: "ulid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _xid(Class, params) {
	return new Class({
		type: "string",
		format: "xid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ksuid(Class, params) {
	return new Class({
		type: "string",
		format: "ksuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv4(Class, params) {
	return new Class({
		type: "string",
		format: "ipv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv6(Class, params) {
	return new Class({
		type: "string",
		format: "ipv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv4(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv6(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64(Class, params) {
	return new Class({
		type: "string",
		format: "base64",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64url(Class, params) {
	return new Class({
		type: "string",
		format: "base64url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _e164(Class, params) {
	return new Class({
		type: "string",
		format: "e164",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _jwt(Class, params) {
	return new Class({
		type: "string",
		format: "jwt",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDateTime(Class, params) {
	return new Class({
		type: "string",
		format: "datetime",
		check: "string_format",
		offset: false,
		local: false,
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDate(Class, params) {
	return new Class({
		type: "string",
		format: "date",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoTime(Class, params) {
	return new Class({
		type: "string",
		format: "time",
		check: "string_format",
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDuration(Class, params) {
	return new Class({
		type: "string",
		format: "duration",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _number(Class, params) {
	return new Class(snapshotChecks({
		type: "number",
		checks: [],
		...normalizeParams(params)
	}));
}
// @__NO_SIDE_EFFECTS__
function _int(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "safeint",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _boolean(Class, params) {
	return new Class({
		type: "boolean",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class) {
	return new Class({ type: "unknown" });
}
// @__NO_SIDE_EFFECTS__
function _never(Class, params) {
	return new Class({
		type: "never",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _lt(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _multipleOf(value, params) {
	return new $ZodCheckMultipleOf({
		check: "multiple_of",
		...normalizeParams(params),
		value
	});
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
	return new $ZodCheckMaxLength({
		check: "max_length",
		...normalizeParams(params),
		maximum
	});
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
	return new $ZodCheckMinLength({
		check: "min_length",
		...normalizeParams(params),
		minimum
	});
}
// @__NO_SIDE_EFFECTS__
function _length(length, params) {
	return new $ZodCheckLengthEquals({
		check: "length_equals",
		...normalizeParams(params),
		length
	});
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
	return new $ZodCheckRegex({
		check: "string_format",
		format: "regex",
		...normalizeParams(params),
		pattern
	});
}
// @__NO_SIDE_EFFECTS__
function _lowercase(params) {
	return new $ZodCheckLowerCase({
		check: "string_format",
		format: "lowercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uppercase(params) {
	return new $ZodCheckUpperCase({
		check: "string_format",
		format: "uppercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _includes(includes, params) {
	return new $ZodCheckIncludes({
		check: "string_format",
		format: "includes",
		...normalizeParams(params),
		includes
	});
}
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
	return new $ZodCheckStartsWith({
		check: "string_format",
		format: "starts_with",
		...normalizeParams(params),
		prefix
	});
}
// @__NO_SIDE_EFFECTS__
function _endsWith(suffix, params) {
	return new $ZodCheckEndsWith({
		check: "string_format",
		format: "ends_with",
		...normalizeParams(params),
		suffix
	});
}
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
	return new $ZodCheckOverwrite({
		check: "overwrite",
		tx
	});
}
// @__NO_SIDE_EFFECTS__
function _normalize(form) {
	return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
}
// @__NO_SIDE_EFFECTS__
function _trim() {
	return /* @__PURE__ */ _overwrite((input) => input.trim());
}
// @__NO_SIDE_EFFECTS__
function _toLowerCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
}
// @__NO_SIDE_EFFECTS__
function _toUpperCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
}
// @__NO_SIDE_EFFECTS__
function _slugify() {
	return /* @__PURE__ */ _overwrite((input) => slugify(input));
}
// @__NO_SIDE_EFFECTS__
function _array(Class, element, params) {
	return new Class({
		type: "array",
		element,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _refine(Class, fn, _params) {
	return new Class({
		type: "custom",
		check: "custom",
		fn,
		...normalizeParams(_params)
	});
}
// @__NO_SIDE_EFFECTS__
function _superRefine(fn, params) {
	const ch = /* @__PURE__ */ _check((payload) => {
		payload.addIssue = (issue$2) => {
			if (typeof issue$2 === "string") payload.issues.push(issue(issue$2, payload.value, ch._zod.def));
			else {
				const _issue = issue$2;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				if (!("input" in _issue)) _issue.input = payload.value;
				_issue.inst ?? (_issue.inst = ch);
				_issue.continue ?? (_issue.continue = !ch._zod.def.abort);
				payload.issues.push(issue(_issue));
			}
		};
		return fn(payload.value, payload);
	}, params);
	return ch;
}
// @__NO_SIDE_EFFECTS__
function _check(fn, params) {
	const ch = new $ZodCheck({
		check: "custom",
		...normalizeParams(params)
	});
	ch._zod.check = fn;
	return ch;
}
// node_modules/zod/v4/core/to-json-schema.js
function assignProps(target, ...sources) {
	for (const source of sources) for (const key of Reflect.ownKeys(source)) if (Object.prototype.propertyIsEnumerable.call(source, key)) assignProp(target, key, source[key]);
	return target;
}
function initializeContext(params) {
	let target = params?.target ?? "draft-2020-12";
	if (target === "draft-4") target = "draft-04";
	if (target === "draft-7") target = "draft-07";
	return {
		processors: params.processors ?? {},
		metadataRegistry: params?.metadata ?? globalRegistry,
		target,
		unrepresentable: params?.unrepresentable ?? "throw",
		override: params?.override ?? (() => {}),
		io: params?.io ?? "output",
		counter: 0,
		seen: /* @__PURE__ */ new Map(),
		sharedDefsExtractedFor: void 0,
		sharedEmitDoneFor: void 0,
		cycles: params?.cycles ?? "ref",
		reused: params?.reused ?? "inline",
		intersections: [],
		deferred: [],
		external: params?.external ?? void 0
	};
}
/**
* Applies the `unrepresentable` setting at a site that has no JSON Schema equivalent. Throws
* `message` unless the setting (or the handler's return value) says otherwise. Returns `true` if a
* custom JSON Schema was written into `json`, in which case the caller must not write its own.
*/
function handleUnrepresentable(schema, ctx, json, params, message) {
	const result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({
		zodSchema: schema,
		path: params.path,
		message
	}) : ctx.unrepresentable;
	if (result === "any") return false;
	if (result === void 0 || result === "throw") throw new Error(message);
	Object.assign(json, result);
	return true;
}
function processSchema(schema, ctx, _params = {
	path: [],
	schemaPath: []
}) {
	var _a;
	const def = schema._zod.def;
	const seen = ctx.seen.get(schema);
	if (seen) {
		seen.count++;
		if (_params.schemaPath.includes(schema)) seen.cycle = _params.path;
		return seen.schema;
	}
	const result = {
		schema: {},
		count: 1,
		cycle: void 0,
		path: _params.path
	};
	ctx.seen.set(schema, result);
	ctx.sharedDefsExtractedFor = void 0;
	ctx.sharedEmitDoneFor = void 0;
	const overrideSchema = schema._zod.toJSONSchema?.();
	if (overrideSchema) result.schema = overrideSchema;
	else {
		const params = {
			..._params,
			schemaPath: [..._params.schemaPath, schema],
			path: _params.path
		};
		if (schema._zod.processJSONSchema) schema._zod.processJSONSchema(ctx, result.schema, params);
		else {
			const _json = result.schema;
			const processor = ctx.processors[def.type];
			if (!processor) throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
			processor(schema, ctx, _json, params);
		}
		const parent = schema._zod.parent;
		if (parent) {
			if (!result.ref) result.ref = parent;
			processSchema(parent, ctx, params);
			ctx.seen.get(parent).isParent = true;
		}
	}
	const meta = ctx.metadataRegistry.get(schema);
	if (meta) assignProps(result.schema, meta);
	if (ctx.io === "input" && isTransforming(schema)) {
		delete result.schema.examples;
		delete result.schema.default;
	}
	if (ctx.io === "input" && "_prefault" in result.schema) (_a = result.schema).default ?? (_a.default = result.schema._prefault);
	delete result.schema._prefault;
	return ctx.seen.get(schema).schema;
}
function encodeJSONPointerSegment(segment) {
	return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
function extractDefs(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external) return;
	const idToSchema = /* @__PURE__ */ new Map();
	for (const entry of ctx.seen.entries()) {
		const id = ctx.metadataRegistry.get(entry[0])?.id;
		if (id) {
			const existing = idToSchema.get(id);
			if (existing && existing !== entry[0]) throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
			idToSchema.set(id, entry[0]);
		}
	}
	const makeURI = (entry) => {
		const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
		if (ctx.external) {
			const externalId = ctx.external.registry.get(entry[0])?.id;
			const uriGenerator = ctx.external.uri ?? ((id) => id);
			if (externalId) return { ref: uriGenerator(externalId) };
			const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
			entry[1].defId = id;
			return {
				defId: id,
				ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id)}`
			};
		}
		const uriPrefix = `#`;
		const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
		if (entry[1] === root && !entry[1].schema.id) return { ref: uriPrefix };
		const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
		return {
			defId,
			ref: defUriPrefix + encodeJSONPointerSegment(defId)
		};
	};
	const extractToDef = (entry) => {
		if (entry[1].schema.$ref) return;
		const seen = entry[1];
		const { ref, defId } = makeURI(entry);
		seen.def = { ...seen.schema };
		if (defId) seen.defId = defId;
		const schema = seen.schema;
		for (const key in schema) delete schema[key];
		schema.$ref = ref;
	};
	if (ctx.cycles === "throw") for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.cycle) throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
	}
	for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (schema === entry[0]) {
			extractToDef(entry);
			continue;
		}
		if (ctx.external) {
			const ext = ctx.external.registry.get(entry[0])?.id;
			if (schema !== entry[0] && ext) {
				extractToDef(entry);
				continue;
			}
		}
		if (ctx.metadataRegistry.get(entry[0])?.id) {
			extractToDef(entry);
			continue;
		}
		if (seen.cycle) {
			extractToDef(entry);
			continue;
		}
		if (seen.count > 1) {
			if (ctx.reused === "ref") extractToDef(entry);
		}
	}
	if (ctx.external) ctx.sharedDefsExtractedFor = ctx.external;
}
/** Rewrites `anyOf: [{type: "a"}, {type: "b"}]` to `type: ["a", "b"]`, which every JSON Schema draft treats as equivalent and most consumers render far better for the nullable case. Only branches that are a bare type assertion qualify — anything carrying a constraint, `$ref`, `const` or metadata is left alone. Runs after `flattenRef`, so a branch an override decorated or `$defs` extraction turned into a `$ref` is no longer bare and correctly stays in `anyOf`. `oneOf` is excluded: `integer` and `number` overlap, so "exactly one" and "at least one" are not the same there. OpenAPI 3.0 is excluded: its `type` must be a single string. */
function compactTypeUnion(schema) {
	const options = schema.anyOf;
	if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0) return;
	const types = [];
	for (const option of options) {
		if (!option || typeof option !== "object") return;
		compactTypeUnion(option);
		const keys = Object.keys(option);
		if (keys.length !== 1 || keys[0] !== "type") return;
		const type = option.type;
		for (const member of Array.isArray(type) ? type : [type]) {
			if (typeof member !== "string") return;
			if (!types.includes(member)) types.push(member);
		}
	}
	delete schema.anyOf;
	schema.type = types.length === 1 ? types[0] : types;
}
/** Keywords `foldIntersection` knows how to combine. Anything else — `$ref`, `patternProperties`,
* an annotation like `description` — makes a member unfoldable, so a constraint this does not
* understand leaves the `allOf` alone instead of being silently dropped or misattributed. */
var FOLDABLE_KEYS = /* @__PURE__ */ new Set([
	"type",
	"properties",
	"required",
	"additionalProperties"
]);
var UNION_KEYS = ["oneOf", "anyOf"];
/** A member's constraint on a key it does not declare itself. A `catchall` states one; `false`, an absent `additionalProperties`, and the empty schema a loose object emits state nothing. */
function undeclaredConstraint(member) {
	const extra = member.additionalProperties;
	if (extra === void 0 || extra === false || typeof extra !== "object" || extra === null) return null;
	return Object.keys(extra).length ? extra : null;
}
/** Combines object members into the single object they describe together, or returns `null` if any of them carries a keyword outside {@link FOLDABLE_KEYS}. */
function foldObjects(members) {
	const objects = [];
	for (const member of members) {
		if (typeof member !== "object" || member.type !== "object") return null;
		for (const key in member) if (!FOLDABLE_KEYS.has(key)) return null;
		objects.push(member);
	}
	const properties = {};
	const required = /* @__PURE__ */ new Set();
	for (const object of objects) {
		for (const key in object.properties) {
			if (Object.prototype.hasOwnProperty.call(properties, key)) continue;
			const parts = [];
			for (const other of objects) {
				const part = other.properties?.[key] ?? undeclaredConstraint(other);
				if (part === null || part === void 0) continue;
				if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part))) parts.push(part);
			}
			assignProp(properties, key, parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts });
		}
		for (const key of object.required ?? []) required.add(key);
	}
	const folded = {
		type: "object",
		properties
	};
	if (required.size) folded.required = [...required];
	if (objects.every((object) => object.additionalProperties === false)) folded.additionalProperties = false;
	else {
		const constraints = [];
		for (const object of objects) {
			const constraint = undeclaredConstraint(object);
			if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint))) constraints.push(constraint);
		}
		if (constraints.length === 1) folded.additionalProperties = constraints[0];
		else if (constraints.length > 1) folded.additionalProperties = { allOf: constraints };
	}
	return folded;
}
/** `additionalProperties` in an `allOf` member sees only that member's own `properties`, so two
* closed object members reject each other's keys and the schema validates nothing. Zod's parser
* pools the key sets instead — `handleIntersectionResults` reports a key as unrecognized only when
* *every* side rejects it — so the emitted schema has to pool them too, and folding the members
* into one object is the encoding that says so on every target.
*
* This runs from `finalize`, after `extractDefs`, which is what keeps it clear of the `$ref`
* machinery: a member extracted into `$defs` is already a `$ref` by now and declines to fold, so it
* keeps its reference and its own closedness rather than being inlined as a stale copy. */
function foldIntersection(json) {
	const allOf = json.allOf;
	if (!Array.isArray(allOf) || allOf.length < 2) return;
	for (const key of FOLDABLE_KEYS) if (key in json) return;
	const unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k])));
	let folded = null;
	if (!unions.length) folded = foldObjects(allOf);
	else {
		const union = unions[0];
		const keyword = UNION_KEYS.find((k) => Array.isArray(union[k]));
		if (Object.keys(union).length !== 1) return;
		const rest = allOf.filter((m) => m !== union);
		const branches = union[keyword].map((branch) => foldObjects([...rest, branch]));
		if (branches.some((b) => !b)) return;
		folded = { [keyword]: branches };
	}
	if (!folded) return;
	delete json.allOf;
	assignProps(json, folded);
}
function finalize(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	const flattenRef = (zodSchema) => {
		const seen = ctx.seen.get(zodSchema);
		if (seen.ref === null) return;
		const schema = seen.def ?? seen.schema;
		const _cached = { ...schema };
		const ref = seen.ref;
		seen.ref = null;
		if (ref) {
			flattenRef(ref);
			const refSeen = ctx.seen.get(ref);
			const refSchema = refSeen.schema;
			if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
				schema.allOf = schema.allOf ?? [];
				schema.allOf.push(refSchema);
			} else assignProps(schema, refSchema);
			assignProps(schema, _cached);
			if (zodSchema._zod.parent === ref) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (!(key in _cached)) delete schema[key];
			}
			if (refSchema.$ref && refSeen.def) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key])) delete schema[key];
			}
		}
		const parent = zodSchema._zod.parent;
		if (parent && parent !== ref) {
			flattenRef(parent);
			const parentSeen = ctx.seen.get(parent);
			if (parentSeen?.schema.$ref) {
				schema.$ref = parentSeen.schema.$ref;
				if (parentSeen.def) for (const key in schema) {
					if (key === "$ref" || key === "allOf") continue;
					if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key])) delete schema[key];
				}
			}
		}
		ctx.override({
			zodSchema,
			jsonSchema: schema,
			path: seen.path ?? []
		});
	};
	if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
		for (const entry of [...ctx.seen.entries()].reverse()) flattenRef(entry[0]);
		if (ctx.target !== "openapi-3.0") for (const entry of ctx.seen.entries()) compactTypeUnion(entry[1].def ?? entry[1].schema);
		for (const rewrite of ctx.deferred) rewrite();
		if (ctx.intersections.length) {
			const carriers = /* @__PURE__ */ new Map();
			for (const seen of ctx.seen.values()) for (const json of [seen.schema, seen.def]) {
				const allOf = json?.allOf;
				if (!Array.isArray(allOf)) continue;
				const existing = carriers.get(allOf);
				if (existing) existing.push(json);
				else carriers.set(allOf, [json]);
			}
			for (const allOf of ctx.intersections) for (const json of carriers.get(allOf) ?? []) foldIntersection(json);
		}
	}
	const result = {};
	if (ctx.target === "draft-2020-12") result.$schema = "https://json-schema.org/draft/2020-12/schema";
	else if (ctx.target === "draft-07") result.$schema = "http://json-schema.org/draft-07/schema#";
	else if (ctx.target === "draft-04") result.$schema = "http://json-schema.org/draft-04/schema#";
	else if (ctx.target === "openapi-3.0") {}
	if (ctx.external?.uri) {
		const id = ctx.external.registry.get(schema)?.id;
		if (!id) throw new Error("Schema is missing an `id` property");
		result.$id = ctx.external.uri(id);
	}
	assignProps(result, root.defId ? root.schema : root.def ?? root.schema);
	const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
	if (rootMetaId !== void 0 && result.id === rootMetaId) delete result.id;
	const defs = ctx.external?.defs ?? {};
	if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.def && seen.defId) {
			if (seen.def.id === seen.defId) delete seen.def.id;
			assignProp(defs, seen.defId, seen.def);
		}
	}
	if (ctx.external) ctx.sharedEmitDoneFor = ctx.external;
	if (ctx.external) {} else if (Object.keys(defs).length > 0) {
		if (ctx.target === "draft-2020-12") result.$defs = defs;
		else result.definitions = defs;
	}
	try {
		const finalized = JSON.parse(JSON.stringify(result));
		Object.defineProperty(finalized, "~standard", {
			value: {
				...schema["~standard"],
				jsonSchema: {
					input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
					output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
				}
			},
			enumerable: false,
			writable: false
		});
		return finalized;
	} catch (_err) {
		throw new Error("Error converting schema to JSON.");
	}
}
function isTransforming(_schema, _ctx) {
	const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
	if (ctx.seen.has(_schema)) return false;
	ctx.seen.add(_schema);
	const def = _schema._zod.def;
	if (def.type === "transform") return true;
	if (def.type === "array") return isTransforming(def.element, ctx);
	if (def.type === "set") return isTransforming(def.valueType, ctx);
	if (def.type === "lazy") return isTransforming(def.getter(), ctx);
	if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch") return isTransforming(def.innerType, ctx);
	if (def.type === "intersection") return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
	if (def.type === "record" || def.type === "map") return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
	if (def.type === "pipe") {
		if (_schema._zod.traits.has("$ZodCodec")) return true;
		return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
	}
	if (def.type === "object") {
		for (const key in def.shape) if (isTransforming(def.shape[key], ctx)) return true;
		return false;
	}
	if (def.type === "union") {
		for (const option of def.options) if (isTransforming(option, ctx)) return true;
		return false;
	}
	if (def.type === "tuple") {
		for (const item of def.items) if (isTransforming(item, ctx)) return true;
		if (def.rest && isTransforming(def.rest, ctx)) return true;
		return false;
	}
	return false;
}
/**
* Creates a toJSONSchema method for a schema instance.
* This encapsulates the logic of initializing context, processing, extracting defs, and finalizing.
*/
var createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
	const ctx = initializeContext({
		...params,
		processors
	});
	processSchema(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
var createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
	const { libraryOptions, target } = params ?? {};
	const ctx = initializeContext({
		...libraryOptions ?? {},
		target,
		io,
		processors
	});
	processSchema(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
// node_modules/zod/v4/core/json-schema-processors.js
var narrowMin = (agg, key, value) => {
	if (agg[key] === void 0 || value > agg[key]) agg[key] = value;
};
var narrowMax = (agg, key, value) => {
	if (agg[key] === void 0 || value < agg[key]) agg[key] = value;
};
var narrowBoth = (agg, value) => {
	narrowMin(agg, "minimum", value);
	narrowMax(agg, "maximum", value);
};
var addDivisor = (agg, value) => {
	agg.multipleOf ?? (agg.multipleOf = []);
	if (!agg.multipleOf.includes(value)) agg.multipleOf.push(value);
};
var addPattern = (agg, pattern) => {
	agg.patterns ?? (agg.patterns = /* @__PURE__ */ new Set());
	agg.patterns.add(pattern);
};
var intersectMime = (agg, mime) => {
	agg.mime = agg.mime ? agg.mime.filter((m) => mime.includes(m)) : [...mime];
};
var setFormat = (agg, format) => {
	agg.format = format;
	if (format.includes("int")) agg.isInt = true;
};
var minContributor = (agg, def) => narrowMin(agg, "minimum", def.minimum);
var maxContributor = (agg, def) => narrowMax(agg, "maximum", def.maximum);
var formatContributor = (ranges) => (agg, def) => {
	setFormat(agg, def.format);
	const [minimum, maximum] = ranges[def.format];
	narrowMin(agg, "minimum", minimum);
	narrowMax(agg, "maximum", maximum);
};
var contributors = {
	greater_than: (agg, def) => narrowMin(agg, def.inclusive ? "minimum" : "exclusiveMinimum", def.value),
	less_than: (agg, def) => narrowMax(agg, def.inclusive ? "maximum" : "exclusiveMaximum", def.value),
	multiple_of: (agg, def) => addDivisor(agg, def.value),
	number_format: formatContributor(NUMBER_FORMAT_RANGES),
	bigint_format: formatContributor(BIGINT_FORMAT_RANGES),
	min_length: minContributor,
	max_length: maxContributor,
	length_equals: (agg, def) => narrowBoth(agg, def.length),
	min_size: minContributor,
	max_size: maxContributor,
	size_equals: (agg, def) => narrowBoth(agg, def.size),
	string_format: (agg, def) => {
		setFormat(agg, def.format);
		if (def.pattern) addPattern(agg, def.pattern);
		if (def.format === "base64" || def.format === "base64url") agg.contentEncoding = def.format;
		if (def.local || def.precision === -1) agg.laxFormat = true;
	},
	mime_type: (agg, def) => intersectMime(agg, def.mime)
};
function aggregateChecks(schema) {
	const agg = {};
	const def = schema._zod.def;
	const list = schema._zod.traits.has("$ZodCheck") ? [schema, ...def.checks ?? []] : def.checks ?? [];
	for (const ch of list) contributors[ch._zod.def.check]?.(agg, ch._zod.def);
	const bag = schema._zod.bag;
	if (bag.minimum !== void 0) narrowMin(agg, "minimum", bag.minimum);
	if (bag.exclusiveMinimum !== void 0) narrowMin(agg, "exclusiveMinimum", bag.exclusiveMinimum);
	if (bag.maximum !== void 0) narrowMax(agg, "maximum", bag.maximum);
	if (bag.exclusiveMaximum !== void 0) narrowMax(agg, "exclusiveMaximum", bag.exclusiveMaximum);
	if (bag.multipleOf !== void 0) addDivisor(agg, bag.multipleOf);
	if (bag.format !== void 0) {
		agg.format ?? (agg.format = bag.format);
		if (bag.format.includes("int")) agg.isInt = true;
	}
	if (bag.mime) intersectMime(agg, bag.mime);
	for (const pattern of bag.patterns ?? []) addPattern(agg, pattern);
	return agg;
}
var formatMap = {
	guid: "uuid",
	url: "uri",
	datetime: "date-time",
	json_string: "json-string",
	regex: ""
};
var exactPatterns = /* @__PURE__ */ new Map([[base64Charset, base64], [base64urlCharset, base64url]]);
var exactPattern = (p) => exactPatterns.get(p) ?? p;
var stringProcessor = (schema, ctx, _json, _params) => {
	const json = _json;
	json.type = "string";
	const { minimum, maximum, format, patterns, contentEncoding, laxFormat } = aggregateChecks(schema);
	if (typeof minimum === "number") json.minLength = minimum;
	if (typeof maximum === "number") json.maxLength = maximum;
	if (format) {
		json.format = formatMap[format] ?? format;
		if (json.format === "") delete json.format;
		if (format === "time" || laxFormat) delete json.format;
	}
	if (contentEncoding) json.contentEncoding = contentEncoding;
	if (patterns && patterns.size > 0) {
		const patternList = [...patterns].map(exactPattern);
		if (patternList.length === 1) json.pattern = patternList[0].source;
		else if (patternList.length > 1) json.allOf = [...patternList.map((regex) => ({
			...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
			pattern: regex.source
		}))];
	}
};
var numberProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const { minimum, maximum, multipleOf, exclusiveMaximum, exclusiveMinimum, isInt } = aggregateChecks(schema);
	json.type = isInt ? "integer" : "number";
	const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
	const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
	const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
	if (exMin) {
		if (legacy) {
			json.minimum = exclusiveMinimum;
			json.exclusiveMinimum = true;
		} else json.exclusiveMinimum = exclusiveMinimum;
	} else if (typeof minimum === "number") json.minimum = minimum;
	if (exMax) {
		if (legacy) {
			json.maximum = exclusiveMaximum;
			json.exclusiveMaximum = true;
		} else json.exclusiveMaximum = exclusiveMaximum;
	} else if (typeof maximum === "number") json.maximum = maximum;
	if (multipleOf) {
		const divisors = /* @__PURE__ */ new Set();
		for (const divisor of multipleOf) if (Number.isFinite(divisor) && divisor !== 0) divisors.add(Math.abs(divisor));
		else handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${divisor} cannot be represented in JSON Schema`);
		const [first, ...rest] = divisors;
		if (first !== void 0) json.multipleOf = first;
		if (rest.length) json.allOf = [...json.allOf ?? [], ...rest.map((m) => ({ multipleOf: m }))];
	}
};
var booleanProcessor = (_schema, _ctx, json, _params) => {
	json.type = "boolean";
};
var neverProcessor = (_schema, _ctx, json, _params) => {
	json.not = {};
};
var enumProcessor = (schema, _ctx, json, _params) => {
	const values = getEnumValues(schema._zod.def.entries);
	if (values.length === 0) {
		json.not = {};
		return;
	}
	if (values.every((v) => typeof v === "number")) json.type = "number";
	if (values.every((v) => typeof v === "string")) json.type = "string";
	json.enum = values;
};
var customProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
};
var transformProcessor = (schema, ctx, json, params) => {
	handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
};
var arrayProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	const { minimum, maximum } = aggregateChecks(schema);
	if (typeof minimum === "number") json.minItems = minimum;
	if (typeof maximum === "number") json.maxItems = maximum;
	json.type = "array";
	json.items = processSchema(def.element, ctx, {
		...params,
		path: [...params.path, "items"]
	});
};
function inputOptin(schema) {
	const def = schema._zod.def;
	if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform")) return inputOptin(def.out);
	if (def.type === "catch") return inputOptin(def.innerType);
	return schema._zod.optin;
}
var objectProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	const shape = def.shape;
	if (Object.getOwnPropertySymbols(shape).length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema")) return;
	json.type = "object";
	json.properties = {};
	for (const key in shape) assignProp(json.properties, key, processSchema(shape[key], ctx, {
		...params,
		path: [
			...params.path,
			"properties",
			key
		]
	}));
	const requiredKeys = [];
	for (const key of Object.keys(shape)) {
		const field = def.shape[key];
		if (ctx.io === "input" ? inputOptin(field) === void 0 : field._zod.optout === void 0) requiredKeys.push(key);
	}
	if (requiredKeys.length > 0) json.required = requiredKeys;
	if (def.catchall?._zod.def.type === "never") json.additionalProperties = false;
	else if (!def.catchall) {
		if (ctx.io === "output") json.additionalProperties = false;
	} else if (def.catchall) json.additionalProperties = processSchema(def.catchall, ctx, {
		...params,
		path: [...params.path, "additionalProperties"]
	});
};
var unionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const isExclusive = def.inclusive === false;
	const options = def.options.map((x, i) => processSchema(x, ctx, {
		...params,
		path: [
			...params.path,
			isExclusive ? "oneOf" : "anyOf",
			i
		]
	}));
	if (isExclusive) json.oneOf = options;
	else json.anyOf = options;
};
var intersectionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const a = processSchema(def.left, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			0
		]
	});
	const b = processSchema(def.right, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			1
		]
	});
	const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
	const allOf = [...isSimpleIntersection(a) ? a.allOf : [a], ...isSimpleIntersection(b) ? b.allOf : [b]];
	json.allOf = allOf;
	ctx.intersections.push(allOf);
};
var nullableProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const inner = processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	if (ctx.target === "openapi-3.0") {
		seen.ref = def.innerType;
		json.nullable = true;
	} else json.anyOf = [inner, { type: "null" }];
};
var nonoptionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
/** Round-trips a default value through JSON so the emitted schema is guaranteed to be valid JSON.
* A BigInt has no reliable encoding, so it goes through `unrepresentable` like any other
* unrepresentable value. Returns a sentinel when the caller must not write a default of its own. */
var UNREPRESENTABLE_DEFAULT = Symbol();
function serializeDefaultValue(value, schema, ctx, json, params) {
	let unrepresentable = false;
	const serialized = JSON.stringify(value, (_, val) => {
		if (typeof val !== "bigint") return val;
		unrepresentable = true;
		return null;
	});
	if (!unrepresentable) return JSON.parse(serialized);
	handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema");
	return UNREPRESENTABLE_DEFAULT;
}
var defaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
	if (value !== UNREPRESENTABLE_DEFAULT) json.default = value;
};
var prefaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	if (ctx.io !== "input") return;
	const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
	if (value !== UNREPRESENTABLE_DEFAULT) json._prefault = value;
};
var catchProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	let catchValue;
	try {
		catchValue = def.catchValue(void 0);
	} catch {
		handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
		return;
	}
	json.default = catchValue;
};
var pipeProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	const inIsTransform = def.in._zod.traits.has("$ZodTransform");
	const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
	processSchema(innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = innerType;
};
var readonlyProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	json.readOnly = true;
};
var optionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	processSchema(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
// node_modules/zod/v4/classic/errors.js
var _installedErrorProtos = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
function _lazyMethod(proto, key, make) {
	Object.defineProperty(proto, key, {
		configurable: true,
		enumerable: false,
		get() {
			const value = make(this);
			Object.defineProperty(this, key, {
				value,
				configurable: true,
				writable: true
			});
			return value;
		},
		set(value) {
			Object.defineProperty(this, key, {
				value,
				configurable: true,
				writable: true
			});
		}
	});
}
var initializer = (inst, issues) => {
	$ZodError.init(inst, issues);
	inst.name = "ZodError";
	const proto = Object.getPrototypeOf(inst);
	if (_installedErrorProtos.has(proto)) return;
	_installedErrorProtos.add(proto);
	_lazyMethod(proto, "format", (self) => (mapper) => formatError(self, mapper));
	_lazyMethod(proto, "flatten", (self) => (mapper) => flattenError(self, mapper));
	_lazyMethod(proto, "addIssue", (self) => (issue) => {
		self.issues.push(issue);
		self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
	});
	_lazyMethod(proto, "addIssues", (self) => (issues) => {
		self.issues.push(...issues);
		self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
	});
	Object.defineProperty(proto, "isEmpty", {
		configurable: true,
		enumerable: false,
		get() {
			return this.issues.length === 0;
		}
	});
};
var ZodRealError = /*@__PURE__*/ $constructor("ZodError", initializer, void 0, { Parent: Error });
// node_modules/zod/v4/classic/parse.js
var parse = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync = /* @__PURE__ */ _safeParseAsync(ZodRealError);
var encode = /* @__PURE__ */ _encode(ZodRealError);
var decode = /* @__PURE__ */ _decode(ZodRealError);
var encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
var decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
var safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
var safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
var safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
var safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);
// node_modules/zod/v4/classic/schemas.js
function _ensureDefaultLocale() {
	if (!globalConfig.localeError) config(en_default());
}
function _ensureDefaultMemoizer() {
	if (!globalConfig.memoizer) config({ memoizer: memoizer() });
}
var ZodType = /*@__PURE__*/ $constructor("ZodType", (inst, def) => {
	_ensureDefaultLocale();
	$ZodType.init(inst, def);
	inst.def = def;
	inst.type = def.type;
	return inst;
}, {
	check(...chks) {
		const def = this.def;
		return this.clone(mergeDefs(def, { checks: [...def.checks ?? [], ...chks.map((ch) => typeof ch === "function" ? { _zod: {
			check: ch,
			def: { check: "custom" },
			onattach: []
		} } : ch)] }), { parent: true });
	},
	with(...chks) {
		return this.check(...chks);
	},
	clone(def, params) {
		return clone(this, def, params);
	},
	brand() {
		return this;
	},
	register(reg, meta) {
		reg.add(this, meta);
		return this;
	},
	refine(check, params) {
		return this.check(refine(check, params));
	},
	superRefine(refinement, params) {
		return this.check(superRefine(refinement, params));
	},
	overwrite(fn) {
		return this.check(/* @__PURE__ */ _overwrite(fn));
	},
	optional() {
		return optional(this);
	},
	exactOptional() {
		return exactOptional(this);
	},
	nullable() {
		return nullable(this);
	},
	nullish() {
		return optional(nullable(this));
	},
	nonoptional(params) {
		return nonoptional(this, params);
	},
	array() {
		return array(this);
	},
	or(arg) {
		return union([this, arg]);
	},
	and(arg) {
		return intersection(this, arg);
	},
	transform(tx) {
		return pipe(this, transform(tx));
	},
	default(d) {
		return _default(this, d);
	},
	prefault(d) {
		return prefault(this, d);
	},
	catch(params) {
		return _catch(this, params);
	},
	pipe(target) {
		return pipe(this, target);
	},
	readonly() {
		return readonly(this);
	},
	describe(description) {
		const cl = this.clone();
		globalRegistry.add(cl, { description });
		return cl;
	},
	meta(...args) {
		if (args.length === 0) return globalRegistry.get(this);
		const cl = this.clone();
		globalRegistry.add(cl, args[0]);
		return cl;
	},
	isOptional() {
		return this.safeParse(void 0).success;
	},
	isNullable() {
		return this.safeParse(null).success;
	},
	apply(fn, ...args) {
		return args.length === 0 ? fn(this) : fn(this, ...args);
	},
	get "~standard"() {
		return hide(this, "~standard", {
			...standardProps(this),
			jsonSchema: {
				input: createStandardJSONSchemaMethod(this, "input"),
				output: createStandardJSONSchemaMethod(this, "output")
			}
		});
	},
	set "~standard"(value) {
		own(this, "~standard", value);
	},
	parse: function _parse(data, params) {
		return parse(this, data, params, { callee: _parse });
	},
	parseAsync: async function _parseAsync(data, params) {
		return await parseAsync(this, data, params, { callee: _parseAsync });
	},
	safeParse(data, params) {
		return safeParse(this, data, params);
	},
	async safeParseAsync(data, params) {
		return safeParseAsync(this, data, params);
	},
	get spa() {
		return this?.safeParseAsync;
	},
	set spa(value) {
		own(this, "spa", value);
	},
	validate(data, params) {
		return validate(this, data, params);
	},
	validateAsync(data, params) {
		return validateAsync$1(this, data, params);
	},
	encode: function _encode(data, params) {
		return encode(this, data, params, { callee: _encode });
	},
	decode: function _decode(data, params) {
		return decode(this, data, params, { callee: _decode });
	},
	encodeAsync: async function _encodeAsync(data, params) {
		return await encodeAsync(this, data, params, { callee: _encodeAsync });
	},
	decodeAsync: async function _decodeAsync(data, params) {
		return await decodeAsync(this, data, params, { callee: _decodeAsync });
	},
	safeEncode(data, params) {
		return safeEncode(this, data, params);
	},
	safeDecode(data, params) {
		return safeDecode(this, data, params);
	},
	async safeEncodeAsync(data, params) {
		return safeEncodeAsync(this, data, params);
	},
	async safeDecodeAsync(data, params) {
		return safeDecodeAsync(this, data, params);
	},
	toJSONSchema(params) {
		return createToJSONSchemaMethod(this, {})(params);
	},
	get description() {
		return globalRegistry.get(this)?.description;
	},
	get _def() {
		return this._zod.def;
	}
});
/** @internal */
var _ZodString = /*@__PURE__*/ $constructor("_ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
}, /*@__PURE__*/ derived({
	format: (inst) => aggregateChecks(inst).format ?? null,
	minLength: (inst) => aggregateChecks(inst).minimum ?? null,
	maxLength: (inst) => aggregateChecks(inst).maximum ?? null
}, {
	regex(...args) {
		return this.check(/* @__PURE__ */ _regex(...args));
	},
	includes(...args) {
		return this.check(/* @__PURE__ */ _includes(...args));
	},
	startsWith(...args) {
		return this.check(/* @__PURE__ */ _startsWith(...args));
	},
	endsWith(...args) {
		return this.check(/* @__PURE__ */ _endsWith(...args));
	},
	min(...args) {
		return this.check(/* @__PURE__ */ _minLength(...args));
	},
	max(...args) {
		return this.check(/* @__PURE__ */ _maxLength(...args));
	},
	length(...args) {
		return this.check(/* @__PURE__ */ _length(...args));
	},
	nonempty(...args) {
		return this.check(/* @__PURE__ */ _minLength(1, ...args));
	},
	lowercase(params) {
		return this.check(/* @__PURE__ */ _lowercase(params));
	},
	uppercase(params) {
		return this.check(/* @__PURE__ */ _uppercase(params));
	},
	trim() {
		return this.check(/* @__PURE__ */ _trim());
	},
	normalize(...args) {
		return this.check(/* @__PURE__ */ _normalize(...args));
	},
	toLowerCase() {
		return this.check(/* @__PURE__ */ _toLowerCase());
	},
	toUpperCase() {
		return this.check(/* @__PURE__ */ _toUpperCase());
	},
	slugify() {
		return this.check(/* @__PURE__ */ _slugify());
	}
}));
var ZodString = /*@__PURE__*/ $constructor("ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	_ZodString.init(inst, def);
}, {
	email(params) {
		return this.check(/* @__PURE__ */ _email(ZodEmail, params));
	},
	url(params) {
		return this.check(/* @__PURE__ */ _url(ZodURL, params));
	},
	jwt(params) {
		return this.check(/* @__PURE__ */ _jwt(ZodJWT, params));
	},
	emoji(params) {
		return this.check(/* @__PURE__ */ _emoji(ZodEmoji, params));
	},
	guid(params) {
		return this.check(/* @__PURE__ */ _guid(ZodGUID, params));
	},
	uuid(params) {
		return this.check(/* @__PURE__ */ _uuid(ZodUUID, params));
	},
	uuidv4(params) {
		return this.check(/* @__PURE__ */ _uuidv4(ZodUUID, params));
	},
	uuidv6(params) {
		return this.check(/* @__PURE__ */ _uuidv6(ZodUUID, params));
	},
	uuidv7(params) {
		return this.check(/* @__PURE__ */ _uuidv7(ZodUUID, params));
	},
	nanoid(params) {
		return this.check(/* @__PURE__ */ _nanoid(ZodNanoID, params));
	},
	cuid(params) {
		return this.check(/* @__PURE__ */ _cuid(ZodCUID, params));
	},
	cuid2(params) {
		return this.check(/* @__PURE__ */ _cuid2(ZodCUID2, params));
	},
	ulid(params) {
		return this.check(/* @__PURE__ */ _ulid(ZodULID, params));
	},
	base64(params) {
		return this.check(/* @__PURE__ */ _base64(ZodBase64, params));
	},
	base64url(params) {
		return this.check(/* @__PURE__ */ _base64url(ZodBase64URL, params));
	},
	xid(params) {
		return this.check(/* @__PURE__ */ _xid(ZodXID, params));
	},
	ksuid(params) {
		return this.check(/* @__PURE__ */ _ksuid(ZodKSUID, params));
	},
	ipv4(params) {
		return this.check(/* @__PURE__ */ _ipv4(ZodIPv4, params));
	},
	ipv6(params) {
		return this.check(/* @__PURE__ */ _ipv6(ZodIPv6, params));
	},
	cidrv4(params) {
		return this.check(/* @__PURE__ */ _cidrv4(ZodCIDRv4, params));
	},
	cidrv6(params) {
		return this.check(/* @__PURE__ */ _cidrv6(ZodCIDRv6, params));
	},
	e164(params) {
		return this.check(/* @__PURE__ */ _e164(ZodE164, params));
	},
	datetime(params) {
		return this.check(/* @__PURE__ */ _isoDateTime(ZodISODateTime, params));
	},
	date(params) {
		return this.check(/* @__PURE__ */ _isoDate(ZodISODate, params));
	},
	time(params) {
		return this.check(/* @__PURE__ */ _isoTime(ZodISOTime, params));
	},
	duration(params) {
		return this.check(/* @__PURE__ */ _isoDuration(ZodISODuration, params));
	}
});
function string(params) {
	return /* @__PURE__ */ _string(ZodString, params);
}
var ZodStringFormat = /*@__PURE__*/ $constructor("ZodStringFormat", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	_ZodString.init(inst, def);
});
var ZodISODateTime = /*@__PURE__*/ $constructor("ZodISODateTime", (inst, def) => {
	$ZodISODateTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodISODate = /*@__PURE__*/ $constructor("ZodISODate", (inst, def) => {
	$ZodISODate.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodISOTime = /*@__PURE__*/ $constructor("ZodISOTime", (inst, def) => {
	$ZodISOTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodISODuration = /*@__PURE__*/ $constructor("ZodISODuration", (inst, def) => {
	$ZodISODuration.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodEmail = /*@__PURE__*/ $constructor("ZodEmail", (inst, def) => {
	$ZodEmail.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodGUID = /*@__PURE__*/ $constructor("ZodGUID", (inst, def) => {
	$ZodGUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodUUID = /*@__PURE__*/ $constructor("ZodUUID", (inst, def) => {
	$ZodUUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodURL = /*@__PURE__*/ $constructor("ZodURL", (inst, def) => {
	$ZodURL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodEmoji = /*@__PURE__*/ $constructor("ZodEmoji", (inst, def) => {
	$ZodEmoji.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodNanoID = /*@__PURE__*/ $constructor("ZodNanoID", (inst, def) => {
	$ZodNanoID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
var ZodCUID = /*@__PURE__*/ $constructor("ZodCUID", (inst, def) => {
	$ZodCUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /*@__PURE__*/ $constructor("ZodCUID2", (inst, def) => {
	$ZodCUID2.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodULID = /*@__PURE__*/ $constructor("ZodULID", (inst, def) => {
	$ZodULID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodXID = /*@__PURE__*/ $constructor("ZodXID", (inst, def) => {
	$ZodXID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodKSUID = /*@__PURE__*/ $constructor("ZodKSUID", (inst, def) => {
	$ZodKSUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /*@__PURE__*/ $constructor("ZodIPv4", (inst, def) => {
	$ZodIPv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /*@__PURE__*/ $constructor("ZodIPv6", (inst, def) => {
	$ZodIPv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /*@__PURE__*/ $constructor("ZodCIDRv4", (inst, def) => {
	$ZodCIDRv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /*@__PURE__*/ $constructor("ZodCIDRv6", (inst, def) => {
	$ZodCIDRv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodBase64 = /*@__PURE__*/ $constructor("ZodBase64", (inst, def) => {
	$ZodBase64.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /*@__PURE__*/ $constructor("ZodBase64URL", (inst, def) => {
	$ZodBase64URL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodE164 = /*@__PURE__*/ $constructor("ZodE164", (inst, def) => {
	$ZodE164.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodJWT = /*@__PURE__*/ $constructor("ZodJWT", (inst, def) => {
	$ZodJWT.init(inst, def);
	ZodStringFormat.init(inst, def);
});
var ZodNumber = /*@__PURE__*/ $constructor("ZodNumber", (inst, def) => {
	$ZodNumber.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
	inst.isFinite = true;
}, /*@__PURE__*/ derived({
	minValue: (inst) => {
		const { minimum, exclusiveMinimum } = aggregateChecks(inst);
		return Math.max(minimum ?? Number.NEGATIVE_INFINITY, exclusiveMinimum ?? Number.NEGATIVE_INFINITY);
	},
	maxValue: (inst) => {
		const { maximum, exclusiveMaximum } = aggregateChecks(inst);
		return Math.min(maximum ?? Number.POSITIVE_INFINITY, exclusiveMaximum ?? Number.POSITIVE_INFINITY);
	},
	isInt: (inst) => {
		const { isInt, multipleOf } = aggregateChecks(inst);
		return !!isInt || !!multipleOf?.some(Number.isSafeInteger);
	},
	format: (inst) => aggregateChecks(inst).format ?? null
}, {
	gt(value, params) {
		return this.check(/* @__PURE__ */ _gt(value, params));
	},
	gte(value, params) {
		return this.check(/* @__PURE__ */ _gte(value, params));
	},
	min(value, params) {
		return this.check(/* @__PURE__ */ _gte(value, params));
	},
	lt(value, params) {
		return this.check(/* @__PURE__ */ _lt(value, params));
	},
	lte(value, params) {
		return this.check(/* @__PURE__ */ _lte(value, params));
	},
	max(value, params) {
		return this.check(/* @__PURE__ */ _lte(value, params));
	},
	int(params) {
		return this.check(int(params));
	},
	safe(params) {
		return this.check(int(params));
	},
	positive(params) {
		return this.check(/* @__PURE__ */ _gt(0, params));
	},
	nonnegative(params) {
		return this.check(/* @__PURE__ */ _gte(0, params));
	},
	negative(params) {
		return this.check(/* @__PURE__ */ _lt(0, params));
	},
	nonpositive(params) {
		return this.check(/* @__PURE__ */ _lte(0, params));
	},
	multipleOf(value, params) {
		return this.check(/* @__PURE__ */ _multipleOf(value, params));
	},
	step(value, params) {
		return this.check(/* @__PURE__ */ _multipleOf(value, params));
	},
	finite() {
		return this;
	}
}));
function number(params) {
	return /* @__PURE__ */ _number(ZodNumber, params);
}
var ZodNumberFormat = /*@__PURE__*/ $constructor("ZodNumberFormat", (inst, def) => {
	$ZodNumberFormat.init(inst, def);
	ZodNumber.init(inst, def);
});
function int(params) {
	return /* @__PURE__ */ _int(ZodNumberFormat, params);
}
var ZodBoolean = /*@__PURE__*/ $constructor("ZodBoolean", (inst, def) => {
	$ZodBoolean.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean(params) {
	return /* @__PURE__ */ _boolean(ZodBoolean, params);
}
var ZodUnknown = /*@__PURE__*/ $constructor("ZodUnknown", (inst, def) => {
	$ZodUnknown.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => void 0;
});
function unknown() {
	return /* @__PURE__ */ _unknown(ZodUnknown);
}
var ZodNever = /*@__PURE__*/ $constructor("ZodNever", (inst, def) => {
	$ZodNever.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
	return /* @__PURE__ */ _never(ZodNever, params);
}
var ZodArray = /*@__PURE__*/ $constructor("ZodArray", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodArray.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
	inst.element = def.element;
}, {
	min(n, params) {
		return this.check(/* @__PURE__ */ _minLength(n, params));
	},
	nonempty(params) {
		return this.check(/* @__PURE__ */ _minLength(1, params));
	},
	max(n, params) {
		return this.check(/* @__PURE__ */ _maxLength(n, params));
	},
	length(n, params) {
		return this.check(/* @__PURE__ */ _length(n, params));
	},
	unwrap() {
		return this.element;
	}
});
function array(element, params) {
	return /* @__PURE__ */ _array(ZodArray, element, params);
}
var ZodObject = /*@__PURE__*/ $constructor("ZodObject", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodObjectJIT.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
	installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
}, {
	keyof() {
		return _enum(Object.keys(this._zod.def.shape));
	},
	catchall(catchall) {
		return this.clone(mergeDefs(this._zod.def, { catchall }));
	},
	passthrough() {
		return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
	},
	loose() {
		return this.clone(mergeDefs(this._zod.def, { catchall: unknown() }));
	},
	strict() {
		return this.clone(mergeDefs(this._zod.def, { catchall: never() }));
	},
	strip() {
		return this.clone(mergeDefs(this._zod.def, { catchall: void 0 }));
	},
	extend(incoming) {
		return extend(this, incoming);
	},
	safeExtend(incoming) {
		return safeExtend(this, incoming);
	},
	merge(other) {
		return merge(this, other);
	},
	pick(mask) {
		return pick(this, mask);
	},
	omit(mask) {
		return omit(this, mask);
	},
	partial(...args) {
		return partial(ZodOptional, this, args[0]);
	},
	exactPartial(...args) {
		return partial(ZodExactOptional, this, args[0], "exactPartial");
	},
	required(...args) {
		return required(ZodNonOptional, this, args[0]);
	}
});
function object(shape, params) {
	return new ZodObject({
		type: "object",
		shape: shape ?? {},
		...normalizeParams(params)
	});
}
var ZodUnion = /*@__PURE__*/ $constructor("ZodUnion", (inst, def) => {
	$ZodUnion.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
	inst.options = def.options;
});
function union(options, params) {
	return new ZodUnion({
		type: "union",
		options,
		...normalizeParams(params)
	});
}
var ZodIntersection = /*@__PURE__*/ $constructor("ZodIntersection", (inst, def) => {
	$ZodIntersection.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
	return new ZodIntersection({
		type: "intersection",
		left,
		right
	});
}
var ZodEnum = /*@__PURE__*/ $constructor("ZodEnum", (inst, def) => {
	$ZodEnum.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
	inst.enum = def.entries;
	inst.options = [...inst._zod.values];
	const keys = new Set(Object.keys(def.entries));
	inst.extract = (values, params) => {
		const newEntries = {};
		for (const value of values) if (keys.has(value)) newEntries[value] = def.entries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
	inst.exclude = (values, params) => {
		const newEntries = { ...def.entries };
		for (const value of values) if (keys.has(value)) delete newEntries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
});
function _enum(values, params) {
	return new ZodEnum({
		type: "enum",
		entries: Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values,
		...normalizeParams(params)
	});
}
var ZodTransform = /*@__PURE__*/ $constructor("ZodTransform", (inst, def) => {
	_ensureDefaultMemoizer();
	$ZodTransform.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
	inst._zod.parse = (payload, _ctx) => {
		if (_ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		payload.addIssue = (issue$1) => {
			if (typeof issue$1 === "string") payload.issues.push(issue(issue$1, payload.value, def));
			else {
				const _issue = issue$1;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				if (!("input" in _issue)) _issue.input = payload.value;
				_issue.inst ?? (_issue.inst = inst);
				payload.issues.push(issue(_issue));
			}
		};
		const output = def.transform(payload.value, payload);
		if (output instanceof Promise) return output.then((output) => {
			payload.value = output;
			return payload;
		});
		payload.value = output;
		return payload;
	};
});
function transform(fn) {
	return new ZodTransform({
		type: "transform",
		transform: fn
	});
}
var ZodOptional = /*@__PURE__*/ $constructor("ZodOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
	return new ZodOptional({
		type: "optional",
		innerType
	});
}
var ZodExactOptional = /*@__PURE__*/ $constructor("ZodExactOptional", (inst, def) => {
	$ZodExactOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
	return new ZodExactOptional({
		type: "optional",
		innerType
	});
}
var ZodNullable = /*@__PURE__*/ $constructor("ZodNullable", (inst, def) => {
	$ZodNullable.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
	return new ZodNullable({
		type: "nullable",
		innerType
	});
}
var ZodDefault = /*@__PURE__*/ $constructor("ZodDefault", (inst, def) => {
	$ZodDefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
	return new ZodDefault({
		type: "default",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
var ZodPrefault = /*@__PURE__*/ $constructor("ZodPrefault", (inst, def) => {
	$ZodPrefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
	return new ZodPrefault({
		type: "prefault",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
var ZodNonOptional = /*@__PURE__*/ $constructor("ZodNonOptional", (inst, def) => {
	$ZodNonOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
	return new ZodNonOptional({
		type: "nonoptional",
		innerType,
		...normalizeParams(params)
	});
}
var ZodCatch = /*@__PURE__*/ $constructor("ZodCatch", (inst, def) => {
	$ZodCatch.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
	return new ZodCatch({
		type: "catch",
		innerType,
		catchValue: typeof catchValue === "function" ? catchValue : constantCatch(catchValue)
	});
}
var ZodPipe = /*@__PURE__*/ $constructor("ZodPipe", (inst, def) => {
	$ZodPipe.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
	inst.in = def.in;
	inst.out = def.out;
});
function pipe(in_, out) {
	return new ZodPipe({
		type: "pipe",
		in: in_,
		out
	});
}
var ZodReadonly = /*@__PURE__*/ $constructor("ZodReadonly", (inst, def) => {
	$ZodReadonly.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
	return new ZodReadonly({
		type: "readonly",
		innerType
	});
}
var ZodCustom = /*@__PURE__*/ $constructor("ZodCustom", (inst, def) => {
	$ZodCustom.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function refine(fn, _params = {}) {
	return /* @__PURE__ */ _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
	return /* @__PURE__ */ _superRefine(fn, params);
}
// server/mvcs/models/schemas.ts
var MoveClassificationSchema = _enum([
	"BRILLIANT",
	"GREAT",
	"BEST",
	"EXCELLENT",
	"GOOD",
	"BOOK",
	"FORCED",
	"INACCURACY",
	"MISTAKE",
	"MISS",
	"BLUNDER"
]);
var BotMoveRequestSchema = object({
	fen: string().min(10),
	startFen: string().min(10),
	movesUci: array(string()),
	botLevelId: number().int()
});
var OfferDrawRequestSchema = object({
	fen: string().min(10),
	movesCount: number().int().min(0)
});
var LiveMoveRequestSchema = object({
	fenBefore: string().min(10),
	fenAfter: string().min(10),
	moveUci: string().min(4).max(5),
	san: string().min(1),
	ply: number().int().min(1),
	legalMovesCountBefore: number().int().min(1),
	stillInOpeningTheory: boolean(),
	isMate: boolean().optional().default(false),
	prevOpponentClassification: MoveClassificationSchema.nullable().optional().default(null)
});
var SandboxStepInputSchema = object({
	uci: string().min(4).max(5),
	san: string().min(1),
	mover: _enum(["w", "b"]),
	fenBefore: string().min(10),
	fenAfter: string().min(10),
	legalMovesBefore: number().int().min(1)
});
var SandboxAnalysisRequestSchema = object({
	targetFen: string().min(10),
	lastStep: SandboxStepInputSchema.nullable().optional().default(null)
});
var FullReviewMoveInputSchema = object({
	ply: number().int().min(1),
	uci: string().min(4).max(5),
	san: string().min(1),
	fenBefore: string().min(10),
	fenAfter: string().min(10),
	legalMovesCountBefore: number().int().min(1),
	isMate: boolean()
});
var FullReviewRequestSchema = object({
	startFen: string().min(10),
	moves: array(FullReviewMoveInputSchema)
});
// src/shared/chess/types.ts
var PROMOTION_TYPES = [
	"q",
	"r",
	"b",
	"n"
];
var PIECE_MATERIAL_VALUE = {
	p: 1,
	n: 3,
	b: 3,
	r: 5,
	q: 9,
	k: 0
};
var PIECE_SAN_SYMBOL = {
	p: "",
	n: "N",
	b: "B",
	r: "R",
	q: "Q",
	k: "K"
};
var PIECE_VIETNAMESE_NAME = {
	p: "Tốt",
	n: "Mã",
	b: "Tượng",
	r: "Xe",
	q: "Hậu",
	k: "Vua"
};
var COLOR_VIETNAMESE_NAME = {
	w: "Trắng",
	b: "Đen"
};
function oppositeColor(color) {
	return color === "w" ? "b" : "w";
}
var PIECE_TABLE = {
	P: {
		code: "P",
		color: "w",
		type: "p",
		ordinal: 0
	},
	N: {
		code: "N",
		color: "w",
		type: "n",
		ordinal: 1
	},
	B: {
		code: "B",
		color: "w",
		type: "b",
		ordinal: 2
	},
	R: {
		code: "R",
		color: "w",
		type: "r",
		ordinal: 3
	},
	Q: {
		code: "Q",
		color: "w",
		type: "q",
		ordinal: 4
	},
	K: {
		code: "K",
		color: "w",
		type: "k",
		ordinal: 5
	},
	p: {
		code: "p",
		color: "b",
		type: "p",
		ordinal: 6
	},
	n: {
		code: "n",
		color: "b",
		type: "n",
		ordinal: 7
	},
	b: {
		code: "b",
		color: "b",
		type: "b",
		ordinal: 8
	},
	r: {
		code: "r",
		color: "b",
		type: "r",
		ordinal: 9
	},
	q: {
		code: "q",
		color: "b",
		type: "q",
		ordinal: 10
	},
	k: {
		code: "k",
		color: "b",
		type: "k",
		ordinal: 11
	}
};
var BY_COLOR_TYPE = {
	w: {
		p: "P",
		n: "N",
		b: "B",
		r: "R",
		q: "Q",
		k: "K"
	},
	b: {
		p: "p",
		n: "n",
		b: "b",
		r: "r",
		q: "q",
		k: "k"
	}
};
function pieceOf(color, type) {
	return BY_COLOR_TYPE[color][type];
}
function getPieceInfo(code) {
	return PIECE_TABLE[code];
}
function isValidPieceFenChar(ch) {
	return ch in PIECE_TABLE;
}
function isCaptureMove(move) {
	return move.flag === "CAPTURE" || move.flag === "EN_PASSANT" || move.flag === "PROMOTION_CAPTURE";
}
function castleSideOf(move) {
	if (move.flag === "CASTLE_KING_SIDE") return "K";
	if (move.flag === "CASTLE_QUEEN_SIDE") return "Q";
	return null;
}
// src/shared/chess/square.ts
function isValidCoord(file, rank) {
	return file >= 0 && file < 8 && rank >= 0 && rank < 8;
}
function squareIndex(file, rank) {
	if (!isValidCoord(file, rank)) throw new RangeError(`Tọa độ ô không hợp lệ: file=${file}, rank=${rank}`);
	return rank * 8 + file;
}
function fileOf(index) {
	return index & 7;
}
function rankOf(index) {
	return index >>> 3;
}
function fileChar(index) {
	return String.fromCharCode(97 + (index & 7));
}
function rankChar(index) {
	return String.fromCharCode(49 + (index >>> 3));
}
function isLightSquare(index) {
	return ((index & 7) + (index >>> 3) & 1) !== 0;
}
function toAlgebraic(index) {
	if (index < 0 || index >= 64) throw new RangeError(`Chỉ số ô ngoài phạm vi 0..63: ${index}`);
	return `${fileChar(index)}${rankChar(index)}`;
}
function fromAlgebraic(alg) {
	const trimmed = alg.trim().toLowerCase();
	if (trimmed.length !== 2) throw new Error(`Tọa độ đại số không hợp lệ: ${alg}`);
	return squareIndex(trimmed.charCodeAt(0) - 97, trimmed.charCodeAt(1) - 49);
}
function moveToUci(move) {
	const base = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
	return move.promotion ? `${base}${move.promotion}` : base;
}
// src/shared/chess/zobrist.ts
var MASK_64 = (1n << 64n) - 1n;
function nextSplitMix64(x) {
	let z = x + 11400714819323198485n & MASK_64;
	z = (z ^ z >> 30n) * 13787848793156543929n & MASK_64;
	z = (z ^ z >> 27n) * 10723151780598845931n & MASK_64;
	return (z ^ z >> 31n) & MASK_64;
}
var PIECE_SQUARE = Array.from({ length: 12 }, () => Array(64).fill(0n));
var BLACK_TO_MOVE = 0n;
var CASTLING = Array(16).fill(0n);
var EN_PASSANT_FILE = Array(8).fill(0n);
(() => {
	let state = 6073474947589096787n;
	for (let p = 0; p < 12; p++) {
		const row = PIECE_SQUARE[p];
		for (let sq = 0; sq < 64; sq++) {
			state = nextSplitMix64(state);
			row[sq] = state;
		}
	}
	state = nextSplitMix64(state);
	BLACK_TO_MOVE = state;
	for (let c = 0; c < 16; c++) {
		state = nextSplitMix64(state);
		CASTLING[c] = state;
	}
	for (let f = 0; f < 8; f++) {
		state = nextSplitMix64(state);
		EN_PASSANT_FILE[f] = state;
	}
})();
var Zobrist = {
	pieceSquare(piece, squareIndex) {
		return PIECE_SQUARE[getPieceInfo(piece).ordinal][squareIndex];
	},
	blackToMove() {
		return BLACK_TO_MOVE;
	},
	castling(castlingRights) {
		return CASTLING[castlingRights & 15];
	},
	enPassantFile(file) {
		return EN_PASSANT_FILE[file & 7];
	}
};
// src/shared/chess/position.ts
var START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
var CASTLING_MASK = (/* @__PURE__ */ new Int32Array(64)).fill(15);
function clearCastleMask(sq, bits) {
	CASTLING_MASK[sq] = (CASTLING_MASK[sq] ?? 15) & ~bits;
}
clearCastleMask(0, 2);
clearCastleMask(7, 1);
clearCastleMask(4, 3);
clearCastleMask(56, 8);
clearCastleMask(63, 4);
clearCastleMask(60, 12);
var KNIGHT_DELTAS$2 = [
	[-2, -1],
	[-2, 1],
	[-1, -2],
	[-1, 2],
	[1, -2],
	[1, 2],
	[2, -1],
	[2, 1]
];
var KING_DELTAS$2 = [
	[-1, -1],
	[0, -1],
	[1, -1],
	[-1, 0],
	[1, 0],
	[-1, 1],
	[0, 1],
	[1, 1]
];
var ORTHOGONAL_DIRS$1 = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];
var DIAGONAL_DIRS$1 = [
	[1, 1],
	[1, -1],
	[-1, 1],
	[-1, -1]
];
var Position = class Position {
	board = Array(64).fill(null);
	whiteKingSq = -1;
	blackKingSq = -1;
	sideToMove = "w";
	castlingRights = 0;
	enPassantSq = -1;
	halfmoveClock = 0;
	fullmoveNumber = 1;
	zobristKey = 0n;
	undoStack = [];
	static initial() {
		return parseFen(START_FEN);
	}
	copy() {
		const clone = new Position();
		for (let i = 0; i < 64; i++) clone.board[i] = this.board[i] ?? null;
		clone.whiteKingSq = this.whiteKingSq;
		clone.blackKingSq = this.blackKingSq;
		clone.sideToMove = this.sideToMove;
		clone.castlingRights = this.castlingRights;
		clone.enPassantSq = this.enPassantSq;
		clone.halfmoveClock = this.halfmoveClock;
		clone.fullmoveNumber = this.fullmoveNumber;
		clone.zobristKey = this.zobristKey;
		return clone;
	}
	getPiece(sq) {
		return this.board[sq] ?? null;
	}
	setPiece(sq, piece) {
		this.board[sq] = piece;
		if (piece === "K") this.whiteKingSq = sq;
		else if (piece === "k") this.blackKingSq = sq;
	}
	getSideToMove() {
		return this.sideToMove;
	}
	setSideToMove(color) {
		this.sideToMove = color;
	}
	getCastlingRights() {
		return this.castlingRights;
	}
	setCastlingRights(rights) {
		this.castlingRights = rights & 15;
	}
	canCastle(flagBit) {
		return (this.castlingRights & flagBit) !== 0;
	}
	getEnPassantSq() {
		return this.enPassantSq;
	}
	setEnPassantSq(sq) {
		this.enPassantSq = sq;
	}
	getHalfmoveClock() {
		return this.halfmoveClock;
	}
	setHalfmoveClock(clock) {
		this.halfmoveClock = clock;
	}
	getFullmoveNumber() {
		return this.fullmoveNumber;
	}
	setFullmoveNumber(num) {
		this.fullmoveNumber = num;
	}
	getKingSquareIndex(color) {
		return color === "w" ? this.whiteKingSq : this.blackKingSq;
	}
	getZobristKey() {
		return this.zobristKey;
	}
	refreshZobristKey() {
		this.zobristKey = this.computeZobristKey();
	}
	computeZobristKey() {
		let key = 0n;
		for (let sq = 0; sq < 64; sq++) {
			const p = this.board[sq];
			if (p) key ^= Zobrist.pieceSquare(p, sq);
		}
		if (this.sideToMove === "b") key ^= Zobrist.blackToMove();
		key ^= Zobrist.castling(this.castlingRights);
		if (this.enPassantSq !== -1) key ^= Zobrist.enPassantFile(this.enPassantSq & 7);
		return key;
	}
	makeMove(move) {
		const { from, to, flag, promotion } = move;
		const movingPiece = this.board[from];
		if (!movingPiece) throw new Error(`Không có quân tại ô xuất phát ${toAlgebraic(from)}`);
		const mover = this.sideToMove;
		let capturedSq;
		let capturedPiece;
		if (flag === "EN_PASSANT") {
			capturedSq = (from >>> 3) * 8 + (to & 7);
			capturedPiece = this.board[capturedSq] ?? null;
		} else {
			capturedSq = to;
			capturedPiece = this.board[to] ?? null;
		}
		this.undoStack.push({
			movingPiece,
			capturedPiece,
			capturedSquare: capturedSq,
			castlingRights: this.castlingRights,
			enPassantSq: this.enPassantSq,
			halfmoveClock: this.halfmoveClock,
			zobristKey: this.zobristKey
		});
		let key = this.zobristKey;
		if (this.enPassantSq !== -1) key ^= Zobrist.enPassantFile(this.enPassantSq & 7);
		key ^= Zobrist.castling(this.castlingRights);
		key ^= Zobrist.pieceSquare(movingPiece, from);
		if (capturedPiece) {
			this.board[capturedSq] = null;
			key ^= Zobrist.pieceSquare(capturedPiece, capturedSq);
		}
		this.board[from] = null;
		const placedPiece = promotion ? pieceOf(mover, promotion) : movingPiece;
		this.board[to] = placedPiece;
		key ^= Zobrist.pieceSquare(placedPiece, to);
		if (getPieceInfo(movingPiece).type === "k") {
			if (mover === "w") this.whiteKingSq = to;
			else this.blackKingSq = to;
			if (flag === "CASTLE_KING_SIDE") {
				if (mover === "w") {
					this.board[5] = this.board[7] ?? null;
					this.board[7] = null;
					key ^= Zobrist.pieceSquare("R", 7) ^ Zobrist.pieceSquare("R", 5);
				} else {
					this.board[61] = this.board[63] ?? null;
					this.board[63] = null;
					key ^= Zobrist.pieceSquare("r", 63) ^ Zobrist.pieceSquare("r", 61);
				}
			} else if (flag === "CASTLE_QUEEN_SIDE") {
				if (mover === "w") {
					this.board[3] = this.board[0] ?? null;
					this.board[0] = null;
					key ^= Zobrist.pieceSquare("R", 0) ^ Zobrist.pieceSquare("R", 3);
				} else {
					this.board[59] = this.board[56] ?? null;
					this.board[56] = null;
					key ^= Zobrist.pieceSquare("r", 56) ^ Zobrist.pieceSquare("r", 59);
				}
			}
		}
		this.castlingRights &= (CASTLING_MASK[from] ?? 15) & (CASTLING_MASK[to] ?? 15);
		key ^= Zobrist.castling(this.castlingRights);
		if (flag === "DOUBLE_PAWN_PUSH") {
			this.enPassantSq = from + to >>> 1;
			key ^= Zobrist.enPassantFile(this.enPassantSq & 7);
		} else this.enPassantSq = -1;
		if (getPieceInfo(movingPiece).type === "p" || capturedPiece !== null) this.halfmoveClock = 0;
		else this.halfmoveClock++;
		if (mover === "b") this.fullmoveNumber++;
		this.sideToMove = oppositeColor(mover);
		key ^= Zobrist.blackToMove();
		this.zobristKey = key;
	}
	unmakeMove(move) {
		const undo = this.undoStack.pop();
		if (!undo) throw new Error("Không còn trạng thái undo để hoàn tác");
		const mover = oppositeColor(this.sideToMove);
		const { from, to, flag } = move;
		this.sideToMove = mover;
		if (mover === "b") this.fullmoveNumber--;
		this.castlingRights = undo.castlingRights;
		this.enPassantSq = undo.enPassantSq;
		this.halfmoveClock = undo.halfmoveClock;
		this.zobristKey = undo.zobristKey;
		this.board[to] = null;
		this.board[from] = undo.movingPiece;
		if (undo.capturedPiece) this.board[undo.capturedSquare] = undo.capturedPiece;
		if (getPieceInfo(undo.movingPiece).type === "k") {
			if (mover === "w") this.whiteKingSq = from;
			else this.blackKingSq = from;
			if (flag === "CASTLE_KING_SIDE") {
				if (mover === "w") {
					this.board[7] = this.board[5] ?? null;
					this.board[5] = null;
				} else {
					this.board[63] = this.board[61] ?? null;
					this.board[61] = null;
				}
			} else if (flag === "CASTLE_QUEEN_SIDE") {
				if (mover === "w") {
					this.board[0] = this.board[3] ?? null;
					this.board[3] = null;
				} else {
					this.board[56] = this.board[59] ?? null;
					this.board[59] = null;
				}
			}
		}
	}
	isSquareAttacked(targetSq, attackerColor) {
		const tf = targetSq & 7;
		const tr = targetSq >>> 3;
		const pawnSourceRank = attackerColor === "w" ? tr - 1 : tr + 1;
		if (pawnSourceRank >= 0 && pawnSourceRank < 8) {
			const attackerPawn = pieceOf(attackerColor, "p");
			if (tf > 0 && this.board[pawnSourceRank * 8 + (tf - 1)] === attackerPawn) return true;
			if (tf < 7 && this.board[pawnSourceRank * 8 + (tf + 1)] === attackerPawn) return true;
		}
		const attackerKnight = pieceOf(attackerColor, "n");
		for (const [df, dr] of KNIGHT_DELTAS$2) {
			const nf = tf + df;
			const nr = tr + dr;
			if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && this.board[nr * 8 + nf] === attackerKnight) return true;
		}
		const attackerKing = pieceOf(attackerColor, "k");
		for (const [df, dr] of KING_DELTAS$2) {
			const kf = tf + df;
			const kr = tr + dr;
			if (kf >= 0 && kf < 8 && kr >= 0 && kr < 8 && this.board[kr * 8 + kf] === attackerKing) return true;
		}
		const attackerRook = pieceOf(attackerColor, "r");
		const attackerQueen = pieceOf(attackerColor, "q");
		for (const [df, dr] of ORTHOGONAL_DIRS$1) {
			let f = tf + df;
			let r = tr + dr;
			while (f >= 0 && f < 8 && r >= 0 && r < 8) {
				const p = this.board[r * 8 + f];
				if (p) {
					if (p === attackerRook || p === attackerQueen) return true;
					break;
				}
				f += df;
				r += dr;
			}
		}
		const attackerBishop = pieceOf(attackerColor, "b");
		for (const [df, dr] of DIAGONAL_DIRS$1) {
			let f = tf + df;
			let r = tr + dr;
			while (f >= 0 && f < 8 && r >= 0 && r < 8) {
				const p = this.board[r * 8 + f];
				if (p) {
					if (p === attackerBishop || p === attackerQueen) return true;
					break;
				}
				f += df;
				r += dr;
			}
		}
		return false;
	}
	isInCheck(color) {
		const kingSq = this.getKingSquareIndex(color);
		return kingSq >= 0 && this.isSquareAttacked(kingSq, oppositeColor(color));
	}
	hasInsufficientMaterial() {
		let knights = 0;
		let hasLightBishop = false;
		let hasDarkBishop = false;
		for (let sq = 0; sq < 64; sq++) {
			const p = this.board[sq];
			if (!p) continue;
			const type = getPieceInfo(p).type;
			if (type === "k") continue;
			if (type === "p" || type === "r" || type === "q") return false;
			if (type === "n") knights++;
			else if (type === "b") {
				if (isLightSquare(sq)) hasLightBishop = true;
				else hasDarkBishop = true;
			}
		}
		if (knights === 0 && !hasLightBishop && !hasDarkBishop) return true;
		if (knights === 1 && !hasLightBishop && !hasDarkBishop) return true;
		if (knights === 0 && !(hasLightBishop && hasDarkBishop)) return true;
		return false;
	}
	toFen() {
		return toFen(this);
	}
};
function parseFen(fen) {
	const parts = fen.trim().split(/\s+/);
	if (parts.length < 4) throw new Error(`FEN thiếu trường bắt buộc: ${fen}`);
	const boardPart = parts[0];
	const sidePart = parts[1];
	const castlingPart = parts[2];
	const epPart = parts[3];
	const pos = new Position();
	const ranks = boardPart.split("/");
	if (ranks.length !== 8) throw new Error(`FEN phải có đúng 8 hàng: ${fen}`);
	for (let rIdx = 0; rIdx < 8; rIdx++) {
		const rank = 7 - rIdx;
		const rankStr = ranks[rIdx];
		let file = 0;
		for (let i = 0; i < rankStr.length; i++) {
			const c = rankStr[i];
			if (c >= "1" && c <= "8") file += Number(c);
			else {
				if (file >= 8) throw new Error(`Hàng FEN vượt quá 8 cột: ${rankStr}`);
				if (!isValidPieceFenChar(c)) throw new Error(`Ký tự quân FEN không hợp lệ: ${c}`);
				pos.setPiece(rank * 8 + file, c);
				file++;
			}
		}
		if (file !== 8) throw new Error(`Hàng FEN không đủ 8 cột: ${rankStr}`);
	}
	if (pos.getKingSquareIndex("w") < 0 || pos.getKingSquareIndex("b") < 0) throw new Error(`FEN phải có đủ cả Vua Trắng và Vua Đen: ${fen}`);
	const sideLower = sidePart.toLowerCase();
	if (sideLower !== "w" && sideLower !== "b") throw new Error(`Màu FEN không hợp lệ: ${sidePart}`);
	pos.setSideToMove(sideLower);
	let castling = 0;
	if (castlingPart !== "-") for (const ch of castlingPart) if (ch === "K") castling |= 1;
	else if (ch === "Q") castling |= 2;
	else if (ch === "k") castling |= 4;
	else if (ch === "q") castling |= 8;
	else throw new Error(`Ký tự nhập thành không hợp lệ: ${castlingPart}`);
	pos.setCastlingRights(castling);
	if (epPart === "-") pos.setEnPassantSq(-1);
	else pos.setEnPassantSq(fromAlgebraic(epPart));
	pos.setHalfmoveClock(parts[4] !== void 0 ? Number.parseInt(parts[4], 10) || 0 : 0);
	pos.setFullmoveNumber(parts[5] !== void 0 ? Math.max(1, Number.parseInt(parts[5], 10) || 1) : 1);
	pos.refreshZobristKey();
	return pos;
}
function toFen(pos) {
	const rankStrings = [];
	for (let rank = 7; rank >= 0; rank--) {
		let row = "";
		let empty = 0;
		for (let file = 0; file < 8; file++) {
			const p = pos.getPiece(rank * 8 + file);
			if (!p) empty++;
			else {
				if (empty > 0) {
					row += String(empty);
					empty = 0;
				}
				row += p;
			}
		}
		if (empty > 0) row += String(empty);
		rankStrings.push(row);
	}
	const cr = pos.getCastlingRights();
	let castlingStr = "";
	if (cr === 0) castlingStr = "-";
	else {
		if ((cr & 1) !== 0) castlingStr += "K";
		if ((cr & 2) !== 0) castlingStr += "Q";
		if ((cr & 4) !== 0) castlingStr += "k";
		if ((cr & 8) !== 0) castlingStr += "q";
	}
	const ep = pos.getEnPassantSq();
	const epStr = ep >= 0 ? toAlgebraic(ep) : "-";
	return `${rankStrings.join("/")} ${pos.getSideToMove()} ${castlingStr} ${epStr} ${pos.getHalfmoveClock()} ${pos.getFullmoveNumber()}`;
}
// src/shared/chess/moveGenerator.ts
var KNIGHT_DELTAS$1 = [
	[-2, -1],
	[-2, 1],
	[-1, -2],
	[-1, 2],
	[1, -2],
	[1, 2],
	[2, -1],
	[2, 1]
];
var KING_DELTAS$1 = [
	[-1, -1],
	[0, -1],
	[1, -1],
	[-1, 0],
	[1, 0],
	[-1, 1],
	[0, 1],
	[1, 1]
];
var ROOK_DIRS = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];
var BISHOP_DIRS = [
	[1, 1],
	[1, -1],
	[-1, 1],
	[-1, -1]
];
var QUEEN_DIRS = [...ROOK_DIRS, ...BISHOP_DIRS];
function generateLegalMoves(pos) {
	const pseudo = [];
	generatePseudoLegalMoves(pos, pseudo);
	const mover = pos.getSideToMove();
	const legal = [];
	for (const move of pseudo) {
		pos.makeMove(move);
		if (!pos.isInCheck(mover)) legal.push(move);
		pos.unmakeMove(move);
	}
	return legal;
}
function generateLegalMovesFrom(pos, fromSq) {
	return generateLegalMoves(pos).filter((m) => m.from === fromSq);
}
function findLegalMoveByUci(pos, uci) {
	if (!uci) return null;
	const normalized = uci.trim().toLowerCase();
	for (const m of generateLegalMoves(pos)) if (moveToUci(m) === normalized) return m;
	return null;
}
function generatePseudoLegalMoves(pos, out) {
	const us = pos.getSideToMove();
	for (let sq = 0; sq < 64; sq++) {
		const p = pos.getPiece(sq);
		if (!p) continue;
		const info = getPieceInfo(p);
		if (info.color !== us) continue;
		switch (info.type) {
			case "p":
				generatePawnMoves(pos, sq, us, out);
				break;
			case "n":
				generateLeaperMoves(pos, sq, us, KNIGHT_DELTAS$1, out);
				break;
			case "b":
				generateSlidingMoves(pos, sq, us, BISHOP_DIRS, out);
				break;
			case "r":
				generateSlidingMoves(pos, sq, us, ROOK_DIRS, out);
				break;
			case "q":
				generateSlidingMoves(pos, sq, us, QUEEN_DIRS, out);
				break;
			case "k":
				generateLeaperMoves(pos, sq, us, KING_DELTAS$1, out);
				generateCastlingMoves(pos, us, out);
		}
	}
}
function generatePawnMoves(pos, from, us, out) {
	const dir = us === "w" ? 1 : -1;
	const startRank = us === "w" ? 1 : 6;
	const promoRank = us === "w" ? 7 : 0;
	const f = fileOf(from);
	const r = rankOf(from);
	const nextRank = r + dir;
	if (nextRank < 0 || nextRank >= 8) return;
	const oneStep = squareIndex(f, nextRank);
	if (pos.getPiece(oneStep) === null) {
		if (nextRank === promoRank) addPromotions(from, oneStep, false, out);
		else {
			out.push({
				from,
				to: oneStep,
				promotion: null,
				flag: "NORMAL"
			});
			if (r === startRank) {
				const twoStep = squareIndex(f, r + 2 * dir);
				if (pos.getPiece(twoStep) === null) out.push({
					from,
					to: twoStep,
					promotion: null,
					flag: "DOUBLE_PAWN_PUSH"
				});
			}
		}
	}
	const epSq = pos.getEnPassantSq();
	for (const df of [-1, 1]) {
		const cf = f + df;
		if (cf < 0 || cf >= 8) continue;
		const target = squareIndex(cf, nextRank);
		const occupant = pos.getPiece(target);
		if (occupant !== null && getPieceInfo(occupant).color !== us) {
			if (nextRank === promoRank) addPromotions(from, target, true, out);
			else out.push({
				from,
				to: target,
				promotion: null,
				flag: "CAPTURE"
			});
		} else if (target === epSq) out.push({
			from,
			to: target,
			promotion: null,
			flag: "EN_PASSANT"
		});
	}
}
function addPromotions(from, to, capture, out) {
	const flag = capture ? "PROMOTION_CAPTURE" : "PROMOTION";
	for (const promotion of PROMOTION_TYPES) out.push({
		from,
		to,
		promotion,
		flag
	});
}
function generateLeaperMoves(pos, from, us, deltas, out) {
	const f = fileOf(from);
	const r = rankOf(from);
	for (const [df, dr] of deltas) {
		const nf = f + df;
		const nr = r + dr;
		if (nf < 0 || nf >= 8 || nr < 0 || nr >= 8) continue;
		const to = squareIndex(nf, nr);
		const target = pos.getPiece(to);
		if (target === null) out.push({
			from,
			to,
			promotion: null,
			flag: "NORMAL"
		});
		else if (getPieceInfo(target).color !== us) out.push({
			from,
			to,
			promotion: null,
			flag: "CAPTURE"
		});
	}
}
function generateSlidingMoves(pos, from, us, dirs, out) {
	const f = fileOf(from);
	const r = rankOf(from);
	for (const [df, dr] of dirs) {
		let nf = f + df;
		let nr = r + dr;
		while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
			const to = squareIndex(nf, nr);
			const target = pos.getPiece(to);
			if (target === null) out.push({
				from,
				to,
				promotion: null,
				flag: "NORMAL"
			});
			else {
				if (getPieceInfo(target).color !== us) out.push({
					from,
					to,
					promotion: null,
					flag: "CAPTURE"
				});
				break;
			}
			nf += df;
			nr += dr;
		}
	}
}
function generateCastlingMoves(pos, us, out) {
	const them = oppositeColor(us);
	if (us === "w") {
		if (pos.getPiece(4) !== "K" || pos.isSquareAttacked(4, them)) return;
		if (pos.canCastle(1) && pos.getPiece(7) === "R" && pos.getPiece(5) === null && pos.getPiece(6) === null && !pos.isSquareAttacked(5, them) && !pos.isSquareAttacked(6, them)) out.push({
			from: 4,
			to: 6,
			promotion: null,
			flag: "CASTLE_KING_SIDE"
		});
		if (pos.canCastle(2) && pos.getPiece(0) === "R" && pos.getPiece(1) === null && pos.getPiece(2) === null && pos.getPiece(3) === null && !pos.isSquareAttacked(3, them) && !pos.isSquareAttacked(2, them)) out.push({
			from: 4,
			to: 2,
			promotion: null,
			flag: "CASTLE_QUEEN_SIDE"
		});
	} else {
		if (pos.getPiece(60) !== "k" || pos.isSquareAttacked(60, them)) return;
		if (pos.canCastle(4) && pos.getPiece(63) === "r" && pos.getPiece(61) === null && pos.getPiece(62) === null && !pos.isSquareAttacked(61, them) && !pos.isSquareAttacked(62, them)) out.push({
			from: 60,
			to: 62,
			promotion: null,
			flag: "CASTLE_KING_SIDE"
		});
		if (pos.canCastle(8) && pos.getPiece(56) === "r" && pos.getPiece(57) === null && pos.getPiece(58) === null && pos.getPiece(59) === null && !pos.isSquareAttacked(59, them) && !pos.isSquareAttacked(58, them)) out.push({
			from: 60,
			to: 58,
			promotion: null,
			flag: "CASTLE_QUEEN_SIDE"
		});
	}
}
// src/shared/chess/san.ts
function toSan(posBefore, move, precomputedLegal) {
	const legalMoves = precomputedLegal ?? generateLegalMoves(posBefore);
	let san = "";
	if (move.flag === "CASTLE_KING_SIDE") san = "O-O";
	else if (move.flag === "CASTLE_QUEEN_SIDE") san = "O-O-O";
	else {
		const moving = posBefore.getPiece(move.from);
		if (!moving) throw new Error(`Không có quân ở ô ${toAlgebraic(move.from)}`);
		const type = getPieceInfo(moving).type;
		if (type === "p") {
			if (isCaptureMove(move)) san += `${fileChar(move.from)}x`;
			san += toAlgebraic(move.to);
			if (move.promotion) san += `=${PIECE_SAN_SYMBOL[move.promotion]}`;
		} else {
			san += PIECE_SAN_SYMBOL[type];
			let ambiguous = false;
			let sameFile = false;
			let sameRank = false;
			for (const candidate of legalMoves) {
				if (candidate.from === move.from && candidate.to === move.to) continue;
				if (candidate.to !== move.to) continue;
				const other = posBefore.getPiece(candidate.from);
				if (other && getPieceInfo(other).type === type) {
					ambiguous = true;
					if (fileOf(candidate.from) === fileOf(move.from)) sameFile = true;
					if (rankOf(candidate.from) === rankOf(move.from)) sameRank = true;
				}
			}
			if (ambiguous) {
				if (!sameFile) san += fileChar(move.from);
				else if (!sameRank) san += rankChar(move.from);
				else san += toAlgebraic(move.from);
			}
			if (isCaptureMove(move)) san += "x";
			san += toAlgebraic(move.to);
		}
	}
	posBefore.makeMove(move);
	const opponent = posBefore.getSideToMove();
	if (posBefore.isInCheck(opponent)) {
		const replies = generateLegalMoves(posBefore);
		san += replies.length === 0 ? "#" : "+";
	}
	posBefore.unmakeMove(move);
	return san;
}
function normalizeSan(s) {
	return s.trim().replaceAll("0-0-0", "O-O-O").replaceAll("0-0", "O-O").replace(/[+#!?]+$/g, "");
}
function parseSan(pos, san) {
	if (!san.trim()) throw new Error("Chuỗi SAN rỗng");
	const normalized = normalizeSan(san);
	const legal = generateLegalMoves(pos);
	for (const candidate of legal) if (normalizeSan(toSan(pos, candidate, legal)) === normalized) return candidate;
	throw new Error(`Không tìm thấy nước hợp lệ cho SAN: ${san}`);
}
// src/shared/chess/game.ts
var Game = class Game {
	startFen;
	position;
	moves = [];
	redoTurnStack = [];
	repetitionCounts = /* @__PURE__ */ new Map();
	result = "IN_PROGRESS";
	termination = null;
	constructor(startFen = START_FEN) {
		this.startFen = startFen;
		this.position = parseFen(startFen);
		this.recordPositionHash(this.position.getZobristKey());
		this.evaluateAutomaticEndState();
	}
	recordPositionHash(hash) {
		this.repetitionCounts.set(hash, (this.repetitionCounts.get(hash) ?? 0) + 1);
	}
	getStartFen() {
		return this.startFen;
	}
	getPosition() {
		return this.position;
	}
	getSideToMove() {
		return this.position.getSideToMove();
	}
	getMoves() {
		return this.moves;
	}
	getLastMove() {
		return this.moves.length === 0 ? null : this.moves[this.moves.length - 1] ?? null;
	}
	getResult() {
		return this.result;
	}
	getTermination() {
		return this.termination;
	}
	isOver() {
		return this.result !== "IN_PROGRESS";
	}
	getLegalMoves() {
		if (this.isOver()) return [];
		return generateLegalMoves(this.position);
	}
	getLegalMovesFrom(sq) {
		if (this.isOver()) return [];
		return generateLegalMovesFrom(this.position, sq);
	}
	playMove(move, thinkTimeMs = 0) {
		return this.playMoveInternal(move, thinkTimeMs, true);
	}
	playMoveInternal(move, thinkTimeMs, clearRedoHistory) {
		if (this.isOver()) throw new Error(`Ván đấu đã kết thúc: ${this.result} (${this.termination ?? ""})`);
		const legalMoves = generateLegalMoves(this.position);
		const matched = legalMoves.find((m) => m.from === move.from && m.to === move.to && m.promotion === move.promotion && m.flag === move.flag);
		if (!matched) throw new Error(`Nước đi không hợp lệ: ${moveToUci(move)}`);
		if (clearRedoHistory) this.redoTurnStack.length = 0;
		const mover = this.position.getSideToMove();
		const movingPiece = this.position.getPiece(matched.from);
		const capturedPiece = matched.flag === "EN_PASSANT" ? this.position.getPiece(rankOf(matched.from) * 8 + fileOf(matched.to)) : this.position.getPiece(matched.to);
		const fenBefore = this.position.toFen();
		const san = toSan(this.position, matched, legalMoves);
		this.position.makeMove(matched);
		const fenAfter = this.position.toFen();
		this.recordPositionHash(this.position.getZobristKey());
		const inCheck = this.position.isInCheck(this.position.getSideToMove());
		this.evaluateAutomaticEndState();
		const isMate = this.termination === "CHECKMATE";
		const promoChar = matched.promotion ? matched.promotion.toUpperCase() : null;
		const record = {
			ply: this.moves.length + 1,
			side: mover,
			move: matched,
			movingPiece,
			uci: moveToUci(matched),
			san,
			fenBefore,
			fenAfter,
			legalMovesCountBefore: legalMoves.length,
			capturedPiece,
			check: inCheck,
			mate: isMate,
			castleSide: castleSideOf(matched),
			enPassant: matched.flag === "EN_PASSANT",
			promotionChar: promoChar,
			thinkTimeMs: Math.max(0, thinkTimeMs)
		};
		this.moves.push(record);
		return record;
	}
	playUci(uci, thinkTimeMs = 0) {
		const legal = findLegalMoveByUci(this.position, uci);
		if (!legal) throw new Error(`Nước UCI không hợp lệ ở thế cờ hiện tại: ${uci}`);
		return this.playMove(legal, thinkTimeMs);
	}
	playSan(san, thinkTimeMs = 0) {
		const legal = parseSan(this.position, san);
		return this.playMove(legal, thinkTimeMs);
	}
	canUndoPly() {
		return this.moves.length > 0 && this.termination !== "RESIGN" && this.termination !== "AGREED";
	}
	undoLastPly() {
		if (!this.canUndoPly()) return null;
		const currentHash = this.position.getZobristKey();
		const currentCount = this.repetitionCounts.get(currentHash) ?? 0;
		if (currentCount <= 1) this.repetitionCounts.delete(currentHash);
		else this.repetitionCounts.set(currentHash, currentCount - 1);
		const undone = this.moves.pop();
		this.position.unmakeMove(undone.move);
		this.result = "IN_PROGRESS";
		this.termination = null;
		this.evaluateAutomaticEndState();
		return undone;
	}
	canUndoForPlayer(playerColor, devTwoPlayer) {
		if (!this.canUndoPly()) return false;
		if (devTwoPlayer) return true;
		return this.moves.some((pm) => pm.side === playerColor);
	}
	undoTurnForPlayer(playerColor, devTwoPlayer) {
		if (!this.canUndoForPlayer(playerColor, devTwoPlayer)) return [];
		const undone = [];
		if (devTwoPlayer) {
			const pm = this.undoLastPly();
			if (pm) undone.push(pm);
			if (undone.length > 0) this.redoTurnStack.push([...undone]);
			return undone;
		}
		while (this.canUndoPly()) {
			const popped = this.undoLastPly();
			if (!popped) break;
			undone.push(popped);
			if (popped.side === playerColor) break;
		}
		if (undone.length > 0) this.redoTurnStack.push([...undone].reverse());
		return undone;
	}
	canRedoTurn() {
		return this.redoTurnStack.length > 0 && !this.isOver();
	}
	redoLastTurn() {
		if (!this.canRedoTurn()) return [];
		const turnToReplay = this.redoTurnStack.pop();
		const replayed = [];
		for (const pm of turnToReplay) {
			if (this.isOver()) break;
			replayed.push(this.playMoveInternal(pm.move, pm.thinkTimeMs, false));
		}
		return replayed;
	}
	resign(resigningSide) {
		if (this.isOver()) return;
		this.redoTurnStack.length = 0;
		this.result = resigningSide === "w" ? "BLACK_WIN" : "WHITE_WIN";
		this.termination = "RESIGN";
	}
	agreeDraw() {
		if (this.isOver()) return;
		this.redoTurnStack.length = 0;
		this.result = "DRAW";
		this.termination = "AGREED";
	}
	cloneWithState() {
		const g = new Game(this.startFen);
		for (const pm of this.moves) g.playMoveInternal(pm.move, pm.thinkTimeMs, true);
		if (this.termination === "RESIGN") g.resign(this.result === "BLACK_WIN" ? "w" : "b");
		else if (this.termination === "AGREED") g.agreeDraw();
		return g;
	}
	evaluateAutomaticEndState() {
		if (generateLegalMoves(this.position).length === 0) {
			if (this.position.isInCheck(this.position.getSideToMove())) {
				this.result = this.position.getSideToMove() === "w" ? "BLACK_WIN" : "WHITE_WIN";
				this.termination = "CHECKMATE";
			} else {
				this.result = "DRAW";
				this.termination = "STALEMATE";
			}
			return;
		}
		if ((this.repetitionCounts.get(this.position.getZobristKey()) ?? 0) >= 3) {
			this.result = "DRAW";
			this.termination = "THREEFOLD";
			return;
		}
		if (this.position.getHalfmoveClock() >= 100) {
			this.result = "DRAW";
			this.termination = "FIFTY_MOVE";
			return;
		}
		if (this.position.hasInsufficientMaterial()) {
			this.result = "DRAW";
			this.termination = "INSUFFICIENT";
		}
	}
};
// src/shared/analysis/accuracyCalculator.ts
function clamp(val, min, max) {
	return Math.min(max, Math.max(min, val));
}
var WIN_PCT_MULTIPLIER = -.00368208;
function winPercentFromCp(cpFromMoverPerspective) {
	const clampedCp = clamp(cpFromMoverPerspective, -1e4, 1e4);
	return clamp(50 + 50 * (2 / (1 + Math.exp(WIN_PCT_MULTIPLIER * clampedCp)) - 1), 0, 100);
}
function expectedPointsFromCp(cpFromMoverPerspective) {
	return winPercentFromCp(cpFromMoverPerspective) / 100;
}
function expectedPointsLoss(epBeforeForMover, epAfterForMover, isBestMove) {
	if (isBestMove) return 0;
	return clamp(epBeforeForMover - epAfterForMover, 0, 1);
}
function moveAccuracy(winPctLoss) {
	if (winPctLoss <= 1e-4) return 100;
	return clamp(103.1668 * Math.exp(-.04354 * Math.max(0, winPctLoss)) - 3.1669, 0, 100);
}
function moveAccuracyFromEpLoss(epLoss) {
	return moveAccuracy(Math.max(0, epLoss) * 100);
}
function computeWindowVolatility(epSeries, center) {
	const start = Math.max(0, center - 2);
	const end = Math.min(epSeries.length - 1, center + 2);
	const count = end - start + 1;
	if (count <= 1) return 1;
	let mean = 0;
	for (let i = start; i <= end; i++) mean += (epSeries[i] ?? .5) * 100;
	mean /= count;
	let variance = 0;
	for (let i = start; i <= end; i++) {
		const diff = (epSeries[i] ?? .5) * 100 - mean;
		variance += diff * diff;
	}
	return clamp(Math.sqrt(variance / count), .5, 12);
}
function round1(val) {
	return Math.round(val * 10) / 10;
}
function gameAccuracyCaps2(moveAccuracies, whiteEpSeries) {
	if (moveAccuracies.length === 0) return 100;
	const n = moveAccuracies.length;
	if (n === 1) return round1(moveAccuracies[0]);
	let weightedSum = 0;
	let totalWeight = 0;
	for (let i = 0; i < n; i++) {
		const weight = whiteEpSeries && whiteEpSeries.length === n ? computeWindowVolatility(whiteEpSeries, i) : 1;
		weightedSum += moveAccuracies[i] * weight;
		totalWeight += weight;
	}
	const weightedMean = totalWeight > 0 ? weightedSum / totalWeight : 100;
	let invSum = 0;
	for (const acc of moveAccuracies) invSum += 1 / Math.max(2, acc);
	const harmonicMean = n / invSum;
	return round1(clamp(.55 * weightedMean + .45 * harmonicMean, 0, 100));
}
function classifyMoveV2(input) {
	const isBestMove = input.playedUci !== null && input.bestMoveUci !== null && input.playedUci.trim().toLowerCase() === input.bestMoveUci.trim().toLowerCase();
	const epLoss = expectedPointsLoss(input.epBeforeForMover, input.epAfterForMover, isBestMove);
	if (input.isBookMove && epLoss <= .05) return "BOOK";
	if (input.legalMovesCountBefore === 1) return "FORCED";
	if (input.isMaterialSacrifice && (isBestMove || epLoss <= .02) && input.epBeforeForMover <= .88 && input.epAfterForMover >= .45) {
		if (input.secondBestEpBeforeMover === null || input.epBeforeForMover - input.secondBestEpBeforeMover >= .05) return "BRILLIANT";
	}
	if (isBestMove) {
		if (input.secondBestEpBeforeMover !== null && input.epBeforeForMover - input.secondBestEpBeforeMover >= .1 && input.epBeforeForMover >= .18 && input.secondBestEpBeforeMover <= .85) return "GREAT";
		return "BEST";
	}
	const missedForcedMate = input.mateBeforeForMover !== null && input.mateBeforeForMover > 0 && (input.mateAfterForMover === null || input.mateAfterForMover <= 0) && epLoss >= .05;
	const opponentJustErred = input.opponentPrevClass === "BLUNDER" || input.opponentPrevClass === "MISTAKE";
	if (missedForcedMate || opponentJustErred && epLoss >= .1 && input.epBeforeForMover >= .55) return "MISS";
	if ((input.mateBeforeForMover === null || input.mateBeforeForMover >= 0) && input.mateAfterForMover !== null && input.mateAfterForMover < 0 && input.epBeforeForMover >= .35 || epLoss > .2) return "BLUNDER";
	if (epLoss > .1) return "MISTAKE";
	if (epLoss > .05) return "INACCURACY";
	if (epLoss > .02) return "GOOD";
	return "EXCELLENT";
}
// src/shared/analysis/openingBook.ts
var POSITION_TO_OPENING = /* @__PURE__ */ new Map();
var POSITION_EDGES = /* @__PURE__ */ new Map();
function positionKey(fen) {
	const parts = fen.trim().split(/\s+/);
	if (parts.length < 3) return fen.trim();
	return `${parts[0]} ${parts[1]} ${parts[2]}`;
}
function register(name, ...sanMoves) {
	const g = new Game();
	let prevKey = positionKey(g.getStartFen());
	for (let i = 0; i < sanMoves.length; i++) {
		const pm = g.playSan(sanMoves[i], 0);
		const afterKey = positionKey(pm.fenAfter);
		if (i === sanMoves.length - 1) POSITION_TO_OPENING.set(afterKey, name);
		else if (!POSITION_TO_OPENING.has(afterKey)) POSITION_TO_OPENING.set(afterKey, name);
		let outgoing = POSITION_EDGES.get(prevKey);
		if (!outgoing) {
			outgoing = /* @__PURE__ */ new Map();
			POSITION_EDGES.set(prevKey, outgoing);
		}
		let edge = outgoing.get(pm.uci);
		if (!edge) {
			edge = {
				moveSan: pm.san,
				moveUci: pm.uci,
				targetPosKey: afterKey,
				namedOpening: name,
				sampleFollowUp: ""
			};
			outgoing.set(pm.uci, edge);
		} else if (i === sanMoves.length - 1) edge.namedOpening = name;
		const sampleParts = [];
		for (let j = i + 1; j < sanMoves.length && j <= i + 3; j++) sampleParts.push(sanMoves[j]);
		if (sampleParts.length > 0 && !edge.sampleFollowUp) edge.sampleFollowUp = sampleParts.join(" ");
		prevKey = afterKey;
	}
}
(() => {
	register("King's Pawn Opening", "e4");
	register("Open Game", "e4", "e5");
	register("King's Knight Opening", "e4", "e5", "Nf3");
	register("Italian Game", "e4", "e5", "Nf3", "Nc6", "Bc4");
	register("Italian Game: Giuoco Piano", "e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5");
	register("Italian Game: Giuoco Pianissimo", "e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "d6", "O-O");
	register("Italian Game: Center Attack", "e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d4", "exd4", "cxd4", "Bb4+");
	register("Italian Game: Evans Gambit", "e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "b4", "Bxb4", "c3", "Ba5", "d4");
	register("Italian Game: Two Knights Defense", "e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6");
	register("Italian Game: Quiet d3 System", "e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "d3", "Be7", "O-O", "O-O");
	register("Italian Game: Fried Liver Attack", "e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Nxd5", "Nxf7");
	register("Italian Game: Polerio Defense", "e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "d5", "exd5", "Na5", "Bb5+", "c6");
	register("Ruy Lopez (Spanish Opening)", "e4", "e5", "Nf3", "Nc6", "Bb5");
	register("Ruy Lopez: Morphy Defense", "e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3");
	register("Ruy Lopez: Berlin Defense", "e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Nxe4", "d4", "Nd6");
	register("Ruy Lopez: Exchange Variation", "e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Bxc6", "dxc6", "O-O");
	register("Scotch Game", "e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4", "Nf6", "Nxc6", "bxc6");
	register("Scotch Gambit", "e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Bc4", "Bc5", "c3");
	register("Four Knights Game", "e4", "e5", "Nf3", "Nc6", "Nc3", "Nf6", "Bb5", "Bb4", "O-O", "O-O");
	register("Petroff's Defense", "e4", "e5", "Nf3", "Nf6", "Nxe5", "d6", "Nf3", "Nxe4", "d4", "d5");
	register("Philidor Defense", "e4", "e5", "Nf3", "d6", "d4", "Nf6", "Nc3", "Nbd7");
	register("Vienna Game", "e4", "e5", "Nc3", "Nf6", "f4", "d5", "fxe5", "Nxe4");
	register("Bishop's Opening", "e4", "e5", "Bc4", "Nf6", "d3", "c6", "Nf3", "d5");
	register("King's Gambit", "e4", "e5", "f4", "exf4", "Nf3", "g5", "Bc4");
	register("King's Gambit Declined", "e4", "e5", "f4", "Bc5", "Nf3", "d6");
	register("Sicilian Defense", "e4", "c5");
	register("Sicilian Defense: Open", "e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3");
	register("Sicilian Defense: Najdorf", "e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Be3", "e5");
	register("Sicilian Defense: Dragon", "e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6", "Be3", "Bg7", "f3");
	register("Sicilian Defense: Classical", "e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "Nc6", "Bg5");
	register("Sicilian Defense: Sveshnikov", "e4", "c5", "Nf3", "Nc6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "e5", "Ndb5", "d6");
	register("Sicilian Defense: Rossolimo", "e4", "c5", "Nf3", "Nc6", "Bb5", "g6", "O-O", "Bg7");
	register("Sicilian Defense: Alapin", "e4", "c5", "c3", "Nf6", "e5", "Nd5", "d4", "cxd4", "Nf3");
	register("Sicilian Defense: Closed", "e4", "c5", "Nc3", "Nc6", "g3", "g6", "Bg2", "Bg7", "d3");
	register("Sicilian Defense: Grand Prix Attack", "e4", "c5", "Nc3", "Nc6", "f4", "g6", "Nf3", "Bg7");
	register("Sicilian Defense: Smith-Morra Gambit", "e4", "c5", "d4", "cxd4", "c3", "dxc3", "Nxc3");
	register("French Defense", "e4", "e6", "d4", "d5");
	register("French Defense: Advance", "e4", "e6", "d4", "d5", "e5", "c5", "c3", "Nc6", "Nf3", "Qb6");
	register("French Defense: Exchange", "e4", "e6", "d4", "d5", "exd5", "exd5", "Nf3", "Bd6");
	register("French Defense: Classical", "e4", "e6", "d4", "d5", "Nc3", "Nf6", "Bg5", "Be7", "e5");
	register("French Defense: Winawer", "e4", "e6", "d4", "d5", "Nc3", "Bb4", "e5", "c5", "a3");
	register("French Defense: Tarrasch", "e4", "e6", "d4", "d5", "Nd2", "Nf6", "e5", "Nfd7");
	register("Caro-Kann Defense", "e4", "c6", "d4", "d5");
	register("Caro-Kann Defense: Advance", "e4", "c6", "d4", "d5", "e5", "Bf5", "Nf3", "e6");
	register("Caro-Kann Defense: Classical", "e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6");
	register("Caro-Kann Defense: Exchange", "e4", "c6", "d4", "d5", "exd5", "cxd5", "Bd3", "Nc6");
	register("Caro-Kann Defense: Fantasy Variation", "e4", "c6", "d4", "d5", "f3", "dxe4", "fxe4");
	register("Scandinavian Defense", "e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5", "d4", "Nf6");
	register("Scandinavian Defense: Modern", "e4", "d5", "exd5", "Nf6", "d4", "Nxd5", "Nf3");
	register("Pirc Defense", "e4", "d6", "d4", "Nf6", "Nc3", "g6", "Nf3", "Bg7");
	register("Austrian Attack (vs Pirc)", "e4", "d6", "d4", "Nf6", "Nc3", "g6", "f4", "Bg7", "Nf3");
	register("Alekhine's Defense", "e4", "Nf6", "e5", "Nd5", "d4", "d6", "Nf3");
	register("Modern Defense", "e4", "g6", "d4", "Bg7", "Nc3", "d6");
	register("Queen's Pawn Opening", "d4");
	register("Closed Game", "d4", "d5");
	register("Queen's Gambit", "d4", "d5", "c4");
	register("Queen's Gambit Declined", "d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7", "e3", "O-O");
	register("Queen's Gambit: Exchange Variation", "d4", "d5", "c4", "e6", "Nc3", "Nf6", "cxd5", "exd5", "Bg5");
	register("Queen's Gambit Accepted", "d4", "d5", "c4", "dxc4", "Nf3", "Nf6", "e3", "e6", "Bxc4");
	register("Slav Defense", "d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "dxc4", "a4");
	register("Semi-Slav Defense", "d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "e6", "Bg5");
	register("London System", "d4", "d5", "Bf4", "Nf6", "e3", "e6", "Nf3", "c5", "c3");
	register("London System (vs Nf6)", "d4", "Nf6", "Bf4", "d5", "e3", "c5", "c3", "Nc6", "Nd2");
	register("Jobava London System", "d4", "d5", "Nc3", "Nf6", "Bf4", "e6", "Nb5");
	register("Trompowsky Attack", "d4", "Nf6", "Bg5", "Ne4", "Bf4", "d5");
	register("Indian Defense", "d4", "Nf6", "c4");
	register("King's Indian Defense", "d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5");
	register("Grünfeld Defense", "d4", "Nf6", "c4", "g6", "Nc3", "d5", "cxd5", "Nxd5", "e4", "Nxc3", "bxc3");
	register("Nimzo-Indian Defense", "d4", "Nf6", "c4", "e6", "Nc3", "Bb4", "e3", "O-O", "Bd3");
	register("Queen's Indian Defense", "d4", "Nf6", "c4", "e6", "Nf3", "b6", "g3", "Bb7", "Bg2");
	register("Catalan Opening", "d4", "Nf6", "c4", "e6", "g3", "d5", "Bg2", "Be7", "Nf3", "O-O", "O-O");
	register("Benoni Defense", "d4", "Nf6", "c4", "c5", "d5", "e6", "Nc3", "exd5", "cxd5", "d6");
	register("Benko Gambit", "d4", "Nf6", "c4", "c5", "d5", "b5", "cxb5", "a6");
	register("Dutch Defense", "d4", "f5", "g3", "Nf6", "Bg2", "e6", "Nf3", "Be7");
	register("English Opening", "c4", "e5", "Nc3", "Nf6", "Nf3", "Nc6", "g3");
	register("English Opening: Symmetrical", "c4", "c5", "Nc3", "Nc6", "g3", "g6", "Bg2", "Bg7");
	register("Réti Opening", "Nf3", "d5", "c4", "e6", "g3", "Nf6", "Bg2", "Be7");
	register("King's Indian Attack", "Nf3", "d5", "g3", "Nf6", "Bg2", "e6", "O-O", "Be7", "d3");
	register("Bird's Opening", "f4", "d5", "Nf3", "Nf6", "e3", "g6");
	register("Nimzo-Larsen Attack", "b3", "e5", "Bb2", "Nc6", "e3", "Nf6");
	register("Wayward Queen Attack", "e4", "e5", "Qh5", "Nc6", "Bc4", "g6", "Qf3", "Nf6");
	register("Scholar's Mate Setup", "e4", "e5", "Bc4", "Nc6", "Qh5", "g6", "Qf3", "Nf6");
	register("Two Knights: Traxler Counterattack", "e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6", "Ng5", "Bc5");
	register("Albin Countergambit", "d4", "d5", "c4", "e5", "dxe5", "d4");
})();
function continuationsFromKey(posKey) {
	const map = POSITION_EDGES.get(posKey);
	if (!map || map.size === 0) return [];
	const list = [];
	for (const edge of map.values()) {
		const targetName = POSITION_TO_OPENING.get(edge.targetPosKey) ?? edge.namedOpening;
		list.push({
			moveSan: edge.moveSan,
			moveUci: edge.moveUci,
			resultingOpeningName: targetName,
			sampleFollowUp: edge.sampleFollowUp
		});
	}
	return list;
}
function lookupOpening(fenAfter, ply) {
	if (!fenAfter || ply > 28) return null;
	return POSITION_TO_OPENING.get(positionKey(fenAfter)) ?? null;
}
function continuationsAtFen(fen) {
	return continuationsFromKey(positionKey(fen));
}
// src/shared/analysis/positionInsights.ts
var KNIGHT_DELTAS = [
	[-2, -1],
	[-2, 1],
	[-1, -2],
	[-1, 2],
	[1, -2],
	[1, 2],
	[2, -1],
	[2, 1]
];
var KING_DELTAS = [
	[-1, -1],
	[0, -1],
	[1, -1],
	[-1, 0],
	[1, 0],
	[-1, 1],
	[0, 1],
	[1, 1]
];
var ORTHOGONAL_DIRS = [
	[1, 0],
	[-1, 0],
	[0, 1],
	[0, -1]
];
var DIAGONAL_DIRS = [
	[1, 1],
	[1, -1],
	[-1, 1],
	[-1, -1]
];
function computePieceAttackedSquares(pos, sqIndex) {
	const p = pos.getPiece(sqIndex);
	if (!p) return [];
	const info = getPieceInfo(p);
	const targets = [];
	const f = fileOf(sqIndex);
	const r = rankOf(sqIndex);
	const trace = (dirs) => {
		for (const [df, dr] of dirs) {
			let nf = f + df;
			let nr = r + dr;
			while (isValidCoord(nf, nr)) {
				const sq = squareIndex(nf, nr);
				targets.push(sq);
				if (pos.getPiece(sq) !== null) break;
				nf += df;
				nr += dr;
			}
		}
	};
	switch (info.type) {
		case "p": {
			const nr = info.color === "w" ? r + 1 : r - 1;
			if (nr >= 0 && nr < 8) {
				if (f > 0) targets.push(squareIndex(f - 1, nr));
				if (f < 7) targets.push(squareIndex(f + 1, nr));
			}
			break;
		}
		case "n":
			for (const [df, dr] of KNIGHT_DELTAS) if (isValidCoord(f + df, r + dr)) targets.push(squareIndex(f + df, r + dr));
			break;
		case "k":
			for (const [df, dr] of KING_DELTAS) if (isValidCoord(f + df, r + dr)) targets.push(squareIndex(f + df, r + dr));
			break;
		case "b":
			trace(DIAGONAL_DIRS);
			break;
		case "r":
			trace(ORTHOGONAL_DIRS);
			break;
		case "q":
			trace(ORTHOGONAL_DIRS);
			trace(DIAGONAL_DIRS);
	}
	return targets;
}
function computeControlMap(pos, controller) {
	const counts = /* @__PURE__ */ new Int32Array(64);
	for (let sq = 0; sq < 64; sq++) {
		const p = pos.getPiece(sq);
		if (!p || getPieceInfo(p).color !== controller) continue;
		for (const target of computePieceAttackedSquares(pos, sq)) counts[target] = (counts[target] ?? 0) + 1;
	}
	return counts;
}
function describePieceAt(piece, sq) {
	return `${PIECE_VIETNAMESE_NAME[getPieceInfo(piece).type]} ${toAlgebraic(sq)}`;
}
function extractControlDelta(posBefore, move) {
	const mover = posBefore.getSideToMove();
	const enemy = oppositeColor(mover);
	const beforeFriendly = computeControlMap(posBefore, mover);
	const posAfter = posBefore.copy();
	posAfter.makeMove(move);
	const afterFriendly = computeControlMap(posAfter, mover);
	const afterEnemy = computeControlMap(posAfter, enemy);
	const newlyControlled = [];
	const newlyThreatened = [];
	const undefendedFriendly = [];
	for (let sq = 0; sq < 64; sq++) {
		const afterPiece = posAfter.getPiece(sq);
		if ((beforeFriendly[sq] ?? 0) === 0 && (afterFriendly[sq] ?? 0) > 0) newlyControlled.push(sq);
		if (afterPiece && getPieceInfo(afterPiece).color === enemy && (afterFriendly[sq] ?? 0) > (beforeFriendly[sq] ?? 0)) newlyThreatened.push({
			sq,
			label: describePieceAt(afterPiece, sq),
			value: PIECE_MATERIAL_VALUE[getPieceInfo(afterPiece).type]
		});
		const lostDefenseOrUnderFire = sq === move.to ? (afterEnemy[sq] ?? 0) > 0 : (beforeFriendly[sq] ?? 0) > 0 || (afterEnemy[sq] ?? 0) > 0;
		if (afterPiece && getPieceInfo(afterPiece).color === mover && getPieceInfo(afterPiece).type !== "k" && (afterFriendly[sq] ?? 0) === 0 && lostDefenseOrUnderFire) {
			const note = describePieceAt(afterPiece, sq) + ((afterEnemy[sq] ?? 0) > 0 ? " [đang bị đối phương nhắm tới]" : " [không còn quân bảo vệ]");
			undefendedFriendly.push(note);
		}
	}
	newlyControlled.sort((a, b) => {
		const centerDist = (sq) => Math.abs(fileOf(sq) - 3.5) + Math.abs(rankOf(sq) - 3.5);
		return centerDist(a) - centerDist(b);
	});
	newlyThreatened.sort((a, b) => b.value - a.value);
	return {
		newlyControlled: newlyControlled.slice(0, 5).map(toAlgebraic),
		newlyThreatenedPieces: newlyThreatened.map((t) => t.label),
		undefendedFriendlyPieces: undefendedFriendly
	};
}
// src/shared/analysis/sacrificeDetector.ts
function maxImmediateCaptureGain(posAfter, targetSq, opponentReplies, opponent) {
	const victim = posAfter.getPiece(targetSq);
	if (!victim) return 0;
	const victimVal = PIECE_MATERIAL_VALUE[getPieceInfo(victim).type];
	let bestGain = 0;
	const scratch = posAfter.copy();
	for (const reply of opponentReplies) {
		if (reply.to !== targetSq) continue;
		const attacker = posAfter.getPiece(reply.from);
		if (!attacker) continue;
		const attackerVal = PIECE_MATERIAL_VALUE[getPieceInfo(attacker).type];
		scratch.makeMove(reply);
		const canRecapture = scratch.isSquareAttacked(targetSq, oppositeColor(opponent));
		scratch.unmakeMove(reply);
		const netGain = canRecapture ? victimVal - attackerVal : victimVal;
		if (netGain > bestGain) bestGain = netGain;
	}
	return bestGain;
}
function isMaterialSacrifice(posBefore, move, posAfter) {
	const movingPiece = posBefore.getPiece(move.from);
	if (!movingPiece) return false;
	const movingInfo = getPieceInfo(movingPiece);
	if (movingInfo.type === "k") return false;
	const mover = movingInfo.color;
	const opponent = oppositeColor(mover);
	let immediateGain = 0;
	if (move.flag === "EN_PASSANT") immediateGain = PIECE_MATERIAL_VALUE.p;
	else {
		const captured = posBefore.getPiece(move.to);
		if (captured) immediateGain = PIECE_MATERIAL_VALUE[getPieceInfo(captured).type];
	}
	const opponentReplies = generateLegalMoves(posAfter);
	if (opponentReplies.length === 0) return false;
	const landedPiece = posAfter.getPiece(move.to);
	if (landedPiece && PIECE_MATERIAL_VALUE[getPieceInfo(landedPiece).type] >= 3) {
		if (maxImmediateCaptureGain(posAfter, move.to, opponentReplies, opponent) - immediateGain >= 2) return true;
	}
	for (let sq = 0; sq < 64; sq++) {
		if (sq === move.to) continue;
		const ally = posAfter.getPiece(sq);
		if (!ally) continue;
		const allyInfo = getPieceInfo(ally);
		if (allyInfo.color !== mover || PIECE_MATERIAL_VALUE[allyInfo.type] < 3) continue;
		if (maxImmediateCaptureGain(posAfter, sq, opponentReplies, opponent) - immediateGain >= 3) {
			const alreadyAttackedBefore = posBefore.isSquareAttacked(sq, opponent);
			const defendedBefore = posBefore.isSquareAttacked(sq, mover);
			if (!alreadyAttackedBefore || defendedBefore) return true;
		}
	}
	return false;
}
// src/shared/analysis/types.ts
var MOVE_CLASSIFICATION_META = {
	BRILLIANT: {
		code: "BRILLIANT",
		englishName: "Brilliant",
		vietnameseLabel: "Thí quân xuất sắc",
		badgeColorHex: "#1baca6",
		symbol: "!!",
		optimalOrTheory: true
	},
	GREAT: {
		code: "GREAT",
		englishName: "Great",
		vietnameseLabel: "Nước xuất sắc",
		badgeColorHex: "#5c8bb0",
		symbol: "!",
		optimalOrTheory: true
	},
	BEST: {
		code: "BEST",
		englishName: "Best",
		vietnameseLabel: "Nước tốt nhất",
		badgeColorHex: "#81b64c",
		symbol: "★",
		optimalOrTheory: true
	},
	EXCELLENT: {
		code: "EXCELLENT",
		englishName: "Excellent",
		vietnameseLabel: "Rất tốt",
		badgeColorHex: "#96bc4b",
		symbol: "✓",
		optimalOrTheory: false
	},
	GOOD: {
		code: "GOOD",
		englishName: "Good",
		vietnameseLabel: "Tốt",
		badgeColorHex: "#97af8b",
		symbol: "•",
		optimalOrTheory: false
	},
	BOOK: {
		code: "BOOK",
		englishName: "Book",
		vietnameseLabel: "Lý thuyết khai cuộc",
		badgeColorHex: "#a88865",
		symbol: "Bk",
		optimalOrTheory: true
	},
	FORCED: {
		code: "FORCED",
		englishName: "Forced",
		vietnameseLabel: "Nước bắt buộc",
		badgeColorHex: "#8b949e",
		symbol: "→",
		optimalOrTheory: true
	},
	INACCURACY: {
		code: "INACCURACY",
		englishName: "Inaccuracy",
		vietnameseLabel: "Chưa chính xác",
		badgeColorHex: "#f7c631",
		symbol: "?!",
		optimalOrTheory: false
	},
	MISTAKE: {
		code: "MISTAKE",
		englishName: "Mistake",
		vietnameseLabel: "Sai lầm",
		badgeColorHex: "#e58f2a",
		symbol: "?",
		optimalOrTheory: false
	},
	MISS: {
		code: "MISS",
		englishName: "Miss",
		vietnameseLabel: "Bỏ lỡ cơ hội",
		badgeColorHex: "#ff7769",
		symbol: "✕",
		optimalOrTheory: false
	},
	BLUNDER: {
		code: "BLUNDER",
		englishName: "Blunder",
		vietnameseLabel: "Nước ngớ ngẩn",
		badgeColorHex: "#ca3431",
		symbol: "??",
		optimalOrTheory: false
	}
};
function createEmptyClassificationCounts() {
	return {
		BRILLIANT: 0,
		GREAT: 0,
		BEST: 0,
		EXCELLENT: 0,
		GOOD: 0,
		BOOK: 0,
		FORCED: 0,
		INACCURACY: 0,
		MISTAKE: 0,
		MISS: 0,
		BLUNDER: 0
	};
}
// server/mvcs/models/evaluation.ts
var MATE_EQUIVALENT_CP = 1e4;
function mateInForPerspective(whiteMate, perspective) {
	if (whiteMate === null) return null;
	return perspective === "w" ? whiteMate : -whiteMate;
}
function effectiveCpForPerspective(whiteCp, whiteMate, perspective) {
	const mate = mateInForPerspective(whiteMate, perspective);
	if (mate !== null) {
		if (mate > 0) return MATE_EQUIVALENT_CP - Math.min(99, mate) * 10;
		if (mate < 0) return -1e4 + Math.min(99, -mate) * 10;
	}
	return perspective === "w" ? whiteCp : -whiteCp;
}
function expectedPointsForPerspective(evalData, perspective) {
	const mate = mateInForPerspective(evalData.whiteMateIn, perspective);
	if (mate !== null) {
		if (mate > 0) return 1;
		if (mate < 0) return 0;
		const sc = perspective === "w" ? evalData.whiteScoreCp : -evalData.whiteScoreCp;
		return sc > 0 ? 1 : sc < 0 ? 0 : .5;
	}
	if (evalData.whiteExpectedPoints !== null) return clamp(perspective === "w" ? evalData.whiteExpectedPoints : 1 - evalData.whiteExpectedPoints, 0, 1);
	return expectedPointsFromCp(effectiveCpForPerspective(evalData.whiteScoreCp, evalData.whiteMateIn, perspective));
}
function secondExpectedPointsForPerspective(evalData, perspective) {
	if (evalData.secondWhiteMateIn !== null) {
		const mate = perspective === "w" ? evalData.secondWhiteMateIn : -evalData.secondWhiteMateIn;
		if (mate > 0) return 1;
		if (mate < 0) return 0;
	}
	if (evalData.secondWhiteExpectedPoints !== null) return clamp(perspective === "w" ? evalData.secondWhiteExpectedPoints : 1 - evalData.secondWhiteExpectedPoints, 0, 1);
	if (evalData.secondWhiteScoreCp === null) return null;
	return expectedPointsFromCp(perspective === "w" ? evalData.secondWhiteScoreCp : -evalData.secondWhiteScoreCp);
}
function parseIntSafe(s, fallback) {
	if (!s) return fallback;
	const n = Number.parseInt(s, 10);
	return Number.isNaN(n) ? fallback : n;
}
function parseInfoLine(line) {
	if (line.includes("upperbound") || line.includes("lowerbound")) return null;
	const tokens = line.split(/\s+/);
	let multiPv = 1;
	let cp = null;
	let mate = null;
	let wdlWin = null;
	let wdlDraw = null;
	let wdlLoss = null;
	let pv = [];
	for (let i = 0; i < tokens.length; i++) {
		const tok = tokens[i];
		if (tok === "multipv" && i + 1 < tokens.length) multiPv = parseIntSafe(tokens[++i], 1);
		else if (tok === "score" && i + 2 < tokens.length) {
			const kind = tokens[++i];
			const val = parseIntSafe(tokens[++i], 0);
			if (kind === "cp") cp = val;
			else if (kind === "mate") mate = val;
		} else if (tok === "wdl" && i + 3 < tokens.length) {
			wdlWin = parseIntSafe(tokens[++i], 0);
			wdlDraw = parseIntSafe(tokens[++i], 0);
			wdlLoss = parseIntSafe(tokens[++i], 0);
		} else if (tok === "pv" && i + 1 < tokens.length) {
			pv = tokens.slice(i + 1);
			break;
		}
	}
	return {
		multiPv,
		cp,
		mate,
		wdlWin,
		wdlDraw,
		wdlLoss,
		pv
	};
}
function computeWhiteEp(info, stm) {
	if (info.wdlWin === null || info.wdlDraw === null || info.wdlLoss === null) return null;
	const total = info.wdlWin + info.wdlDraw + info.wdlLoss;
	if (total <= 0) return null;
	const stmEp = (info.wdlWin + .5 * info.wdlDraw) / total;
	return stm === "w" ? stmEp : 1 - stmEp;
}
function parseUciSearchOutput(rawLines, stm) {
	const signForWhite = stm === "w" ? 1 : -1;
	let line1WhiteCp = 0;
	let line1WhiteMate = null;
	let line1WhiteEp = null;
	let line1Pv = [];
	let line2WhiteCp = null;
	let line2WhiteMate = null;
	let line2WhiteEp = null;
	let bestMoveUci = null;
	const byRank = /* @__PURE__ */ new Map();
	for (const raw of rawLines) {
		const trimmed = raw.trim();
		if (trimmed.startsWith("info ") && trimmed.includes(" score ")) {
			const info = parseInfoLine(trimmed);
			if (!info) continue;
			let whiteEp = computeWhiteEp(info, stm);
			let whiteCp = 0;
			let whiteMate = null;
			if (info.mate !== null) {
				whiteMate = info.mate * signForWhite;
				whiteCp = (whiteMate > 0 ? 1 : -1) * MATE_EQUIVALENT_CP;
				whiteEp = whiteMate > 0 ? 1 : 0;
			} else if (info.cp !== null) whiteCp = info.cp * signForWhite;
			if (info.multiPv === 1) {
				if (info.mate !== null || info.cp !== null) {
					line1WhiteCp = whiteCp;
					line1WhiteMate = whiteMate;
					if (whiteEp !== null) line1WhiteEp = whiteEp;
				}
				if (info.pv.length > 0) line1Pv = info.pv;
			} else if (info.multiPv === 2) {
				if (info.mate !== null || info.cp !== null) {
					line2WhiteCp = whiteCp;
					line2WhiteMate = whiteMate;
					if (whiteEp !== null) line2WhiteEp = whiteEp;
				}
			}
			if (info.pv.length > 0 && (info.mate !== null || info.cp !== null)) byRank.set(info.multiPv, {
				multipvRank: info.multiPv,
				moveUci: info.pv[0],
				whiteCp,
				whiteMate,
				whiteExpectedPoints: whiteEp,
				pv: [...info.pv]
			});
		} else if (trimmed.startsWith("bestmove ")) {
			const tokens = trimmed.split(/\s+/);
			if (tokens[1] && tokens[1] !== "(none)") bestMoveUci = tokens[1];
			break;
		}
	}
	if (!bestMoveUci && line1Pv.length > 0) bestMoveUci = line1Pv[0] ?? null;
	const sortedCandidates = [];
	const seenMoves = /* @__PURE__ */ new Set();
	const ranks = [...byRank.values()].sort((a, b) => a.multipvRank - b.multipvRank);
	for (const cand of ranks) if (!seenMoves.has(cand.moveUci)) {
		seenMoves.add(cand.moveUci);
		sortedCandidates.push(cand);
	}
	return {
		whiteScoreCp: line1WhiteCp,
		whiteMateIn: line1WhiteMate,
		bestMoveUci,
		pvUci: line1Pv,
		secondWhiteScoreCp: line2WhiteCp,
		secondWhiteMateIn: line2WhiteMate,
		whiteExpectedPoints: line1WhiteEp,
		secondWhiteExpectedPoints: line2WhiteEp,
		candidateLines: sortedCandidates
	};
}
// server/mvcs/services/heuristicEngine.ts
function centerProximityScore(sq, mover) {
	const f = fileOf(sq);
	const r = rankOf(sq);
	return Math.round((7 - Math.abs(f - 3.5) - Math.abs(r - 3.5)) * 4) + (mover === "w" ? r * 3 : (7 - r) * 3);
}
function evaluateMaterialAndActivityWhiteCp(pos) {
	let score = 0;
	for (let sq = 0; sq < 64; sq++) {
		const p = pos.getPiece(sq);
		if (!p) continue;
		const info = getPieceInfo(p);
		const val = PIECE_MATERIAL_VALUE[info.type] * 100;
		const pst = centerProximityScore(sq, info.color);
		score += info.color === "w" ? val + pst : -(val + pst);
	}
	return score;
}
function scoreMoveHeuristic(pos, move) {
	const mover = pos.getSideToMove();
	const enemy = oppositeColor(mover);
	const moving = pos.getPiece(move.from);
	const moverVal = moving ? PIECE_MATERIAL_VALUE[getPieceInfo(moving).type] : 1;
	let score = 0;
	const captured = move.flag === "EN_PASSANT" ? "P" : pos.getPiece(move.to);
	if (captured) {
		const capVal = move.flag === "EN_PASSANT" ? 1 : PIECE_MATERIAL_VALUE[getPieceInfo(captured).type];
		score += capVal * 120;
	}
	if (move.promotion) score += PIECE_MATERIAL_VALUE[move.promotion] * 100;
	if (move.flag === "CASTLE_KING_SIDE" || move.flag === "CASTLE_QUEEN_SIDE") score += 65;
	const copy = pos.copy();
	copy.makeMove(move);
	if (generateLegalMoves(copy).length === 0) {
		if (copy.isInCheck(enemy)) return 1e5;
		return 0;
	}
	if (copy.isInCheck(enemy)) score += 45;
	if (copy.isSquareAttacked(move.to, enemy)) {
		const defended = copy.isSquareAttacked(move.to, mover);
		score -= moverVal * (defended ? 55 : 115);
	}
	score += centerProximityScore(move.to, mover);
	return score;
}
function evaluateHeuristic(pos, multiPv = 3) {
	const legal = generateLegalMoves(pos);
	const stm = pos.getSideToMove();
	if (legal.length === 0) {
		if (pos.isInCheck(stm)) return {
			whiteScoreCp: stm === "w" ? -MATE_EQUIVALENT_CP : MATE_EQUIVALENT_CP,
			whiteMateIn: 0,
			bestMoveUci: null,
			pvUci: [],
			secondWhiteScoreCp: null,
			secondWhiteMateIn: null,
			whiteExpectedPoints: stm === "w" ? 0 : 1,
			secondWhiteExpectedPoints: null,
			candidateLines: []
		};
		return {
			whiteScoreCp: 0,
			whiteMateIn: null,
			bestMoveUci: null,
			pvUci: [],
			secondWhiteScoreCp: null,
			secondWhiteMateIn: null,
			whiteExpectedPoints: .5,
			secondWhiteExpectedPoints: null,
			candidateLines: []
		};
	}
	const baseWhiteCp = evaluateMaterialAndActivityWhiteCp(pos);
	const ranked = legal.map((m) => {
		const mScore = scoreMoveHeuristic(pos, m);
		const copy = pos.copy();
		copy.makeMove(m);
		const afterWhiteCp = evaluateMaterialAndActivityWhiteCp(copy);
		const adjustedWhiteCp = stm === "w" ? afterWhiteCp + Math.round(mScore / 6) : afterWhiteCp - Math.round(mScore / 6);
		const isMate = mScore >= 9e4;
		return {
			move: m,
			uci: moveToUci(m),
			sortScore: mScore,
			whiteCp: isMate ? stm === "w" ? MATE_EQUIVALENT_CP : -MATE_EQUIVALENT_CP : adjustedWhiteCp,
			whiteMate: isMate ? stm === "w" ? 1 : -1 : null
		};
	}).sort((a, b) => b.sortScore - a.sortScore);
	const top = ranked[0];
	const second = ranked[1] ?? null;
	const candidateLines = ranked.slice(0, Math.max(1, multiPv)).map((item, idx) => ({
		multipvRank: idx + 1,
		moveUci: item.uci,
		whiteCp: item.whiteCp,
		whiteMate: item.whiteMate,
		whiteExpectedPoints: expectedPointsFromCp(item.whiteCp),
		pv: [item.uci]
	}));
	return {
		whiteScoreCp: ranked.length > 0 ? top.whiteCp : baseWhiteCp,
		whiteMateIn: top.whiteMate,
		bestMoveUci: top.uci,
		pvUci: [top.uci],
		secondWhiteScoreCp: second ? second.whiteCp : null,
		secondWhiteMateIn: second ? second.whiteMate : null,
		whiteExpectedPoints: expectedPointsFromCp(top.whiteCp),
		secondWhiteExpectedPoints: second ? expectedPointsFromCp(second.whiteCp) : null,
		candidateLines
	};
}
// server/mvcs/services/stockfishRunner.ts
function resolveLiteSingleEnginePath() {
	const candidates = [];
	try {
		const currentDir = path.dirname(fileURLToPath(import.meta.url));
		candidates.push(path.resolve(currentDir, "../server/stockfish-lite/stockfish-19-lite-single.cjs"), path.resolve(currentDir, "../../stockfish-lite/stockfish-19-lite-single.cjs"));
	} catch {}
	candidates.push(path.join(process.cwd(), "server", "stockfish-lite", "stockfish-19-lite-single.cjs"), path.join(process.cwd(), "node_modules", "stockfish", "bin", "stockfish-19-lite-single.js"));
	for (const candidate of candidates) if (fs.existsSync(candidate)) return candidate;
	return null;
}
function loadLiteSingleStockfish(onMessage) {
	const enginePath = resolveLiteSingleEnginePath();
	if (!enginePath) throw new Error("Không tìm thấy tệp Stockfish WASM lite-single");
	const sf = createRequire(import.meta.url)(enginePath)();
	sf.listener = onMessage;
	return sf;
}
var StockfishRunner = class {
	instance = null;
	initialized = false;
	available = false;
	engineName = "Heuristic Fallback";
	initPromise = null;
	queue = Promise.resolve();
	lineWaiters = [];
	async ensureReady() {
		if (this.initialized) return this.available;
		if (this.initPromise) return this.initPromise;
		this.initPromise = (async () => {
			try {
				const sf = loadLiteSingleStockfish((line) => {
					const waiters = [...this.lineWaiters];
					for (const w of waiters) w(line);
				});
				this.instance = sf;
				const uciLines = await this.sendAndWaitForPrefix("uci", "uciok", 8e3);
				for (const l of uciLines) if (l.startsWith("id name ")) this.engineName = l.slice(8).trim();
				await this.sendRaw("setoption name Hash value 32");
				await this.sendRaw("setoption name UCI_ShowWDL value true");
				await this.sendAndWaitForPrefix("isready", "readyok", 5e3);
				this.available = true;
			} catch {
				this.available = false;
				this.engineName = "Heuristic Fallback";
				this.instance = null;
			} finally {
				this.initialized = true;
			}
			return this.available;
		})();
		return this.initPromise;
	}
	async getStatus() {
		return {
			available: await this.ensureReady(),
			engineName: this.engineName
		};
	}
	enqueue(task) {
		const run = this.queue.then(task, task);
		this.queue = run.then(() => void 0, () => void 0);
		return run;
	}
	sendRaw(cmd) {
		this.instance?.processCommand(cmd);
	}
	sendAndWaitForPrefix(cmd, prefix, timeoutMs) {
		return new Promise((resolve, reject) => {
			if (!this.instance) {
				reject(/* @__PURE__ */ new Error("Stockfish chưa khởi tạo"));
				return;
			}
			const collected = [];
			let timer = null;
			const onLine = (raw) => {
				const line = String(raw).trim();
				collected.push(line);
				if (line.startsWith(prefix)) {
					cleanup();
					resolve(collected);
				}
			};
			const cleanup = () => {
				if (timer) clearTimeout(timer);
				this.lineWaiters = this.lineWaiters.filter((w) => w !== onLine);
			};
			timer = setTimeout(() => {
				cleanup();
				resolve(collected);
			}, timeoutMs);
			this.lineWaiters.push(onLine);
			this.instance.processCommand(cmd);
		});
	}
	async analyseFen(fen, limit, options) {
		const ready = await this.ensureReady();
		const pos = parseFen(fen);
		const stm = pos.getSideToMove();
		if (!ready || !this.instance) return {
			evaluation: evaluateHeuristic(pos, limit.multiPv),
			usedStockfish: false
		};
		return this.enqueue(async () => {
			try {
				this.sendRaw("setoption name MultiPV value 1");
				this.sendRaw("setoption name UCI_LimitStrength value false");
				this.sendRaw("setoption name Skill Level value 20");
				if (options) for (const pair of options.split(";")) {
					const eq = pair.indexOf("=");
					if (eq > 0) {
						const name = pair.slice(0, eq).trim();
						const val = pair.slice(eq + 1).trim();
						this.sendRaw(`setoption name ${name} value ${val}`);
					}
				}
				const multiPv = Math.max(1, limit.multiPv);
				if (multiPv > 1) this.sendRaw(`setoption name MultiPV value ${multiPv}`);
				this.sendRaw(`position fen ${fen}`);
				const parts = ["go"];
				if (limit.depth > 0) parts.push("depth", String(limit.depth));
				if (limit.moveTimeMs > 0) parts.push("movetime", String(limit.moveTimeMs));
				if (limit.depth <= 0 && limit.moveTimeMs <= 0) parts.push("movetime", "250");
				const timeout = Math.max(3e3, limit.moveTimeMs + 3500);
				const lines = await this.sendAndWaitForPrefix(parts.join(" "), "bestmove ", timeout);
				if (multiPv > 1) this.sendRaw("setoption name MultiPV value 1");
				const parsed = parseUciSearchOutput(lines, stm);
				if (!parsed.bestMoveUci && parsed.candidateLines.length === 0) return {
					evaluation: evaluateHeuristic(pos, multiPv),
					usedStockfish: false
				};
				return {
					evaluation: parsed,
					usedStockfish: true
				};
			} catch {
				return {
					evaluation: evaluateHeuristic(pos, limit.multiPv),
					usedStockfish: false
				};
			}
		});
	}
};
var stockfishRunner = new StockfishRunner();
// server/mvcs/services/analysisService.ts
var MAX_CACHE = 180;
var sandboxEvalCache = /* @__PURE__ */ new Map();
async function analyseCached(fen, depth, moveTimeMs, multiPv) {
	const key = `${fen}|${depth}|${moveTimeMs}|${multiPv}`;
	const existing = sandboxEvalCache.get(key);
	if (existing) {
		sandboxEvalCache.delete(key);
		sandboxEvalCache.set(key, existing);
		return existing;
	}
	const computed = await stockfishRunner.analyseFen(fen, {
		depth,
		moveTimeMs,
		multiPv
	});
	sandboxEvalCache.set(key, computed);
	if (sandboxEvalCache.size > MAX_CACHE) {
		const oldestKey = sandboxEvalCache.keys().next().value;
		if (oldestKey) sandboxEvalCache.delete(oldestKey);
	}
	return computed;
}
function formatWhiteEvalBadge(whiteCp, whiteMateIn) {
	if (whiteMateIn !== null) {
		if (whiteMateIn === 0) return whiteCp >= 0 ? "+#" : "-#";
		return `${whiteMateIn > 0 ? "+M" : "-M"}${Math.abs(whiteMateIn)}`;
	}
	const pawns = whiteCp / 100;
	if (Math.abs(pawns) < .05) return "0.0";
	return `${pawns >= 0 ? "+" : ""}${pawns.toFixed(1)}`;
}
function formatPvNotation(startPos, sans) {
	if (sans.length === 0) return "";
	const parts = [];
	let moveNo = Math.max(1, startPos.getFullmoveNumber());
	let side = startPos.getSideToMove();
	for (let i = 0; i < sans.length; i++) {
		const san = sans[i];
		if (side === "w") parts.push(`${moveNo}. ${san}`);
		else {
			if (i === 0) parts.push(`${moveNo}... ${san}`);
			else parts.push(san);
			moveNo++;
		}
		side = oppositeColor(side);
	}
	return parts.join(" ");
}
function buildPvLines(pos, evalData) {
	const out = [];
	const source = evalData.candidateLines.length > 0 ? evalData.candidateLines : evalData.bestMoveUci ? [{
		multipvRank: 1,
		moveUci: evalData.bestMoveUci,
		whiteCp: evalData.whiteScoreCp,
		whiteMate: evalData.whiteMateIn,
		whiteExpectedPoints: evalData.whiteExpectedPoints,
		pv: evalData.pvUci.length > 0 ? evalData.pvUci : [evalData.bestMoveUci]
	}] : [];
	for (const cand of source) {
		if (out.length >= 3) break;
		const rawPv = cand.pv.length > 0 ? cand.pv : [cand.moveUci];
		const sim = pos.copy();
		const ucis = [];
		const sans = [];
		let firstFrom = "";
		let firstTo = "";
		for (const uci of rawPv) {
			if (ucis.length >= 6) break;
			const m = findLegalMoveByUci(sim, uci);
			if (!m) break;
			if (!firstFrom) {
				firstFrom = toAlgebraic(m.from);
				firstTo = toAlgebraic(m.to);
			}
			ucis.push(moveToUci(m));
			sans.push(toSan(sim, m));
			sim.makeMove(m);
		}
		if (ucis.length === 0) continue;
		out.push({
			rank: out.length + 1,
			whiteCp: cand.whiteCp,
			whiteMateIn: cand.whiteMate,
			evalBadge: formatWhiteEvalBadge(cand.whiteCp, cand.whiteMate),
			firstMoveUci: ucis[0],
			firstMoveSan: sans[0],
			firstFrom,
			firstTo,
			uciMoves: ucis,
			sanMoves: sans,
			formattedLine: formatPvNotation(pos, sans)
		});
	}
	return out;
}
function buildLiveFeedbackLine(playedSan, cls, bestSan) {
	const sameAsBest = playedSan === bestSan;
	switch (cls) {
		case "BRILLIANT": return `${playedSan} (!!) — Nước thí quân thiên tài! Mở toang thế trận đối phương.`;
		case "GREAT": return `${playedSan} (!) — Nước đi sắc sảo duy nhất giữ ưu thế then chốt.`;
		case "BEST": return `${playedSan} (★) — Nước đi tối ưu nhất của thế cờ!`;
		case "EXCELLENT": return `${playedSan} (✓) — Nước đi rất chuẩn xác, duy trì tốt thế trận.`;
		case "GOOD": return `${playedSan} — Nước đi ổn định${sameAsBest ? "." : ` (${bestSan} nhỉnh hơn nhẹ).`}`;
		case "BOOK": return `${playedSan} — Nước lý thuyết khai cuộc chuẩn.`;
		case "FORCED": return `${playedSan} — Nước đi bắt buộc duy nhất.`;
		case "INACCURACY": return `${playedSan} (?!) — Hơi thiếu chính xác; nước ${bestSan} chủ động hơn.`;
		case "MISTAKE": return `${playedSan} (?) — Nước đi sai lầm chiến thuật; nên đi ${bestSan}.`;
		case "MISS": return `${playedSan} (✕) — Bỏ lỡ thời cơ quan trọng! Đáng ra nên đi ${bestSan}.`;
		case "BLUNDER": return `${playedSan} (??) — Sai lầm nghiêm trọng làm tụt thế cờ! Nên đi ${bestSan}.`;
	}
}
async function evaluateDrawOffer(fen, movesCount) {
	if (movesCount < 60) return {
		accepted: false,
		cpWhite: 0,
		reason: "Bot từ chối hòa (chỉ xét hòa từ sau nước 30 / 60 ply)."
	};
	const { evaluation } = await analyseCached(fen, 10, 220, 1);
	const cp = effectiveCpForPerspective(evaluation.whiteScoreCp, evaluation.whiteMateIn, "w");
	const accepted = Math.abs(cp) <= 50;
	return {
		accepted,
		cpWhite: cp,
		reason: accepted ? "Bot đồng ý hòa (thế cờ cân bằng trong ±0.5 tốt)." : "Bot từ chối hòa (thế cờ hiện chưa cân bằng trong ±0.5 tốt)."
	};
}
async function evaluateLiveMove(req) {
	const openingName = req.stillInOpeningTheory ? lookupOpening(req.fenAfter, req.ply) : null;
	if (openingName) {
		const meta = MOVE_CLASSIFICATION_META.BOOK;
		return {
			classification: "BOOK",
			symbol: meta.symbol,
			vietnameseLabel: meta.vietnameseLabel,
			badgeColorHex: meta.badgeColorHex,
			bestMoveUci: req.moveUci,
			bestMoveSan: req.san,
			openingName,
			feedbackLine: `${req.san} — Nước lý thuyết chuẩn (${openingName})`
		};
	}
	const posBefore = parseFen(req.fenBefore);
	const posAfter = parseFen(req.fenAfter);
	const mover = posBefore.getSideToMove();
	const move = findLegalMoveByUci(posBefore, req.moveUci);
	const beforeRes = await analyseCached(req.fenBefore, 12, 210, 2);
	const afterEval = req.isMate ? {
		whiteScoreCp: mover === "w" ? MATE_EQUIVALENT_CP : -MATE_EQUIVALENT_CP,
		whiteMateIn: 0,
		bestMoveUci: null,
		pvUci: [],
		secondWhiteScoreCp: null,
		secondWhiteMateIn: null,
		whiteExpectedPoints: mover === "w" ? 1 : 0,
		secondWhiteExpectedPoints: null,
		candidateLines: []
	} : (await analyseCached(req.fenAfter, 12, 150, 1)).evaluation;
	const epBefore = expectedPointsForPerspective(beforeRes.evaluation, mover);
	const epAfter = expectedPointsForPerspective(afterEval, mover);
	const secondEp = secondExpectedPointsForPerspective(beforeRes.evaluation, mover);
	const mateBefore = mateInForPerspective(beforeRes.evaluation.whiteMateIn, mover);
	const mateAfter = mateInForPerspective(afterEval.whiteMateIn, mover);
	const isSacrifice = move ? isMaterialSacrifice(posBefore, move, posAfter) : false;
	const cls = classifyMoveV2({
		playedUci: req.moveUci,
		bestMoveUci: beforeRes.evaluation.bestMoveUci,
		legalMovesCountBefore: req.legalMovesCountBefore,
		epBeforeForMover: epBefore,
		epAfterForMover: epAfter,
		secondBestEpBeforeMover: secondEp,
		mateBeforeForMover: mateBefore,
		mateAfterForMover: mateAfter,
		isBookMove: false,
		isMaterialSacrifice: isSacrifice,
		opponentPrevClass: req.prevOpponentClassification
	});
	const bestUci = beforeRes.evaluation.bestMoveUci ?? req.moveUci;
	let bestSan = req.san;
	const bestMove = findLegalMoveByUci(posBefore, bestUci);
	if (bestMove) bestSan = toSan(posBefore, bestMove);
	const meta = MOVE_CLASSIFICATION_META[cls];
	return {
		classification: cls,
		symbol: meta.symbol,
		vietnameseLabel: meta.vietnameseLabel,
		badgeColorHex: meta.badgeColorHex,
		bestMoveUci: bestUci,
		bestMoveSan: bestSan,
		openingName: null,
		feedbackLine: buildLiveFeedbackLine(req.san, cls, bestSan)
	};
}
async function analyzeSandboxPosition(req) {
	const pos = parseFen(req.targetFen);
	const stm = pos.getSideToMove();
	if (generateLegalMoves(pos).length === 0) {
		const inCheck = pos.isInCheck(stm);
		const whiteCp = inCheck ? stm === "w" ? -MATE_EQUIVALENT_CP : MATE_EQUIVALENT_CP : 0;
		const mate = inCheck ? 0 : null;
		const badge = inCheck ? stm === "w" ? "-#" : "+#" : "0.0";
		const title = inCheck ? `Chiếu hết! ${COLOR_VIETNAMESE_NAME[oppositeColor(stm)]} giành chiến thắng.` : "Hòa cờ (Hết nước đi hợp lệ).";
		return {
			targetFen: req.targetFen,
			sideToMove: stm,
			whiteCp,
			whiteMateIn: mate,
			evalBadge: badge,
			whiteWinPct: inCheck ? stm === "w" ? 0 : 100 : 50,
			testedMoveClass: null,
			verdictTitle: title,
			tacticalSummary: "Thế cờ giả định đã kết thúc. Bạn có thể bấm Lùi để kiểm tra phương án khác.",
			detailNote: "",
			lines: [],
			engineAvailable: true
		};
	}
	const { evaluation: currentEval, usedStockfish } = await analyseCached(req.targetFen, 13, 300, 3);
	const pvLines = buildPvLines(pos, currentEval);
	const whiteCp = currentEval.whiteScoreCp;
	const whiteMate = currentEval.whiteMateIn;
	const evalBadge = formatWhiteEvalBadge(whiteCp, whiteMate);
	const whiteWinPct = whiteMate !== null ? whiteMate > 0 ? 100 : whiteMate < 0 ? 0 : 50 : winPercentFromCp(whiteCp);
	const step = req.lastStep;
	if (!step) {
		const top = pvLines[0] ?? null;
		const title = `Đang đứng ở mốc phân tích (${COLOR_VIETNAMESE_NAME[stm]} đi)`;
		const summary = top ? `${usedStockfish ? "Stockfish 19" : "Phân tích dự phòng"} đề xuất mạnh nhất: ${top.firstMoveSan} (${top.evalBadge}). Bấm Xem trên từng biến hoặc kéo thử bất kỳ quân nào!` : "Kéo thử bất kỳ quân nào trên bàn cờ để xem phản hồi.";
		const detail = top && top.formattedLine ? `Biến chính: ${top.formattedLine}` : "";
		return {
			targetFen: req.targetFen,
			sideToMove: stm,
			whiteCp,
			whiteMateIn: whiteMate,
			evalBadge,
			whiteWinPct,
			testedMoveClass: null,
			verdictTitle: title,
			tacticalSummary: summary,
			detailNote: detail,
			lines: pvLines,
			engineAvailable: usedStockfish
		};
	}
	const posBefore = parseFen(step.fenBefore);
	const { evaluation: evalBefore } = await analyseCached(step.fenBefore, 13, 300, 3);
	const mover = step.mover;
	const playedMove = findLegalMoveByUci(posBefore, step.uci);
	const epBefore = expectedPointsForPerspective(evalBefore, mover);
	const epAfter = expectedPointsForPerspective(currentEval, mover);
	const secondEp = secondExpectedPointsForPerspective(evalBefore, mover);
	const mateBefore = mateInForPerspective(evalBefore.whiteMateIn, mover);
	const mateAfter = mateInForPerspective(currentEval.whiteMateIn, mover);
	const isSacrifice = playedMove ? isMaterialSacrifice(posBefore, playedMove, pos) : false;
	const cls = classifyMoveV2({
		playedUci: step.uci,
		bestMoveUci: evalBefore.bestMoveUci,
		legalMovesCountBefore: step.legalMovesBefore,
		epBeforeForMover: epBefore,
		epAfterForMover: epAfter,
		secondBestEpBeforeMover: secondEp,
		mateBeforeForMover: mateBefore,
		mateAfterForMover: mateAfter,
		isBookMove: false,
		isMaterialSacrifice: isSacrifice,
		opponentPrevClass: null
	});
	let bestBeforeSan = step.san;
	if (evalBefore.bestMoveUci) {
		const bm = findLegalMoveByUci(posBefore, evalBefore.bestMoveUci);
		if (bm) bestBeforeSan = toSan(posBefore, bm);
	}
	const moverCpBefore = mover === "w" ? evalBefore.whiteScoreCp : -evalBefore.whiteScoreCp;
	const moverCpAfter = mover === "w" ? whiteCp : -whiteCp;
	const cpLoss = Math.max(0, moverCpBefore - moverCpAfter);
	const replyLine = pvLines[0] ?? null;
	const delta = playedMove ? extractControlDelta(posBefore, playedMove) : null;
	const meta = MOVE_CLASSIFICATION_META[cls];
	const oppName = COLOR_VIETNAMESE_NAME[oppositeColor(mover)];
	const refutation = replyLine ? replyLine.firstMoveSan : "";
	let tacticalSummary;
	if (mateAfter !== null && mateAfter < 0) tacticalSummary = `Nguy hiểm! Nước ${step.san} để ${oppName} ép chiếu hết trong ${Math.abs(mateAfter)} nước${refutation ? ` bắt đầu bằng ${refutation}.` : "."}`;
	else if (mateBefore !== null && mateBefore > 0 && (mateAfter === null || mateAfter <= 0)) tacticalSummary = `Bỏ lỡ đòn chiếu hết trong ${mateBefore} nước! Đáng ra nên đi ${bestBeforeSan}.`;
	else if (cls === "BLUNDER" || cls === "MISTAKE" || cls === "MISS") tacticalSummary = `Thế cờ tụt khoảng -${(cpLoss / 100).toFixed(1)} tốt${refutation ? ` vì ${oppName} phản đòn ngay bằng ${refutation}` : ""}${delta && delta.undefendedFriendlyPieces.length > 0 ? ` (lộ điểm yếu ở ${delta.undefendedFriendlyPieces[0]})` : ""}. Phương án tốt nhất trước đó là ${bestBeforeSan}.`;
	else if (cls === "INACCURACY") tacticalSummary = `Hơi kém sắc hơn ${bestBeforeSan} (~-${(cpLoss / 100).toFixed(1)} tốt). Đối phương đáp trả tốt nhất bằng ${refutation || "nước phòng thủ"}.`;
	else if (cls === "BRILLIANT" || cls === "GREAT" || cls === "BEST") tacticalSummary = `Chuẩn xác! ${delta && delta.newlyThreatenedPieces.length > 0 ? `Tạo sức ép trực tiếp lên ${delta.newlyThreatenedPieces.join(", ")}. ` : ""}${refutation ? `${oppName} buộc phải đối phó bằng ${refutation}.` : ""}`.trim();
	else tacticalSummary = `Nước đi ổn định${bestBeforeSan === step.san ? "" : ` (${bestBeforeSan} nhỉnh hơn nhẹ)`}${refutation ? `. Đối phương đáp trả tốt nhất bằng ${refutation}.` : "."}`;
	const detailParts = [];
	if (delta && delta.newlyControlled.length > 0) detailParts.push(`Chiếm thêm ô: ${delta.newlyControlled.join(", ")}`);
	if (delta && delta.undefendedFriendlyPieces.length > 0) detailParts.push(`Quân bị mỏng bảo vệ: ${delta.undefendedFriendlyPieces.join(", ")}`);
	if (replyLine && replyLine.formattedLine) detailParts.push(`Phản đòn dự kiến: ${replyLine.formattedLine}`);
	else if (bestBeforeSan !== step.san) detailParts.push(`Gợi ý thay thế: ${bestBeforeSan}`);
	return {
		targetFen: req.targetFen,
		sideToMove: stm,
		whiteCp,
		whiteMateIn: whiteMate,
		evalBadge,
		whiteWinPct: clamp(whiteWinPct, 0, 100),
		testedMoveClass: cls,
		verdictTitle: `${COLOR_VIETNAMESE_NAME[mover]} đi thử ${step.san}  —  ${meta.symbol} ${meta.vietnameseLabel}`,
		tacticalSummary,
		detailNote: detailParts.join("  ·  "),
		lines: pvLines,
		engineAvailable: usedStockfish
	};
}
async function analyzeFullReview(req) {
	const total = req.moves.length;
	const whiteCounts = createEmptyClassificationCounts();
	const blackCounts = createEmptyClassificationCounts();
	if (total === 0) return {
		openingName: null,
		whiteAccuracy: 100,
		blackAccuracy: 100,
		whiteCounts,
		blackCounts,
		analyzedMoves: [],
		engineAvailable: true
	};
	const positionsBefore = [];
	const evals = [];
	let anyStockfish = false;
	for (const m of req.moves) {
		positionsBefore.push(parseFen(m.fenBefore));
		const res = await analyseCached(m.fenBefore, 12, 160, 2);
		if (res.usedStockfish) anyStockfish = true;
		evals.push(res.evaluation);
	}
	const finalFen = req.moves[total - 1].fenAfter;
	positionsBefore.push(parseFen(finalFen));
	const finalRes = await analyseCached(finalFen, 12, 140, 1);
	if (finalRes.usedStockfish) anyStockfish = true;
	evals.push(finalRes.evaluation);
	const analyzedMoves = [];
	const whiteAccList = [];
	const whiteEpList = [];
	const blackAccList = [];
	const blackEpList = [];
	let detectedOpening = null;
	let stillInBook = req.startFen === START_FEN;
	let prevClass = null;
	for (let i = 0; i < total; i++) {
		const m = req.moves[i];
		const posBefore = positionsBefore[i];
		const posAfter = positionsBefore[i + 1];
		const evalBefore = evals[i];
		const evalAfter = evals[i + 1];
		const mover = posBefore.getSideToMove();
		const epBefore = expectedPointsForPerspective(evalBefore, mover);
		const epAfter = expectedPointsForPerspective(evalAfter, mover);
		const secondEp = secondExpectedPointsForPerspective(evalBefore, mover);
		const mateBefore = mateInForPerspective(evalBefore.whiteMateIn, mover);
		const mateAfter = mateInForPerspective(evalAfter.whiteMateIn, mover);
		let isBookMove = false;
		if (stillInBook) {
			const bookName = lookupOpening(m.fenAfter, m.ply);
			if (bookName) {
				isBookMove = true;
				detectedOpening = bookName;
			} else stillInBook = false;
		}
		const isBestMove = evalBefore.bestMoveUci !== null && m.uci.toLowerCase() === evalBefore.bestMoveUci.toLowerCase();
		const parsedMove = findLegalMoveByUci(posBefore, m.uci);
		const isSacrifice = !isBookMove && parsedMove !== null && isMaterialSacrifice(posBefore, parsedMove, posAfter);
		const cls = classifyMoveV2({
			playedUci: m.uci,
			bestMoveUci: evalBefore.bestMoveUci,
			legalMovesCountBefore: m.legalMovesCountBefore,
			epBeforeForMover: epBefore,
			epAfterForMover: epAfter,
			secondBestEpBeforeMover: secondEp,
			mateBeforeForMover: mateBefore,
			mateAfterForMover: mateAfter,
			isBookMove,
			isMaterialSacrifice: isSacrifice,
			opponentPrevClass: prevClass
		});
		prevClass = cls;
		const epLoss = expectedPointsLoss(epBefore, epAfter, isBestMove || cls === "BOOK" || cls === "FORCED");
		const moveAcc = moveAccuracyFromEpLoss(epLoss);
		analyzedMoves.push({
			ply: m.ply,
			evalBeforeWhiteCp: effectiveCpForPerspective(evalBefore.whiteScoreCp, evalBefore.whiteMateIn, "w"),
			evalAfterWhiteCp: effectiveCpForPerspective(evalAfter.whiteScoreCp, evalAfter.whiteMateIn, "w"),
			whiteMateInAfter: evalAfter.whiteMateIn,
			bestMoveUci: evalBefore.bestMoveUci,
			winPctLoss: epLoss * 100,
			moveAccuracy: moveAcc,
			classification: cls
		});
		if (mover === "w") {
			whiteAccList.push(moveAcc);
			whiteEpList.push(expectedPointsForPerspective(evalBefore, "w"));
			whiteCounts[cls] = (whiteCounts[cls] ?? 0) + 1;
		} else {
			blackAccList.push(moveAcc);
			blackEpList.push(expectedPointsForPerspective(evalBefore, "w"));
			blackCounts[cls] = (blackCounts[cls] ?? 0) + 1;
		}
	}
	return {
		openingName: detectedOpening,
		whiteAccuracy: gameAccuracyCaps2(whiteAccList, whiteEpList),
		blackAccuracy: gameAccuracyCaps2(blackAccList, blackEpList),
		whiteCounts,
		blackCounts,
		analyzedMoves,
		engineAvailable: anyStockfish
	};
}
// server/mvcs/controllers/analysisController.ts
async function liveMoveController(req, res) {
	if (!handleCorsAndMethod(req, res, "POST")) return;
	const body = await parseValidatedBody(req, res, LiveMoveRequestSchema);
	if (!body) return;
	try {
		const result = await evaluateLiveMove(body);
		res.status(200).json(result);
	} catch (err) {
		sendError(res, 400, "LIVE_MOVE_ERROR", err instanceof Error ? err.message : "Không chấm điểm được nước đi");
	}
}
async function sandboxAnalysisController(req, res) {
	if (!handleCorsAndMethod(req, res, "POST")) return;
	const body = await parseValidatedBody(req, res, SandboxAnalysisRequestSchema);
	if (!body) return;
	try {
		const result = await analyzeSandboxPosition(body);
		res.status(200).json(result);
	} catch (err) {
		sendError(res, 400, "SANDBOX_ERROR", err instanceof Error ? err.message : "Không phân tích được thế cờ thử biến");
	}
}
async function fullReviewController(req, res) {
	if (!handleCorsAndMethod(req, res, "POST")) return;
	const body = await parseValidatedBody(req, res, FullReviewRequestSchema);
	if (!body) return;
	try {
		const result = await analyzeFullReview(body);
		res.status(200).json(result);
	} catch (err) {
		sendError(res, 400, "REVIEW_ERROR", err instanceof Error ? err.message : "Không phân tích được toàn ván");
	}
}
// src/shared/bots/botCatalog.ts
var ADVANCED_BOT_PROFILES = [
	{
		levelId: 11,
		displayName: "Tập sự+",
		approxElo: 650,
		iconPiece: "p",
		description: "MultiPV 20 (depth 2) + chống lỗi máy hỏng — đánh tự nhiên, dễ mắc sai sót chiến thuật 1–2 nước.",
		maxBookPly: 2,
		searchDepth: 2,
		moveTimeMs: 0,
		multiPvCount: 20,
		temperatureCp: 145,
		normalCapCp: 220,
		oversightProbability: .28,
		oversightMinDropCp: 120,
		oversightCapCp: 540
	},
	{
		levelId: 12,
		displayName: "Dễ+",
		approxElo: 1100,
		iconPiece: "n",
		description: "MultiPV 16 (depth 3) + khai cuộc 4 ply — đánh chủ động hơn nhưng vẫn hở chiến thuật.",
		maxBookPly: 4,
		searchDepth: 3,
		moveTimeMs: 0,
		multiPvCount: 16,
		temperatureCp: 98,
		normalCapCp: 165,
		oversightProbability: .22,
		oversightMinDropCp: 105,
		oversightCapCp: 400
	},
	{
		levelId: 13,
		displayName: "Trung bình+",
		approxElo: 1450,
		iconPiece: "b",
		description: "MultiPV 11 (depth 5) + khai cuộc 6 ply — giữ thế chắc chắn, sai số trung cuộc mức câu lạc bộ.",
		maxBookPly: 6,
		searchDepth: 5,
		moveTimeMs: 0,
		multiPvCount: 11,
		temperatureCp: 54,
		normalCapCp: 98,
		oversightProbability: .11,
		oversightMinDropCp: 75,
		oversightCapCp: 240
	},
	{
		levelId: 14,
		displayName: "Khá+",
		approxElo: 1800,
		iconPiece: "r",
		description: "MultiPV 6 (depth 10) + khai cuộc 8 ply — phối hợp sắc bén, ít khi bỏ sót đòn chiến thuật.",
		maxBookPly: 8,
		searchDepth: 10,
		moveTimeMs: 0,
		multiPvCount: 6,
		temperatureCp: 25,
		normalCapCp: 48,
		oversightProbability: .035,
		oversightMinDropCp: 50,
		oversightCapCp: 125
	},
	{
		levelId: 15,
		displayName: "Khó+",
		approxElo: 2200,
		iconPiece: "q",
		description: "MultiPV 4 (depth 14) + khai cuộc 12 ply — tính toán sâu và kiểm soát thế trận chặt chẽ.",
		maxBookPly: 12,
		searchDepth: 14,
		moveTimeMs: 0,
		multiPvCount: 4,
		temperatureCp: 11,
		normalCapCp: 22,
		oversightProbability: 0,
		oversightMinDropCp: 0,
		oversightCapCp: 22
	},
	{
		levelId: 16,
		displayName: "Bậc thầy+",
		approxElo: 2750,
		iconPiece: "k",
		description: "Khai cuộc ECO 14 ply + Stockfish 19 tối đa (1400ms) không giới hạn sức mạnh.",
		maxBookPly: 14,
		searchDepth: 0,
		moveTimeMs: 1400,
		multiPvCount: 1,
		temperatureCp: 0,
		normalCapCp: 0,
		oversightProbability: 0,
		oversightMinDropCp: 0,
		oversightCapCp: 0
	}
];
var BOT_LEVEL_CATALOG = [
	{
		levelId: 0,
		name: "Ngẫu nhiên",
		group: "FALLBACK",
		approxElo: 400,
		description: "Chế độ ngẫu nhiên dự phòng khi không có Stockfish.",
		iconPiece: "p",
		engineOptions: "",
		moveTimeMs: 50,
		depthLimit: 1,
		tier: 1
	},
	{
		levelId: 1,
		name: "Người mới",
		group: "CLASSIC",
		approxElo: 800,
		description: "Skill Level 0 (depth 1) — đi nước ngắn, dễ mắc sai sót, phù hợp làm quen.",
		iconPiece: "p",
		engineOptions: "Skill Level=0",
		moveTimeMs: 0,
		depthLimit: 1,
		tier: 1
	},
	{
		levelId: 2,
		name: "Dễ",
		group: "CLASSIC",
		approxElo: 1100,
		description: "Skill Level 3 (100ms) — biết phát triển cơ bản nhưng vẫn hở chiến thuật.",
		iconPiece: "n",
		engineOptions: "Skill Level=3",
		moveTimeMs: 100,
		depthLimit: 0,
		tier: 2
	},
	{
		levelId: 3,
		name: "Trung bình",
		group: "CLASSIC",
		approxElo: 1400,
		description: "UCI Elo 1400 (300ms) — chơi cân bằng, biết trừng phạt nước bỏ quân.",
		iconPiece: "b",
		engineOptions: "UCI_LimitStrength=true;UCI_Elo=1400",
		moveTimeMs: 300,
		depthLimit: 0,
		tier: 3
	},
	{
		levelId: 4,
		name: "Khá",
		group: "CLASSIC",
		approxElo: 1800,
		description: "UCI Elo 1800 (500ms) — phối hợp trung cuộc sắc nét, áp lực liên tục.",
		iconPiece: "r",
		engineOptions: "UCI_LimitStrength=true;UCI_Elo=1800",
		moveTimeMs: 500,
		depthLimit: 0,
		tier: 4
	},
	{
		levelId: 5,
		name: "Khó",
		group: "CLASSIC",
		approxElo: 2200,
		description: "UCI Elo 2200 (800ms) — trình độ kiện tướng, tính toán chặt chẽ.",
		iconPiece: "q",
		engineOptions: "UCI_LimitStrength=true;UCI_Elo=2200",
		moveTimeMs: 800,
		depthLimit: 0,
		tier: 5
	},
	{
		levelId: 6,
		name: "Bậc thầy",
		group: "CLASSIC",
		approxElo: 2700,
		description: "Stockfish 19 tối đa (1500ms) — sức mạnh cao nhất không giới hạn.",
		iconPiece: "k",
		engineOptions: "UCI_LimitStrength=false;Skill Level=20",
		moveTimeMs: 1500,
		depthLimit: 0,
		tier: 6
	},
	...ADVANCED_BOT_PROFILES.map((p) => ({
		levelId: p.levelId,
		name: p.displayName,
		group: "UPGRADED",
		approxElo: p.approxElo,
		description: p.description,
		iconPiece: p.iconPiece,
		engineOptions: "UCI_LimitStrength=false;Skill Level=20",
		moveTimeMs: p.moveTimeMs,
		depthLimit: p.searchDepth,
		tier: Math.max(1, Math.min(6, p.levelId - 10))
	}))
];
function findBotLevelById(levelId) {
	return BOT_LEVEL_CATALOG.find((b) => b.levelId === levelId);
}
function findAdvancedProfile(levelId) {
	return ADVANCED_BOT_PROFILES.find((p) => p.levelId === levelId);
}
// server/mvcs/services/botEngineService.ts
function isUnprovokedEarlyKingWalk(posBefore, move, plyCount) {
	if (move.flag === "CASTLE_KING_SIDE" || move.flag === "CASTLE_QUEEN_SIDE" || plyCount >= 24) return false;
	const moving = posBefore.getPiece(move.from);
	if (!moving || getPieceInfo(moving).type !== "k") return false;
	const mover = posBefore.getSideToMove();
	if (posBefore.isInCheck(mover)) return false;
	if (mover === "w" ? posBefore.canCastle(1) || posBefore.canCastle(2) : posBefore.canCastle(4) || posBefore.canCastle(8)) return true;
	for (let sq = 0; sq < 64; sq++) {
		const p = posBefore.getPiece(sq);
		if (p && getPieceInfo(p).type === "q") return true;
	}
	return false;
}
function chooseUpgradedMoveFromCandidates(profile, pos, plyCount, candidates, legalMoves) {
	const resolved = [];
	for (const line of candidates) {
		const found = findLegalMoveByUci(pos, line.moveUci);
		if (found) resolved.push({
			move: found,
			line
		});
	}
	if (resolved.length === 0) return legalMoves[0];
	const botColor = pos.getSideToMove();
	const top = resolved[0];
	const bestBotCp = effectiveCpForPerspective(top.line.whiteCp, top.line.whiteMate, botColor);
	const bestBotMate = mateInForPerspective(top.line.whiteMate, botColor);
	if (bestBotMate === 1) {
		const takeMateProb = profile.levelId === 11 ? .65 : profile.levelId === 12 ? .9 : 1;
		if (Math.random() <= takeMateProb) return top.move;
	}
	const oversightTurn = Math.random() < profile.oversightProbability;
	const capCp = oversightTurn ? profile.oversightCapCp : profile.normalCapCp;
	const survivors = [top];
	const oversightBucket = [];
	for (let i = 1; i < resolved.length; i++) {
		const cand = resolved[i];
		const candBotCp = effectiveCpForPerspective(cand.line.whiteCp, cand.line.whiteMate, botColor);
		const candBotMate = mateInForPerspective(cand.line.whiteMate, botColor);
		const cpDrop = bestBotCp - candBotCp;
		if (cpDrop > capCp) continue;
		if (candBotMate !== null && candBotMate < 0 && candBotMate >= -2 && (bestBotMate === null || bestBotMate > -2)) continue;
		if (isUnprovokedEarlyKingWalk(pos, cand.move, plyCount)) continue;
		survivors.push(cand);
		if (oversightTurn && cpDrop >= profile.oversightMinDropCp) oversightBucket.push(cand);
	}
	const pool = oversightTurn && oversightBucket.length > 0 ? oversightBucket : survivors;
	if (pool.length === 1) return pool[0].move;
	const effectiveTemp = oversightTurn && oversightBucket.length > 0 ? Math.max(90, profile.temperatureCp * 1.45) : Math.max(5, profile.temperatureCp);
	const scores = pool.map((entry) => effectiveCpForPerspective(entry.line.whiteCp, entry.line.whiteMate, botColor) - bestBotCp);
	const maxScore = Math.max(...scores);
	const weights = scores.map((s) => Math.exp((s - maxScore) / effectiveTemp));
	const totalWeight = weights.reduce((a, b) => a + b, 0);
	let roll = Math.random() * totalWeight;
	for (let i = 0; i < pool.length; i++) {
		roll -= weights[i];
		if (roll <= 0) return pool[i].move;
	}
	return pool[0].move;
}
async function listAvailableBots() {
	const status = await stockfishRunner.getStatus();
	const bots = status.available ? BOT_LEVEL_CATALOG.filter((b) => b.levelId !== 0) : BOT_LEVEL_CATALOG.filter((b) => b.levelId === 0 || b.group === "CLASSIC");
	return {
		stockfishAvailable: status.available,
		bots
	};
}
async function computeBotMove(params) {
	const startMs = Date.now();
	const pos = parseFen(params.fen);
	const legal = generateLegalMoves(pos);
	if (legal.length === 0) throw new Error("Thế cờ không còn nước đi hợp lệ.");
	const level = findBotLevelById(params.botLevelId) ?? BOT_LEVEL_CATALOG[0];
	const plyCount = params.movesUci.length;
	if (legal.length === 1) {
		const only = legal[0];
		return {
			moveUci: moveToUci(only),
			san: toSan(pos, only, legal),
			thinkTimeMs: Date.now() - startMs,
			engineMode: level.group === "UPGRADED" ? "stockfish-upgraded" : "stockfish-classic"
		};
	}
	if (level.levelId === 0) {
		const picked = legal[Math.floor(Math.random() * legal.length)];
		return {
			moveUci: moveToUci(picked),
			san: toSan(pos, picked, legal),
			thinkTimeMs: Date.now() - startMs,
			engineMode: "heuristic-fallback"
		};
	}
	const advProfile = findAdvancedProfile(level.levelId);
	if (advProfile && advProfile.maxBookPly > 0 && plyCount < advProfile.maxBookPly && params.startFen === "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1") {
		const bookCands = continuationsAtFen(params.fen);
		const legalBook = [];
		for (const c of bookCands) {
			const m = findLegalMoveByUci(pos, c.moveUci);
			if (m) legalBook.push(m);
		}
		if (legalBook.length > 0) {
			const picked = legalBook[Math.floor(Math.random() * legalBook.length)];
			return {
				moveUci: moveToUci(picked),
				san: toSan(pos, picked, legal),
				thinkTimeMs: Date.now() - startMs,
				engineMode: "stockfish-upgraded"
			};
		}
	}
	if (advProfile && advProfile.multiPvCount > 1 && advProfile.temperatureCp > 0) {
		const { evaluation, usedStockfish } = await stockfishRunner.analyseFen(params.fen, {
			depth: advProfile.searchDepth,
			moveTimeMs: advProfile.moveTimeMs,
			multiPv: advProfile.multiPvCount
		}, level.engineOptions);
		const chosen = chooseUpgradedMoveFromCandidates(advProfile, pos, plyCount, evaluation.candidateLines, legal);
		return {
			moveUci: moveToUci(chosen),
			san: toSan(pos, chosen, legal),
			thinkTimeMs: Date.now() - startMs,
			engineMode: usedStockfish ? "stockfish-upgraded" : "heuristic-fallback"
		};
	}
	const { evaluation, usedStockfish } = await stockfishRunner.analyseFen(params.fen, {
		depth: level.depthLimit,
		moveTimeMs: level.moveTimeMs,
		multiPv: 1
	}, level.engineOptions);
	const chosen = findLegalMoveByUci(pos, evaluation.bestMoveUci) ?? legal[0];
	return {
		moveUci: moveToUci(chosen),
		san: toSan(pos, chosen, legal),
		thinkTimeMs: Date.now() - startMs,
		engineMode: usedStockfish ? level.group === "UPGRADED" ? "stockfish-upgraded" : "stockfish-classic" : "heuristic-fallback"
	};
}
// server/mvcs/controllers/botsController.ts
async function botsController(req, res) {
	if (!handleCorsAndMethod(req, res, "GET")) return;
	const result = await listAvailableBots();
	res.status(200).json(result);
}
// server/mvcs/controllers/healthController.ts
async function healthController(req, res) {
	if (!handleCorsAndMethod(req, res, "GET")) return;
	const status = await stockfishRunner.getStatus();
	res.status(200).json({
		status: status.available ? "ok" : "degraded",
		stockfishAvailable: status.available,
		engineName: status.engineName,
		message: status.available ? `Sẵn sàng: ${status.engineName}` : "Stockfish WASM chưa sẵn sàng — dùng bộ ước lượng dự phòng"
	});
}
// server/mvcs/controllers/matchController.ts
async function botMoveController(req, res) {
	if (!handleCorsAndMethod(req, res, "POST")) return;
	const body = await parseValidatedBody(req, res, BotMoveRequestSchema);
	if (!body) return;
	try {
		const result = await computeBotMove(body);
		res.status(200).json(result);
	} catch (err) {
		sendError(res, 400, "BOT_MOVE_ERROR", err instanceof Error ? err.message : "Không tính được nước đi của Bot");
	}
}
async function offerDrawController(req, res) {
	if (!handleCorsAndMethod(req, res, "POST")) return;
	const body = await parseValidatedBody(req, res, OfferDrawRequestSchema);
	if (!body) return;
	try {
		const result = await evaluateDrawOffer(body.fen, body.movesCount);
		res.status(200).json(result);
	} catch (err) {
		sendError(res, 400, "OFFER_DRAW_ERROR", err instanceof Error ? err.message : "Không đánh giá được đề nghị hòa");
	}
}
// server/router.ts
function resolveApiRoute(req) {
	const rawUrl = req.url ?? "/";
	const parsed = new URL(rawUrl, "http://localhost");
	const rewritten = parsed.searchParams.get("__route");
	if (rewritten) return `/api/${rewritten.replace(/^\/+|\/+$/g, "")}`;
	return parsed.pathname.replace(/\/+$/, "") || "/";
}
async function apiRouter(req, res) {
	const route = resolveApiRoute(req);
	switch (route) {
		case "/api/health":
			await healthController(req, res);
			return;
		case "/api/bots":
			await botsController(req, res);
			return;
		case "/api/match/bot-move":
			await botMoveController(req, res);
			return;
		case "/api/match/offer-draw":
			await offerDrawController(req, res);
			return;
		case "/api/analysis/live-move":
			await liveMoveController(req, res);
			return;
		case "/api/analysis/sandbox":
			await sandboxAnalysisController(req, res);
			return;
		case "/api/analysis/review":
			await fullReviewController(req, res);
			return;
		default: sendError(res, 404, "NOT_FOUND", `Endpoint không tồn tại: ${route}`);
	}
}
// server/vercelHandler.ts
var vercelHandler_default = withServerlessHandler(apiRouter);
export { vercelHandler_default as default };
