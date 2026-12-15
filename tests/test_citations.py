from playwright.sync_api import expect

from test_crossref import CrossrefFixture, article
from test_extension import FIXTURES, PROFILE, SCHOLAR


class CitationTests(CrossrefFixture):
    @property
    def preview(self):
        return self.popup.get_by_role("region", name="Citation preview")

    def select_format(self, kind):
        self.popup.get_by_label("Citation format").select_option(kind)
        expect(self.popup.get_by_role("button", name="Copy citation")).to_be_enabled()
        return self.preview.text_content()

    def matched_paper(self, title, **changes):
        self.works = [article(title, **changes)]
        self.open_paper(title)
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "success")

    def test_csl_bibliography_styles_and_italics(self):
        self.matched_paper("Patterns in coastal ecosystems")
        expected = {
            "apa": "Rivera, A., & Chen, M. (2021). Patterns in coastal ecosystems. Marine Research, 12(3), 45–61. https://doi.org/10.4242/fixture.article",
            "mla": "Rivera, Ana, and Mei Chen. “Patterns in Coastal Ecosystems.” Marine Research, vol. 12, no. 3, 2021, pp. 45–61, https://doi.org/10.4242/fixture.article.",
            "chicago": "Rivera, Ana, and Mei Chen. 2021. “Patterns in Coastal Ecosystems.” Marine Research 12 (3): 45–61. https://doi.org/10.4242/fixture.article.",
            "harvard": "Rivera, A. and Chen, M. (2021) ‘Patterns in coastal ecosystems’, Marine Research, 12(3), pp. 45–61. Available at: https://doi.org/10.4242/fixture.article.",
        }
        for kind, reference in expected.items():
            with self.subTest(kind=kind):
                self.assertEqual(self.select_format(kind), reference)
                expect(self.preview.locator("i").first).to_have_text("Marine Research")

    def test_machine_formats_keep_full_names_order_unicode_and_escape_bibtex(self):
        title = r"H₂O at x² ≥ 4 with α: {DNA}, 5% & C#_1, \path, ~ and ^"
        self.matched_paper(title, author=[
            {"given": "Ana María", "family": "Rivera"},
            {"given": "Méi", "family": "Chen"},
            {"name": "Ångström and 水 Consortium"},
            {"given": "Ife", "family": "Okafor", "suffix": "Jr."},
        ])
        bib = self.select_format("bib")
        self.assertIn(
            r"title = {{H₂O at x² ≥ 4 with α: \{DNA\}, 5\% \& C\#\_1, \textbackslash{}path, \textasciitilde{} and \textasciicircum{}}}",
            bib,
        )
        self.assertIn("author = {Rivera, Ana María and Chen, Méi and {Ångström and 水 Consortium} and Okafor, Jr., Ife}", bib)
        ris = self.select_format("ris")
        self.assertIn("TI  - " + title + "\r\n", ris)
        self.assertEqual([line[6:] for line in ris.splitlines() if line.startswith("AU  - ")],
                         ["Rivera, Ana María", "Chen, Méi", "Ångström and 水 Consortium", "Okafor, Ife, Jr."])

    def test_partial_metadata_stays_partial_on_ambiguous_match(self):
        title = "Field notes <draft>"
        self.works = [article(title, DOI=f"10.4242/fixture.{doi}") for doi in ("one", "two")]
        self.open_paper(title, year="")
        self.buttons.first.click()
        expect(self.status).to_contain_text("similarly plausible")
        expect(self.popup.get_by_role("button", name="Copy DOI")).to_be_hidden()
        expect(self.popup.get_by_role("button", name="Save to Zotero…")).to_be_hidden()
        plain = self.select_format("apa")
        self.assertIn("n.d.", plain)
        self.assertIn("<draft>", plain)
        expect(self.preview.locator("draft")).to_have_count(0)
        bib = self.select_format("bib")
        self.assertIn("@misc{", bib)
        self.assertIn("author = {{A Rivera} and {M Chen}}", bib)
        for field in ("year =", "doi =", "pages =", "journal =", "url =", "Unavailable"):
            self.assertNotIn(field, bib)
        ris = self.select_format("ris")
        self.assertIn("TI  - Field notes <draft>\r\n", ris)
        self.assertNotIn("PY  - ", ris)
        self.assertNotIn("DO  - ", ris)

    def test_unresolved_arxiv_id_is_reused_without_inventing_a_doi(self):
        self.open_paper("An older mathematical preprint", publication="arXiv preprint arXiv:math/0601001")
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "no-match")
        bib = self.select_format("bib")
        self.assertIn("@unpublished{", bib)
        self.assertIn("note = {Preprint, arXiv, arXiv:math/0601001}", bib)
        self.assertNotIn("doi =", bib)
        expect(self.popup.get_by_role("button", name="Save to Zotero…")).to_be_hidden()
        ris = self.select_format("ris")
        self.assertIn("AN  - arXiv:math/0601001", ris)
        self.assertNotIn("DO  - ", ris)

    def test_downloads_are_utf8_and_match_previews(self):
        self.matched_paper("H₂O and α at x²")
        for kind, button, prefix in (
            ("bib", "Download BibTeX", "@article{"),
            ("ris", "Download RIS", "TY  - JOUR\r\n"),
        ):
            with self.subTest(kind=kind):
                expected = self.select_format(kind)
                with self.page.expect_download() as download:
                    self.popup.get_by_role("button", name=button).click()
                saved = download.value
                self.assertRegex(saved.suggested_filename, r"^[a-z0-9-]+\." + kind + "$")
                contents = saved.path().read_bytes().decode("utf-8")
                self.assertTrue(contents.startswith(prefix))
                self.assertEqual(contents, expected)
                self.assertIn("H₂O and α at x²", contents)
        expect(self.popup.get_by_role("status").first).to_have_text("RIS download started.")

    def test_article_number_formats_as_locator_without_inventing_pages(self):
        self.matched_paper("An article with an e-locator", page=None, **{"article-number": "e1234"})
        self.assertIn("Article e1234", self.select_format("apa"))
        self.assertIn("e1234", self.select_format("chicago"))
        bib = self.select_format("bib")
        self.assertIn("eid = {e1234}", bib)
        self.assertNotIn("pages =", bib)

    def test_clipboard_denial_shows_recoverable_feedback(self):
        self.page.route(PROFILE, lambda route: route.fulfill(
            path=FIXTURES / "profile.html", headers={"Permissions-Policy": "clipboard-write=()"}
        ))
        self.page.goto(PROFILE)
        self.buttons.first.click()
        exported = self.select_format("bib")
        self.popup.get_by_role("button", name="Copy citation").click()
        expect(self.popup.get_by_role("status").first).to_contain_text("Clipboard access failed")
        self.assertEqual(self.preview.text_content(), exported)

    def test_title_case_preserves_scientific_notation(self):
        self.matched_paper("H₂O, CO₂, and x² with ΔG and pH")
        for kind in ("apa", "mla", "chicago", "harvard"):
            with self.subTest(kind=kind):
                rendered = self.select_format(kind)
                self.assertIn("H₂O, CO₂,", rendered)
                self.assertIn("x2", rendered)
                expect(self.preview.locator("sup")).to_have_text("2")

    def test_clipboard_writes_citation_as_text_and_html_and_copies_raw_doi(self):
        self.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=SCHOLAR)
        self.addCleanup(self.context.clear_permissions)
        doi = "10.4242/example?a=b#c"
        self.matched_paper("H₂O and x²", DOI=doi)
        self.page.bring_to_front()
        reference = self.select_format("apa")
        self.popup.get_by_role("button", name="Copy citation").click()
        expect(self.popup.get_by_role("status").first).to_have_text("Citation copied.")
        value = self.page.evaluate("navigator.clipboard.readText()")
        self.assertIn("H₂O and x²", value)
        self.assertIn("Marine Research", value)
        self.assertNotIn("<i>", value)
        self.assertEqual(reference.replace("x2", "x²"), value)
        html = self.page.evaluate("""async () => {
            const [item] = await navigator.clipboard.read();
            return (await item.getType('text/html')).text();
        }""")
        self.assertIn("<i>Marine Research</i>", html)
        expect(self.popup.get_by_role("link", name=doi)).to_have_attribute(
            "href", "https://doi.org/10.4242/example%3Fa%3Db%23c"
        )
        self.popup.get_by_role("button", name="Copy DOI").click()
        expect(self.popup.get_by_role("status").first).to_have_text("DOI copied.")
        self.assertEqual(self.page.evaluate("navigator.clipboard.readText()"), doi)

    def test_viewport_and_keyboard_with_long_metadata(self):
        self.page.set_viewport_size({"width": 290, "height": 250})
        self.matched_paper("Very long H₂O title " + "α" * 380)
        self.select_format("bib")
        expect(self.popup.get_by_role("button", name="Close")).to_be_focused()
        self.page.keyboard.press("Tab")
        expect(self.popup.get_by_label("Citation format")).to_be_focused()
        self.popup.get_by_text("Detailed metadata").click()
        box = self.popup.bounding_box()
        self.assertGreaterEqual(box["x"], 0)
        self.assertGreaterEqual(box["y"], 0)
        self.assertLessEqual(box["x"] + box["width"], 290)
        self.assertLessEqual(box["y"] + box["height"], 250)
        self.assertTrue(self.popup.evaluate("(dialog) => dialog.scrollHeight > dialog.clientHeight"))
        self.assertTrue(self.preview.evaluate("(preview) => preview.scrollWidth <= preview.clientWidth"))
        self.page.keyboard.press("Escape")
        expect(self.popup).to_be_hidden()
        expect(self.buttons.first).to_be_focused()

    def test_polished_actions_follow_visual_and_keyboard_order(self):
        self.page.set_viewport_size({"width": 290, "height": 420})
        title = "H₂O and x² in a narrow citation dialog"
        doi = "10.4242/fixture.polished"
        self.matched_paper(title, author=[
            {"given": "Ana María", "family": "Rivera"},
            {"given": "Mei", "family": "Chen"},
        ], DOI=doi)
        expect(self.popup.locator("header")).to_contain_text("Scholar Quick Cite")
        expect(self.popup.locator(".sqc-match-icon")).to_be_visible()
        expect(self.popup.locator(".sqc-match-icon")).to_have_attribute("aria-hidden", "true")
        expect(self.popup.locator(".sqc-source")).to_contain_text("High-confidence match")
        self.select_format("apa")
        expect(self.preview.locator("sup")).to_have_text("2")

        primary = self.popup.get_by_role("group", name="Citation actions")
        secondary = self.popup.get_by_role("group", name="Downloads and DOI")
        primary_labels = ["Copy citation", "Save to Zotero…"]
        secondary_labels = ["Download BibTeX", "Download RIS", "Copy DOI"]
        expect(primary.get_by_role("button")).to_have_text(primary_labels)
        expect(secondary.get_by_role("button")).to_have_text(["BibTeX", "RIS", "Copy DOI"])
        self.assertLess(primary.bounding_box()["y"], secondary.bounding_box()["y"])
        self.assertEqual(self.popup.get_by_role("button", name=primary_labels[0]).bounding_box()["y"],
                         self.popup.get_by_role("button", name=primary_labels[1]).bounding_box()["y"])
        self.assertEqual(len({secondary.get_by_role("button", name=name).bounding_box()["y"]
                              for name in secondary_labels}), 1)
        self.preview.focus()
        for name in primary_labels + secondary_labels:
            self.page.keyboard.press("Tab")
            expect(self.popup.get_by_role("button", name=name)).to_be_focused()
        self.page.keyboard.press("Tab")
        expect(self.popup.get_by_role("link", name=doi)).to_be_focused()
        expect(self.popup.get_by_role("link", name=doi)).to_have_attribute(
            "href", "https://doi.org/" + doi
        )
        self.page.keyboard.press("Tab")
        expect(self.popup.get_by_text("Detailed metadata")).to_be_focused()
        self.page.keyboard.press("Tab")
        expect(self.popup.get_by_role("button", name="About Scholar Quick Cite")).to_be_focused()
        self.page.keyboard.press("Tab")
        star = self.popup.get_by_role("link", name="Star on GitHub")
        expect(star).to_be_focused()
        community = self.popup.locator(".sqc-community")
        expect(community).to_have_text("Like this extension? · ⭐ Star on GitHub", use_inner_text=True)
        rating = community.locator(".sqc-community-link", has_text="Rate on Chrome")
        expect(rating).to_have_count(1)
        expect(rating).to_be_hidden()
        self.assertTrue(self.popup.evaluate("(dialog) => dialog.scrollWidth <= dialog.clientWidth"))
        self.popup.get_by_text("Detailed metadata").click()
        expect(self.popup.locator(".sqc-crossref-fields")).to_contain_text("Ana María Rivera, Mei Chen")
