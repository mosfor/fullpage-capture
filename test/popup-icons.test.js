// Popup icons are parsed as SVG XML and inserted into the viewfinder.
// An ill-formed icon becomes Firefox's XML error page.
//
// Run with: node test/popup-icons.test.js

"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { execFileSync } = require("child_process");

const src = fs.readFileSync(path.join(__dirname, "..", "popup", "popup.js"), "utf8");
const start = src.indexOf("const SVG");
const end = src.indexOf("const svgParser");
if (start < 0 || end < start) {
  console.error("popup.js no longer exposes the icon factory before svgParser");
  process.exit(1);
}

const { CHECK, MODES, OUTPUTS } = vm.runInNewContext(
  src.slice(start, end) + "\n({ CHECK, MODES, OUTPUTS });\n",
  {},
);

function parse(markup) {
  const out = execFileSync("python3", ["-c", `
import json, sys, xml.etree.ElementTree as ET
raw = sys.stdin.read()
try:
    root = ET.fromstring(raw)
except ET.ParseError as e:
    json.dump({"ok": False, "error": str(e)}, sys.stdout)
else:
    points = [el.get("points") for el in root.iter() if el.tag.endswith("polyline") and el.get("points")]
    json.dump({"ok": True, "tag": root.tag, "points": points}, sys.stdout)
`], { input: markup, encoding: "utf8" });
  return JSON.parse(out);
}

const icons = [
  ["success", CHECK],
  ...MODES.map((m) => [m.id, m.icon]),
  ...OUTPUTS.map((o) => [o.id, o.icon]),
];

let failed = 0;
for (const [name, markup] of icons) {
  const doc = parse(markup);
  const checkMark = name !== "success" || (doc.ok && doc.points.includes("20 6 9 17 4 12"));
  if (!doc.ok || !doc.tag.endsWith("}svg") || !checkMark) {
    failed += 1;
    const why = !doc.ok ? doc.error : !doc.tag.endsWith("}svg") ? "root " + doc.tag : "missing check-mark polyline";
    console.log(`FAIL  ${name}  ${why}`);
    console.log(markup);
    continue;
  }
  console.log(`PASS  ${name}`);
}

if (failed) {
  console.error(`popup-icons: ${failed} check(s) failed`);
  process.exit(1);
}
console.log("popup-icons: all checks passed");
