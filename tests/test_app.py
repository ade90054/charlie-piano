"""Runs the in-browser JS tests and an end-to-end lesson in Playwright's Chromium.

Run: .venv\\Scripts\\python -m pytest
"""
import functools
import http.server
import threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session")
def base_url():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}/"
    srv.shutdown()


@pytest.fixture(scope="session")
def pw():
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def browser(pw):
    b = pw.chromium.launch()
    yield b
    b.close()


@pytest.fixture
def page(browser):
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    yield pg
    ctx.close()
    assert not errors, errors


def test_js_unit_tests(page, base_url):
    page.goto(base_url + "tests/runner.html")
    page.wait_for_function("window.__results", timeout=120_000)
    results = page.evaluate("window.__results")
    failed = [r for r in results if not r["ok"]]
    assert results and not failed, "\n".join(f"{r['name']}: {r['error']}" for r in failed)


def test_first_lesson_end_to_end(page, base_url):
    page.goto(base_url)
    page.evaluate("localStorage.setItem('charlie.v1', JSON.stringify({v:1, settings:{setupDone:true}}))")
    page.reload()
    page.click(".go")
    page.click(".node.open", force=True)  # it bobs, so it is never "stable"
    play = lambda m: page.evaluate(f"window.__charlie.play({m})")
    page.click(".actions .btn")  # Hi Charlie
    page.click(".actions .btn")  # Next
    page.click(".actions .btn.primary", timeout=10_000)  # after the demo
    for m in (64, 50, 72, 48):  # any, low, high, low: all right first time
        page.wait_for_selector(".bubble:not([hidden])")
        play(m)
        page.wait_for_timeout(750)
    page.click(".actions .btn")  # Finish
    page.wait_for_selector(".results")
    assert page.locator(".star.on").count() == 3
    state = page.evaluate("window.__charlie.store()")
    assert state["lessons"]["u1l1"]["stars"] == 3
    assert state["xp"] > 0
    assert "first-lesson" in state["badges"]
    page.click(".next")
    page.wait_for_selector(".node-row.current .node[data-id='u1l2']")


def test_microphone_hears_notes(pw, base_url):
    """The real worklet path: Chromium's fake microphone plays tests/audio/c-d-e.wav on a loop."""
    wav = ROOT / "tests" / "audio" / "c-d-e.wav"
    b = pw.chromium.launch(args=[
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        f"--use-file-for-fake-audio-capture={wav}",
        "--autoplay-policy=no-user-gesture-required",
    ])
    page = b.new_page()
    page.goto(base_url)
    page.click(".go")  # first run goes to the setup screen
    page.click(".toggle-mic")
    page.evaluate("""() => { window.__heard = [];
        window.__charlie.input.on('noteon', e => e.source === 'mic' && window.__heard.push(e.midi)); }""")
    page.wait_for_function("new Set(window.__heard).size >= 3", timeout=15_000)
    heard = page.evaluate("window.__heard")
    b.close()
    assert {60, 62, 64} <= set(heard), heard
    assert set(heard) <= {60, 62, 64}, heard


def test_locked_lessons_stay_locked(page, base_url):
    page.goto(base_url)
    page.evaluate("localStorage.setItem('charlie.v1', JSON.stringify({v:1, settings:{setupDone:true}}))")
    page.reload()
    page.click(".go")
    page.evaluate("location.hash = '#lesson/u1l5'")
    page.wait_for_selector(".path-screen")


def test_settings_change_theme_and_background(page, base_url):
    page.goto(base_url)
    page.evaluate("localStorage.setItem('charlie.v1', JSON.stringify({v:1, settings:{setupDone:true, theme:'light'}}))")
    page.reload()
    page.click(".go")
    page.click("#nav a[href='#settings']")
    page.click("[data-mode='dark']")
    page.click("[data-swatch='mint']")
    html = page.locator("html")
    assert html.get_attribute("data-theme") == "dark"
    assert html.get_attribute("data-bg") == "mint"
    page.wait_for_timeout(450)  # the background fades over 0.3 s
    assert page.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(15, 30, 24)"
    # Remembered after a reload, and set before the app's code runs.
    page.reload()
    assert html.get_attribute("data-theme") == "dark"
    page.click(".go")  # reopens on Settings, where it was
    page.click("[data-mode='light']")
    page.wait_for_timeout(450)
    assert page.evaluate("getComputedStyle(document.body).backgroundColor") == "rgb(233, 249, 239)"
    assert page.locator("#nav a[href='#settings']").get_attribute("class") == "on"
    page.click("#nav a[href='#path']")
    page.wait_for_selector(".path-screen")


def test_reset_progress_asks_first_and_keeps_settings(page, base_url):
    page.goto(base_url)
    page.evaluate("""localStorage.setItem('charlie.v1', JSON.stringify({v:1, xp:120,
        lessons:{u1l1:{stars:3}, u1l2:{stars:2}}, badges:{'first-lesson':'2026-12-01'},
        settings:{setupDone:true, theme:'dark', bg:'mint'}}))""")
    page.reload()
    page.click(".go")
    page.click("#nav a[href='#settings']")
    # Changing your mind keeps everything.
    page.click(".open-reset")
    assert page.locator("dialog.confirm").is_visible()
    page.click("dialog .cancel")
    assert not page.locator("dialog.confirm").is_visible()
    assert page.evaluate("window.__charlie.store()")["xp"] == 120
    # Confirming wipes progress, keeps settings and goes back to the start of the path.
    page.click(".open-reset")
    page.click("dialog .do-reset")
    page.wait_for_selector(".node-row.current .node[data-id='u1l1']")
    state = page.evaluate("window.__charlie.store()")
    assert state["xp"] == 0 and state["lessons"] == {} and state["badges"] == {}
    assert state["settings"]["theme"] == "dark" and state["settings"]["bg"] == "mint"
    assert state["settings"]["setupDone"] is True
    # It's saved, not just in memory.
    page.reload()
    assert page.evaluate("JSON.parse(localStorage.getItem('charlie.v1')).xp") == 0


def test_buttons_tap_sound_but_piano_keys_dont(page, base_url):
    page.goto(base_url)
    page.evaluate("localStorage.setItem('charlie.v1', JSON.stringify({v:1, settings:{setupDone:true}}))")
    page.reload()
    page.click(".go")
    # Count tap sounds: the tap is the only sound that starts its pitch with
    # setValueAtTime at TAP_FROM_HZ (420 Hz).
    page.evaluate("""() => { window.__taps = 0;
        const set = AudioParam.prototype.setValueAtTime;
        AudioParam.prototype.setValueAtTime = function (v, t) {
            if (v === 420) window.__taps++;
            return set.call(this, v, t); }; }""")
    page.click("#nav a[href='#me']")
    assert page.evaluate("window.__taps") == 1
    page.click("#nav a[href='#settings']")
    page.click("label.switch:first-child span")  # the label text toggles its checkbox: one sound
    assert page.evaluate("window.__taps") == 3
    page.click("#nav a[href='#path']")
    page.click(".node.open", force=True)
    before = page.evaluate("window.__taps")
    page.locator(".kb .key").first.click()
    assert page.evaluate("window.__taps") == before  # piano keys play a note, not the tap sound
    # A right answer on the piano keys plays the "correct!" chime, not the tap sound.
    page.click(".actions .btn")
    page.click(".actions .btn")
    page.click(".actions .btn.primary", timeout=10_000)
    before = page.evaluate("window.__taps")
    page.locator(".kb .key.white").nth(3).click()
    page.wait_for_timeout(300)
    assert page.evaluate("window.__taps") == before
