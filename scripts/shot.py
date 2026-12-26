import asyncio, sys, json
from playwright.async_api import async_playwright
url = sys.argv[1]; outdir = sys.argv[2]
steps = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else [["home", ""]]
W = int(sys.argv[4]) if len(sys.argv) > 4 else 412
H = int(sys.argv[5]) if len(sys.argv) > 5 else 892
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        logs = []
        pg.on("console", lambda m: logs.append(m.type + ": " + m.text))
        pg.on("pageerror", lambda e: logs.append("PAGEERROR: " + str(e)))
        await pg.goto(url)
        try:
            await pg.wait_for_function("window.__ready === true", timeout=180000)
        except Exception as e:
            logs.append("TIMEOUT waiting for ready")
        await pg.wait_for_timeout(1500)
        for name, js in steps:
            if js.startswith("WHEEL:"):
                n, dy = map(int, js[6:].split(","))
                await pg.mouse.move(W // 2, H // 3)
                for _ in range(n):
                    await pg.mouse.wheel(0, dy)
                    await pg.wait_for_timeout(60)
            elif js.startswith("CLICK:"):
                x, y = map(int, js[6:].split(","))
                await pg.mouse.click(x, y)
            elif js:
                r = await pg.evaluate(js)
                if r is not None: print(name, "->", json.dumps(r)[:600])
            await pg.wait_for_timeout(1400)
            await pg.screenshot(path=f"{outdir}/{name}.jpg", type="jpeg", quality=80)
        print("\n".join(l for l in logs if ("PAGEERROR" in l or l.startswith("error")) and "accounts.google" not in l)[:3000])
        await b.close()
asyncio.run(main())
