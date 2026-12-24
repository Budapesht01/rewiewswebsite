'use strict';
// Run with node edition-covers-regression.cjs. No network, tokens, or database.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'museum-assets','book-covers');
const entries=JSON.parse(fs.readFileSync(path.join(dir,'editions.json'),'utf8'));
const ids=Array.from({length:14},(_,i)=>'L'+String(i+1).padStart(3,'0'));
assert.deepEqual(Object.keys(entries).sort(),ids);
const print=new Set();
for(const id of ids){
  const entry=entries[id],data=fs.readFileSync(path.join(dir,id+'.webp'));
  assert.ok(['standardebooks.org','commons.wikimedia.org'].includes(new URL(entry.source).hostname),id);
  assert.equal(new URL(entry.source).protocol,'https:');assert.equal(new URL(entry.licenseUrl).hostname,'creativecommons.org');
  for(const key of ['label','title','author','credit','licenseLabel','language'])assert.ok(entry[key]?.length,id+' '+key);
  assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
  // Standard opaque VP8 images, dimensions from the keyframe header.
  assert.equal(data.toString('ascii',12,16),'VP8 ');
  assert.equal(data.readUInt16LE(26)&16383,entry.width);assert.equal(data.readUInt16LE(28)&16383,entry.height);
  assert.ok(entry.width>150&&entry.height>entry.width&&data.length<160000,id);
  const bytes=data.toString('base64');assert.ok(!print.has(bytes),'Duplicate cover '+id);print.add(bytes);
}
assert.equal(entries.L011.language,'ru');assert.equal(entries.L004.licenseLabel,'CC BY 3.0');
assert.ok(entries.L004.credit.includes('Haack')&&entries.L004.changes);
console.log('14/14 verified edition assets; dimension, distinctness, source, attribution and license records present.');
