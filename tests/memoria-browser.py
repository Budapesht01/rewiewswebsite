"""Run with the isolated tests/memoria-server.cjs --serve process only.
Requires Python Playwright, a preinstalled Chromium and axe-core in node_modules.
No live profile, external assets or real diary records.
"""
import argparse, pathlib
from playwright.sync_api import sync_playwright, expect
opts=argparse.ArgumentParser()
opts.add_argument('--chromium')
opts.add_argument('--capture', help='Optional empty directory for synthetic screenshots')
args=opts.parse_args()
base='http://127.0.0.1:31467'
origin=base+'/memoria/'
password='qa-only long phrase'
def run(browser, w):
    context=browser.new_context(viewport=dict(width=w,height=844),locale="ru-RU",
      is_mobile=w<600,has_touch=w<600,service_workers='allow',reduced_motion="reduce")
    def route(r):
        if r.request.url.startswith(base+'/') or r.request.url.startswith(('blob:','data:')):
            r.continue_()
        else:
            r.abort()
    context.route("**/*",route)
    p=context.new_page()
    errors=[]
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.on("dialog",lambda d:d.accept())
    p.set_default_timeout(6500)
    p.goto(base+'/personal.html')
    def check(view):
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"),(w,view)
        if p.locator("dialog[open]").count():
            assert p.locator('dialog').evaluate("d=>d.scrollWidth<=d.clientWidth"),(w,view)
        assert not errors,errors
        if args.capture:
            p.screenshot(path=f"{args.capture}/{w}-{view}.png",full_page=True)
    check("wing")
    expect(p.locator('.door')).to_have_count(2)
    assert p.locator('.door').first.get_attribute('href')=='personal-wing.html'
    p.locator('.door').last.click()
    p.wait_for_url(origin)
    p.locator('.unlock').wait_for()
    check("gate")
    for field in p.locator('.unlock input').all():
        field.fill(password)
    p.locator('.unlock button').click()
    p.locator('main .scale').wait_for()
    check('journal')
    p.locator('main .scale button').first.focus()
    p.keyboard.press('Enter')
    expect(p.locator('dialog')).to_be_visible()
    p.keyboard.press('Escape')
    expect(p.locator('dialog')).to_be_hidden()
    for i in [3,4]:
        p.locator('main .scale button').nth(i).click()
        p.locator('dialog .star input').check()
        p.locator('dialog .chips button').first.click()
        p.locator('dialog textarea').fill('Test day '+str(i))
        if i==3:
            p.locator('dialog input[type=file]').set_input_files('memoria/icon-192.png')
            p.locator('dialog img').wait_for()
        check("editor"+str(i))
        p.locator("dialog [type=submit]").click()
        expect(p.locator("dialog")).to_be_hidden()
    expect(p.locator('.entry')).to_have_count(2)
    p.locator('.edit').first.click()
    p.locator('dialog textarea').fill("Updated")
    p.locator('dialog [type=submit]').click()
    expect(p.locator('.entry').first).to_contain_text('Updated')
    p.locator('[type=search]').fill('Updated')
    expect(p.locator('.entry')).to_have_count(1)
    for page in ['calendar','stats','goals','settings']:
        p.locator('[data-page='+page+']').click()
        check(page)
    p.locator('main select').first.select_option('ink')
    p.wait_for_selector('html[data-theme=ink]')
    check('night')
    with p.expect_download() as dl:
        p.get_by_text('Скачать копию',exact=True).click()
    backup=dl.value.path()
    assert 'Updated' not in backup.read_text()
    with p.expect_download() as dl:
        p.get_by_text('Экспорт CSV',exact=True).click()
    assert 'Updated' in dl.value.path().read_text()
    p.locator('[data-page=journal]').click()
    p.locator('.edit').first.click()
    p.locator('dialog .danger').click()
    expect(p.locator('.entry')).to_have_count(1)
    p.locator('[data-page=settings]').click()
    p.get_by_text('Восстановить / Daylio',exact=True).click()
    p.locator('dialog input[type=file]').set_input_files(backup)
    p.locator('dialog input[type=password]').fill(password)
    p.locator('dialog [type=submit]').click()
    expect(p.locator('dialog')).to_be_hidden()
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    p.wait_for_function('!!navigator.serviceWorker.controller')
    context.set_offline(True)
    p.reload(wait_until='domcontentloaded')
    p.locator('.unlock input').fill(password)
    p.locator('.unlock button').click()
    expect(p.locator('.entry')).to_have_count(2)
    expect(p.locator('.entry').first).to_contain_text('Updated')
    cached=p.evaluate("async()=> (await (await caches.open('archive-memoria-v1')).keys()).map(x=>x.url)")
    assert cached and all(u.startswith(origin) for u in cached)
    p.evaluate(pathlib.Path("node_modules/axe-core/axe.min.js").read_text())
    violations=p.evaluate("async()=>(await axe.run({runOnly: ['color-contrast','label','button-name','link-name']})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])")
    assert not violations,violations
    check('offline')
    context.close()
    print('PASS',w,flush=True)
if args.capture: pathlib.Path(args.capture).mkdir(exist_ok=False,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=args.chromium)
    for width in [320,390,430,1280]:
        run(browser,width)
    browser.close()
