from flask import Flask, render_template, jsonify
import requests
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# Atom namespace
NS = {"atom": "http://www.w3.org/2005/Atom"}


def _text(element, tag):
    """Safely extract text from a child element."""
    child = element.find(tag, NS)
    return child.text if child is not None else ""


def _attrib(element, tag, attr):
    """Safely extract an attribute from a child element."""
    child = element.find(tag, NS)
    return child.get(attr, "") if child is not None else ""


def _format_date(iso_str: str) -> str:
    """Return a human-readable date string from an ISO-8601 timestamp."""
    if not iso_str:
        return ""
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        day = str(dt.day)  # no leading zero, cross-platform
        return dt.strftime(f"%B {day}, %Y")  # e.g. "June 2, 2025"
    except Exception:
        return iso_str


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/release-notes")
def release_notes():
    try:
        resp = requests.get(FEED_URL, timeout=20, headers={"User-Agent": "BQ-RN-Viewer/1.0"})
        resp.raise_for_status()

        root = ET.fromstring(resp.content)

        feed_title = _text(root, "atom:title")
        feed_updated = _text(root, "atom:updated")

        entries = []
        for entry in root.findall("atom:entry", NS):
            raw_date = _text(entry, "atom:published") or _text(entry, "atom:updated")
            entries.append(
                {
                    "id": _text(entry, "atom:id"),
                    "title": _text(entry, "atom:title"),
                    "content": _text(entry, "atom:content"),   # HTML string
                    "published_raw": raw_date,
                    "published": _format_date(raw_date),
                    "updated": _format_date(_text(entry, "atom:updated")),
                    "link": _attrib(entry, "atom:link", "href"),
                }
            )

        return jsonify(
            {
                "success": True,
                "feed_title": feed_title,
                "feed_updated": feed_updated,
                "count": len(entries),
                "entries": entries,
            }
        )

    except requests.RequestException as exc:
        return jsonify({"success": False, "error": f"Network error: {exc}"}), 502
    except ET.ParseError as exc:
        return jsonify({"success": False, "error": f"XML parse error: {exc}"}), 500
    except Exception as exc:
        return jsonify({"success": False, "error": str(exc)}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
