"""Phone layout test: sideways play, overlays and the keyboard. Offline only: needs `python -m http.server 8123` in the
project folder and Playwright (python). Run: python tests/mobile.test.py"""
from playwright.sync_api import sync_playwright
B = "http://localhost:8123/index.html"; ok = fail = 0
def check(name, cond, extra=""):
    global ok, fail
    if cond: ok += 1; print("  ✓", name)
    else: fail += 1; print("  ✗", name, extra)
rect = lambda pg, sel: pg.evaluate(f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)}})()")
with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    for name, vw, vh, kb in [("upright phone", 390, 844, 300), ("landscape phone", 844, 390, 190)]:
        print(f"\n{name} {vw}x{vh}")
        ctx = br.new_context(viewport={"width": vw, "height": vh}, is_mobile=True, has_touch=True); pg = ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.goto(B); pg.evaluate("tut()"); pg.wait_for_timeout(300)
        rot = vw < vh
        check("sideways play only on an upright phone", pg.evaluate("document.body.classList.contains('rot')") == rot)
        check("game and overlay layer share one frame", rect(pg, "#s-game") == rect(pg, "#gl"))
        check("names sit on top around a vs", pg.evaluate("$('.gtop').innerText.replace(/\\s+/g,' ')").lower().count("vs") == 1 and ((rect(pg, ".gtop")[0] > rect(pg, "#gb")[0]) if rot else (rect(pg, ".gtop")[1] < rect(pg, "#gb")[1])))
        check("turn indicator and moves list live in the right-hand column", pg.evaluate("$('#gstat').innerText.length > 0 && $('.gside').contains($('#gstat')) && $('.gside').contains($('#mvl'))"))
        gb, sd = rect(pg, "#gb"), rect(pg, ".gside")
        check("board is on the left, the column on its right", (sd[1] > gb[1] + gb[3] - 2 if rot else sd[0] > gb[0] + gb[2] - 2), (gb, sd))
        b0 = rect(pg, "#bsvg svg"); pg.evaluate("document.querySelector('#gb polygon[data-i=\"24\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); pg.wait_for_timeout(1500)
        check("board does not move after a move", rect(pg, "#bsvg svg") == b0, (b0, rect(pg, "#bsvg svg")))
        pg.evaluate("gmenu()"); r = rect(pg, "#gm")
        check("menu opens inside the game's orientation", (r[0] == 0 and r[3] <= 400) if rot else (r[0] + r[2] == vw and r[3] == vh), r)
        pg.evaluate("gmenu(false);askResign()"); check("resign asks with the in-app dialog", pg.evaluate("$('#dlg').classList.contains('on')"))
        pg.evaluate("askClose()"); pg.evaluate("sheet()"); g0 = rect(pg, "#s-game")
        pg.evaluate("document.fullscreenElement&&document.exitFullscreen()"); pg.wait_for_timeout(300)
        pg.focus("#msg"); pg.set_viewport_size({"width": vw, "height": vh - kb}); pg.wait_for_timeout(300)
        check("keyboard does not resize the game", rect(pg, "#s-game") == g0, rect(pg, "#s-game"))
        r = pg.evaluate("(()=>{const r=document.querySelector('#msg').getBoundingClientRect();return r.bottom})()") if not rot else 0
        check("chat input stays above the keyboard", rot or r <= vh - kb, r)
        if rot: check("chat sheet sits at the top of the phone, away from the keyboard", rect(pg, "#gs")[1] == 0 and rect(pg, "#gs")[3] < vh - kb)
        ctx.close()
    pg2 = br.new_context(viewport={"width": 900, "height": 500}).new_page(); pg2.goto(B)
    pg2.click("#np button"); pg2.wait_for_timeout(300)
    check("name chip opens a small floating card, not a screen", pg2.evaluate("$('#pf').classList.contains('on') && $('#pf .pf').offsetWidth <= 340 && !document.getElementById('s-profile')"))
    check("card shows level and the avatar", pg2.evaluate("/Level \\d+/.test($('#pf').innerText) && !!$('#pf img.av')"))
    pg2.keyboard.press("Escape"); check("Escape closes the card", pg2.evaluate("!$('#pf').classList.contains('on')"))
    pg2.evaluate("pfEdit()"); check("edit mode offers the whole gallery (232) and no upload", pg2.evaluate("document.querySelectorAll('#pf [data-a]').length") == 232 and pg2.evaluate("!document.querySelector('#pf input[type=file]')"))
    check("flag shows the country name on hover", pg2.evaluate("(()=>{const d=document.createElement('div');d.innerHTML=flag('Pakistan');return d.firstChild.title==='Pakistan' && d.firstChild.textContent.length>0 && flag('Nowhere')===''})()"))

    # ---- online screens (fake server state, no backend needed) ----
    SETUP = """(()=>{API.ok=true;API.user={id:'u1',name:'Ayesha',kind:'google',games:3,wins:1,rating:1500};API.call=async()=>({rows:[],top:[]});Net.lobby={};Net.live=true;Net.online=7;
      Net.rooms=[{id:'r1',code:'AB2CD3',host:'Kenji',hcc:'Japan',n:11,tm:30,rk:1,players:1,phase:'lobby',spec:0},{id:'r2',priv:1,host:'Sara',hcc:'UK',n:9,tm:0,rk:0,players:1,phase:'lobby',spec:0}];
      Net.tab='lobbies';show('online');onl()})()"""
    ROOM = """(seat,o)=>{Net.room='K7QP92';RS={you:{seat},room:{code:'K7QP92',phase:'lobby',public:1,rk:0,spec:0,s:{n:11,tm:30,swp:1},seats:[{uid:'u1',name:'Ayesha',cc:'Pakistan',av:'a5',online:true,kind:'google',rating:1500,ready:true},o]}};Net.leave=()=>{Net.room=null;RS=null};Net.refresh=()=>onl();onl()}"""
    pg3 = br.new_context(viewport={"width": 1000, "height": 600}).new_page(); pg3.goto(B); pg3.evaluate(SETUP)
    pg3.evaluate("document.querySelector('[onclick*=\"mpForm(true)\"]').click()")
    pg3.evaluate("mpTab('board')")
    check("Leaderboard tab keeps the Play panel (and an open Create form)", pg3.evaluate("!!document.querySelector('aside.mp-side') && !!document.querySelector('.mp-form') && document.querySelector('#mp-main').innerText.length > 0"))
    pg3.evaluate("mpTab('lobbies');mpForm(false)")
    check("Play panel is a separate column from the tabs", pg3.evaluate("(()=>{const a=document.querySelector('aside.mp-side').getBoundingClientRect(),m=document.querySelector('.mp-main').getBoundingClientRect();return a.left >= m.right - 2 && !document.querySelector('.mp-main').contains(document.querySelector('aside.mp-side'))})()"))
    pg3.evaluate("(" + ROOM + ")(1,{uid:'u2',name:'Kenji',cc:'Japan',av:'a40',online:true,kind:'guest',rating:0,ready:false})")
    pg3.evaluate("RS.room.seats=[RS.room.seats[1],RS.room.seats[0]];RS.room.seats[1].ready=false;onl()")
    check("guest sees an I'm ready button in the bottom action bar", pg3.evaluate("/ready/i.test(document.querySelector('.rv-act .rv-go').innerText)"))
    pg3.evaluate("roomsDrawer(true)")
    check("rooms icon opens the full lobbies list in a window", pg3.evaluate("document.querySelectorAll('#rooms tbody tr[data-c]').length === 2 && !!document.querySelector('#rooms thead th')"))
    pg3.keyboard.press("Escape"); check("Escape closes the lobbies window", pg3.evaluate("!$('#rooms').classList.contains('on')"))
    pg3.click("#bk"); pg3.wait_for_timeout(200)
    check("Back from a waiting room lands on the lobbies", pg3.evaluate("!document.querySelector('#rv') && !!document.querySelector('#mp-lt.on')"))
    br.close()
print(f"\n{ok} passed, {fail} failed, page errors: {errs}"); raise SystemExit(1 if fail or errs else 0)
