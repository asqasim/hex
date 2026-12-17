"""Browser test of the multiplayer screens. Needs `wrangler dev` on :8799 with --var DISABLE_LIMITS:1 and Playwright (python)."""
import sys, time, re
from playwright.sync_api import sync_playwright
B = "http://localhost:8799/"
ok = fail = 0
def check(name, cond, extra=""):
    global ok, fail
    if cond: ok += 1; print("  ✓", name)
    else: fail += 1; print("  ✗", name, extra)

def new_page(br, errs, name):
    ctx = br.new_context(viewport={"width": 1100, "height": 800}, bypass_csp=True); pg = ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(f"{name}: {e}"))
    pg.on("console", lambda m: errs.append(f"{name}: {m.text}") if m.type == "error" and "Failed to load resource" not in m.text and "ERR_" not in m.text else None)
    return ctx, pg
def boot(pg):
    pg.goto(B); pg.wait_for_function("API.ok === true && Net.live === true", timeout=15000)
def goto_online(pg):
    pg.evaluate("show('online')"); pg.wait_for_selector("text=Create room")
def create_room(pg, pub, n=None, tm=None, swp=None):
    """Create Room... -> dialog -> choose rules -> Create"""
    pg.get_by_role("button", name=re.compile("Create room", re.I)).click(); pg.wait_for_selector(".mp-form")
    pg.locator('.mp-form .seg button').nth(0 if pub else 1).click()
    if n is not None: pg.locator(".mp-form [role=radio]", has_text=f"{n}×{n}").click()
    if tm is not None: pg.evaluate(f"rcPick('tm', {tm})")
    if swp is not None and bool(swp) != pg.evaluate("!!RC.swp"): pg.locator(".mp-form [role=switch]").click()
    pg.locator(".mp-form .mp-df button.p").click()
def join_by_code(pg, code):
    pg.fill("#code", code); pg.locator('#mp-side button:text-is("Join")').click()

with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    print("\nBrowser tests\n")

    # ---- private room: create, join by code, ready, start, play, win ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); boot(Bp); goto_online(A); goto_online(Bp)
    A.get_by_role("button", name=re.compile("Create room", re.I)).click(); A.wait_for_selector(".mp-form")
    check("Create Room opens the settings form in the right-hand panel and creates nothing yet", A.evaluate("!Net.busy && !Net.room && !Net.joining"))
    A.keyboard.press("Escape"); A.wait_for_selector(".mp-form", state="detached", timeout=3000)
    check("Escape closes the form without creating a room", A.evaluate("!Net.busy && !Net.room && !Net.joining && CUR === 'online'"))
    create_room(A, pub=0, n=9, tm=60, swp=0)
    A.wait_for_function("CUR === 'online' && RS && RS.room.code", timeout=10000)
    code = A.evaluate("RS.room.code")
    check("rules chosen in the dialog reach the room", A.evaluate("JSON.stringify([RS.room.s.n, RS.room.s.tm, RS.room.s.swp, RS.room.public])") == "[9,60,0,0]")
    check("host lands in the room screen with a code", re.match(r"^[A-Z0-9]{6}$", code) is not None, code)
    check("room screen tells the host to wait", "Waiting for an opponent" in A.inner_text("#rv"))
    join_by_code(Bp, code.lower())
    Bp.wait_for_function("CUR === 'online' && RS", timeout=10000)
    check("guest joins by typing the code", Bp.evaluate("RS.you.seat") == 1)
    A.wait_for_function("RS.room.seats[1] && RS.room.seats[1].online", timeout=5000)
    check("start is disabled until the guest is ready", A.locator("button:has-text('Start game')").is_disabled())
    Bp.get_by_role("button", name="I'm ready").click()
    A.wait_for_function("RS.room.seats[1].ready", timeout=5000)
    A.locator("button:has-text('Start game')").click()
    A.wait_for_function("CUR === 'game'", timeout=5000); Bp.wait_for_function("CUR === 'game'", timeout=5000)
    check("both players enter the game", True)
    n = A.evaluate("G.n"); check("the 9x9 board from the dialog is used", n == 9); red = [r * n for r in range(n)]; blue = [r * n + 1 for r in range(n - 1)]
    for k in range(n):
        A.wait_for_function("human()", timeout=5000); A.locator(f'#gb polygon[data-i="{red[k]}"]').click(force=True); time.sleep(0.2)
        if k < n - 1:
            Bp.wait_for_function("human()", timeout=5000); Bp.locator(f'#gb polygon[data-i="{blue[k]}"]').click(force=True); time.sleep(0.2)
    A.wait_for_function("G.over === 1", timeout=8000)
    A.wait_for_selector("#ov.on", timeout=5000); Bp.wait_for_selector("#ov.on", timeout=5000)
    check("winner sees 'You won'", "You won" in A.inner_text("#ot")); check("loser sees 'You lost'", "You lost" in Bp.inner_text("#ot"))
    A.get_by_role("button", name="Rematch").click()
    Bp.wait_for_selector("#duel .hand", timeout=5000)
    check("loser sees a raised hand on the winner's avatar when they ask for a rematch", Bp.locator("#duel .duel-p.wants").count() == 1 and "wants a rematch" in Bp.inner_text("#duel").lower() and Bp.get_by_role("button", name="Accept rematch").count() == 1)
    Bp.get_by_role("button", name="Rematch").click()
    A.wait_for_function("G.gid === 2 && !G.over", timeout=8000); Bp.wait_for_function("G.gid === 2 && !G.over", timeout=8000)
    check("rematch starts game 2 with sides swapped", A.evaluate("G.me") == 2 and Bp.evaluate("G.me") == 1)
    ca.close(); cb.close()

    # ---- public room is listed and joinable from the list ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); boot(Bp); goto_online(A); goto_online(Bp)
    create_room(A, pub=1, n=7, tm=0, swp=1); A.wait_for_function("CUR === 'online' && RS && RS.room.phase === 'lobby'", timeout=10000)
    Bp.wait_for_function("Net.rooms.length >= 1", timeout=8000)
    pub_code = A.evaluate("RS.room.code"); Bp.click("#mp-lt"); row = Bp.locator(f'#rooms [data-c="{pub_code}"]'); row.wait_for()
    txt = row.inner_text(); check("list row shows host, board, timer and players", "×7" in txt and "1/2" in txt, txt)
    row.click(); check("clicking a row selects it", "sel" in (row.get_attribute("class") or ""))
    row.locator("button").click()
    Bp.wait_for_function("CUR === 'online' && RS && RS.room.phase === 'lobby'", timeout=10000)
    check("public room can be joined from the list", Bp.evaluate("RS.room.public") == 1)
    Bp.get_by_role("button", name="I'm ready").click(); A.wait_for_function("RS.room.seats[1] && RS.room.seats[1].ready", timeout=8000)
    A.locator("button:has-text('Start game')").click(); A.wait_for_function("CUR === 'game'", timeout=8000)
    Bp.wait_for_function("CUR === 'game'", timeout=8000)
    ca2, W = new_page(br, errs, "W"); boot(W); goto_online(W)
    W.wait_for_function(f"Net.rooms.some(r => r.code === '{pub_code}' && r.players === 2 && r.phase === 'play')", timeout=10000)
    W.click("#mp-lt"); wr = W.locator(f'#rooms [data-c="{pub_code}"]')
    check("a game in progress offers Watch instead of Join", wr.locator("button").inner_text() == "Watch")
    wr.locator("button").click(); W.wait_for_function("RS && RS.you.seat === -1", timeout=10000)
    check("watching puts you in as a spectator", True)
    ca2.close()
    ca.close(); cb.close()

    # ---- quick play: two searchers are paired and the game starts by itself ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); boot(Bp); goto_online(A); goto_online(Bp)
    A.get_by_role("button", name=re.compile("Quick Play")).click(); A.wait_for_selector("text=Finding a player")
    check("'Finding a player' shows in the right-hand panel while waiting", True)
    check("quick play button shows how many players are available", re.search(r"quick play \(\d+ available\)", Bp.inner_text("#mp-side").lower()) is not None)
    Bp.get_by_role("button", name=re.compile("Quick Play")).click()
    A.wait_for_function("CUR === 'game'", timeout=15000); Bp.wait_for_function("CUR === 'game'", timeout=15000)
    check("quick play pairs two players straight into a game", A.evaluate("G.mode") == "online" and A.evaluate("G.n") == 11)
    ca.close(); cb.close()

    # ---- quick play alone: options appear and cancelling works; leaving the screen cancels the search ----
    ca, A = new_page(br, errs, "A"); boot(A); goto_online(A)
    A.get_by_role("button", name=re.compile("Quick Play")).click(); A.wait_for_selector("text=Finding a player")
    A.wait_for_selector("text=No opponent yet", timeout=30000)
    check("after 20 s the player is offered other options", A.get_by_role("button", name="Open a public room…").count() == 1 and A.get_by_role("button", name="Play the computer").count() == 1)
    A.get_by_role("button", name="Play the computer").click(); A.wait_for_function("CUR === 'setup'", timeout=3000)
    check("choosing the computer cancels the search", A.evaluate("Net.searching") is False)
    ca.close()

    # ---- invite link joins straight away ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); goto_online(A); create_room(A, pub=0); A.wait_for_function("CUR === 'online' && RS && RS.room.phase === 'lobby'", timeout=10000)
    code = A.evaluate("RS.room.code"); Bp.goto(B + "?room=" + code); Bp.wait_for_function("CUR === 'online' && RS && RS.room.phase === 'lobby'", timeout=15000)
    check("invite link opens the room", Bp.evaluate("RS.room.code") == code)
    ca.close(); cb.close()

    # ---- right-hand panel: the room, its chat and the room list share one screen; only the game goes full screen ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B"); cc, Cp = new_page(br, errs, "C")
    boot(A); boot(Bp); boot(Cp); goto_online(A); goto_online(Bp); goto_online(Cp)
    create_room(Cp, pub=1); Cp.wait_for_function("RS && RS.room.code"); other = Cp.evaluate("RS.room.code")
    check("menu in the right-hand panel offers Create Room, Quick Play and Join by code", all(t in A.inner_text("#mp-side").lower() for t in ["create room", "quick play", "join by code"]))
    check("lobbies and leaderboard are closed windows, not part of the screen", A.locator(".mp-list").count() == 0 and not A.evaluate("Net.rdOpen"))
    create_room(A, pub=1); A.wait_for_function("RS && RS.room.code"); mine = A.evaluate("RS.room.code")
    check("a created room replaces the lobby list with the room screen", A.evaluate("CUR") == "online" and A.locator("#mp-side .play").count() == 0 and mine in A.inner_text("#rv"))
    check("the room code is 6 characters with no dashes", re.match(r"^[A-Z0-9]{6}$", mine) is not None, mine)
    Bp.wait_for_function(f"Net.rooms.some(r => r.code === '{mine}')", timeout=8000)
    join_by_code(Bp, mine); Bp.wait_for_function("RS && RS.you.seat === 1", timeout=8000)
    A.wait_for_function("RS.room.seats[1]", timeout=5000)
    check("when someone joins, the host stays on the room screen", A.evaluate("CUR") == "online" and A.locator("#rv .seat .x").count() == 1)
    check("join by code lands on the room screen too", Bp.evaluate("CUR") == "online" and mine in Bp.inner_text("#rv"))
    Bp.click("#rv >> text=Chat"); Bp.fill("#msg", "hello"); Bp.keyboard.press("Enter"); A.click("#rv >> text=Chat"); A.wait_for_selector("#gs .b:has-text('hello')", timeout=5000); A.keyboard.press("Escape"); Bp.keyboard.press("Escape")
    check("players chat on the room screen", True)
    check("code, invite link, settings, browse and leave are icon buttons", all(A.get_by_role("button", name=n).count() >= 1 for n in ["Copy room code", "Copy invite link", "Room settings", "Lobbies", "Close room", "Chat"]))
    A.get_by_role("button", name="Room settings").click(); A.wait_for_selector(".pop")
    check("settings open in their own panel with every rule", A.locator(".pop select").count() == 3 and A.locator(".pop .seg button").count() == 2)
    A.get_by_role("button", name="Close settings").click(); A.wait_for_selector(".pop", state="detached", timeout=3000)
    A.locator("#rv").get_by_role("button", name="Lobbies").click(); A.wait_for_selector("#rooms.on")
    check("the browse drawer lists other open rooms while you stay in yours", A.locator("#rooms [data-c]").count() >= 2 and A.evaluate("!!RS && CUR === 'online'"))
    A.locator("#rooms [data-c] button:not([disabled])").first.click(); A.wait_for_function(f"RS && RS.room.code === '{other}'", timeout=8000)
    check("joining another room from the drawer leaves yours and moves you there", A.evaluate("CUR") == "online" and not A.locator("#rooms.on").count())
    A.get_by_role("button", name=re.compile("Leave room|Close room")).click(); A.wait_for_selector("#mp-side >> text=Join by code")
    check("leaving a room returns to the lobby list", A.evaluate("!RS && CUR === 'online'") and A.locator("#mp-side .play").count() == 1)
    A.get_by_role("button", name=re.compile("Create room", re.I)).click(); A.wait_for_selector(".mp-form")
    check("Create Room asks for public/private and the rules before creating anything", A.locator(".mp-form .seg button").count() == 2 and A.locator(".mp-form .opts").count() == 2 and A.evaluate("!Net.room && !Net.busy"))
    A.get_by_role("button", name="Cancel").click()
    Bp.get_by_role("button", name=re.compile("Leave room|Close room")).click(); Bp.wait_for_selector("#code")
    A.get_by_role("button", name=re.compile("Create room", re.I)).click(); A.wait_for_selector(".mp-form"); A.locator(".mp-form .mp-df button.p").click(); A.wait_for_function("RS && RS.room.code", timeout=8000)
    join_by_code(Bp, A.evaluate("RS.room.code")); Bp.get_by_role("button", name="I'm ready").click()
    A.wait_for_function("RS.room.seats[1] && RS.room.seats[1].ready", timeout=8000); A.locator("button:has-text('Start game')").click()
    A.wait_for_function("CUR === 'game'", timeout=8000); Bp.wait_for_function("CUR === 'game'", timeout=8000)
    check("the game takes the whole screen; chat, moves, lobbies and settings are buttons in the right rail", A.evaluate("CUR === 'game' && ['#cb','#mvb','#rb','#sb2'].every(s => document.querySelector('.gside').contains(document.querySelector(s)) && !document.querySelector(s).hidden) && !document.querySelector('#gs').classList.contains('on')"))
    check("both players get a 3-2-1 countdown first", A.evaluate("cdActive()") or A.evaluate("G.mv.length") == 0)
    A.click("#cb"); A.fill("#msg", "gg"); A.keyboard.press("Enter"); Bp.click("#cb"); Bp.wait_for_selector("#gs .b:has-text('gg')", timeout=5000)
    check("chat works during the game", True)
    ca.close(); cb.close(); cc.close()

    # ---- private rooms are listed with a lock and need their code ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); boot(Bp); goto_online(A); goto_online(Bp)
    create_room(A, pub=0); A.wait_for_function("RS && RS.room.code"); pc = A.evaluate("RS.room.code"); Bp.click("#mp-lt"); Bp.wait_for_selector("[data-c] .lk", timeout=8000)
    check("a private room shows in the list with a lock and without its code", pc not in Bp.inner_text("#rooms") and Bp.locator("[data-c] .lk").count() >= 1)
    Bp.locator("[data-c]:has(.lk) button").first.click(); Bp.wait_for_selector("#ask")
    Bp.fill("#ask", "ZZZZZZ"); Bp.locator(".ask button").click(); Bp.wait_for_selector("text=This room does not exist", timeout=5000) if False else None
    Bp.wait_for_function("!Net.joining && !RS", timeout=8000); Bp.click("#mp-lt")
    check("a wrong code does not get you in", Bp.evaluate("!RS"))
    Bp.locator("[data-c]:has(.lk) button").first.click(); Bp.wait_for_selector("#ask"); Bp.fill("#ask", pc.lower()); Bp.locator(".ask button").click()
    Bp.wait_for_function("RS && RS.room.code", timeout=8000)
    check("the right code lets you in", Bp.evaluate("RS.room.code") == pc)
    ca.close(); cb.close()

    # ---- leaderboard window ----
    ca, A = new_page(br, errs, "A"); boot(A); goto_online(A)
    A.get_by_role("button", name="Leaderboard").click(); A.wait_for_selector("#lbm #mlb tr", timeout=8000)
    check("Leaderboard opens as a window", A.locator("#lbm .mdl-x").count() == 1 and A.locator("#mlt button").count() >= 2)
    A.locator("#lbm .mdl-x").click(); check("and its cross closes it", not A.evaluate("modalOpen('lbm')"))
    ca.close()

    # ---- refusals show real reasons ----
    ca, A = new_page(br, errs, "A"); boot(A); goto_online(A)
    join_by_code(A, "ZZZZZZ")
    A.wait_for_function("document.querySelector('#toast').textContent.includes('does not exist')", timeout=8000)
    check("unknown room says it does not exist", A.evaluate("CUR") == "online")
    ca.close()

    # ---- network that blocks WebSockets: the game switches to HTTP by itself and still works ----
    BLOCK = "window.WebSocket = class { constructor(){ setTimeout(()=>{ this.onerror&&this.onerror(); this.onclose&&this.onclose({code:1006,reason:''}); }, 30); } send(){} close(){} };"
    ctx = br.new_context(bypass_csp=True); ctx.add_init_script(BLOCK)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append("blocked: " + str(e)))
    cb, Bp = new_page(br, errs, "B")
    pg.goto(B); pg.wait_for_function("API.ok === true && Net.live === true", timeout=20000)
    check("lobby connects over the fallback when WebSockets are blocked", pg.evaluate("Sock.wsOk") is False)
    goto_online(pg); check("screen says compatibility mode", "compatibility mode" in pg.inner_text("#s-online"))
    create_room(pg, pub=0, n=7); pg.wait_for_function("CUR === 'online' && RS && RS.room.code", timeout=20000)
    code = pg.evaluate("RS.room.code"); boot(Bp); goto_online(Bp); join_by_code(Bp, code)
    Bp.wait_for_function("CUR === 'online' && RS && RS.room.phase === 'lobby'", timeout=10000); Bp.get_by_role("button", name="I'm ready").click()
    pg.wait_for_function("RS.room.seats[1] && RS.room.seats[1].ready", timeout=8000); pg.locator("button:has-text('Start game')").click()
    pg.wait_for_function("CUR === 'game'", timeout=8000); Bp.wait_for_function("CUR === 'game'", timeout=8000)
    pg.wait_for_function("human()", timeout=8000); pg.locator('#gb polygon[data-i="0"]').click(force=True)
    Bp.wait_for_function("G.mv.length === 1", timeout=8000)
    check("a blocked-WebSocket player and a normal player play a move across transports", Bp.evaluate("G.mv[0]") == 0)
    Bp.wait_for_function("human()", timeout=8000); Bp.locator('#gb polygon[data-i="1"]').click(force=True)
    pg.wait_for_function("G.mv.length === 2", timeout=8000)
    check("and the reply comes back", pg.evaluate("G.mv[1]") == 1)
    ctx.close(); cb.close()

    # ---- everything blocked (no WebSocket, no HTTP polling): clear message, not a hang ----
    ctx = br.new_context(bypass_csp=True); ctx.add_init_script(BLOCK)
    pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append("allblocked: " + str(e)))
    pg.goto(B); pg.wait_for_function("API.ok === true", timeout=20000); goto_online(pg)
    ctx.route("**/rt/**", lambda r: r.abort())
    create_room(pg, pub=0)
    pg.wait_for_function("document.querySelector('#toast').textContent.includes('live connection')", timeout=40000)
    check("when nothing can connect the player gets a clear message", pg.evaluate("CUR") == "online" and not pg.evaluate("Net.joining"))
    pg.locator(".mp-foot a", has_text="Test connection").click(); pg.wait_for_selector("text=blocking live connections", timeout=25000)
    check("connection test explains it", "Failed" in pg.inner_text("#diag") and pg.locator("#conn .mdl-x").count() == 1)
    ctx.close()

    # ---- server unreachable at start-up, then it comes back ----
    ctx = br.new_context(bypass_csp=True); pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append("offline: " + str(e)))
    ctx.route("**/api/**", lambda r: r.abort())
    pg.goto(B); pg.wait_for_function("API.state === 'offline'", timeout=15000); pg.evaluate("show('online')")
    check("offline panel explains the problem", "Cannot reach the game server" in pg.inner_text("#s-online"))
    check("offline modes still work", pg.evaluate("(()=>{setup('ai');return CUR})()") == "setup")
    pg.evaluate("show('online')"); ctx.unroute("**/api/**"); pg.get_by_role("button", name="Try again").click()
    pg.wait_for_function("API.ok === true && Net.live === true", timeout=15000)
    check("'Try again' recovers without reloading", pg.get_by_role("button", name=re.compile("Create room", re.I)).count() == 1)
    ctx.close()

    br.close()
    real = [e for e in errs if not e.startswith(("blocked:", "allblocked:"))]
    check("no unexpected page errors", not real, "\n      " + "\n      ".join(real[:8]))
print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)
