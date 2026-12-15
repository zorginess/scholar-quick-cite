from playwright.sync_api import expect

from test_crossref import CrossrefFixture, article


class SecurityTests(CrossrefFixture):
    def open_about(self):
        with self.context.expect_page() as opened:
            self.popup.get_by_role("button", name="About Scholar Quick Cite").click()
        about = opened.value
        self.addCleanup(about.close)
        expect(about.get_by_role("heading", name="Scholar Quick Cite", exact=True)).to_be_visible()
        return about

    def test_citation_footer_opens_only_the_configured_destination(self):
        self.open_fixture()
        self.buttons.first.click()
        star = self.popup.get_by_role("link", name="Star on GitHub")
        expect(star).to_be_visible()
        route = "https://github.com/**"
        self.context.route(route, lambda route: route.fulfill(body="GitHub fixture"))
        self.addCleanup(self.context.unroute, route)
        pages_before = self.context.pages
        star.evaluate("""link => {
            link.dataset.url = 'https://evil.test';
            link.setAttribute('href', 'https://evil.test');
            link.click();
        }""")
        self.assertEqual(self.context.pages, pages_before)

        with self.context.expect_page() as opened:
            star.press("Enter")
        destination = opened.value
        self.addCleanup(destination.close)
        expect(destination).to_have_url("https://github.com/zorginess/scholar-quick-cite")
        expect(self.page).to_have_url("https://scholar.google.com/citations?user=fixture")

    def test_url_validation_rejects_credentials_redirect_paths_and_unexpected_hosts(self):
        self.open_fixture()
        self.buttons.first.click()
        about = self.open_about()
        accepted, rejected = about.evaluate("""async () => {
            const { validateProjectUrl } = await import(chrome.runtime.getURL('project-links.js'));
            const source = 'https://github.com/sqc-fixture/extension';
            const store = 'https://chromewebstore.google.com/detail/' + 'a'.repeat(32);
            const accepted = [validateProjectUrl('source', source), validateProjectUrl('store', store)];
            const bad = [
                ['source', source.replace('https:', 'http:')],
                ['source', source.replace('github.com', 'github.com.evil.test')],
                ['source', source.replace('github.com', 'github.com@evil.test')],
                ['source', source.replace('github.com', 'other@github.com')],
                ['source', source.replace('github.com', 'github.com:443')],
                ['source', source + '?next=https://evil.test'],
                ['source', source + '#https://evil.test'],
                ['source', source + '/redirect'],
                ['source', source.replace('extension', '..')],
                ['source', source + '\\n'],
                ['source', 'javascript:alert(1)'],
                ['source', null],
                ['store', store.replace('chromewebstore.google.com', 'evil.test')],
                ['store', store + '?next=https://evil.test'],
                ['store', store.slice(0, -1)],
                ['unknown', source],
            ];
            return [accepted, bad.map(([kind, url]) => validateProjectUrl(kind, url))];
        }""")
        self.assertTrue(all(accepted))
        self.assertTrue(all(value is None for value in rejected))

    def test_scholar_metadata_and_dom_cannot_substitute_project_destination(self):
        title = 'Research <img src="https://evil.test/track">'
        self.works = [article(title, URL="https://github.com@evil.test/sqc-fixture/extension")]
        self.open_paper(title)
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "success")
        expect(self.popup.locator("img")).to_have_count(0)
        self.assertNotIn("Record URL", self.enriched())
        self.popup.get_by_role("button", name="About Scholar Quick Cite").evaluate(
            "(button) => { button.dataset.url = 'https://evil.test'; button.setAttribute('href', 'https://evil.test'); }"
        )
        about = self.open_about()
        support = about.get_by_role("region", name="Enjoying Scholar Quick Cite?")
        expect(support).to_be_visible()
        store = support.locator("#store")
        expect(store).to_have_text("⭐ Rate on the Chrome Web Store")
        expect(store).to_have_attribute("hidden", "")
        expect(store).to_be_hidden()
        source = support.get_by_role("button", name="Star on GitHub")
        expect(source).to_be_visible()
        source.evaluate("""button => {
            window.open = (...args) => { window.opened = args; };
            button.dataset.url = 'https://evil.test';
            button.setAttribute('href', 'https://evil.test');
            button.click();
        }""")
        self.assertIsNone(about.evaluate("window.opened"))
        source.press("Enter")
        self.assertEqual(about.evaluate("window.opened"), [
            "https://github.com/zorginess/scholar-quick-cite", "_blank", "noopener,noreferrer",
        ])
        self.assertEqual(len(self.crossref_requests), 1)
        self.assertFalse(any("evil.test" in url for url in self.requests))
