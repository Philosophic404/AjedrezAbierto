"""Run the Linux binary with a throwaway profile and headless Chromium."""
import os, tempfile, subprocess, pathlib, shutil
from playwright.sync_api import sync_playwright, expect
from contextlib import contextmanager
@contextmanager
def host(home):
    p=subprocess.Popen(['build/AjedrezAbierto'],stderr=subprocess.PIPE,env=dict(os.environ,HOME=home,AJEDREZ_HEADLESS='1'),text=True)
    try:
        print(p.stderr.readline().strip())
        yield p.stderr.readline().strip()
    finally:
        p.terminate();p.wait(timeout=5)
with tempfile.TemporaryDirectory() as home, sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    tab=b.new_page(viewport={'width':1350,'height':885})
    tab.set_default_timeout(12000)
    tab.on("pageerror", lambda e: print('Error',e))
    tab.on("console", lambda m: print('Log',m.text[:150]))
    tab.on("requestfailed",lambda r:print('Fail',r.url,r.failure))
    tab.on("response",lambda r:print('HTTP',r.status,r.url) if r.status>=400 else None)
    click=lambda a: tab.locator(a).click()
    do=lambda a:click(f'[data-do="{a}"]')
    page=lambda a:click(f'[data-page="{a}"]')
    move=lambda a,c:(click(f'[data-sq="{a}"]'),click(f'[data-sq="{c}"]'))
    shot=lambda name:tab.screenshot(path='build/'+name+'.png',full_page=True)
    try:
        with host(home) as url:
            tab.goto(url);tab.locator('.sq').first.wait_for();tab.evaluate('document.fonts.ready');shot('entrenar')
            move('c3','d5');expect(tab.locator('.good')).to_contain_text('Correcto')
            do('next');do('hint');do('solution');page('stats')
            expect(tab.locator('.metrics')).to_contain_text('50%')
            page('play');do('start');move('e2','e4')
            expect(tab.locator('h2')).to_have_text('Tu turno',timeout=25000)
            shot('jugar');do('assist');expect(tab.locator('.banner')).to_contain_text('Valoración')
            do('undo');do('resign');do('confirm')
            page('library');do('import');tab.locator('#pgn').fill('1. f3 e5 2. g4 Qh4# 0-1')
            do('load');do('open:0');do('scan');expect(tab.locator('[data-do=mine]')).to_be_visible(timeout=30000)
            shot('analisis');do('mine');do('solution')
            page('stats');shot('progreso');expect(tab.locator('.metrics')).to_contain_text('3Ejercicios')
            tab.set_viewport_size({'width':390,'height':844});page('train');shot('compacto')
            assert tab.evaluate("document.body.scrollWidth")<=390
            click('#exit');expect(tab.locator('h1')).to_contain_text('Sesión cerrada')
        with host(home) as url:
            tab.goto(url);page('stats');expect(tab.locator('.metrics')).to_contain_text('3Ejercicios')
            click('#exit')
        print('OK: local play, analysis, exercise, assistance, imports, profile and restart')
    except Exception:
        print(tab.locator('body').inner_text()[:1300]);shot('error');raise
    finally:
        b.close()
