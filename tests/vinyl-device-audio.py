"""Browser contract for the optional local file deck.
Run against a LOCAL copy of this Express project, never a production site:
    python tests/vinyl-device-audio.py http://127.0.0.1:3000 [--chromium /path/to/chromium]
Requires Python Playwright, Chromium and the project running on loopback.
No upstream media, production users, external networking, or generated sound:
the 4 s playback fixture consists solely of zero PCM samples. API calls are stubbed.
"""
import argparse, io, urllib.request, urllib.parse, wave
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument('base');cli.add_argument('--chromium');cli.add_argument('--evidence')
opts=cli.parse_args();base=opts.base.rstrip('/')
parsed=urllib.parse.urlparse(base)
if parsed.scheme!='http' or parsed.hostname not in ('127.0.0.1','localhost','::1') or parsed.username or parsed.password or parsed.path not in ('','/'):
 raise ValueError('Specify an HTTP loopback origin, without credentials or path')
silent=io.BytesIO()
with wave.open(silent,'wb') as f:f.setparams((1,2,8000,16000,'NONE','not compressed'));f.writeframes(bytes(8000*2*4))
data=silent.getvalue()
name='QA_PRIVATE_ONLY.wav'
done=[]
def ck(msg): done.append(msg);print('✓',msg,flush=True)
def route(r,base):
 req=r.request;url=req.url
 assert 'QA_PRIVATE_ONLY' not in url and name not in (req.post_data or '')
 if url.startswith('blob:'):r.continue_()
 elif req.resource_type=='media': raise AssertionError(('Non-blob media',url))
 elif url.startswith(base+'/api/'):
  if '/api/vinyl-collection' in url:r.fulfill(json={'revision':0,'entries':[{'albumId':'kiasmos','status':'listened','position':0,'score':None},{'albumId':'pastel-blues','status':'listened','position':1,'score':32}]})
  elif '/api/catalog/music' in url:r.fulfill(json={'items':[],'hasMore':False})
  else:r.fulfill(json=[])
 elif url.startswith(base):r.continue_()
 else:r.abort()
def run():
 with sync_playwright() as pw:
  br=pw.chromium.launch(executable_path=opts.chromium,args=['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
  for routepath in ('/music','/music.html','/vinyl-collection','/vinyl-collection.html','/cinema.html','/'):
   with urllib.request.urlopen(base+routepath) as resp:
    csp=resp.headers['content-security-policy'];text=resp.read().decode()
    assert "base-uri 'self'; object-src 'none'" in csp
    if routepath.startswith(('/music','/vinyl')):assert 'media-src blob:' in csp and 'vinyl-ui' in text
    else:assert 'media-src' not in csp
  ck('CSP scope and both aliases')
  for width in (320,390,430,1280):
   touch=width<600;ctx=br.new_context(viewport={'width':width,'height':844},has_touch=touch,is_mobile=touch,locale='ru-RU',reduced_motion='reduce' if touch else 'no-preference',service_workers='block')
   ctx.route('**/*',lambda r:route(r,base));p=ctx.new_page();errs=[];p.on('pageerror',lambda er:errs.append(str(er)));p.set_default_timeout(6000)
   p.goto(base+'/music');p.evaluate("localStorage.setItem('rated_token','qa-private-A');localStorage.setItem('ta.music.covers','off')")
   p.goto(base+'/music.html#album=kiasmos');op=p.locator('.vinyl-inspect-link');op.click();audio=p.locator('audio.vv-player');spin=p.locator('[data-vaction=spin]');st=p.locator('.vv-audio-status')
   expect(audio).not_to_be_visible();spin.click();expect(st).to_contain_text('без звука');assert audio.get_attribute('src') is None
   p.locator('.vv-audio-file').set_input_files({'name':name,'mimeType':'audio/wav','buffer':data});expect(audio).to_be_visible();assert audio.get_attribute('src').startswith('blob:')
   assert audio.evaluate('e=>e.paused && e.controls && !e.autoplay');spin.click();expect(st).to_have_text('Играет твоя запись.');expect(spin).to_have_text('Пауза')
   assert p.locator('.vv-stage').evaluate("e=>e.classList.contains('vv-spinning')")==(not touch)
   if width==1280:
    p.emulate_media(reduced_motion='reduce');assert audio.evaluate('e=>!e.paused');p.emulate_media(reduced_motion='no-preference')
   spin.click();expect(audio).to_have_js_property('paused',True);expect(spin).to_have_text('Крутить')
   if touch:
    vol=p.locator('.vv-audio-level input');vol.fill('71');expect(audio).to_have_js_property('volume',.71)
   rx=p.locator('.vv-audio-remember');rx.check();expect(p.locator('.vv-audio-save')).to_contain_text('сохранена');opener=p.locator('.vv-close');opener.click()
   p.goto(base+'/vinyl-collection');p.locator('[data-id="pastel-blues"] button').first.click();expect(audio).not_to_be_visible();opener.click()
   p.locator('[data-id="kiasmos"] button').first.click();expect(audio).to_be_visible();expect(rx).to_be_checked();assert audio.evaluate('e=>e.paused');assert p.locator('.vv-audio').evaluate("e=>e.scrollWidth<=e.clientWidth+1")
   if opts.evidence and width in (390,1280):
    Path(opts.evidence).mkdir(parents=True,exist_ok=True)
    p.locator('.vv-audio').scroll_into_view_if_needed();p.screenshot(path=str(Path(opts.evidence)/f'local-file-{width}.png'))
   spin.click();expect(st).to_have_text('Играет твоя запись.');audio.evaluate('e=>{e.volume=.4;e.currentTime=e.duration-.08}');expect(st).to_contain_text('закончилась');expect(spin).to_have_text('Крутить');assert audio.evaluate('e=>e.ended')
   spin.click();expect(st).to_have_text('Играет твоя запись.');old=audio.element_handle();p.locator('[data-vaction=pull]').click();assert old.evaluate('e=>e.paused')
   spin.click();expect(st).to_have_text('Играет твоя запись.');opener.click();assert old.evaluate("e=>e.paused&&!e.hasAttribute('src')&&!e.isConnected")
   p.locator('[data-id="kiasmos"] button').first.click();expect(audio).to_be_visible()
   if width in (390,1280):
    p.locator('.vv-audio-file').set_input_files({'name':'QA_INVALID.mp3','mimeType':'audio/mpeg','buffer':b'INVALID AUDIO DATA'});expect(st).to_contain_text('не воспроизводится')
    p.locator('.vv-audio-file').set_input_files({'name':name,'mimeType':'audio/wav','buffer':data});expect(p.locator('.vv-audio-save')).to_contain_text('сохранена')
    spin.click();expect(st).to_have_text('Играет твоя запись.')
    old=audio.element_handle();p.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))");assert old.evaluate("e=>e.paused&&!e.hasAttribute('src')&&!e.isConnected");p.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    p.locator('[data-id="kiasmos"] button').first.click();expect(audio).to_be_visible();assert audio.evaluate('e=>e.paused')
   p.locator('[data-vaction=forget]').click();expect(audio).not_to_be_visible();opener.click()
   p.reload();p.locator('[data-id="kiasmos"] button').first.click();expect(st).to_contain_text('без звука');p.wait_for_timeout(120);expect(audio).not_to_be_visible()
   p.locator('.vv-audio-file').set_input_files({'name':name,'mimeType':'audio/wav','buffer':data});expect(audio).to_be_visible();spin.click();expect(st).to_have_text('Играет твоя запись.');old=audio.element_handle()
   peer=ctx.new_page();peer.goto(base+'/');peer.evaluate("localStorage.setItem('rated_token','qa-private-B')")
   expect(p.locator('#vinyl-viewer')).to_have_count(0);assert old.evaluate("e=>e.paused&&!e.hasAttribute('src')")
   p.locator('[data-id="kiasmos"] button').first.click();expect(st).to_contain_text('без звука');assert not errs,errs;ctx.close()
   ck(f'{width}px · no-file/spin, pick/no autoplay, sound ↔ rotation, pause/seek/volume/ended/restart, opt-in and exact ID, persisted across pages, sleeve/close/logout/forget, privacy')
  br.close()
if __name__=='__main__':run()
