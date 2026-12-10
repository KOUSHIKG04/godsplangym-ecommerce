#!/usr/bin/env node
/**
 * Vaastu boundary checker.
 *
 * Scans source files and stylesheets, resolves relative and alias imports,
 * applies boundary rules (auto-detected and/or from vaastu.boundaries.json),
 * and finds runtime import cycles. Zero dependencies; Node.js 18+.
 *
 * Usage (from the target project):
 *   node <skill>/scripts/check-architecture.mjs [--root dir] [--config file]
 *        [--graph] [--json] [--strict] [--help]
 *
 * Exit codes:
 *   0  rules applied, no violations
 *   1  violations or cycles found (or unresolved imports with --strict)
 *   2  nothing enforced (no files or no boundary rule matched), or bad input
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SOURCE_EXT = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".vue",
  ".svelte",
];
const STYLE_EXT = [".css", ".scss", ".sass", ".less"];
const RESOLVE_EXT = [...SOURCE_EXT, ...STYLE_EXT, ".json"];
const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".vercel",
  ".output",
  ".cache",
  ".agents",
  ".claude",
  "dist",
  "build",
  "out",
  "coverage",
]);
const CONFIG_FILE = "vaastu.boundaries.json";
const ROUTE_DIRS = ["app", "pages", "routes"];
const SHARED_DIRS = ["components", "hooks", "lib", "utils", "shared"];

const toPosix = (p) => p.split(path.sep).join("/");
const isDir = (p) => {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
};
const isFile = (p) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

export function skillVersion() {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const skill = fs.readFileSync(path.join(here, "..", "SKILL.md"), "utf8");
    return skill.match(/^\s+version:\s*"?([^"\r\n]+)"?/m)?.[1] ?? "unknown";
  } catch {
    return "unknown";
  }
}

// ---------- globs ----------

const globCache = new Map();
function globSource(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return re;
}
export function matchGlob(glob, file) {
  let re = globCache.get(glob);
  if (!re) {
    re = new RegExp("^" + globSource(glob) + "$");
    globCache.set(glob, re);
  }
  return re.test(file);
}
function zoneKey(glob, file) {
  return file.match(new RegExp("^(" + globSource(glob) + ")(?:/|$)"))?.[1] ?? null;
}
const hasGlobChars = (s) => /[*?]/.test(s);
const asGlob = (entry) => (hasGlobChars(entry) ? entry : [entry, `${entry.replace(/\/$/, "")}/**`]);

// ---------- JSONC ----------

export function parseJsonc(text) {
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === "\\") {
        out += text[++i] ?? "";
        continue;
      }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
      continue;
    }
    if (c === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
      continue;
    }
    out += c;
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
}

// ---------- import extraction ----------

function stripScriptComments(source) {
  // Line-oriented on purpose: a full tokenizer misreads JSX text such as "Don't".
  const blank = (m) => m.replace(/[^\n]/g, " ");
  return source
    .replace(/(^|\n)([ \t]*)\/\*[\s\S]*?\*\//g, (m) => blank(m))
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, (m) => blank(m))
    .replace(/^[ \t]*\/\/.*$/gm, (m) => blank(m));
}

export function extractImports(source, kind) {
  const found = [];
  if (kind === "style") {
    const text = source.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const m of text.matchAll(/@(?:import|use|forward)\s+(?:url\(\s*)?["']?([^"')\s;]+)/g)) {
      found.push({ specifier: m[1], typeOnly: false });
    }
    return found;
  }
  const text = stripScriptComments(source);
  const staticRe = /^[ \t]*(import|export)\s+(type\s+)?([^;()=]*?)\s*from\s*["']([^"'\n]+)["']/gm;
  for (const m of text.matchAll(staticRe)) {
    const clause = m[3].trim();
    const braces = clause.match(/^\{([^}]*)\}$/);
    const allTypes =
      braces &&
      braces[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .every((s) => s.startsWith("type "));
    found.push({ specifier: m[4], typeOnly: Boolean(m[2]) || Boolean(allTypes) });
  }
  for (const m of text.matchAll(/^[ \t]*import\s*["']([^"'\n]+)["']/gm))
    found.push({ specifier: m[1], typeOnly: false });
  for (const m of text.matchAll(/\b(?:import|require)\(\s*["']([^"'\n]+)["']\s*\)/g))
    found.push({ specifier: m[1], typeOnly: false });
  return found;
}

// ---------- resolution ----------

function loadTsconfig(file, seen = new Set()) {
  if (seen.has(file) || !isFile(file)) return null;
  seen.add(file);
  let json;
  try {
    json = parseJsonc(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  const dir = path.dirname(file);
  let base = { baseUrl: null, paths: {} };
  const extendsList = [].concat(json.extends ?? []);
  for (const ext of extendsList) {
    if (typeof ext === "string" && ext.startsWith(".")) {
      const target = path.resolve(dir, ext.endsWith(".json") ? ext : `${ext}.json`);
      const parent = loadTsconfig(target, seen);
      if (parent)
        base = {
          baseUrl: parent.baseUrl ?? base.baseUrl,
          paths: { ...base.paths, ...parent.paths },
        };
    }
  }
  const options = json.compilerOptions ?? {};
  const baseUrl = options.baseUrl ? path.resolve(dir, options.baseUrl) : base.baseUrl;
  const own = {};
  if (options.paths) {
    const pathsBase = baseUrl ?? dir;
    for (const [key, targets] of Object.entries(options.paths))
      own[key] = targets.map((t) => path.resolve(pathsBase, t));
  }
  return { baseUrl, paths: options.paths ? own : base.paths };
}

function createResolver(root, configAliases) {
  const tsconfigByDir = new Map();
  const global = {};
  for (const [key, targets] of Object.entries(configAliases ?? {})) {
    global[key] = [].concat(targets).map((t) => path.resolve(root, t));
  }
  function nearestTsconfig(dir) {
    if (tsconfigByDir.has(dir)) return tsconfigByDir.get(dir);
    let result = null;
    for (const name of ["tsconfig.json", "jsconfig.json"]) {
      const candidate = path.join(dir, name);
      if (isFile(candidate)) {
        result = loadTsconfig(candidate);
        break;
      }
    }
    if (!result && path.resolve(dir) !== path.resolve(root)) {
      const parent = path.dirname(dir);
      if (parent !== dir && toPosix(path.relative(root, parent)).indexOf("..") !== 0)
        result = nearestTsconfig(parent);
    }
    tsconfigByDir.set(dir, result);
    return result;
  }
  function tryFile(candidate) {
    if (isFile(candidate)) return candidate;
    for (const ext of RESOLVE_EXT) if (isFile(candidate + ext)) return candidate + ext;
    const jsExt = path.extname(candidate);
    if ([".js", ".jsx", ".mjs", ".cjs"].includes(jsExt)) {
      const stem = candidate.slice(0, -jsExt.length);
      for (const ext of [".ts", ".tsx", ".mts", ".cts"]) if (isFile(stem + ext)) return stem + ext;
    }
    for (const ext of RESOLVE_EXT)
      if (isFile(path.join(candidate, `index${ext}`))) return path.join(candidate, `index${ext}`);
    return null;
  }
  function aliasCandidates(specifier, aliases) {
    const out = [];
    for (const [key, targets] of Object.entries(aliases)) {
      if (key.endsWith("*")) {
        const prefix = key.slice(0, -1);
        if (specifier.startsWith(prefix)) {
          const rest = specifier.slice(prefix.length);
          for (const t of targets) out.push(t.replace("*", rest));
        }
      } else if (key === specifier) out.push(...targets);
    }
    return out;
  }
  return function resolve(specifier, fromFile) {
    const clean = specifier.split("?")[0].split("#")[0];
    if (/^[a-z]+:/i.test(clean) && !/^[a-z]:[\\/]/i.test(clean)) return { kind: "external" };
    if (clean.startsWith(".")) {
      const hit = tryFile(path.resolve(path.dirname(fromFile), clean));
      return hit ? { kind: "internal", file: hit } : { kind: "unresolved" };
    }
    const ts = nearestTsconfig(path.dirname(fromFile));
    const candidates = [
      ...aliasCandidates(clean, global),
      ...aliasCandidates(clean, ts?.paths ?? {}),
    ];
    if (candidates.length) {
      for (const c of candidates) {
        const hit = tryFile(c);
        if (hit) return { kind: "internal", file: hit };
      }
      return { kind: "unresolved" };
    }
    if (ts?.baseUrl) {
      const hit = tryFile(path.resolve(ts.baseUrl, clean));
      if (hit) return { kind: "internal", file: hit };
    }
    return { kind: "external" };
  };
}

// ---------- files ----------

function walk(root, dir = root, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) walk(root, path.join(dir, entry.name), out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (SOURCE_EXT.includes(ext) || STYLE_EXT.includes(ext)) out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

// ---------- rules ----------

export function detectRules(root) {
  const rules = [];
  const bases = [""];
  if (isDir(path.join(root, "src"))) bases.push("src/");
  const appsDir = path.join(root, "apps");
  const apps = isDir(appsDir)
    ? fs
        .readdirSync(appsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];
  for (const app of apps) {
    bases.push(`apps/${app}/`);
    if (isDir(path.join(appsDir, app, "src"))) bases.push(`apps/${app}/src/`);
  }
  if (apps.length > 1)
    rules.push({
      name: "Applications must not import another application's source",
      isolate: "apps/*",
      allowPublicEntry: false,
      auto: true,
    });
  if (apps.length && isDir(path.join(root, "packages"))) {
    rules.push({
      name: "Workspace packages must not import application source",
      from: "packages/**",
      disallow: ["apps/**"],
      auto: true,
    });
  }
  for (const base of bases) {
    const has = (d) => isDir(path.join(root, base, d));
    const routes = ROUTE_DIRS.filter(has).map((d) => `${base}${d}/**`);
    const label = base ? ` (${base.replace(/\/$/, "")})` : "";
    if (has("features")) {
      rules.push({
        name: `Features must not import another feature's internals${label}`,
        isolate: `${base}features/*`,
        allowPublicEntry: true,
        auto: true,
      });
      if (routes.length)
        rules.push({
          name: `Features must not import routes${label}`,
          from: `${base}features/**`,
          disallow: routes,
          auto: true,
        });
    }
    for (const shared of SHARED_DIRS.filter(has)) {
      const disallow = [...(has("features") ? [`${base}features/**`] : []), ...routes];
      if (disallow.length)
        rules.push({
          name: `${shared}/ must not import features or routes${label}`,
          from: `${base}${shared}/**`,
          disallow,
          auto: true,
        });
    }
  }
  return rules;
}

function validateRule(rule, index) {
  const where = `rules[${index}]`;
  if (!rule || typeof rule !== "object") return `${where} must be an object`;
  if (typeof rule.name !== "string" || !rule.name) return `${where}.name is required`;
  if (rule.isolate !== undefined)
    return typeof rule.isolate === "string" ? null : `${where}.isolate must be a glob string`;
  if (typeof rule.from !== "string") return `${where} needs "isolate" or "from" + "disallow"`;
  if (!Array.isArray(rule.disallow) || !rule.disallow.length)
    return `${where}.disallow must be a non-empty array`;
  if (rule.except !== undefined && !Array.isArray(rule.except))
    return `${where}.except must be an array`;
  return null;
}

function ruleScope(rule) {
  return rule.isolate ?? rule.from;
}

function checkEdge(rule, from, to) {
  if (rule.isolate) {
    const a = zoneKey(rule.isolate, from);
    const b = zoneKey(rule.isolate, to);
    if (!a || !b || a === b) return false;
    if (rule.allowPublicEntry && /^index\.[a-z]+$/.test(to.slice(b.length + 1))) return false;
    return true;
  }
  if (!matchGlob(rule.from, from)) return false;
  if (!rule.disallow.some((g) => matchGlob(g, to))) return false;
  if (rule.except?.some((g) => matchGlob(g, to))) return false;
  return true;
}

function appliesTo(rule, file) {
  return rule.isolate ? zoneKey(rule.isolate, file) !== null : matchGlob(rule.from, file);
}

// ---------- cycles (Tarjan) ----------

function findCycles(nodes, edges) {
  let index = 0;
  const stack = [];
  const onStack = new Set();
  const idx = new Map();
  const low = new Map();
  const cycles = [];
  const strong = (v) => {
    idx.set(v, index);
    low.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v) ?? []) {
      if (!idx.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const comp = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1 || (edges.get(v) ?? new Set()).has(v)) cycles.push(comp.sort());
    }
  };
  for (const n of nodes) if (!idx.has(n)) strong(n);
  return cycles;
}

// ---------- main ----------

export function check({ root = process.cwd(), configPath, strict = false } = {}) {
  root = path.resolve(root);
  const result = {
    version: skillVersion(),
    root,
    config: null,
    status: "pass",
    exitCode: 0,
    errors: [],
    files: { total: 0, source: 0, style: 0 },
    imports: { internal: 0, external: 0, unresolved: 0 },
    rules: [],
    violations: [],
    cycles: [],
    unresolved: [],
    graph: {},
  };
  if (!isDir(root)) return fail(result, `Root is not a directory: ${root}`);

  let config = {};
  const cfgFile = configPath ? path.resolve(root, configPath) : path.join(root, CONFIG_FILE);
  if (configPath && !isFile(cfgFile)) return fail(result, `Config not found: ${cfgFile}`);
  if (isFile(cfgFile)) {
    try {
      config = parseJsonc(fs.readFileSync(cfgFile, "utf8"));
    } catch (e) {
      return fail(result, `Invalid ${path.basename(cfgFile)}: ${e.message}`);
    }
    result.config = toPosix(path.relative(root, cfgFile)) || path.basename(cfgFile);
    for (const [i, rule] of (config.rules ?? []).entries()) {
      const problem = validateRule(rule, i);
      if (problem) return fail(result, `Invalid ${path.basename(cfgFile)}: ${problem}`);
    }
  }

  const include = (config.include ?? []).flatMap(asGlob);
  const exclude = (config.exclude ?? []).flatMap(asGlob);
  const files = walk(root)
    .map((abs) => ({ abs, rel: toPosix(path.relative(root, abs)) }))
    .filter(
      ({ rel }) =>
        (!include.length || include.some((g) => matchGlob(g, rel))) &&
        !exclude.some((g) => matchGlob(g, rel)),
    );
  const known = new Map(files.map((f) => [path.resolve(f.abs).toLowerCase(), f.rel]));

  const rules = [
    ...(config.autoDetect === false ? [] : detectRules(root)),
    ...(config.rules ?? []),
  ];
  const resolve = createResolver(root, config.aliases);
  const edges = new Map();
  const runtimeEdges = new Map();

  for (const { abs, rel } of files) {
    const kind = STYLE_EXT.includes(path.extname(rel).toLowerCase()) ? "style" : "source";
    result.files[kind]++;
    const deps = new Set();
    const runtime = new Set();
    let source;
    try {
      source = fs.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    for (const { specifier, typeOnly } of extractImports(source, kind)) {
      const r = resolve(specifier, abs);
      if (r.kind === "external") {
        result.imports.external++;
        continue;
      }
      if (r.kind === "unresolved") {
        result.imports.unresolved++;
        result.unresolved.push({ file: rel, specifier });
        continue;
      }
      const target = known.get(path.resolve(r.file).toLowerCase());
      if (!target) {
        result.imports.external++;
        continue;
      }
      result.imports.internal++;
      deps.add(target);
      if (!typeOnly) runtime.add(target);
      for (const rule of rules) {
        if (checkEdge(rule, rel, target))
          result.violations.push({ rule: rule.name, file: rel, specifier, target });
      }
    }
    edges.set(rel, deps);
    runtimeEdges.set(rel, runtime);
  }
  result.files.total = files.length;
  result.graph = Object.fromEntries([...edges].map(([k, v]) => [k, [...v].sort()]));

  result.rules = rules.map((rule) => ({
    name: rule.name,
    scope: ruleScope(rule),
    source: rule.auto ? "auto" : "config",
    files: files.filter((f) => appliesTo(rule, f.rel)).length,
  }));
  if (config.noCycles !== false)
    result.cycles = findCycles(
      files.map((f) => f.rel),
      runtimeEdges,
    );

  const applied = result.rules.filter((r) => r.files > 0).length;
  if (result.violations.length || result.cycles.length || (strict && result.unresolved.length)) {
    result.status = "fail";
    result.exitCode = 1;
  } else if (!files.length || !applied) {
    result.status = "not-enforced";
    result.exitCode = 2;
  }
  return result;
}

function fail(result, message) {
  result.errors.push(message);
  result.status = "error";
  result.exitCode = 2;
  return result;
}

export function formatText(r, { graph = false } = {}) {
  const lines = [`Vaastu boundary checker ${r.version}`, `Root: ${r.root}`];
  if (r.status === "error") return [...lines, ...r.errors.map((e) => `ERROR: ${e}`)].join("\n");
  lines.push(`Config: ${r.config ?? "none (auto-detected rules only)"}`);
  lines.push(
    `Scanned ${r.files.total} files (${r.files.source} source, ${r.files.style} styles); ` +
      `${r.imports.internal} internal imports resolved, ${r.imports.unresolved} unresolved, ${r.imports.external} external.`,
  );
  const applied = r.rules.filter((x) => x.files > 0);
  const idle = r.rules.filter((x) => x.files === 0);
  lines.push(`Boundary rules applied: ${applied.length}`);
  for (const x of applied) lines.push(`  - ${x.name} [${x.scope}] (${x.files} files, ${x.source})`);
  if (idle.length) {
    lines.push(`Rules that matched no files: ${idle.length}`);
    for (const x of idle) lines.push(`  - ${x.name} [${x.scope}]`);
  }
  lines.push(`Cycle check: ${r.cycles ? "runtime imports" : "off"}`);
  if (graph) {
    lines.push("", "Import graph:");
    for (const [file, deps] of Object.entries(r.graph))
      lines.push(
        `  ${file}${deps.length ? "" : "  (no internal imports)"}`,
        ...deps.map((d) => `    -> ${d}`),
      );
  }
  if (r.violations.length) {
    lines.push("", `Violations (${r.violations.length}):`);
    for (const v of r.violations)
      lines.push(`  - ${v.rule}`, `    ${v.file} -> ${v.specifier}  (${v.target})`);
  }
  if (r.cycles.length) {
    lines.push("", `Runtime import cycles (${r.cycles.length}):`);
    for (const c of r.cycles) lines.push(`  - ${c.join(" <-> ")}`);
  }
  if (r.unresolved.length) {
    lines.push(
      "",
      `Unresolved imports (${r.unresolved.length})${r.exitCode === 1 && !r.violations.length && !r.cycles.length ? "" : ", warnings"}:`,
    );
    for (const u of r.unresolved.slice(0, 20)) lines.push(`  - ${u.file} -> ${u.specifier}`);
    if (r.unresolved.length > 20) lines.push(`  ... ${r.unresolved.length - 20} more (use --json)`);
  }
  lines.push("");
  if (r.status === "fail")
    lines.push(`Result: FAIL - ${r.violations.length} violation(s), ${r.cycles.length} cycle(s).`);
  else if (r.status === "not-enforced") {
    lines.push(
      r.files.total
        ? "Result: NOT ENFORCED - no boundary rule matched any file, so nothing was checked except cycles."
        : "Result: NOT ENFORCED - no source or style files were found.",
    );
    lines.push(
      `Add ${CONFIG_FILE} with rules for this project's structure (see references/dependency-rules.md).`,
    );
  } else
    lines.push(
      `Result: PASS - ${applied.length} rule(s) applied to ${r.files.total} files, 0 violations, 0 cycles.`,
    );
  lines.push(
    "This checks imports only. Run typecheck, build, behavior and visual checks separately.",
  );
  return lines.join("\n");
}

const HELP = `Vaastu boundary checker

Usage: node check-architecture.mjs [options]

  --root <dir>      Project to scan (default: current directory)
  --config <file>   Rules file (default: ${CONFIG_FILE} in the root, if present)
  --graph           Print the resolved internal import graph
  --json            Print the full result as JSON
  --strict          Treat unresolved relative/alias imports as failures
  --help            Show this help

Exit codes: 0 pass, 1 violations or cycles, 2 nothing enforced or invalid input.`;

function main(argv) {
  const args = { graph: false, json: false, strict: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") {
      console.log(HELP);
      return 0;
    } else if (a === "--graph") args.graph = true;
    else if (a === "--json") args.json = true;
    else if (a === "--strict") args.strict = true;
    else if (a === "--root") args.root = argv[++i];
    else if (a === "--config") args.configPath = argv[++i];
    else {
      console.error(`Unknown option: ${a}\n\n${HELP}`);
      return 2;
    }
  }
  const result = check(args);
  const output = args.json ? JSON.stringify(result, null, 2) : formatText(result, args);
  (result.exitCode === 0 || args.json ? console.log : console.error)(output);
  return result.exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
