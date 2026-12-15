"""Capture actual extension UI using local, clearly identified demo records."""

from html import escape
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))

from playwright.sync_api import expect, sync_playwright
from test_crossref import CrossrefFixture, article


def capture_extension():
    CrossrefFixture.setUpClass()
    fixture = CrossrefFixture()
    try:
        fixture.setUp()
        fixture.page.set_viewport_size({"width": 1280, "height": 800})
        title = "Seasonal changes in coastal water chemistry"
        venue = "Journal of Coastal Research"
        fixture.works = [article(title, **{
            "container-title": [venue], "DOI": "10.4242/demo.coastal-water",
        })]
        fixture.open_paper(title, publication=f"{venue} 12 (3), 45–61")
        fixture.page.add_style_tag(content="""
            body { max-width: 960px; padding: 28px; margin: auto; color: #212935;
                   font: 15px/1.45 Arial, sans-serif; }
            table { border-collapse: collapse; width: 100%; }
            td, th { padding: 9px; border-bottom: 1px solid #e2e6eb; text-align: left; }
            .gs_gray { color: #565e6a; }
        """)
        fixture.page.get_by_role("heading", name="Fixture Researcher").evaluate(
            "(heading) => { heading.textContent = 'Demo author profile'; }"
        )
        fixture.buttons.first.click()
        expect(fixture.section).to_have_attribute("data-state", "success")
        copy = fixture.popup.get_by_role("button", name="Copy citation")
        expect(copy).to_be_enabled()
        expect(fixture.popup.get_by_role("link", name="Star on GitHub")).to_be_visible()
        fixture.page.screenshot(path=ROOT / "docs/assets/citation-dialog.png")
        fixture.popup.get_by_label("Citation format").select_option("gost")
        fixture.popup.get_by_label("GOST language").select_option("ru")
        expect(fixture.popup.get_by_role("region", name="Citation preview")).to_contain_text("С. 45–61")
        expect(copy).to_be_enabled()
        fixture.page.screenshot(path=ROOT / "docs/assets/gost-dialog.png")
        with fixture.context.expect_page() as opened:
            fixture.popup.get_by_role("button", name="About Scholar Quick Cite").click()
        about = opened.value
        about.set_viewport_size({"width": 720, "height": 320})
        expect(about.get_by_role("button", name="Star on GitHub")).to_be_visible()
        about.screenshot(path=ROOT / "docs/assets/about-community-support.png")
    finally:
        fixture.doCleanups()
        CrossrefFixture.doClassCleanups()


def render_brand_assets():
    logo = (ROOT / "docs/assets/logo.svg").read_text(encoding="utf-8")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 128, "height": 128})
        page.set_content("<style>html,body{margin:0; padding:0;}svg{display:block;}</style>" + logo)
        page.screenshot(path=ROOT / "assets/icon-128.png", omit_background=True)
        for name, width, height in (("promo-small", 440, 280), ("promo-marquee", 1400, 560)):
            page.set_viewport_size({"width": width, "height": height})
            large = width == 1400
            headline = escape("Scholar Quick Cite")
            tagline = escape("Built by a researcher, for researchers.")
            page.set_content(f"""<!doctype html><meta charset="utf-8">
                <style>
                *{{box-sizing:border-box}}
                body{{margin:0;display:flex;align-items:center;justify-content:center;
                    min-height:100vh;color:#102c50;font-family:Arial,sans-serif;
                    background:linear-gradient(145deg,#edf5ff,#fff 73%,#e3eeff)}}
                main{{display:flex;flex-direction:{'row' if large else 'column'};
                    align-items:center;gap:{'44' if large else '8'}px;text-align:{'left' if large else 'center'}}}
                svg{{width:{'210' if large else '100'}px;height:auto}}
                h1{{font-size:{'72' if large else '34'}px;letter-spacing:-.035em;margin:0 0 9px}}
                p{{font-size:{'30' if large else '17'}px;color:#34577e;margin:0}}
                </style><main>{logo}<div><h1>{headline}</h1><p>{tagline}</p></div></main>""")
            page.screenshot(path=ROOT / "release-assets" / f"{name}.png")
        browser.close()


if __name__ == "__main__":
    render_brand_assets()
    capture_extension()
