from playwright.sync_api import expect

from test_crossref import CrossrefFixture, article, date


class ZoteroTests(CrossrefFixture):
    def open_save(self, type_="journal-article"):
        title = f"SQC fixture {type_}"
        work = article(title, type=type_)
        venue = "Marine Research"
        if type_ == "book":
            work.update({"container-title": [], "publisher": "Fixture Press", "ISBN": ["9780000000002"]})
            venue = "Fixture Press"
        elif type_ == "book-chapter":
            work.update({"container-title": ["Collected studies"], "publisher": "Fixture Press"})
            venue = "Collected studies"
        elif type_ == "proceedings-article":
            work.update({"container-title": ["Collected papers"], "event": {"name": "Symposium", "location": "Kyoto"}})
            venue = "Symposium"
        elif type_ == "posted-content":
            work.update({"container-title": [], "subtype": "preprint", "institution": [{"name": "arXiv"}],
                         "posted": date(2021), "article-number": "arXiv:2101.12345"})
            venue = "arXiv"
        work.update({
            "DOI": f"10.4242/fixture.{type_}",
            "author": [{"given": "Ana María", "family": "Rivera"}, {"name": "海 Field Group"}],
        })
        self.works = [work]
        self.open_paper(title, authors="AM Rivera, …", publication=venue)
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "success")
        selector = self.popup.get_by_label("Citation format")
        selector.select_option("apa")
        expect(self.popup.get_by_role("button", name="Copy citation")).to_be_enabled()
        self.assertIn(title.lower(), self.popup.get_by_role("region").inner_text().lower())
        exports = []
        for fmt in ("bib", "ris"):
            selector.select_option(fmt)
            exports.append(self.popup.get_by_role("region").text_content())
        with self.context.expect_page() as new_page:
            self.popup.get_by_role("button", name="Save to Zotero…").click()
        page = new_page.value
        self.addCleanup(page.close)
        expect(page.get_by_role("button", name="Save to Zotero")).to_be_enabled()
        expect(page.locator("#title")).to_have_text(title)
        return page, exports

    def simulate_api(self, page, scenario):
        page.evaluate("""(scenario) => {
            const id = 'test-zotero-instance';
            const headers = {'Zotero-Server-ID': id, 'X-Zotero-Version': '10.0.10'};
            window.zoteroCalls = [];
            chrome.permissions.request = async ({origins}) => {
                window.zoteroCalls.push({origins});
                return scenario !== 'permission-denied';
            };
            window.fetch = async (url, options) => {
                const path = new URL(url).pathname;
                const call = {url, method: options.method ?? 'GET', headers: options.headers,
                              data: options.body && JSON.parse(options.body)};
                window.zoteroCalls.push(call);
                const answer = (body, status = 200) => new Response(JSON.stringify(body), {status, headers});
                if (scenario === 'offline') throw new TypeError('Failed to fetch');
                if (path === '/api/') return answer({}, scenario === 'disabled' ? 403 : 200);
                if (path.endsWith('/top')) {
                    const offset = new URL(url).searchParams.get('start');
                    if (scenario === 'duplicate') return answer([{data: {title: 'Renamed independently',
                        DOI: 'doi:10.4242/FIXTURE.JOURNAL-ARTICLE'}}]);
                    if (scenario === 'duplicate-second-page' && offset === '0') {
                        return answer(Array.from({length: 100}, () => ({data: {title: 'Other title'}})));
                    }
                    if (scenario === 'duplicate-second-page') return answer([{data: {
                        title: 'Another independently renamed item',
                        extra: 'Note\\nDOI: https://dx.doi.org/10.4242%2FFIXTURE.JOURNAL-ARTICLE',
                    }}]);
                    return answer([]);
                }
                if (path.endsWith('/authorize')) return scenario === 'denied'
                    ? answer({denied: true}, 403) : answer({key: 'a'.repeat(32), remember: false});
                if (scenario === 'uncertain') throw new TypeError('Failed to fetch');
                if (scenario === 'invalid-item') return answer({failed: {0: {code: 400}}});
                return answer({successful: {0: {key: 'TESTITEM'}}});
            };
        }""", scenario)

    def test_five_publication_types_export_and_send_supported_records(self):
        kinds = {
            "journal-article": ("journalArticle", "article", "JOUR", "publicationTitle", "Marine Research"),
            "proceedings-article": ("conferencePaper", "inproceedings", "CONF", "proceedingsTitle", "Collected papers"),
            "book": ("book", "book", "BOOK", "publisher", "Fixture Press"),
            "book-chapter": ("bookSection", "incollection", "CHAP", "bookTitle", "Collected studies"),
            "posted-content": ("preprint", "unpublished", "UNPD", "repository", "arXiv"),
        }
        for kind, (zotero, bib, ris, field, value) in kinds.items():
            with self.subTest(kind=kind):
                page, exports = self.open_save(kind)
                self.assertTrue(exports[0].startswith(f"@{bib}" + "{"))
                self.assertTrue(exports[1].startswith(f"TY  - {ris}\r\n"))
                self.assertTrue(exports[1].endswith("ER  - \r\n"))
                self.assertIn(f"DO  - 10.4242/fixture.{kind}", exports[1])
                self.simulate_api(page, "save")
                page.get_by_role("button", name="Save to Zotero").click()
                expect(page.get_by_role("status")).to_have_text("Saved to Zotero.")
                calls = page.evaluate("window.zoteroCalls")
                self.assertEqual(calls[0]["origins"], ["http://localhost/*"])
                self.assertEqual(calls[-2]["data"], {"appName": "Scholar Quick Cite"})
                self.assertEqual(calls[-1]["url"], "http://localhost:23119/api/users/0/items")
                self.assertRegex(calls[-1]["headers"]["Zotero-Write-Token"], r"^[a-f0-9]{32}$")
                record, = calls[-1]["data"]
                self.assertEqual(record["itemType"], zotero)
                self.assertEqual(record[field], value)
                self.assertEqual(record["date"], "2021")
                self.assertEqual(record["creators"], [
                    {"creatorType": "author", "firstName": "Ana María", "lastName": "Rivera"},
                    {"creatorType": "author", "name": "海 Field Group"},
                ])
                page.close()
                self.page.keyboard.press("Escape")

    def test_duplicate_short_circuits_before_authorization(self):
        page, _ = self.open_save()
        self.simulate_api(page, "duplicate")
        page.get_by_role("button", name="Save to Zotero").click()
        expect(page.get_by_role("status")).to_contain_text("already appears")
        calls = page.evaluate("window.zoteroCalls")
        self.assertEqual([call.get("method") for call in calls], [None, "GET", "GET"])

    def test_zotero_detects_doi_in_extra_on_later_page_without_title_search(self):
        page, _ = self.open_save()
        self.simulate_api(page, "duplicate-second-page")
        page.get_by_role("button", name="Save to Zotero").click()
        expect(page.get_by_role("status")).to_contain_text("already appears")
        calls = page.evaluate("window.zoteroCalls")
        self.assertEqual([call.get("method") for call in calls], [None, "GET", "GET", "GET"])
        self.assertIn("start=100", calls[-1]["url"])
        self.assertNotIn("q=", calls[-1]["url"])

    def test_zotero_reports_permission_offline_and_write_errors(self):
        for scenario, message, writes in (
            ("permission-denied", "did not grant localhost", 0),
            ("offline", "Could not reach Zotero", 0),
            ("disabled", "Enable local application access", 0),
            ("denied", "declined write access", 1),
            ("invalid-item", "did not accept this record", 2),
            ("uncertain", "did not confirm the save", 2),
        ):
            with self.subTest(scenario=scenario):
                page, _ = self.open_save()
                self.simulate_api(page, scenario)
                page.get_by_role("button", name="Save to Zotero").click()
                expect(page.get_by_role("status")).to_contain_text(message)
                calls = page.evaluate("window.zoteroCalls")
                self.assertEqual(sum(call.get("method") == "POST" for call in calls), writes)
                self.assertEqual(page.get_by_role("button", name="Save to Zotero").is_disabled(),
                                 scenario == "uncertain")
                page.close()
                self.page.keyboard.press("Escape")

    def test_save_handoff_cannot_be_replayed_on_reload(self):
        page, _ = self.open_save()
        page.reload()
        expect(page.get_by_role("status")).to_contain_text("expired")
        expect(page.get_by_role("button", name="Save to Zotero")).to_be_disabled()
