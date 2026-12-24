"""Ace's voice: the owner flips through voices from the phone, and long lines are spoken in short pieces. Uses a pretend speech engine."""
import asyncio, sys
from playwright.async_api import async_playwright
FAKE = """(function(){var L=[['Microsoft George - English (United Kingdom)','en-GB'],['Google UK English Male','en-GB'],['Microsoft Ryan Online (Natural) - English (United Kingdom)','en-GB'],['Microsoft Guy Online (Natural) - English (United States)','en-US'],['Google Deutsch','de-DE']].map(function(x){return{name:x[0],voiceURI:x[0],lang:x[1]}});window.SAID=[];window.PLAYED=0;(function(){var P=window.AudioBufferSourceNode.prototype,s=P.start;P.start=function(){window.PLAYED++;return s.apply(this,arguments)}})();
window.SpeechSynthesisUtterance=function(t){this.text=t};var syn={speaking:false,pending:false,getVoices:function(){return L},cancel:function(){},resume:function(){},speak:function(u){window.SAID.push([u.voice&&u.voice.name,u.text]);if(u.onstart)u.onstart()}};Object.defineProperty(window,'speechSynthesis',{value:syn,configurable:true});})();"""
fails = 0
def ok(c, w):
    global fails; print(('PASS ' if c else 'FAIL ') + w); fails += 0 if c else 1
async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); errs = []
        tv = await (await br.new_context(viewport={'width': 1280, 'height': 720})).new_page(); await tv.add_init_script(FAKE); tv.on('pageerror', lambda e: errs.append(str(e)))
        await tv.goto('http://localhost:8080/?relay=localhost:8888'); await tv.click('[data-a=tv]'); await tv.wait_for_selector('#ovb'); await tv.keyboard.press('Enter'); await tv.wait_for_selector('.hoststep')
        room = await tv.evaluate("location.search.match(/screen=([A-Z]+)/)[1]"); key = (await tv.inner_text('.lobby .qr .url b')).strip()
        p = await (await br.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True)).new_page(); await p.add_init_script(FAKE); p.on('pageerror', lambda e: errs.append(str(e)))
        await p.goto('http://localhost:8080/?r=%s&relay=localhost:8888&h=%s' % (room, key)); await p.fill('#nm', 'James'); await p.click('[data-a=join]'); await asyncio.sleep(1.5)
        said = await tv.evaluate('SAID'); ok(not said and await tv.evaluate('PLAYED') > 0, 'the recorded butler speaks, not the browser')
        await asyncio.sleep(.5); await p.click('.bossbar [data-a=c_menu]'); await asyncio.sleep(.5); ok('Ace the butler' in await p.inner_text('.sheet'), 'the phone shows the butler is on'); await p.click('[data-a=c_voice][data-v="1"]'); await asyncio.sleep(1.2); said = await tv.evaluate('SAID'); await p.locator('.sheet [data-a=c_menu]').last.click(); await asyncio.sleep(.5)
        ok(said and 'Ryan' in said[-1][0], 'the next choice is the best browser voice')
        await p.click('.bossbar [data-a=c_menu]'); await asyncio.sleep(.5); ok('Ryan' in await p.inner_text('.sheet'), 'the phone shows which voice is on')
        n = len(said); await p.click('[data-a=c_voice][data-v="1"]'); await asyncio.sleep(1.2); said = await tv.evaluate('SAID'); ok(len(said) > n and 'Guy' in said[-1][0], 'Next voice: the TV switched and spoke (%s)' % said[-1][0])
        ok('Guy' in await p.inner_text('.sheet'), 'the phone shows the new voice'); await p.locator('[data-a=c_voice]').first.scroll_into_view_if_needed(); await p.screenshot(path='test/shots/voice_phone.png')
        await asyncio.sleep(.6); await p.click('[data-a=c_voice][data-v="-1"]'); await asyncio.sleep(1.2); ok('Ryan' in (await tv.evaluate('SAID'))[-1][0], 'Previous voice goes back')
        n1 = await p.evaluate('PLAYED'); await p.click('[data-a=p_voice]'); await asyncio.sleep(2.5); ok(await p.evaluate('PLAYED') > n1, 'the butler can speak from the phone'); await p.click('[data-a=c_voice][data-v="1"]'); await asyncio.sleep(.8); ok('Ryan' in (await p.evaluate('SAID'))[-1][0], 'Ace can speak from the phone'); await p.click('[data-a=c_voice][data-v="1"]'); await asyncio.sleep(.6); ok('Guy' in (await p.evaluate('SAID'))[-1][0], 'and the phone voice changes too')
        await p.locator('.sheet [data-a=c_menu]').last.click(); await asyncio.sleep(.6); n = len(await tv.evaluate('SAID')); await p.click('[data-a=c_play][data-v=zoom]'); await asyncio.sleep(1.2); part = (await tv.evaluate('SAID'))[n:]
        ok(len(part) > 3 and max(len(x[1]) for x in part) < 230, 'the long rules are spoken in %d short pieces' % len(part)); ok(not errs, 'no page errors ' + str(errs[:3])); await br.close()
    sys.exit(1 if fails else 0)
asyncio.run(main())
