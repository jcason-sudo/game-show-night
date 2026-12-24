"""A full family: one TV and 15 phones. James owns the night; Leo hammers his buzzer. Checks what each person sees, and saves pictures."""
import asyncio, sys
from playwright.async_api import async_playwright
BASE = 'http://localhost:8080/'; RELAY = 'relay=localhost:8888'
NAMES = ['James', 'Michelle', 'John', 'Leo', 'Mia', 'Grandma Carmen', 'Dad', 'William', 'Dani', 'Bruno', 'Ana', 'Sofia', 'Uncle Bob', 'Billy', 'Christopher J']
fails = []
def ok(c, what):
    print(('PASS ' if c else 'FAIL ') + what, flush=True)
    if not c: fails.append(what)
async def main():
    errors = []; shot = 'test/shots/p15_'
    async with async_playwright() as pw:
        br = await pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        tv = await (await br.new_context(viewport={'width': 1920, 'height': 1080})).new_page()
        tv.on('pageerror', lambda e: errors.append('TV: ' + str(e)))
        await tv.goto(BASE + '?' + RELAY); await tv.click('[data-a=tv]'); await tv.wait_for_selector('#ovb'); await asyncio.sleep(.6)
        await tv.screenshot(path=shot + 'tv_00_open.png')
        room = await tv.evaluate("location.search.match(/screen=([A-Z]+)/)[1]")
        await tv.keyboard.press('Enter'); await tv.wait_for_selector('.hoststep'); await asyncio.sleep(3); await tv.screenshot(path=shot + 'tv_01_host.png')
        key = (await tv.inner_text('.lobby .qr .url b')).strip()
        async def S(): return await tv.evaluate("JSON.parse(JSON.stringify(window.RCS))")
        ph = []
        for i, n in enumerate(NAMES):
            p = await (await br.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=True)).new_page()
            await p.add_init_script("""window.SpeechRecognition=window.webkitSpeechRecognition=function(){var r=this;r.abort=function(){};r.start=function(){setTimeout(function(){var L=RC.content.phrases,m=RCS.ph.mask.join(''),ans='';L.forEach(function(x){var t=x.p||x[0]||x.t||x.text;if(!t)return;if(t.length===m.length&&t.toUpperCase().replace(/[A-Z]/g,'#')===m.toUpperCase().replace(/[A-Z_]/g,'#')&&(x.h||x[1]||x.hint)===RCS.ph.hint)ans=t;});var a=[{transcript:'completely wrong words'},{transcript:ans.toLowerCase()}];a.isFinal=true;r.onresult({results:[a]});r.onend();},400)}};""")
            p.on('pageerror', lambda e, n=n: errors.append(n + ': ' + str(e)))
            await p.goto(BASE + '?r=' + room + '&' + RELAY + '&pid=u' + str(i) + ('&h=' + key if i == 0 else ''))
            await p.wait_for_selector('#nm'); await p.fill('#nm', n)
            await p.click('[data-a=av][data-v="%d"]' % (i % 10)); await p.click('[data-a=col][data-v="%d"]' % ((i * 3) % 8))
            if i == 1:
                ok(await p.input_value('#nm') == n, 'the name stays while picking a character'); await p.screenshot(path=shot + 'ph_01_join.png', full_page=True)
            await p.click('[data-a=join]'); ph.append(p)
        await asyncio.sleep(2); st = await S(); ok(len(st['order']) == 15, '15 people joined'); ok(st['boss'] == 'u0', 'James is the owner')
        bars = [await p.query_selector('.bossbar') for p in ph[1:]]; ok(not any(bars), 'nobody else has owner controls')
        await asyncio.sleep(2.5); await tv.screenshot(path=shot + 'tv_02_lobby.png'); await ph[1].screenshot(path=shot + 'ph_02_in.png'); await ph[0].screenshot(path=shot + 'ph_03_owner.png', full_page=True)
        J = ph[0]
        async def tap(p, sel, w=.8): await p.click(sel); await asyncio.sleep(w)
        async def nxt():
            await asyncio.sleep(1.0); await J.click('.bossbar [data-a=c_next]'); await asyncio.sleep(.9)
        # teams, then back; running order
        await tap(J, '[data-a=c_nteams][data-v="3"]'); await asyncio.sleep(1.5); await tv.screenshot(path=shot + 'tv_03_teams.png'); await tap(J, '[data-a=c_solo]')
        await tap(J, '[data-a=c_q][data-v="add,num"]'); await tap(J, '[data-a=c_q][data-v="add,zoom"]'); await tap(J, '[data-a=c_q][data-v="up,zoom"]')
        st = await S(); ok(st['queue'] == ['zoom', 'num'], 'owner lined up two games and moved one up')
        await J.screenshot(path=shot + 'ph_04_order.png')
        await tap(J, '#pbody > [data-a=c_play]', 1.5); st = await S(); ok(st['phase'] == 'intro' and st['cur'] == 'zoom', 'owner started the first game in line')
        await tv.screenshot(path=shot + 'tv_04_intro.png'); await ph[1].screenshot(path=shot + 'ph_05_intro.png', full_page=True); print('  example read-out allows %d s' % (st['intro']['ms'] / 1000))
        await nxt(); st = await S(); ok(st['phase'] == 'zoom_q', 'picture 1 is up')
        # Leo hammers the button through the red light and into green
        leo = ph[3]; before = st['players']['u3']['pts']
        async def hammer():
            for _ in range(60):
                b = await leo.query_selector('[data-a=buzz],[data-a=mash]')
                if not b: break
                try: await b.tap(timeout=400)
                except Exception: pass
                await asyncio.sleep(.12)
        h = asyncio.create_task(hammer()); await asyncio.sleep(1.6); await leo.screenshot(path=shot + 'ph_06_hammer.png'); await tv.screenshot(path=shot + 'tv_05_zoom_start.png')
        await ph[4].wait_for_selector('.buzz.isopen', timeout=15000); await ph[4].screenshot(path=shot + 'ph_07_green.png')
        for i in (4, 5, 7): await ph[i].tap('[data-a=buzz]')
        await asyncio.sleep(1.7); st = await S(); ok(st['phase'] == 'zoom_ans' and st['turn'] in ('u4', 'u5', 'u7'), 'a patient player got the floor: ' + st['players'][st['turn'] or 'u0']['n'])
        await h; st = await S(); print('  Leo lost', before - st['players']['u3']['pts'], 'points, floor:', st['turn'])
        ok(st['turn'] != 'u3', 'the button-hammerer did not')
        t1 = st['turn']; T = ph[int(t1[1:])]
        await tv.screenshot(path=shot + 'tv_06_vote.png'); await T.screenshot(path=shot + 'ph_08_vote.png')
        late = ph[9]; await late.screenshot(path=shot + 'ph_09_getinline.png'); await late.click('[data-a=line]'); await asyncio.sleep(1.2); st = await S(); ok('u9' in st['line'], 'Bruno got in line while somebody else was voting'); await late.screenshot(path=shot + 'ph_10_inline.png')
        right = await tv.evaluate("0")
        # wrong vote -> next person, fresh clock. (The right answer is private, so find it through the TV's own saved state.)
        async def answer(): return await tv.evaluate("(function(){for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k.indexOf('rc_host_')===0){return JSON.parse(localStorage.getItem(k)).P.cur.a}}})()")
        a = await answer(); wrong = [o for o in st['opts'] if o['i'] != a][0]['i']
        if st['phase'] == 'zoom_ans' and st['turn'] == t1: await T.click('[data-a=ans][data-v="%d"]' % wrong)
        await asyncio.sleep(1.2); st = await S(); ok(st['phase'] == 'zoom_ans' and st['turn'] != t1, 'wrong vote: the floor went to ' + st['players'][st['turn'] or 'u0']['n']); left = (st['deadline'] - st['now']) / 1000; ok(left > 9, 'with a fresh clock (%.0f s left)' % left)
        await tv.screenshot(path=shot + 'tv_07_next.png'); await T.screenshot(path=shot + 'ph_11_hadgo.png')
        await ph[int(st['turn'][1:])].click('[data-a=ans][data-v="%d"]' % (await answer())); await asyncio.sleep(3); st = await S(); ok(st['phase'] == 'zoom_reveal', 'right vote ends the picture'); await tv.screenshot(path=shot + 'tv_08_reveal.png')
        await nxt(); await asyncio.sleep(.4); st = await S(); ok(st['phase'] == 'standings', 'the leaderboard comes after the picture'); await tv.screenshot(path=shot + 'tv_08b_board.png'); await ph[1].screenshot(path=shot + 'ph_11b_board.png'); print('  Ace:', st['say']['text']); await nxt(); st = await S(); modes = [st['z']['mode']]
        # how the picture opens up
        import time
        for sec in (2, 9, 16, 24, 32, 41):
            w = st['zt0'] / 1000 + sec - time.time()
            if w > 0: await asyncio.sleep(w)
            await tv.screenshot(path=shot + 'z_%s_%02d.png' % (modes[0], sec))
        await J.click('.bossbar [data-a=c_menu]'); await asyncio.sleep(.5); await J.screenshot(path=shot + 'ph_12_controls.png', full_page=True); await tap(J, '.sheet [data-a=c_tomenu]'); st = await S(); ok(st['phase'] == 'menu', 'owner stopped the game half way'); await tv.screenshot(path=shot + 'tv_09_menu.png')
        # everybody votes
        await tap(J, '[data-a=c_play][data-v=vote]', 1.2); await tv.screenshot(path=shot + 'tv_12_intro_vote.png'); await nxt(); await ph[1].screenshot(path=shot + 'ph_15_q.png'); await tv.screenshot(path=shot + 'tv_13_vote.png')
        for i, p in enumerate(ph): await p.click('[data-a=vote][data-v="%d"]' % (i % 4))
        await asyncio.sleep(1.5); st = await S(); ok(st['phase'] == 'vote_reveal', 'all 15 answers counted'); await tv.screenshot(path=shot + 'tv_14_votereveal.png'); await ph[2].screenshot(path=shot + 'ph_16_reveal.png'); print('  Ace:', st['say']['text'])
        await J.click('.bossbar [data-a=c_menu]'); await asyncio.sleep(.4); await tap(J, '.sheet [data-a=c_tomenu]')
        for g, n in (('zoom', '30'), ('likely', '20'), ('feud', '21'), ('phrase', '22'), ('board', '23'), ('num', '24'), ('crillion', '25'), ('scramble', '26'), ('fam', '27'), ('tf', '28'), ('decade', '29')):
            await tap(J, '[data-a=c_play][data-v=%s]' % g, 1.2); await tv.screenshot(path=shot + 'tv_%s_%s_intro.png' % (n, g)); await nxt(); await tv.screenshot(path=shot + 'tv_%s_%s.png' % (n, g)); await ph[1].screenshot(path=shot + 'ph_%s_%s.png' % (n, g))
            if g == 'feud':
                for i, p in enumerate(ph):
                    order = [(i * 3 + x) % 8 for x in range(5)] if i else [0, 1, 2, 3, 4]
                    for x in order: await p.click('[data-a=fpick][data-v="%d"]' % x)
                    if i == 1: await p.screenshot(path=shot + 'ph_21_feud_vote.png', full_page=True)
                    if i == 9: await tv.screenshot(path=shot + 'tv_21_feud_vote.png')
                    await p.click('[data-a=flock]')
                await asyncio.sleep(1.5); st = await S(); ok(st['phase'] == 'feud_reveal' and len(st['f']['rows']) == 15, 'Survey Says: all 15 voted, best ballot: ' + st['rv']['who'])
                await asyncio.sleep(7.5); await tv.screenshot(path=shot + 'tv_21_feud_reveal.png'); await ph[1].screenshot(path=shot + 'ph_21_feud_reveal.png'); print('  Ace:', st['say']['text'])
            if g == 'phrase':
                await ph[3].click('[data-a=buzz]'); await ph[3].wait_for_selector('#micb'); await asyncio.sleep(.5); await ph[3].click('#micb'); await asyncio.sleep(1.2)
                ok(len(await ph[3].input_value('#solve')) > 3, 'Phrase Fever: the spoken phrase lands in the box: ' + await ph[3].input_value('#solve')); await ph[3].screenshot(path=shot + 'ph_22_mic.png')
                await ph[3].click('[data-a=solve]'); await asyncio.sleep(1.5); st = await S(); ok(st['phase'] == 'phrase_reveal', 'and it solves the puzzle, even with the wrong word heard first')
            ov = await tv.evaluate("(function(){var s=document.getElementById('stage');return s.scrollHeight-s.clientHeight})()"); ok(ov <= 4, g + ' fits on the TV (over by %d px)' % ov)
            await J.click('.bossbar [data-a=c_menu]'); await asyncio.sleep(.4); await tap(J, '.sheet [data-a=c_tomenu]')
        # the end of a game: skip to it, say yes to more rounds, then no
        await tap(J, '[data-a=c_play][data-v=tf]', 1.2); await nxt()
        for q in range(5):
            for i, p in enumerate(ph): await p.click('[data-a=vote][data-v="%d"]' % ((i + q) % 2 if i != 12 else 1))
            await asyncio.sleep(1.3); await nxt()
            if q < 4: await nxt()
        st = await S(); ok(st['phase'] == 'round_end', 'five rounds, then the scores'); print('  Ace:', st['say']['text']); await tv.screenshot(path=shot + 'tv_39_more.png'); await J.screenshot(path=shot + 'ph_39_more.png')
        await tap(J, '#pbody [data-a=c_more]', 1.2); st = await S(); ok(st['phase'] == 'vote_q' and st['q']['n'] == 1, 'yes: more rounds of the same game'); await asyncio.sleep(1)
        await J.click('.bossbar [data-a=c_switch]'); await asyncio.sleep(.4); await J.click('.bossbar [data-a=c_switch]'); await asyncio.sleep(1); st = await S(); ok(st['phase'] == 'menu', 'Switch game goes back to the list')
        await tap(J, '#pbody [data-a=c_end]', 2); await tv.screenshot(path=shot + 'tv_40_final.png'); await ph[1].screenshot(path=shot + 'ph_40_final.png'); st = await S(); ok(st['phase'] == 'final', 'owner ended the night and showed the winner')
        ok(not errors, 'no page errors ' + str(errors[:4])); await br.close()
    print('FAILED: ' + '; '.join(fails) if fails else 'ALL PASSED'); sys.exit(1 if fails else 0)
asyncio.run(main())
