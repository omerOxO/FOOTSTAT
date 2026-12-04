from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome",args=["--enable-unsafe-swiftshader"])
 p=b.new_page()
 p.on("pageerror",lambda e:print("Page error",e))
 p.on("console",lambda e:print(e.type,e.text[:200]) if e.type=="error" else None)
 p.goto("http://127.0.0.1:4175")
 p.locator(".scoretile img").first.wait_for()
 print("Live score cards:",p.locator(".scoretile").count())
 p.goto("http://127.0.0.1:4176/tests/animation/")
 p.wait_for_function("document.querySelectorAll('canvas').length>=3")
 p.wait_for_timeout(2000)
 print("Rendered canvases",p.locator("canvas").count())
 from PIL import Image
 from io import BytesIO
 for i,c in enumerate(p.locator("canvas").all()):
  colors=Image.open(BytesIO(c.screenshot())).convert("RGB").getcolors(200000)
  print("Renderer",i,"colors",len(colors),flush=True)
  assert len(colors)>1
 p.mouse.wheel(0,800)
 p.wait_for_function("window.scrollY>50")
 print("Canvas drawing and scrolling passed")

