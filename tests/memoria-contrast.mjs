import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
const css = readFileSync("memoria/app.css", "utf8");
function light(hex) {
  const channels = hex
    .match(/\w\w/g)
    .map((s) => parseInt(s, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.05 + 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
for (const theme of ["paper", "ink"])
  test("Contrast tokens • " + theme, () => {
    const colors = Object.fromEntries(
      [
        ...css
          .split(theme === "paper" ? ":root{" : ":root[data-theme=ink]{")[1]
          .split("}")[0]
          .matchAll(/--(\w+):#(\w{6})/g),
      ].map(([, name, v]) => [name, light(v)])
    );
    let min = Infinity;
    for (const bg of ["paper", "panel"]) {
      for (const name of ["ink", "accent", "muted", "m1", "m2", "m3", "m4", "m5"]) {
        const ratio = Math.max(colors[bg] / colors[name], colors[name] / colors[bg]);
        assert(ratio >= 4.5, [theme, bg, name, ratio].join(" "));
        min = Math.min(min, ratio);
      }
      assert(Math.max(colors[bg] / colors.edge, colors.edge / colors[bg]) >= 3);
    }
    console.log(theme, "min foreground", min);
  });
