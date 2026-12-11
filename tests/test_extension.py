import importlib.metadata
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = Path(__file__).resolve().parent / "fixtures"
SCHOLAR = "https://scholar.google.com"
PROFILE = f"{SCHOLAR}/citations?user=fixture"
FIRST_DETAIL = f"{SCHOLAR}/citations?view_op=view_citation&user=fixture&citation_for_view=fixture:first"
SECOND_DETAIL = f"{SCHOLAR}/citations?view_op=view_citation&user=fixture&citation_for_view=fixture:second"


class BrowserFixture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        profile = cls.enterClassContext(TemporaryDirectory(prefix="scholar-quick-cite-"))
        playwright = cls.enterClassContext(sync_playwright())
        cls.context = playwright.chromium.launch_persistent_context(
            profile,
            channel="chromium",
            args=[
                f"--disable-extensions-except={ROOT}",
                f"--load-extension={ROOT}",
                "--no-proxy-server",
                "--host-resolver-rules=MAP * ~NOTFOUND",
            ],
        )
        cls.addClassCleanup(cls.context.close)
        browser = cls.context.new_cdp_session(cls.context.pages[0])
        cls.browser_version = browser.send("Browser.getVersion")["product"]
        browser.detach()
        if cls.__name__ == "ExtensionTests":
            test_driver = importlib.metadata.version("playwright")
            print(f"Fixture browser: {cls.browser_version} via Playwright {test_driver}", flush=True)

    def setUp(self):
        self.page = self.context.new_page()
        self.addCleanup(self.page.close)
        self.responses = {}
        self.requests = []
        self.crossref_requests = []
        self.crossref_route = "https://api.crossref.org/**"
        self.page.route("**/*", self.serve_fixture)
        self.context.route(self.crossref_route, self.mock_crossref)
        self.addCleanup(self.context.unroute, self.crossref_route, self.mock_crossref)
        self.buttons = self.page.get_by_role("button", name="Cite", exact=True)
        self.popup = self.page.get_by_role("dialog", name="Cite publication")

    def serve_fixture(self, route):
        url = route.request.url
        self.requests.append(url)
        fixture = self.responses.get(url)
        if fixture:
            route.fulfill(path=FIXTURES / fixture, content_type="text/html; charset=utf-8")
        else:
            route.abort()

    def open_fixture(self, url=PROFILE, fixture="profile.html"):
        self.responses[url] = fixture
        self.page.goto(url)

    def mock_crossref(self, route):
        self.crossref_requests.append(route.request)
        route.fulfill(json={"status": "ok", "message": {"items": []}})

    def metadata(self):
        expect(self.popup).to_be_visible()
        if not self.popup.locator("details").evaluate("(details) => details.open"):
            self.popup.get_by_text("Detailed metadata").click()
        labels = self.popup.locator(".sqc-scholar-fields > dt").all_text_contents()
        values = self.popup.locator(".sqc-scholar-fields > dd").all_text_contents()
        return dict(zip(labels, values, strict=True))


class ExtensionTests(BrowserFixture):
    def test_injects_native_buttons_below_bibliographic_lines(self):
        self.open_fixture()
        expect(self.buttons).to_have_count(2)
        expect(self.page.locator(".gsc_a_t > .gs_gray + button:last-child")).to_have_count(2)
        expect(self.buttons.first).to_have_attribute("type", "button")
        expect(self.buttons.first).to_have_css("color", "rgb(26, 13, 171)")
        expect(self.popup).to_be_hidden()

    def test_profile_detection_and_sorted_url(self):
        self.open_fixture(f"{SCHOLAR}/citations?hl=en&view_op=list_works&sortby=pubdate&user=fixture")
        expect(self.buttons).to_have_count(2)
        for url in (
            f"{SCHOLAR}/citations",
            f"{SCHOLAR}/citations?view_op=search_authors",
            f"{SCHOLAR}/citations?user=%20",
            f"{SCHOLAR}/citations?user=fixture&view_op=list_colleagues",
            FIRST_DETAIL,
            f"{SCHOLAR}/scholar?user=fixture",
            "https://example.test/citations?user=fixture",
        ):
            with self.subTest(url=url):
                self.open_fixture(url)
                expect(self.buttons).to_have_count(0)
                expect(self.page.locator("#sqc-publication-details")).to_have_count(0)

    def test_extracts_metadata_and_resolves_relative_detail_url_without_page_requests(self):
        self.open_fixture()
        self.buttons.first.click()
        self.assertEqual(self.metadata(), {
            "Title": "Patterns in coastal ecosystems",
            "Authors": "A Rivera, M Chen",
            "Publication": "Marine Research 12 (3), 45–61",
            "Year": "2021",
            "Article detail URL": FIRST_DETAIL,
        })
        self.assertEqual(self.page.url, PROFILE)
        self.assertEqual(self.requests, [PROFILE])

    def test_missing_values_and_literal_text(self):
        self.open_fixture()
        self.buttons.nth(1).click()
        self.assertEqual(self.metadata(), {
            "Title": "Field notes <draft>",
            "Authors": "M Chen",
            "Publication": "Unavailable",
            "Year": "Unavailable",
            "Article detail URL": SECOND_DETAIL,
        })
        expect(self.popup.locator("draft")).to_have_count(0)

    def test_rejects_unsafe_detail_url(self):
        self.open_fixture()
        self.page.locator("#first-paper a.gsc_a_at").evaluate(
            "(link) => link.setAttribute('href', 'javascript:void(0)')"
        )
        self.buttons.first.click()
        self.assertEqual(self.metadata()["Article detail URL"], "Unavailable")

    def test_show_more_injects_into_new_rows(self):
        self.open_fixture()
        expect(self.buttons).to_have_count(2)
        self.page.get_by_role("button", name="Show more").click()
        expect(self.buttons).to_have_count(3)
        self.page.locator("#third-paper").get_by_role("button", name="Cite").click()
        self.assertEqual(self.metadata()["Title"], "Measuring shoreline change")

    def test_sort_and_repeated_mutations_keep_one_button_per_row(self):
        self.open_fixture()
        self.page.get_by_role("button", name="Show more").click()
        expect(self.buttons).to_have_count(3)
        self.page.get_by_role("button", name="Year").click()
        expect(self.page.locator("#gsc_a_b > tr").first).to_have_attribute("id", "third-paper")
        self.page.evaluate("""() => {
            const cell = document.querySelector('#third-paper .gsc_a_t');
            cell.append(document.createComment('unrelated mutation'));
            cell.querySelector('.sqc-cite').remove();
        }""")
        for paper in ("first-paper", "second-paper", "third-paper"):
            expect(self.page.locator(f"#{paper}").get_by_role("button", name="Cite")).to_have_count(1)
        self.buttons.first.click()
        self.assertEqual(self.metadata()["Year"], "2024")

    def test_observes_late_and_replaced_publication_lists(self):
        self.open_fixture(fixture="late-profile.html")
        expect(self.buttons).to_have_count(0)
        self.page.get_by_role("button", name="Load profile").click()
        self.buttons.first.click()
        expect(self.popup).to_be_visible()
        self.page.evaluate("""() => {
            const list = document.querySelector('#gsc_a_b');
            list.closest('table').replaceWith(document.querySelector('#publications').content.cloneNode(true));
        }""")
        expect(self.popup).to_be_hidden()
        expect(self.buttons).to_have_count(1)
        self.buttons.first.click()
        self.assertEqual(self.metadata()["Title"], "Stream ecology")

    def test_escape_closes_popup_and_restores_keyboard_focus(self):
        self.open_fixture()
        self.buttons.first.focus()
        self.page.keyboard.press("Enter")
        expect(self.popup).to_be_visible()
        expect(self.buttons.first).to_have_attribute("aria-expanded", "true")
        expect(self.popup.get_by_role("button", name="Close")).to_be_focused()
        self.page.keyboard.press("Escape")
        expect(self.popup).to_be_hidden()
        expect(self.buttons.first).to_have_attribute("aria-expanded", "false")
        expect(self.buttons.first).to_be_focused()

    def test_outside_click_closes_popup_and_still_activates_show_more(self):
        self.open_fixture()
        self.buttons.first.click()
        expect(self.popup).to_be_visible()
        self.popup.get_by_role("region", name="Citation preview").click()
        expect(self.popup).to_be_visible()
        self.page.get_by_role("button", name="Show more").click()
        expect(self.popup).to_be_hidden()
        expect(self.buttons).to_have_count(3)

    def test_switches_to_another_paper_and_close_button_dismisses(self):
        self.open_fixture()
        self.buttons.first.click()
        expect(self.popup).to_be_visible()
        self.buttons.nth(1).click()
        self.assertEqual(self.metadata()["Title"], "Field notes <draft>")
        expect(self.buttons.first).to_have_attribute("aria-expanded", "false")
        expect(self.buttons.nth(1)).to_have_attribute("aria-expanded", "true")
        self.popup.get_by_role("button", name="Close").click()
        expect(self.popup).to_be_hidden()

    def test_pressing_the_active_cite_button_again_dismisses(self):
        self.open_fixture()
        self.buttons.first.click()
        expect(self.popup).to_be_visible()
        self.buttons.first.click()
        expect(self.popup).to_be_hidden()
        expect(self.buttons.first).to_have_attribute("aria-expanded", "false")

    def test_original_article_link_still_navigates(self):
        self.open_fixture()
        self.responses[FIRST_DETAIL] = "profile.html"
        self.page.get_by_role("link", name="Patterns in coastal ecosystems").click()
        expect(self.page).to_have_url(FIRST_DETAIL)
        expect(self.buttons).to_have_count(0)


if __name__ == "__main__":
    unittest.main()
