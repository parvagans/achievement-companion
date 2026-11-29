from __future__ import annotations

import json
import re
import sys
from typing import Any


_GRADES = {"B": "bronze", "S": "silver", "G": "gold", "P": "platinum"}
_MAX_TROPHIES = 1000
MAX_TROPHY_XML_BYTES = 512 * 1024


def prepare_trophy_xml(data: bytes) -> str:
  if len(data) > MAX_TROPHY_XML_BYTES:
    raise ValueError("Trophy metadata is too large.")
  xml = data.decode("utf-8-sig")
  # Known trophy metadata can declare this DTD, but has no need for entities,
  # an internal subset or any file/network lookup.
  xml = re.sub(r"""<!DOCTYPE\s+trophyconf\s+SYSTEM\s+(['"])trophyconf\.dtd\1\s*>""", "", xml, count=1)
  if re.search(r"<!\s*(?:DOCTYPE|ENTITY)\b", xml, re.IGNORECASE):
    raise ValueError("Unsupported trophy XML declarations.")
  return xml


def parse_trophy_xml(xml: str, set_id: str) -> tuple[str, dict[int, dict[str, Any]]]:
  from xml.etree import ElementTree

  try:
    root = ElementTree.fromstring(xml)
  except ElementTree.ParseError as error:
    raise ValueError("Malformed trophy metadata.") from error
  if root.tag != "trophyconf" or (root.findtext("npcommid") or "").strip() != set_id:
    raise ValueError("Trophy metadata does not match the verified set.")
  title = (root.findtext("title-name") or "").strip()[:256]
  rows: dict[int, dict[str, Any]] = {}
  for trophy in root.findall("trophy"):
    raw_id = trophy.get("id", "")
    if not re.fullmatch(r"[0-9]{1,3}", raw_id):
      raise ValueError("Invalid trophy ID.")
    trophy_id = int(raw_id)
    trophy_title = (trophy.findtext("name") or "").strip()[:256]
    if trophy_id in rows or not trophy_title or len(rows) >= _MAX_TROPHIES:
      raise ValueError("Invalid trophy metadata.")
    rows[trophy_id] = {
      "id": trophy_id, "title": trophy_title,
      "description": (trophy.findtext("detail") or "").strip()[:2048],
      "grade": _GRADES.get(trophy.get("ttype", ""), "unknown"),
      "hidden": trophy.get("hidden") == "yes",
    }
  if not title or not rows:
    raise ValueError("No trophy metadata.")
  return title, rows


if __name__ == "__main__":
  if len(sys.argv) != 2:
    raise SystemExit(2)
  try:
    xml = prepare_trophy_xml(sys.stdin.buffer.read(MAX_TROPHY_XML_BYTES + 1))
    title, rows = parse_trophy_xml(xml, sys.argv[1])
    sys.stdout.buffer.write(json.dumps([title, rows], ensure_ascii=False).encode("utf-8"))
  except (ImportError, OSError, ValueError):
    raise SystemExit(1)
