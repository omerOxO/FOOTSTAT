"""Run against a running local Football IQ archive instance with Playwright installed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
base = os.environ.get("TEST_URL", "http://127.0.0.1:4000")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.environ.get("BROWSER_CHANNEL", "chrome"), headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    out = ROOT / "docs" / "screenshots"
    out.mkdir(exist_ok=True)
    page.goto(base + "/archive")
    page.get_by_role("heading", name="Matchday overview").wait_for()
    page.locator(".daycard").first.wait_for()
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(out / "overview.png"))
    page.get_by_role("link", name="Match centre", exact=True).click()
    page.get_by_role("button", name="Prediction", exact=True).click()
    page.get_by_text("What influenced the forecast").wait_for()
    page.screenshot(path=str(out / "match.png"))
    page.get_by_role("button", name="Add to favourites").first.click()
    page.get_by_role("link", name="Favourites", exact=True).click()
    page.locator(".entity strong").get_by_text("Arsenal", exact=False).wait_for()
    page.get_by_role("link", name="Players", exact=True).click()
    page.locator(".playercard").first.click()
    page.get_by_role("heading", name="Career history").wait_for()
    page.locator(".toast").wait_for(state="hidden")
    page.screenshot(path=str(out / "player.png"))
    page.get_by_role("button", name="Switch colour theme").click()
    page.reload()
    assert page.locator("html").get_attribute("data-theme") == "light" or page.wait_for_function("document.documentElement.dataset.theme === 'light'")
    for url in ["/competitions/Premier%20League", "/teams/Arsenal%20FC", "/national", "/analytics", "/fixtures", "/results", "/predictions", "/news", "/transfers", "/settings"]:
        page.goto(base + url)
        page.locator("main h1").wait_for()
    page.goto(base + "/competitions/Premier%20League")
    page.get_by_role("button",name="Results",exact=True).click()
    page.get_by_label("Matchday",exact=True).select_option("Matchday 1")
    page.locator(".matchrow").first.wait_for()
    page.goto(base + "/matches/wc-231d2a52bc792b6")
    page.get_by_text("Penalties",exact=False).wait_for()
    page.get_by_role("button",name="Timeline").click()
    page.get_by_text("Lionel Messi",exact=False).first.wait_for()
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(base + "/archive")
    page.locator(".daycard").first.wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button", name="Open navigation").click()
    page.get_by_role("link", name="National teams").click()
    page.get_by_role("heading", name="National teams").wait_for()
    assert not errors, errors
    browser.close()
    print("Desktop, mobile, theme, favourites, profiles and forecast flows passed.")

