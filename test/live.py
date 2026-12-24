"""Live Ace end to end: one TV and three phones, a pretend joke writer, the real voice service on this machine (port 8099)."""
import asyncio, sys, re, json, urllib.request
from playwright.async_api import async_playwright
HOST = sys.argv[1]; fails = 0
SPY = """window.PLAYED=[];(function(){var P=(window.AudioBufferSourceNode||{}).prototype;if(!P)return;var s=P.start;P.start=function(a,b,c){window.PLAYED.push([a,c,Date.now()]);return s.apply(this,arguments)}})();"""
def ok(c, w):
    global fails; print(('PASS ' if c else 'FAIL ') + w, flush=True); fails += 0 if c else 1
async def main():
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required']); errs = []; calls = []
        async def ctx(**k):
            c = await br.new_context(**k); await c.add_init_script(SPY)
            async def fwd(route):
                r = route.request; u = r.url.replace('https://' + HOST, 'http://127.0.0.1:8099')
                def go():
                    q = urllib.request.Request(u, data=r.post_data_buffer, method=r.method, headers={'Origin': 'http://localhost:8080', 'Content-Type': 'text/plain'})
                    try:
                        with urllib.request.urlopen(q, timeout=60) as f: return f.status, f.read(), f.headers.get('Content-Type')
                    except urllib.error.HTTPError as e: return e.code, e.read(), 'application/json'
                s, b, t = await asyncio.to_thread(go); calls.append((re.sub(r'\?.*', '', r.url.split(HOST)[1]), s)); await route.fulfill(status=s, body=b, headers={'Content-Type': t, 'Access-Control-Allow-Origin': 'http://localhost:8080'})
            await c.route('https://' + HOST + '/**', fwd); return c
        tv = await (await ctx(viewport={'width': 1280, 'height': 720})).new_page(); tv.on('pageerror', lambda e: errs.append('TV ' + str(e)))
        await tv.goto('http://localhost:8080/?relay=localhost:8888'); await tv.click('[data-a=tv]'); await tv.wait_for_selector('#ovb'); await tv.keyboard.press('Enter'); await tv.wait_for_selector('.hoststep')
        room = await tv.evaluate("location.search.match(/screen=([A-Z]+)/)[1]"); key = (await tv.inner_text('.lobby .qr .url b')).strip(); ph = []
        S = lambda: tv.evaluate('JSON.parse(JSON.stringify(RCS))')
        for i, n in enumerate(['James', 'Leo', 'Mia', 'Xyzzo']):
            p = await (await ctx(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True)).new_page(); p.on('pageerror', lambda e, n=n: errs.append(n + ' ' + str(e)))
            if i == 0: await p.goto('http://localhost:8080/?ace=' + HOST)
            await p.goto('http://localhost:8080/?r=%s&relay=localhost:8888%s' % (room, '&h=' + key if i == 0 else '')); await p.fill('#nm', n); await p.click('[data-a=join]'); ph.append(p); await asyncio.sleep(.7)
        J = ph[0]; await asyncio.sleep(1); ok(len(await tv.evaluate('PLAYED')) > 2, 'the recorded butler speaks'); ok((await S())['lv']['st'] == 'off', 'live Ace starts off')
        await J.click('.bossbar [data-a=c_menu]'); await J.wait_for_selector('#acepin'); await J.locator('#acepin').scroll_into_view_if_needed(); await J.screenshot(path='test/shots/live_pin.png')
        ok(not await ph[1].query_selector('.bossbar'), 'other players have no switch for it')
        await J.fill('#acepin', '24681012'); await J.click('[data-a=ace_on]')
        for _ in range(60):
            if (await S())['lv']['st'] == 'on': break
            await asyncio.sleep(.5)
        ok((await S())['lv']['st'] == 'on', 'the PIN switched him on'); await asyncio.sleep(1); await J.screenshot(path='test/shots/live_on.png'); await asyncio.sleep(12)
        ok(await tv.evaluate("RC.host.knows('Xyzzo')"), 'an unusual name was learned')
        await J.locator('.sheet [data-a=c_menu]').last.click(); await asyncio.sleep(.7)
        async def nxt(): await asyncio.sleep(1.1); await J.click('.bossbar [data-a=c_next]'); await asyncio.sleep(.8)
        await J.click('[data-a=c_play][data-v=vote]'); await asyncio.sleep(4); ok(('/joke', 200) in calls, 'he greets the room by name'); await nxt()
        n0 = len([c for c in calls if c[0] == '/joke'])
        for i, p in enumerate(ph): await asyncio.sleep(.6); await p.locator('#pbody [data-a=vote]').nth(i).click()
        await asyncio.sleep(.6); st = await S(); ok(st['phase'] == 'vote_reveal', 'everybody answered'); d0 = st['deadline'] - st['now']; P0 = await tv.evaluate('PLAYED.length'); t0 = await tv.evaluate('Date.now()')
        await asyncio.sleep(7); ok(len([c for c in calls if c[0] == '/joke']) == n0 + 1, 'one report went out'); parts = [c for c in calls if c[0] == '/part']; ok(parts and all(c[1] == 200 for c in parts), 'the rest of the joke arrived in %d pieces' % len(parts))
        pl = (await tv.evaluate('PLAYED'))[P0:]; gaps = [round(b[0] - a[0] - a[1], 2) for a, b in zip(pl, pl[1:])]; print('   pieces', len(pl), 'gaps', gaps); ok(all(g > -0.02 for g in gaps), 'nothing talks over itself'); ok(max(gaps or [9]) < 4, 'longest silence %.1f s' % max(gaps or [9]))
        for _ in range(60):
            st = await S()
            if st['phase'] == 'standings': break
            await asyncio.sleep(.5)
        ok(st['phase'] == 'standings', 'then the leaderboard'); await asyncio.sleep(1.5); n1 = len([c for c in calls if c[0] == '/joke']); ok(n1 == n0 + 1, 'the leaderboard joke was already waiting'); ok(await tv.evaluate('RC.host.left()') > 0, 'and he is saying it')
        req = open('/tmp/ai_req.txt').read().split('=====')[-2]; print(req)
        # Know Your Family
        await J.click('.bossbar [data-a=c_switch]'); await asyncio.sleep(.3); await J.click('.bossbar [data-a=c_switch]'); await asyncio.sleep(1.2); await J.click('[data-a=c_play][data-v=fam]'); await asyncio.sleep(1); await nxt()
        for p in ph[:2]: await p.fill('#pbody textarea, #pbody input[type=text], #famin', 'I have travelled to 100 countries'); await p.locator('#pbody [data-a=fam], #pbody [data-a=famin], #pbody .pbtn').last.click(); await asyncio.sleep(.5)
        await asyncio.sleep(2.5); await nxt(); st = await S(); print('  ', st['phase'], st.get('fq') and st['fq']['o']); ok(st['phase'] == 'fam_q' and 'I speak four languages.' in st['fq']['o'], 'the false facts fit the true one'); await tv.screenshot(path='test/shots/live_fam.png')
        bad = [c for c in calls if c[1] != 200]; ok(not bad, 'every call worked %s' % bad[:3]); ok(HOST not in json.dumps(await S()), 'the address is not in what the TV broadcasts'); ok(not errs, 'no page errors ' + str(errs[:3])); await br.close()
    print('ALL PASSED' if not fails else '%d FAILED' % fails); sys.exit(1 if fails else 0)
asyncio.run(main())
