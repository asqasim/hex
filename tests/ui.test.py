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
    pg.evaluate("show('online')"); pg.wait_for_selector("text=Create private room")

with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    print("\nBrowser tests\n")

    # ---- private room: create, join by code, ready, start, play, win ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); boot(Bp); goto_online(A); goto_online(Bp)
    A.get_by_text("Create private room").click()
    A.wait_for_function("CUR === 'room' && RS && RS.room.code", timeout=10000)
    code = A.evaluate("RS.room.code")
    check("host lands in the room screen with a code", re.match(r"HEX-[A-Z0-9]{4}-[A-Z0-9]{4}$", code) is not None, code)
    check("room screen tells the host to wait", "Waiting for an opponent" in A.inner_text("#s-room"))
    Bp.fill("#code", code.lower()); Bp.get_by_role("button", name="Join", exact=True).click()
    Bp.wait_for_function("CUR === 'room' && RS", timeout=10000)
    check("guest joins by typing the code", Bp.evaluate("RS.you.seat") == 1)
    A.wait_for_function("RS.room.seats[1] && RS.room.seats[1].online", timeout=5000)
    check("start is disabled until the guest is ready", A.locator("button:has-text('Start game')").is_disabled())
    Bp.get_by_role("button", name="I'm ready").click()
    A.wait_for_function("RS.room.seats[1].ready", timeout=5000)
    A.locator("button:has-text('Start game')").click()
    A.wait_for_function("CUR === 'game'", timeout=5000); Bp.wait_for_function("CUR === 'game'", timeout=5000)
    check("both players enter the game", True)
    n = A.evaluate("G.n"); red = [r * n for r in range(n)]; blue = [r * n + 1 for r in range(n - 1)]
    for k in range(n):
        A.wait_for_function("human()", timeout=5000); A.locator(f'#gb polygon[data-i="{red[k]}"]').click(force=True); time.sleep(0.2)
        if k < n - 1:
            Bp.wait_for_function("human()", timeout=5000); Bp.locator(f'#gb polygon[data-i="{blue[k]}"]').click(force=True); time.sleep(0.2)
    A.wait_for_function("G.over === 1", timeout=8000)
    A.wait_for_selector("#ov.on", timeout=5000); Bp.wait_for_selector("#ov.on", timeout=5000)
    check("winner sees 'You won'", "You won" in A.inner_text("#ot")); check("loser sees 'You lost'", "You lost" in Bp.inner_text("#ot"))
    A.get_by_role("button", name="Rematch").click(); Bp.get_by_role("button", name="Rematch").click()
    A.wait_for_function("G.gid === 2 && !G.over", timeout=8000)
    check("rematch starts game 2 with sides swapped", A.evaluate("G.me") == 2 and Bp.evaluate("G.me") == 1)
    ca.close(); cb.close()

    # ---- public room is listed and joinable from the list ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); boot(Bp); goto_online(A); goto_online(Bp)
    A.get_by_text("Create public room").click(); A.wait_for_function("CUR === 'room'", timeout=10000)
    Bp.wait_for_function("Net.rooms.length >= 1", timeout=8000)
    Bp.evaluate("openRooms()"); Bp.wait_for_selector("#s-rooms button:has-text('Join')")
    Bp.locator("#s-rooms button:has-text('Join')").first.click()
    Bp.wait_for_function("CUR === 'room'", timeout=10000)
    check("public room can be joined from the list", Bp.evaluate("RS.room.public") == 1)
    ca.close(); cb.close()

    # ---- quick play: two searchers are paired and the game starts by itself ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); boot(Bp); goto_online(A); goto_online(Bp)
    A.get_by_text("Quick play").click(); A.wait_for_selector("text=Searching for an opponent")
    check("searching panel shows while waiting", True)
    Bp.get_by_text("Quick play").click()
    A.wait_for_function("CUR === 'game'", timeout=15000); Bp.wait_for_function("CUR === 'game'", timeout=15000)
    check("quick play pairs two players straight into a game", A.evaluate("G.mode") == "online" and A.evaluate("G.n") == 11)
    ca.close(); cb.close()

    # ---- quick play alone: options appear and cancelling works; leaving the screen cancels the search ----
    ca, A = new_page(br, errs, "A"); boot(A); goto_online(A)
    A.get_by_text("Quick play").click(); A.wait_for_selector("text=Searching for an opponent")
    A.wait_for_selector("text=No one has joined yet", timeout=30000)
    check("after 20 s the player is offered other options", A.get_by_text("Open a public room").count() == 1 and A.get_by_text("Play the computer").count() == 1)
    A.get_by_text("Play the computer").click(); A.wait_for_function("CUR === 'setup'", timeout=3000)
    check("choosing the computer cancels the search", A.evaluate("Net.searching") is False)
    ca.close()

    # ---- invite link joins straight away ----
    ca, A = new_page(br, errs, "A"); cb, Bp = new_page(br, errs, "B")
    boot(A); goto_online(A); A.get_by_text("Create private room").click(); A.wait_for_function("CUR === 'room'", timeout=10000)
    code = A.evaluate("RS.room.code"); Bp.goto(B + "?room=" + code); Bp.wait_for_function("CUR === 'room'", timeout=15000)
    check("invite link opens the room", Bp.evaluate("RS.room.code") == code)
    ca.close(); cb.close()

    # ---- refusals show real reasons ----
    ca, A = new_page(br, errs, "A"); boot(A); goto_online(A)
    A.fill("#code", "HEX-ZZZZ-ZZZZ"); A.get_by_role("button", name="Join", exact=True).click()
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
    pg.get_by_text("Create private room").click(); pg.wait_for_function("CUR === 'room' && RS && RS.room.code", timeout=20000)
    code = pg.evaluate("RS.room.code"); boot(Bp); goto_online(Bp); Bp.fill("#code", code); Bp.get_by_role("button", name="Join", exact=True).click()
    Bp.wait_for_function("CUR === 'room'", timeout=10000); Bp.get_by_role("button", name="I'm ready").click()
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
    pg.get_by_text("Create private room").click()
    pg.wait_for_function("document.querySelector('#toast').textContent.includes('live connection')", timeout=40000)
    check("when nothing can connect the player gets a clear message", pg.evaluate("CUR") == "online" and not pg.evaluate("Net.joining"))
    pg.get_by_role("button", name="Test connection").click(); pg.wait_for_selector("text=blocking live connections", timeout=25000)
    check("connection test explains it", "❌" in pg.inner_text("#diag"))
    ctx.close()

    # ---- server unreachable at start-up, then it comes back ----
    ctx = br.new_context(bypass_csp=True); pg = ctx.new_page(); pg.on("pageerror", lambda e: errs.append("offline: " + str(e)))
    ctx.route("**/api/**", lambda r: r.abort())
    pg.goto(B); pg.wait_for_function("API.state === 'offline'", timeout=15000); pg.evaluate("show('online')")
    check("offline panel explains the problem", "Cannot reach the game server" in pg.inner_text("#s-online"))
    check("offline modes still work", pg.evaluate("(()=>{setup('ai');return CUR})()") == "setup")
    pg.evaluate("show('online')"); ctx.unroute("**/api/**"); pg.get_by_role("button", name="Try again").click()
    pg.wait_for_function("API.ok === true && Net.live === true", timeout=15000)
    check("'Try again' recovers without reloading", pg.get_by_text("Create private room").count() == 1)
    ctx.close()

    br.close()
    real = [e for e in errs if not e.startswith(("blocked:", "allblocked:"))]
    check("no unexpected page errors", not real, "\n      " + "\n      ".join(real[:8]))
print(f"\n{ok} passed, {fail} failed"); sys.exit(1 if fail else 0)
