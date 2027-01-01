// Markup / byte-budget checks, no actual browser and no network.
import {JSDOM} from "jsdom";
import axe from "axe-core";
import {readFileSync,existsSync} from "node:fs";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
const read=f=>readFileSync(f,"utf8");
const page=f=>new JSDOM(read(f),{url:"https://example.invalid/"+f,runScripts:"outside-only"});
const home=page("index.html");
const wing=home.window.document.querySelector('a.wing[href="personal.html"]');
assert(wing && wing.textContent.includes("Personal Wing"));
const hall=page(wing.getAttribute("href"));
const doors=[...hall.window.document.querySelectorAll(".door[data-threshold-link]")];
assert.deepEqual(doors.map(x=>x.getAttribute("href")),["personal-wing.html","/memoria/"]);
assert(existsSync(doors[0].getAttribute("href")));
const diary=page(doors[1].pathname.slice(1)+"index.html");
for(const w of [hall.window,diary.window]){
  assert.equal(w.document.querySelectorAll('[src^="http"],[href^="http"]').length,0);
  for(const node of w.document.querySelectorAll('link[href],img[src],script[src]')){
    const path=new URL(node.href||node.src).pathname.slice(1);
    assert(existsSync(path),path);
  }
  w.eval(axe.source);
  const report=await w.axe.run(w.document,{runOnly:{type:"rule",values:[
    "document-title","html-has-lang","image-alt","link-name","button-name","aria-valid-attr",
    "aria-valid-attr-value","landmark-one-main","page-has-heading-one"
  ]}});
  assert.equal(report.violations.length,0,report.violations.map(v=>v.id).join(", "));
  console.log(w.location.pathname,"axe markup rules passed",report.passes.map(v=>v.id).join(", "));
}
const svg=new JSDOM(read("memoria/orbit.svg"),{contentType:"image/svg+xml"}).window.document;
assert(!svg.querySelector("script,foreignObject,image"));
assert.equal(svg.documentElement.getAttribute("viewBox"),"0 0 640 480");
const style=read("memoria/atelier.css");
assert(style.includes("prefers-reduced-motion")&&style.includes("forced-colors"));
const shell=read("memoria/sw.js");
for(const file of ["orbit.svg","atelier.css"])assert(shell.includes('"'+file+'"'));
const measure=(f)=>{const buf=readFileSync(f);return [buf.length,gzipSync(buf).length]};
const totals=["memoria/orbit.svg","memoria/atelier.css","memoria/insights.css"].map(measure)
 .reduce((a,b)=>[a[0]+b[0],a[1]+b[1]],[0,0]);
console.log("Visual resources bytes, raw / gzip",totals);
assert(totals[1]<16384);
function light(s){
 const [r,g,b]=s.match(/../g).map(x=>parseInt(x,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
 return .05+.2126*r+.7152*g+.0722*b;
}
const ratios=[["79552a","f5f1e7"],["e5c48b","242925"],["ddbf88","30342c"],["e1dfd6","121614"],["faf3de","41433b"],["f9dc9f","282c26"],["b1b1a9","10110f"]].map(([a,b])=>Math.max(light(a)/light(b),light(b)/light(a)));
assert(Math.min(...ratios)>=4.5);
console.log("Seven text/background pairs • minimum contrast",Math.min(...ratios).toFixed(2));
for(const d of [home,hall,diary])d.window.close();
