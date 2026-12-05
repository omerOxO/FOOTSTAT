"""Interaction checks against a running FOOTSTAT production build."""
import os
import re
import time
from playwright.sync_api import sync_playwright

base = os.getenv("TEST_URL", "http://127.0.0.1:4177")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width":1440,"height":900})
    errors, warnings = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: warnings.append(m.text) if m.type=="warning" else None)
    page.goto(base)
    page.locator(".tech-text[data-ready]").wait_for()
    menu = page.get_by_role("navigation",name="Football sections")
    menu.get_by_role("button",name="Matches").hover()
    menu.get_by_role("menuitem",name="Fixtures").wait_for()
    menu.get_by_role("button",name="Directory").focus()
    menu.get_by_role("button",name="Directory").press("ArrowDown")
    page.locator('[role="menuitem"]:focus').wait_for()
    page.keyboard.press("Escape")
    menu.get_by_role("menu").wait_for(state="hidden")
    page.locator(".spotCTA").hover()
    page.locator(".clipTile").first.hover()
    page.locator(".featureCarousel").scroll_into_view_if_needed()
    page.locator(".tech-text").wait_for(state="detached")
    page.locator(".carouselTrack a").first.focus()
    page.locator(".scoretile").first.click()
    tab = page.get_by_role("tab",name="Overview")
    tab.focus()
    tab.press("ArrowRight")
    assert page.get_by_role("tab",name="Prediction").get_attribute("aria-selected")=="true"
    assert page.get_by_role("tabpanel",name="Prediction").is_visible()
    page.goto(base+"/competitions")
    page.locator(".hoverRow").first.hover()
    page.locator(".hoverRow").first.click()
    assert "/competitions/" in page.url
    page.goto(base+"/predictions")
    page.locator(".forecastCrystal canvas").wait_for()
    page.locator(".outlineGrid a").first.focus()
    page.goto(base+"/news")
    page.locator(".newsGlow canvas").wait_for()
    page.goto(base+"/results")
    page.locator(".velocity p").wait_for()
    players=page.request.get(base+"/api/players").json()
    player=next((p for p in players if p.get("photo")),None)
    if player:
        page.goto(base+"/players/"+player["id"])
        page.locator(".holo-card").wait_for()
    def budget():
        response = page.request.get(base+"/api/health")
        header = response.headers.get("ratelimit","")
        remaining = re.search(r"remaining=(\d+)",header)
        reset = re.search(r"reset=(\d+)",header)
        if remaining and reset and int(remaining[1]) < 75:
            time.sleep(min(61,int(reset[1])+1))
    budget()
    for reduced in ("reduce","no-preference"):
        budget()
        phone=browser.new_page(viewport={"width":375,"height":812},has_touch=True,is_mobile=True,reduced_motion=reduced)
        phone.goto(base)
        phone.locator(".scoretile").first.wait_for()
        phone.get_by_role("button",name="Open navigation").click()
        assert phone.get_by_role("link",name="Live matches",exact=True).first.is_visible()
        budget()
        phone.goto(base+"/news")
        phone.locator("main h1").wait_for()
        assert phone.locator(".newsGlow canvas").count()==0
        for path in ["/","/predictions","/competitions","/results"]:
            budget()
            phone.goto(base+path)
            try:
                phone.locator("main h1").wait_for(timeout=12000)
            except Exception:
                print(reduced,path,phone.locator("body").inner_text()[-550:]);raise
            assert phone.evaluate("document.documentElement.scrollWidth<=innerWidth"), path
            if reduced=="reduce":
                assert phone.locator(".tech-text,.forecastCrystal canvas,.holo-card").count()==0
        phone.close()
    print("Tested desktop keyboard, pointer, offscreen cleanup, 375px touch, reduced motion, and profile foil:", bool(player))
    print("Console warnings:",warnings)
    assert not warnings, warnings
    assert not errors, errors
    browser.close()
