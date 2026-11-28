"""Rebuilds the documentation PDF. Needs Python Playwright and Google Chrome. Run from the repository root after npm install."""
from pathlib import Path
from playwright.sync_api import sync_playwright
here = Path(__file__).resolve().parent
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.goto((here / "guide.html").as_uri())
    page.evaluate("document.fonts.ready")
    page.pdf(path=str(here.parent / "ATLAST-Execution-Desk-Documentation.pdf"), prefer_css_page_size=True, print_background=True)
    browser.close()
