#!/usr/bin/env python3
"""
Split Complete Study Guide Part 4 HTML into 7 domain-specific HTML files.
Output: data/sets/ccar-p/Complete Study Guide - Part 4 Domain {n} - {name}.html
"""

import re
import sys
from pathlib import Path

SRC = Path(r"C:/Users/saravanan.sankaran/CCAR-F/anthropic-exam-sim/data/sets/ccar-p/Complete Study Guide - Part 4 Practice.html")
OUT_DIR = Path(r"C:/Users/saravanan.sankaran/CCAR-F/anthropic-exam-sim/data/sets/ccar-p")

DOMAIN_NAMES = {
    1: "Solution Design & Architecture",
    2: "Models, Prompting & Context",
    3: "Integration",
    4: "Evaluation, Testing & Optimization",
    5: "Governance, Safety & Risk",
    6: "Stakeholder Communication",
    7: "Developer Productivity",
}

HTML_HEAD = """\
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="set-id" content="{set_id}">
  <meta name="set-title" content="{set_title}">
  <meta name="set-rating" content="5">
</head>
<body>
"""
HTML_FOOT = "</body>\n</html>\n"


def main():
    src_html = SRC.read_text(encoding="utf-8")

    # Split into question card blocks
    card_pattern = re.compile(
        r'(<div class="question-card".*?</div>\s*</div>\s*</div>\s*)\n',
        re.DOTALL
    )

    # Collect all question-card blocks with their domain
    domain_cards: dict[int, list[str]] = {d: [] for d in range(1, 8)}

    for m in re.finditer(r'  <div class="question-card".*?(?=\n  <div class="question-card"|\n</body>)', src_html, re.DOTALL):
        card = m.group(0)
        kl = re.search(r'<div class="key-learning-text">Domain (\d+):', card)
        if kl:
            d = int(kl.group(1))
            if d in domain_cards:
                domain_cards[d].append(card)

    for d, cards in sorted(domain_cards.items()):
        name = DOMAIN_NAMES[d]
        set_id = f"sg-ccar-p-d{d}-practice"
        set_title = f"Part 4 \u2013 Domain {d}: {name} ({len(cards)}Q)"
        fname = f"Complete Study Guide - Part 4 D{d} - {name}.html"
        out_path = OUT_DIR / fname

        # Renumber question cards so qnum starts at 1 within each domain file
        renumbered = []
        for i, card in enumerate(cards, 1):
            # Update id="q{n}", data-qnum="{n}", choices-{n}, expls-{n}
            orig_qnum_m = re.search(r'data-qnum="(\d+)"', card)
            if not orig_qnum_m:
                renumbered.append(card)
                continue
            orig = orig_qnum_m.group(1)
            card = card.replace(f'id="q{orig}"', f'id="q{i}"')
            card = card.replace(f'data-qnum="{orig}"', f'data-qnum="{i}"')
            card = card.replace(f'id="choices-{orig}"', f'id="choices-{i}"')
            card = card.replace(f'id="expls-{orig}"', f'id="expls-{i}"')
            renumbered.append(card)

        with open(out_path, "w", encoding="utf-8") as f:
            f.write(HTML_HEAD.format(set_id=set_id, set_title=set_title))
            for card in renumbered:
                f.write(card)
                f.write("\n")
            f.write(HTML_FOOT)

        print(f"D{d} ({len(cards)}Q) -> {fname}")

    print("Done.")


if __name__ == "__main__":
    main()
