// Finds CSS rules whose class names appear nowhere in the site's code.
//
//   node scripts/unused-styles.mjs           list them per file
//   node scripts/unused-styles.mjs --write   remove them (then compare the pages before and after)
//
// It keeps a rule when in doubt: any class name written in the code counts as used, and so does one that starts or ends like
// a name built in code (`status-notice-${kind}`, `${base}-open`). Classes inside :not(), :is(), :where() and :has() are
// ignored, because such a rule can still match.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const postcss = createRequire(import.meta.url)("postcss");
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const write = process.argv.includes("--write");

const styles = globSync("app/**/*.css").filter((file) => !file.endsWith(".module.css")).sort();
const code = globSync("{app,components,lib}/**/*.{ts,tsx}").filter((file) => !file.endsWith(".test.ts") && !file.includes("generated"))
  .map((file) => readFileSync(file, "utf8")).join("\n");
const words = new Set(code.match(/[A-Za-z_][\w-]*/g));
const starts = [...new Set([...code.matchAll(/([A-Za-z][\w-]*[-_])(?:\$\{|["'`]\s*\+)/g)].map((match) => match[1]))];
const ends = [...new Set([...code.matchAll(/\}([-_][A-Za-z][\w-]*)/g)].map((match) => match[1]))];
const used = (name) => words.has(name) || starts.some((start) => name.startsWith(start)) || ends.some((end) => name.endsWith(end));

function plain(selector) {
  let text = selector, before;
  do { before = text; text = text.replace(/:(?:not|is|where|has)\([^()]*\)/g, ""); } while (text !== before);
  return text;
}
const dead = (selector) => [...plain(selector).matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].some((match) => !used(match[1]));

const roots = styles.map((file) => ({ file, root: postcss.parse(readFileSync(file, "utf8"), { from: file }) }));
let total = 0;
for (const { file, root } of roots) {
  let removed = 0;
  const lines = (node) => node.source.end.line - node.source.start.line + 1;
  const drop = (node) => {
    // A comment that introduced only removed rules goes with them.
    const comment = node.prev(), next = node.next();
    removed += lines(node);
    node.remove();
    if (comment?.type === "comment" && (!next || next.type === "comment")) { removed += lines(comment); comment.remove(); }
  };
  root.walkRules((rule) => {
    if (rule.parent.type === "atrule" && /keyframes$/.test(rule.parent.name)) return;
    const keep = rule.selectors.filter((selector) => !dead(selector));
    if (keep.length === rule.selectors.length) return;
    if (keep.length === 0) drop(rule);
    else rule.selectors = keep;
  });
  root.walkAtRules((rule) => { if (rule.nodes && !rule.nodes.some((node) => node.type !== "comment")) drop(rule); });
  total += removed;
  if (removed) console.log(`${String(removed).padStart(5)} lines  ${file}`);
}
// Animations no remaining rule or component names.
const text = roots.map(({ root }) => { let out = ""; root.walkDecls(/^animation/, (decl) => { out += ` ${decl.value}`; }); return out; }).join(" ") + code;
for (const { file, root } of roots) root.walkAtRules(/keyframes$/, (rule) => {
  if (new RegExp(`(?<![\\w-])${rule.params}(?![\\w-])`).test(text)) return;
  console.log(`       animation ${rule.params}  ${file}`);
  rule.remove();
});
if (write) for (const { file, root } of roots) writeFileSync(file, root.toString().replace(/\n{3,}/g, "\n\n"));
console.log(`${total} unused lines${write ? " removed" : ""}.`);
