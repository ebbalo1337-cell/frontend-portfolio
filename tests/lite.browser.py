"""Real Chrome smoke tests using only the Python standard library.
Run: python3 tests/lite.browser.py (Chrome and ChromeDriver required).
Tests load local lite.html, not the public site.
"""
import contextlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
ELEMENT = "element-6066-11e4-a52e-4f735466cecf"


def find_driver():
    directory = os.environ.get("CHROMEWEBDRIVER")
    if directory:
        candidate = Path(directory) / "chromedriver"
        if candidate.is_file():
            return str(candidate)
    path = shutil.which("chromedriver")
    if not path:
        raise RuntimeError("ChromeDriver not installed")
    return path


@contextlib.contextmanager
def webdriver():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    endpoint = f"http://127.0.0.1:{port}"

    def request(method, route, payload=None):
        data = json.dumps(payload).encode() if payload is not None else None
        req = urllib.request.Request(
            endpoint + route, data=data, method=method,
            headers={"Content-Type": "application/json;charset=UTF-8"},
        )
        with urllib.request.urlopen(req, timeout=15) as result:
            value = json.load(result)["value"]
            if isinstance(value, dict) and value.get("error"):
                raise RuntimeError(value)
            return value

    with tempfile.TemporaryFile() as logs:
        process = subprocess.Popen(
            [find_driver(), f"--port={port}", "--allowed-ips=127.0.0.1"],
            stdout=logs, stderr=subprocess.STDOUT,
        )
        try:
            last_error = None
            for _ in range(50):
                try:
                    if request("GET", "/status").get("ready"):
                        break
                except (OSError, ValueError) as error:
                    last_error = error
                if process.poll() is not None:
                    raise RuntimeError("ChromeDriver exited before ready")
                time.sleep(0.1)
            else:
                raise RuntimeError(f"ChromeDriver not ready: {last_error}")
            yield request
        except BaseException:
            logs.seek(0)
            print(logs.read().decode(errors="replace")[-8000:])
            raise
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)


def run_demo(request, mode, mobile):
    options = {
        "args": ["--headless=new", "--disable-dev-shm-usage", "--window-size=1280,900"],
    }
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    if chrome:
        options["binary"] = chrome
    if mobile:
        options["mobileEmulation"] = {
            "deviceMetrics": {"width": 390, "height": 844, "pixelRatio": 2, "touch": True, "mobile": True}
        }
    session = request("POST", "/session", {"capabilities": {"alwaysMatch": {
        "browserName": "chrome", "goog:chromeOptions": options
    }}})
    prefix = "/session/" + session["sessionId"]

    def call(method, route, payload=None):
        return request(method, prefix + route, payload)

    def js(source):
        return call("POST", "/execute/sync", {"script": source, "args": []})

    def button(selector):
        return call("POST", "/element", {"using": "css selector", "value": selector})[ELEMENT]

    def click(element):
        if not mobile:
            call("POST", "/element/" + element + "/click", {})
            return
        call("POST", "/actions", {"actions": [{
            "type": "pointer", "id": "finger", "parameters": {"pointerType": "touch"},
            "actions": [
                {"type": "pointerMove", "duration": 0, "origin": {ELEMENT: element}, "x": 0, "y": 0},
                {"type": "pointerDown", "button": 0},
                {"type": "pause", "duration": 35},
                {"type": "pointerUp", "button": 0},
            ],
        }]})
        call("DELETE", "/actions")

    def space(element):
        call("POST", "/element/" + element + "/value", {"text": " ", "value": [" "]})

    def state():
        return js("return {live, lane, y, queued:raf!==null, end, width:innerWidth, scroll:document.documentElement.scrollWidth}")

    try:
        call("POST", "/url", {"url": (ROOT / "lite.html").as_uri() + "?" + mode})
        expected_title = "Ночной заезд" if mode == "kairo" else "Защита башни"
        assert expected_title in js("return document.querySelector('h1').textContent")
        initial = state()
        assert not initial["live"] and not initial["queued"], initial
        assert initial["scroll"] <= initial["width"], initial

        left = button('button[aria-label="Влево"]')
        right = button('button[aria-label="Вправо"]')
        center = button('section button:nth-child(2)')
        click(center)
        assert state()["live"] and state()["queued"], state()
        (click if mobile else space)(left)
        after_left = state()
        assert after_left["lane"] == 0 and after_left["live"], after_left
        (click if mobile else space)(right)
        after_right = state()
        assert after_right["lane"] == 1 and after_right["live"], after_right

        click(center)
        paused = state()
        assert not paused["live"] and not paused["queued"], paused
        time.sleep(0.25)
        assert state()["y"] == paused["y"], state()
        click(center)
        resumed = state()
        assert resumed["live"] and resumed["queued"], resumed
        click(right)
        assert state()["lane"] == 2, state()
        click(center)
        assert not state()["live"] and not state()["queued"], state()
        print(f"PASS {mode}: {'mobile emulation / touch' if mobile else 'desktop / keyboard'}")
    finally:
        call("DELETE", "")


if __name__ == "__main__":
    with webdriver() as request:
        for mode in ("kairo", "eclipse"):
            for mobile in (False, True):
                run_demo(request, mode, mobile)
