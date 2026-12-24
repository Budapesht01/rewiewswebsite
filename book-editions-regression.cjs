'use strict';
// Mock provider responses. The service never sends tokens or shelf records downstream.
const assert=require('node:assert/strict');
const {Response}=require('node-fetch');
const {createOpenLibrary,createInternetArchive,createProvider,selection,seal,isISBN,editionFrom}=require('./book-editions.cjs');
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
const edition={key:'/books/OL123456M',title:'The Great Gatsby',isbn_13:['9780743273565'],covers:[42],number_of_pages:180,publish_date:'2004',languages:[{key:'/languages/eng'}],physical_dimensions:'21 x 14 x 1.5 cm',publishers:['Scribner']};
(async()=>{
 assert.ok(isISBN('9780743273565'));assert.ok(!isISBN('9780743273566'));assert.equal(editionFrom({...edition,physical_dimensions:'height: 21 cm; width: 14 cm; thickness: 15 mm'}).heightMm,210);
 // The first physical-description shape was also checked in two public IA Gatsby records.
 const physical=patch=>editionFrom({...edition,physical_dimensions:undefined,number_of_pages:undefined,...patch});
 const fromCatalog=physical({description:['180 pages ; 21 cm','A novel set in 1922.'],imagecount:231,binding:'Hardcover'});
 assert.equal(fromCatalog.pageCount,180);assert.equal(fromCatalog.heightMm,210);assert.equal(fromCatalog.physicalFormat,'Hardcover');assert.equal(fromCatalog.dimensionsText,'21 cm (высота по каталогу)');assert.ok(!fromCatalog.widthMm&&!fromCatalog.thicknessMm);
 assert.equal(physical({extent:'180 p. : ill. ; 21,3 cm.'}).heightMm,213);assert.equal(physical({pagination:'180 p.'}).pageCount,180);
 assert.equal(physical({description:{value:'Some unrelated prose<br/>301 pages ; 24 cm'}}).pageCount,301);
 const explicit=physical({number_of_pages:'192',physical_dimensions:'height: 215 mm; width: 14 cm; depth: 0.8 in',description:'180 pages ; 21 cm'});
 assert.equal(explicit.heightMm,215);assert.equal(explicit.widthMm,140);assert.equal(explicit.thicknessMm,20.3);assert.equal(explicit.pageCount,192);
 for(const d of ['She read 180 pages ; 21 cm','2 volumes (180 pages) ; 21 cm','xv, 180 pages ; 21 cm','pp. 12-180 ; 21 cm','180 pages ; 21 cm of letters','180 pages ; 2100 cm', 'Here begins a 300-page story.']){
   const x=physical({description:d,imagecount:400,ppi:300,binding:'PDF'});assert.equal(x.pageCount,null);assert.ok(!x.heightMm&&!x.physicalFormat);
 }
 for(const v of [true,3.8,[180],0,-1,'1e2','99999'])assert.equal(physical({number_of_pages:v}).pageCount,null);
 const ambiguous=physical({description:['180 pages ; 21 cm','198 pages ; 23 cm']});assert.equal(ambiguous.pageCount,null);assert.ok(!ambiguous.heightMm);
 const ol=createOpenLibrary({request:async(url,init)=>{
   assert.equal(init.headers.Authorization,undefined);assert.equal(new URL(url).hostname,'openlibrary.org');
   if(url.includes('/isbn/'))return new Response('',{status:302,headers:{location:'/books/OL123456M.json'}});
   if(url.includes('/search.json'))return json({docs:[{title:'The Great Gatsby',author_name:['F. Scott Fitzgerald'],editions:{docs:[{key:'/books/OL123456M',title:'The Great Gatsby',isbn:edition.isbn_13}]}}]});
   return json(edition);
 }});
 const hits=await ol.search('The Great Gatsby');assert.equal(hits[0].key,'OL123456M');
 const e=await ol.resolve(hits[0].key,hits[0].author);assert.equal(e.pageCount,180);assert.equal(e.coverId,42);assert.equal(e.isbn,'9780743273565');assert.equal(e.author,'F. Scott Fitzgerald');assert.ok(!('heightMm' in e),'Ambiguous dimensions are not silently assigned to axes');
 assert.equal((await ol.search('9780743273565'))[0].key,'OL123456M');
 await assert.rejects(ol.search('9780743273566'),err=>err.status===400);
 const secret='qa-key-not-production';const proof=seal({...e,resolved:true},secret);
 assert.equal(selection(proof,true,secret).showCover,true);assert.equal(selection(proof,false,secret).showCover,false);assert.equal(selection(proof+'x',true,secret),null);
 assert.equal(selection(seal(hits[0],secret),true,secret),null);
 const ia=createProvider({request:async(url,init)=>{
   const u=new URL(url);assert.equal(init.headers.Authorization,undefined);
   if(u.hostname==='openlibrary.org')return json({},503);
   assert.equal(u.hostname,'archive.org');
   if(u.pathname==='/advancedsearch.php'){
     assert.equal(u.searchParams.get('rows'),'12');assert.ok(u.searchParams.get('q').startsWith('mediatype:texts AND '));
     return json({response:{docs:[{identifier:'greatgat00fitz',title:e.title,creator:e.author,isbn:[e.isbn]},{identifier:'../unsafe',title:'reject'}]}});
   }
   assert.equal(u.pathname,'/metadata/greatgat00fitz/metadata');return json({result:{identifier:'greatgat00fitz',title:e.title,creator:e.author,isbn:[e.isbn],date:'2004',language:'eng',publisher:'Scribner',description:['180 pages ; 21 cm','An unrelated summary.'],imagecount:232}});
 }});
 const backup=await ia.search('Gatsby Fitzgerald');assert.equal(backup.length,1);assert.equal(backup[0].provider,'internetarchive');
 const ie=await ia.resolve(backup[0].key,backup[0].author,backup[0].provider);assert.equal(ie.source,'https://archive.org/details/greatgat00fitz');assert.equal(ie.coverId,null);assert.equal(ie.pageCount,180);assert.equal(ie.heightMm,210);assert.ok(!ie.thicknessMm);
 const saved=selection(seal({...ie,resolved:true},secret),true,secret);assert.equal(saved.showCover,false);assert.equal(saved.pageCount,180);assert.equal(saved.heightMm,210);
 const unsafe=createOpenLibrary({request:async()=>new Response('',{status:302,headers:{location:'https://evil.invalid/books/OL123456M.json'}})});
 await assert.rejects(unsafe.search('9780743273565'),err=>err.status===503);
 console.log('Selected edition search: ISBN checksum and redirect allowlist, OL exact metadata, IA fallback, signed selection, cover opt-in, no private outgoing fields: PASS');
})().catch(err=>{console.error(err);process.exit(1)});
