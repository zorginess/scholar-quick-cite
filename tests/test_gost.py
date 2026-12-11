from playwright.sync_api import expect

from test_crossref import CrossrefFixture, article, date


class GostTests(CrossrefFixture):
    def preview(self, language):
        self.popup.get_by_label("Citation format").select_option("gost")
        self.popup.get_by_label("GOST language").select_option(language)
        expect(self.popup.get_by_role("button", name="Copy citation")).to_be_enabled()
        return self.popup.get_by_role("region").text_content()

    def test_bilingual_journal_reference_preserves_cyrillic_and_author_order(self):
        # Hand-authored from the serial-reference elements in GOST §7.2 and Appendix A.
        title = "Тепловые свойства H₂O"
        journal = "Физика вещества"
        self.works = [article(title, **{
            "author": [
                {"given": "Иван Иванович", "family": "Иванов"},
                {"given": "Ana María", "family": "García"},
                {"given": "Юлия", "family": "Кузнецова"},
                {"given": "Méi", "family": "Chen"},
            ],
            "container-title": [journal],
        })]
        self.open_paper(title, authors="ИИ Иванов, AM García, и др.",
                        publication=journal + " Т. 12, № 3. С. 45–61")
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "success")
        expect(self.popup.get_by_label("GOST language")).to_be_hidden()
        stem = "Иванов И. И., García A. M., Кузнецова Ю., Chen M. Тепловые свойства H₂O // Физика вещества. 2021."
        self.assertEqual(self.preview("ru"), stem + " Т. 12, № 3. С. 45–61. DOI: 10.4242/fixture.article.")
        self.assertEqual(self.preview("en"), stem + " Vol. 12, № 3. P. 45–61. DOI: 10.4242/fixture.article.")
        self.popup.get_by_label("Citation format").select_option("bib")
        expect(self.popup.get_by_label("GOST language")).to_be_hidden()
        expect(self.popup.get_by_role("region")).to_contain_text("Иван Иванович")

    def test_preprint_localizes_label_and_keeps_repository_and_title(self):
        title = "Diffusion at x²"
        self.works = [article(title, **{
            "type": "posted-content", "subtype": "preprint", "institution": [{"name": "arXiv"}],
            "container-title": [], "posted": date(2021), "volume": None, "issue": None, "page": None,
        })]
        self.open_paper(title, publication="Препринт")
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "success")
        self.assertIn("Diffusion at x2: Препринт. arXiv, 2021.", self.preview("ru"))
        self.assertIn("Diffusion at x2: Preprint. arXiv, 2021.", self.preview("en"))

    def test_book_reference_keeps_original_publisher_and_missing_fields(self):
        # Hand-authored from the monograph examples in Appendix A. Omits unavailable place and pagination.
        title = "Исследования языка"
        self.works = [article(title, **{
            "type": "book", "author": [{"given": "Ольга", "family": "Орлова"}],
            "container-title": [], "publisher": "Наука", "published": date(2021),
            "volume": None, "issue": None, "page": None,
        })]
        self.open_paper(title, authors="О Орлова", publication="Наука")
        self.buttons.first.click()
        expect(self.section).to_have_attribute("data-state", "success")
        reference = "Орлова О. Исследования языка. Наука, 2021. DOI: 10.4242/fixture.article."
        self.assertEqual(self.preview("ru"), reference)
        self.assertEqual(self.preview("en"), reference)
