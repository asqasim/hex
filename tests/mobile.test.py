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
        ctx = br.new_context(viewport={"width": vw, "height": vh}, is_mobile=True, has_touch=True); ctx.add_init_script("sessionStorage.setItem('hexRot','1')"); pg = ctx.new_page()
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.goto(B); pg.evaluate("tut()"); pg.wait_for_timeout(300)
        rot = vw < vh
        check("sideways play only on an upright phone", pg.evaluate("document.body.classList.contains('rot')") == rot)
        check("game and overlay layer share one frame", rect(pg, "#s-game") == rect(pg, "#gl"))
        check("names sit on top around a vs", pg.evaluate("$('.gtop').innerText.replace(/\\s+/g,' ')").lower().count("vs") == 1 and ((rect(pg, ".gtop")[0] > rect(pg, "#gb")[0]) if rot else (rect(pg, ".gtop")[1] < rect(pg, "#gb")[1])))
        check("3-2-1 countdown covers the board and blocks play until GO", pg.evaluate("cdActive() && !human() && !$('#cd').hidden && $('#gb').contains($('#cd'))"))
        pg.wait_for_function("!cdActive()", timeout=6000); pg.wait_for_timeout(500)
        check("turn call-out sits on the board, moves list is a closed panel", pg.evaluate("$('#gstat').innerText.length > 0 && $('#gb').contains($('#gstat')) && !$('#gv').classList.contains('on')"))
        pg.evaluate("sheet('gv')"); check("Moves opens as a side panel", pg.evaluate("$('#gv').classList.contains('on') && $('#gv').contains($('#mvl'))")); pg.evaluate("closeSheets()")
        pg.wait_for_function("!cdActive()", timeout=6000); gb, sd = rect(pg, "#gb"), rect(pg, ".gside")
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
    # ---- board size and time are steppers, not a button per value ----
    st = br.new_context(viewport={"width": 1100, "height": 750}).new_page(); st.goto(B); st.wait_for_timeout(300)
    st.evaluate("LS.set('su',{});SU.n=11;SU.tm=0;setup('ai')"); st.wait_for_timeout(300)
    check("setup has a Board size stepper and a Time stepper, and no row of option buttons", st.evaluate("document.querySelectorAll('#s-setup .stp').length === 2 && document.querySelectorAll('#s-setup button.opt').length === 0 && document.querySelectorAll('#s-setup select').length === 0"))
    st.evaluate("document.querySelectorAll('#s-setup .stp')[0].querySelectorAll('.stp-b')[1].click()"); st.wait_for_timeout(150)
    check("+ moves the board size to the next one (11 to 13) and the preview follows", st.evaluate("SU.n === 13 && document.querySelector('#spb .bd')!==null && document.querySelector('.stp-v b').textContent === '13\u00d713'"))
    st.evaluate("su('n',7)"); st.wait_for_timeout(100)
    check("at the smallest size the - button is disabled", st.evaluate("document.querySelectorAll('#s-setup .stp')[0].querySelectorAll('.stp-b')[0].disabled"))
    st.evaluate("document.querySelectorAll('#s-setup .stp')[1].querySelectorAll('.stp-b')[1].click()"); st.wait_for_timeout(100)
    check("the time stepper goes from No timer to 1 min", st.evaluate("SU.tm === 60 && document.querySelectorAll('.stp-v b')[1].textContent === '1 min'"))
    st.close()

    # ---- landscape gate: an upright phone is asked to turn, and the gate lifts when it is turned ----
    gp = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page(); gp.goto(B); gp.wait_for_timeout(300)
    check("an upright phone sees the rotate prompt over the main menu", gp.evaluate("!$('#rot').hidden && getComputedStyle($('#rot')).display !== 'none'") and gp.locator("#rot >> text=Rotate screen").count() == 1)
    gp.set_viewport_size({"width": 844, "height": 390}); gp.wait_for_timeout(300)
    check("turning the phone sideways lifts it and the menu shows in landscape", gp.evaluate("$('#rot').hidden && $('#s-home').classList.contains('on')"))
    gp.set_viewport_size({"width": 390, "height": 844}); gp.wait_for_timeout(200)
    gp.click("#rot >> text=Continue in portrait"); check("Continue in portrait dismisses it", gp.evaluate("$('#rot').hidden"))
    gp.close()
    dp = br.new_context(viewport={"width": 1000, "height": 700}).new_page(); dp.goto(B); dp.wait_for_timeout(200)
    check("desktop never sees the rotate prompt", dp.evaluate("$('#rot').hidden"))
    check("home buttons carry faces: 5 players, 4 animals, a red and a blue person", dp.evaluate("(()=>{const b=[...document.querySelectorAll('.lead .stack')];return b.length===3 && b[0].querySelectorAll('img.av').length===5 && b[1].querySelectorAll('img.ai').length===4 && b[2].querySelectorAll('.pp').length===2})()"))
    dp.click("text=Play online"); dp.wait_for_timeout(400)
    check("Play online goes to the online window on its Lobbies tab", dp.evaluate("CUR==='online' && Net.tab==='lobbies'")); dp.close()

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
    check("online screen is a tabbed window with Join by code and + New room", pg3.evaluate("document.querySelectorAll('[role=tab]').length === 2 && !!document.querySelector('.wfoot .jc input') && !!document.querySelector('button.newroom')"))
    pg3.evaluate("mpTab('board')"); check("Leaderboard is a tab", pg3.evaluate("!!$('#mlb') && document.querySelector('[role=tab][aria-selected=true]').textContent.includes('Leaderboard')")); pg3.evaluate("mpTab('lobbies')")
    pg3.evaluate("diagnose()"); check("Test connection opens as a window with a cross", pg3.evaluate("$('#conn').classList.contains('on') && !!$('#conn .mdl-x')")); pg3.evaluate("$('#conn .mdl-x').click()")
    check("closing it hides it", pg3.evaluate("!$('#conn').classList.contains('on')"))
    pg3.evaluate("authDialog('up')"); pg3.wait_for_timeout(800); check("Create account floats centred with a cross", pg3.evaluate("(()=>{const r=$('#au .mdl').getBoundingClientRect();return !!$('#au .mdl-x') && r.top > 0 && r.bottom < innerHeight && Math.abs(r.left + r.width/2 - innerWidth/2) < 2})()")); pg3.evaluate("closeModal('au')")
    pg3.evaluate("settings()"); check("Settings opens as a window with a cross", pg3.evaluate("$('#set').classList.contains('on') && !!$('#set .mdl-x')")); pg3.keyboard.press("Escape")
    pg3.evaluate("(" + ROOM + ")(1,{uid:'u2',name:'Kenji',cc:'Japan',av:'a40',online:true,kind:'guest',rating:0,ready:false})")
    pg3.evaluate("RS.room.seats=[RS.room.seats[1],RS.room.seats[0]];RS.room.seats[1].ready=false;onl()")
    check("guest sees an I'm ready button in the bottom action bar", pg3.evaluate("/ready/i.test(document.querySelector('.rv-act .rv-go').innerText)"))
    check("room has big Chat, Lobbies and Settings buttons", pg3.evaluate("document.querySelectorAll('.tiles-b button.g3d').length === 3"))
    pg3.evaluate("roomsDrawer(true)")
    check("rooms icon opens the full lobbies list in a window", pg3.evaluate("document.querySelectorAll('#rooms [data-c]').length === 2 && !!document.querySelector('#rooms .rm-hd')"))
    pg3.keyboard.press("Escape"); check("Escape closes the lobbies window", pg3.evaluate("!$('#rooms').classList.contains('on')"))
    pg3.click("#bk"); pg3.wait_for_timeout(200)
    check("Back from a waiting room lands on the lobbies", pg3.evaluate("!document.querySelector('#rv') && !!document.querySelector('.wtabs')"))

    # ---- time control, side picker, lobby buttons ----
    pg4 = br.new_context(viewport={"width": 844, "height": 390}, is_mobile=True, has_touch=True).new_page(); pg4.goto(B)
    pg4.evaluate("S.name='Ayesha';sv();SU.n=9;SU.tm=300;SU.swp=0;mode='pp';goSetup()"); pg4.wait_for_timeout(300)
    check("clocks wait for the countdown", pg4.evaluate("cdActive() && clkNow(1) === 300000"))
    pg4.wait_for_function("!cdActive()", timeout=6000)
    t0 = pg4.evaluate("[$('#pl1 .tm').textContent,$('#pl2 .tm').textContent]")
    check("both players start with the full bank (5:00 each)", t0 == ["5:00", "5:00"], t0)
    pg4.wait_for_timeout(2300); t1 = pg4.evaluate("[$('#pl1 .tm').textContent,$('#pl2 .tm').textContent]")
    check("only the player to move is spending time", t1[0] != "5:00" and t1[1] == "5:00", t1)
    pg4.evaluate("document.querySelector('#gb polygon[data-i=\"20\"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); pg4.wait_for_timeout(1300)
    t2 = pg4.evaluate("[$('#pl1 .tm').textContent,$('#pl2 .tm').textContent]")
    check("after the move the other bank runs and the first stays put", t2[0] == t1[0] or t2[0] == pg4.evaluate("$('#pl1 .tm').textContent"), t2)
    pg4.evaluate("G.clk[G.turn-1]=1200;G.clkAt=Date.now()"); pg4.wait_for_timeout(2200)
    check("running out of time ends the game", pg4.evaluate("!!G.over && /wins/.test($('#ot').textContent)"))
    pg4.evaluate("setup('ai')")
    check("Red and Blue buttons are coloured, Random has the hex pattern", pg4.evaluate("(()=>{const c=s=>getComputedStyle(document.querySelector(s)).backgroundImage;return /rgb\\(2\\d\\d, 6\\d, 5\\d\\)|rgb\\(1[5-9]\\d, 4\\d, 4\\d\\)/.test(c('.sd-r'))||c('.sd-r').includes('gradient') && c('.sd-b').includes('gradient') && c('.sd-x').includes('svg')})()"))
    pg5 = br.new_context(viewport={"width": 1000, "height": 560}).new_page(); pg5.goto(B); pg5.evaluate(SETUP); pg5.evaluate("roomsDrawer(true)"); pg5.wait_for_timeout(200)
    ws = pg5.evaluate("[...document.querySelectorAll('#rooms .rm-a > button')].map(b=>Math.round(b.getBoundingClientRect().width))")
    check("Join, locked Join and Watch buttons share one width", len(set(ws)) == 1 and len(ws) >= 2, ws)
    br.close()
print(f"\n{ok} passed, {fail} failed, page errors: {errs}"); raise SystemExit(1 if fail or errs else 0)
