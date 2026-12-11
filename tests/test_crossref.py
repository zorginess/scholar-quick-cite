from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect

from test_extension import BrowserFixture


def is_works_request(request):
    return request.url.startswith("https://api.crossref.org/works?")


def date(year):
    return {"date-parts": [[year]]}


def article(title, **changes):
    return {
        "title": [title],
        "author": [
            {"given": "Ana", "family": "Rivera"},
            {"given": "Mei", "family": "Chen"},
        ],
        "DOI": "10.4242/fixture.article",
        "type": "journal-article",
        "container-title": ["Marine Research"],
        "short-container-title": ["Mar. Res."],
        "published": date(2021),
        "volume": "12",
        "issue": "3",
        "page": "45–61",
        **changes,
    }


class CrossrefFixture(BrowserFixture):
    def setUp(self):
        super().setUp()
        self.works = []
        self.failure = None
        self.defer_response = False
        self.held_routes = []
        self.section = self.popup.locator(".sqc-crossref")
        self.status = self.section.get_by_role("status")
        self.crossref_fields = self.popup.locator(".sqc-crossref-fields")
        self.scholar_fields = self.popup.locator(".sqc-scholar-fields")

    def mock_crossref(self, route):
        self.crossref_requests.append(route.request)
        if self.defer_response:
            self.held_routes.append(route)
        else:
            self.fulfill(route)

    def fulfill(self, route):
        if self.failure == "transport":
            route.abort("failed")
        elif self.failure:
            route.fulfill(status=self.failure, headers={"Retry-After": "120"}, body="")
        else:
            route.fulfill(json={"status": "ok", "message": {"items": self.works}})

    def set_paper(self, title, authors="A Rivera, M Chen", publication="Marine Research 12 (3), 45–61", year="2021"):
        row = self.page.locator("#first-paper")
        expect(self.buttons).to_have_count(2)
        row.evaluate(
            """(row, values) => {
                row.querySelector('.gsc_a_at').textContent = values[0];
                const [authors, publication] = row.querySelectorAll('.gs_gray');
                authors.textContent = values[1];
                publication.textContent = values[2];
                row.querySelector('.gsc_a_y').textContent = values[3];
            }""",
            [title, authors, publication, year],
        )

    def open_paper(self, title, **fields):
        self.open_fixture()
        self.set_paper(title, **fields)

    def enriched(self):
        expect(self.section).to_have_attribute("data-state", "success")
        labels = self.crossref_fields.locator("dt").all_text_contents()
        values = self.crossref_fields.locator("dd").all_text_contents()
        return dict(zip(labels, values, strict=True))

    def assert_no_match(self, status_text):
        expect(self.section).to_have_attribute("data-state", "no-match")
        expect(self.status).to_contain_text(status_text)
        expect(self.crossref_fields.locator("dd")).to_have_count(0)
        expect(self.popup.locator(".sqc-source")).to_contain_text("Google Scholar")
        self.assertTrue(self.metadata()["Title"])


class CrossrefTests(CrossrefFixture):
    def test_matches_ieee_proceedings_when_scholar_omits_the_organizer_prefix(self):
        title = "Deep Residual Learning for Image Recognition"
        venue = "2016 IEEE Conference on Computer Vision and Pattern Recognition (CVPR)"
        doi = "10.1109/cvpr.2016.90"
        self.works = [article(title, **{
            "author": [{"given": given, "family": family} for given, family in (
                ("Kaiming", "He"), ("Xiangyu", "Zhang"), ("Shaoqing", "Ren"), ("Jian", "Sun"),
            )],
            "type": "proceedings-article", "DOI": doi, "container-title": [venue],
            "short-container-title": [], "event": {"name": venue},
            "published": date(2016), "page": "770-778",
        })]
        authors = "K He, X Zhang, S Ren, J Sun"
        self.open_paper(title, authors=authors,
                        publication="Computer Vision and Pattern Recognition (CVPR), 2016, 2016", year="2016")
        self.buttons.first.click()
        self.assertEqual(self.enriched()["DOI"], doi)

        self.page.keyboard.press("Escape")
        self.set_paper(title, authors=authors,
                       publication="Computer Vision and Pattern Recognition (CVPR) Workshops, 2016", year="2016")
        self.buttons.first.click()
        self.assert_no_match("No high-confidence Crossref match")

    def test_exact_match_retrieves_fields_from_the_service_worker_only_on_click(self):
        title = "Patterns in coastal ecosystems"
        self.open_fixture()
        expect(self.buttons).to_have_count(2)
        self.assertEqual(self.crossref_requests, [])
        self.buttons.first.evaluate("(button) => button.click()")
        expect(self.popup).to_be_visible()
        expect(self.status).to_be_empty()
        self.assertEqual(self.crossref_requests, [])
        self.page.keyboard.press("Escape")

        self.defer_response = True
        with self.context.expect_event("request", predicate=is_works_request):
            self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "loading")
        expect(self.status).to_contain_text("Looking up")
        expect(self.scholar_fields.locator("dd").first).to_have_text(title)
        self.works = [article(title)]
        self.fulfill(self.held_routes.pop())
        result = self.enriched()
        self.assertEqual(result, {
            "Metadata source": "Crossref REST API",
            "Matching confidence": "High (100/100)",
            "Title": title,
            "Authors": "Ana Rivera, Mei Chen",
            "DOI": "10.4242/fixture.article",
            "Journal": "Marine Research",
            "Record type": "journal-article",
            "Volume": "12",
            "Issue": "3",
            "Pages": "45–61",
            "Publication year": "2021",
        })
        request, = self.crossref_requests
        self.assertIsNotNone(request.service_worker)
        self.assertTrue(request.service_worker.url.endswith("/background.js"))
        query = parse_qs(urlparse(request.url).query)["query.bibliographic"][0]
        self.assertIn(title, query)
        self.assertIn("A Rivera", query)
        self.assertNotIn("scholar.google.com", query)
        self.assertNotIn("referer", request.headers)

    def test_edited_book_retains_editor_role_without_fabricating_an_author(self):
        title = "Collected ocean studies"
        self.works = [article(title, **{
            "type": "edited-book", "author": [], "editor": [{"given": "Ana", "family": "Rivera"}],
            "container-title": [], "short-container-title": [], "publisher": "Fixture Press",
        })]
        self.open_paper(title, authors="A Rivera", publication="Fixture Press")
        self.buttons.first.click()
        result = self.enriched()
        self.assertEqual(result["Authors"], "Unavailable")
        self.assertEqual(result["Editors"], "Ana Rivera")
        self.popup.get_by_label("Citation format").select_option("bib")
        expect(self.popup.get_by_role("region")).to_contain_text("editor = {Rivera, Ana}")

    def test_mathml_combined_scripts_and_radicals_preserve_visible_notation(self):
        title = "Ion N₂⁺ at √(x+1)"
        self.works = [article(
            "Ion <mml:math><mml:msubsup><mml:mi>N</mml:mi><mml:mn>2</mml:mn>"
            "<mml:mo>+</mml:mo></mml:msubsup></mml:math> at "
            "<mml:math><mml:msqrt><mml:mi>x</mml:mi><mml:mo>+</mml:mo>"
            "<mml:mn>1</mml:mn></mml:msqrt></mml:math>"
        )]
        self.open_paper(title)
        self.buttons.first.click()
        self.assertEqual(self.enriched()["Title"], title)

    def test_matches_truncated_scholar_authors_and_displays_entire_deposit(self):
        title = "Longitudinal patterns in coastal ecosystems"
        authors = [
            {"given": "Ana María", "family": "Rivera"},
            {"given": "Mei", "family": "Chen"},
            {"given": "Ife", "family": "Okafor"},
            {"name": "Coastal Field Consortium"},
        ]
        self.works = [article(title, author=authors)]
        self.open_paper(title, authors="AM Rivera, M Chen, …", publication="Mar. Res. 12 (3), 45–61")
        self.buttons.first.click()
        self.assertEqual(self.enriched()["Authors"], "Ana María Rivera, Mei Chen, Ife Okafor, Coastal Field Consortium")

    def test_ambiguous_distinct_dois_remain_unresolved(self):
        title = "A repeated article title"
        self.works = [
            article(title, DOI="10.4242/fixture.record-a", score=500),
            article(title, DOI="10.4242/fixture.record-b", score=1),
        ]
        self.open_paper(title)
        self.buttons.first.click()
        self.assert_no_match("similarly plausible")
        self.page.keyboard.press("Escape")
        self.buttons.first.click()
        self.assert_no_match("similarly plausible")
        self.assertEqual(len(self.crossref_requests), 2)

    def test_duplicate_hits_for_the_same_doi_are_not_ambiguous(self):
        title = "One DOI with duplicate search hits"
        self.works = [
            article(title, DOI="10.4242/fixture.ONE"),
            article(title, DOI="10.4242/fixture.one"),
        ]
        self.open_paper(title)
        self.buttons.first.click()
        self.assertEqual(self.enriched()["DOI"], "10.4242/fixture.ONE")

    def test_missing_doi_prevents_selection(self):
        title = "An article without a DOI"
        work = article(title)
        del work["DOI"]
        self.works = [work]
        self.open_paper(title)
        self.buttons.first.click()
        self.assert_no_match("no valid DOI")

    def test_low_confidence_with_missing_corroboration(self):
        title = "A title with no matching authors"
        self.works = [article(title, author=[])]
        self.open_paper(title)
        self.buttons.first.click()
        self.assert_no_match("No high-confidence")

    def test_unicode_formula_and_mathml_normalize_without_losing_symbols(self):
        title = "Équilibres du CO₂ et H₂O: β ≥ x² & α"
        markup = (
            "&Eacute;quilibres du CO<jats:sub>2</jats:sub> et H<sub>2</sub>O: &beta; &ge; "
            "<mml:math><mml:msup><mml:mi>x</mml:mi><mml:mn>2</mml:mn></mml:msup></mml:math> &amp; &#x3B1;"
        )
        self.works = [
            article(title.replace("CO₂", "Co₂"), DOI="10.4242/fixture.wrong-formula"),
            article(markup.replace("<mml:mn>2", "<mml:mn>3"), DOI="10.4242/fixture.wrong-exponent"),
            article(markup),
        ]
        self.open_paper(title)
        self.buttons.first.click()
        result = self.enriched()
        self.assertEqual(result["Title"], title)
        self.assertEqual(result["DOI"], "10.4242/fixture.article")
        query = parse_qs(urlparse(self.crossref_requests[0].url).query)["query.bibliographic"][0]
        self.assertIn(title, query)

    def test_matches_preprint_without_substituting_published_article(self):
        title = "Observations before peer review"
        preprint = {
            "title": [title],
            "author": article(title)["author"],
            "type": "posted-content",
            "subtype": "preprint",
            "DOI": "10.4242/fixture.preprint",
            "institution": [{"name": "arXiv"}],
            "posted": date(2021),
            "article-number": "arXiv:2101.12345",
        }
        self.works = [article(title), preprint]
        self.open_paper(title, publication="arXiv preprint arXiv:2101.12345")
        self.buttons.first.click()
        result = self.enriched()
        self.assertEqual(result["DOI"], "10.4242/fixture.preprint")
        self.assertEqual(result["Repository"], "arXiv")
        self.assertEqual(result["Record type"], "preprint")
        self.assertEqual(result["Publication year"], "2021")
        self.assertEqual(result["Journal"], "Unavailable")
        self.assertEqual(result["Pages"], "Unavailable")
        self.assertEqual(result["Article number"], "arXiv:2101.12345")

    def test_simple_tex_and_unicode_titles_match(self):
        title = "Thresholds for α ≤ x² in CO₂"
        self.works = [article(r"Thresholds for $\alpha \le x^{2}$ in $\mathrm{CO_2}$")]
        self.open_paper(title)
        self.buttons.first.click()
        self.assertEqual(self.enriched()["Title"], title)

    def test_does_not_substitute_journal_when_preprint_is_missing(self):
        title = "Published version only"
        self.works = [article(title)]
        self.open_paper(title, publication="bioRxiv preprint")
        self.buttons.first.click()
        self.assert_no_match("No high-confidence")

    def test_matches_online_year_and_displays_deposited_issue_year(self):
        title = "An article published online first"
        self.works = [article(title, **{
            "published": date(2021),
            "published-online": date(2021),
            "published-print": date(2022),
            "journal-issue": {"published-print": date(2022)},
        })]
        self.open_paper(title)
        self.buttons.first.click()
        result = self.enriched()
        self.assertEqual(result["Publication year"], "2022")
        self.assertEqual(result["Issue year"], "2022")
        self.assertEqual(result["Online year"], "2021")
        self.assertEqual(self.metadata()["Year"], "2021")

    def test_does_not_infer_an_unreported_year(self):
        title = "An article with a conflicting year"
        self.works = [article(title, published=date(2022))]
        self.open_paper(title)
        self.buttons.first.click()
        self.assert_no_match("No high-confidence")

    def test_network_failure_keeps_scholar_details_and_is_not_cached(self):
        title = "Retrying after a failed connection"
        self.failure = "transport"
        self.open_paper(title)
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "network-error")
        expect(self.status).to_contain_text("Could not retrieve")
        self.assertEqual(self.metadata()["Title"], title)
        self.assertEqual(len(self.crossref_requests), 1)

        self.failure = None
        self.works = [article(title)]
        self.page.keyboard.press("Escape")
        self.buttons.first.click()
        self.assertEqual(self.enriched()["Title"], title)
        self.assertEqual(len(self.crossref_requests), 2)

    def test_success_cache_survives_page_reload(self):
        title = "A locally cached article"
        self.works = [article(title)]
        self.open_paper(title)
        self.buttons.first.click()
        first = self.enriched()
        self.assertEqual(len(self.crossref_requests), 1)

        self.page.reload()
        self.set_paper(title)
        self.works = []
        self.buttons.first.click()
        self.assertEqual(self.enriched(), first)
        self.assertEqual(len(self.crossref_requests), 1)

    def test_reopening_an_in_flight_lookup_shares_one_request(self):
        title = "A publication reopened during lookup"
        self.open_paper(title)
        self.defer_response = True
        with self.context.expect_event("request", predicate=is_works_request):
            self.buttons.first.click()
        self.page.keyboard.press("Escape")
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "loading")
        self.works = [article(title)]
        self.fulfill(self.held_routes.pop())
        self.assertEqual(self.enriched()["Title"], title)
        self.assertEqual(len(self.crossref_requests), 1)

    def test_late_response_cannot_replace_the_current_paper(self):
        self.defer_response = True
        title = "A paper with a delayed Crossref response"
        self.open_paper(title)
        with self.context.expect_event("request", predicate=is_works_request):
            self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "loading")
        self.buttons.nth(1).click()
        expect(self.scholar_fields.locator("dd").first).to_have_text("Field notes <draft>")

        self.works = [article(title)]
        with self.context.expect_event("request", predicate=is_works_request):
            self.fulfill(self.held_routes.pop())
        expect(self.section).to_have_attribute("data-state", "loading")
        self.works = []
        self.fulfill(self.held_routes.pop())
        self.assert_no_match("No high-confidence")
        self.assertEqual(self.metadata()["Title"], "Field notes <draft>")


class CrossrefBackoffTests(CrossrefFixture):
    # Keep rate-limit state isolated from the other browser tests.
    def test_rate_limit_stops_later_clicks_from_sending_more_requests(self):
        self.failure = 429
        self.open_paper("One rate-limited lookup")
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "network-error")
        expect(self.status).to_contain_text("temporarily limiting")

        self.page.keyboard.press("Escape")
        self.buttons.nth(1).click()
        expect(self.section).to_have_attribute("data-state", "network-error")
        expect(self.status).to_contain_text("temporarily limiting")
        self.assertEqual(len(self.crossref_requests), 1)
