"""Run with Playwright and the regular project requirements. Uses disposable data."""
import logging
import os
import secrets
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

import pymupdf
from playwright.sync_api import expect, sync_playwright
from werkzeug.serving import make_server

from server import create_app


@contextmanager
def local_server(directory):
    server = make_server("127.0.0.1", 0, create_app(Path(directory) / "test.sqlite3"), threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}/"
    finally:
        server.shutdown()
        thread.join()
        server.server_close()


def check_layout(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def check_tour(page, width):
    page.set_viewport_size({"width": width, "height": 820})
    page.goto(Path(__file__).with_name("index.html").resolve().as_uri())
    page.locator(".draft textarea").fill("My saved draft")
    check_layout(page)
    page.click("#tour-start")
    expect(page.locator("#tour")).to_contain_text("Check a billing reply")
    expect(page.locator(".draft textarea")).not_to_have_value("My saved draft")
    check_layout(page)
    page.click("#tour .primary")
    expect(page.locator(".draft")).to_contain_text("Missing guidance")
    page.click("#tour .primary")
    expect(page.locator("#preview")).to_contain_text("matches this FAQ")
    page.click("#save")
    expect(page.locator(".draft textarea")).to_have_value(
        "Hi Noah,\n\nPlease contact our partnerships team to check eligibility.")
    page.click("#tour .primary")
    expect(page.locator(".coverage")).to_contain_text("5 of 5")
    check_layout(page)
    page.click("#tour .primary")
    expect(page.locator(".draft textarea")).to_have_value("My saved draft")
    page.click("[data-page=reports]")
    expect(page.locator(".coverage")).to_contain_text("4 of 5")
    check_layout(page)
    with page.expect_download() as download:
        page.click(".report-tools button")
    report = download.value.path().read_text()
    assert "Open by decision,matched,4" in report and "Noah" not in report
    page.click(".followup button")
    page.locator(".draft textarea").fill("Preserve my edit")
    page.click(".add-policy")
    expect(page.locator("[name=second]")).to_have_value("")
    page.click("#sample")
    page.click("#save")
    expect(page.locator(".draft textarea")).to_have_value("Preserve my edit")
    page.reload()
    page.click("[data-page=reports]")
    expect(page.locator(".coverage")).to_contain_text("5 of 5")
    print(f"PASS browser demo at {width}px")


def check_local(page, url):
    page.goto(url)
    page.get_by_text("Create account", exact=True).click()
    page.get_by_label("Username").fill("sandbox")
    page.locator("input[type=password]").fill(secrets.token_urlsafe(24))
    page.get_by_text("Create account", exact=True).click()
    expect(page.locator("#tour-start")).to_be_hidden()
    page.click("[data-page=knowledge]")
    page.get_by_text("Import PDF", exact=True).click()
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((50, 50), "Bicycle parking is available at the visitor centre.")
        page.get_by_label("Select a PDF").set_input_files({
            "name": "sample.pdf", "mimeType": "application/pdf", "buffer": pdf.tobytes()})
    page.get_by_text("Review FAQ", exact=True).click()
    expect(page.locator("[name=third]")).to_have_value("Bicycle parking is available at the visitor centre.")
    page.click("#save")
    expect(page.locator("#sync")).to_contain_text("Saved")
    page.reload()
    page.click("[data-page=knowledge]")
    expect(page.locator("#articles")).to_contain_text("Bicycle parking")
    page.click("[data-page=reports]")
    page.click(".followup button")
    page.click(".add-policy")
    for field, value in zip(["first", "second", "third"], ["Partnerships", "discount nonprofit team plan", "Ask our team."]):
        page.locator(f"[name={field}]").fill(value)
    page.click("#save")
    expect(page.locator("#sync")).to_contain_text("Saved")
    page.reload()
    page.click("[data-page=reports]")
    expect(page.locator(".coverage")).to_contain_text("5 of 5")
    print("PASS local account, PDF review, FAQ and SQLite reload")


if __name__ == "__main__":
    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    errors = []
    with TemporaryDirectory() as directory, local_server(directory) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for width in (320, 390, 768, 1366):
            page = browser.new_page()
            page.set_default_timeout(7000)
            page.on("pageerror", lambda error: errors.append(str(error)))
            check_tour(page, width)
            page.close()
        page = browser.new_page()
        page.set_default_timeout(7000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        check_local(page, url)
        browser.close()
    assert not errors, errors
