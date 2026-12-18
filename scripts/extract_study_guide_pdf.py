#!/usr/bin/env python3
"""
Extract Part 4 (200Q practice) and Part 5 (70Q mock) from
CCAR-P Complete Study Guide - Curated QnA.pdf

Output:
  data/sets/ccar-p/Complete Study Guide - Part 4 Practice.html
  data/sets/ccar-p/Complete Study Guide - Part 5 Mock Exam.html
"""

import re
import sys
import html as html_module
import pdfplumber
from pathlib import Path

PDF_PATH = r"C:/Users/saravanan.sankaran/OneDrive - Perficient, Inc/Claude Learning/Claude CA-P/CCAR-P Complete Study Guide - Curated QnA.pdf"

DOMAIN_NAMES = {
    1: 'Solution Design & Architecture',
    2: 'Claude Models, Prompting & Context Engineering',
    3: 'Integration',
    4: 'Evaluation, Testing & Optimization',
    5: 'Governance, Safety & Risk Management',
    6: 'Stakeholder Communication & Lifecycle Management',
    7: 'Developer Productivity & Operational Enablement',
}
OUTPUT_DIR = Path(r"C:/Users/saravanan.sankaran/CCAR-F/anthropic-exam-sim/data/sets/ccar-p")

# 0-indexed page ranges
PART4_PAGES = range(16, 122)   # PDF pages 17-122 (Part 4 intro + 200 Qs)
PART5_PAGES = range(122, 146)  # PDF pages 123-146 (70 mock questions)
KEY_PAGES   = range(146, 149)  # PDF pages 147-149 (answer key table)

LETTER_TO_IDX = {'A': 0, 'B': 1, 'C': 2, 'D': 3}


def strip_boilerplate(text: str) -> str:
    text = re.sub(r'Curated Q&A CCAR-P · Complete Study Guide\n?', '', text)
    text = re.sub(r'Domain \d+: .+?\(\d+%\)\n?', '', text)
    text = re.sub(r'Original practice questions written to[^\n]+Page \d+ of 154\n?', '', text)
    return text


def get_pages_text(pdf, pages) -> str:
    parts = []
    for i in pages:
        t = pdf.pages[i].extract_text() or ''
        parts.append(strip_boilerplate(t))
    return '\n'.join(parts)


def parse_choices(block: str) -> dict[str, str]:
    """Extract A/B/C/D choice texts from a question block."""
    positions: dict[str, int] = {}
    for letter in 'ABCD':
        m = re.search(rf'\n{letter}\. ', block)
        if m:
            positions[letter] = m.start()

    if not positions:
        return {}

    sorted_letters = sorted(positions, key=lambda l: positions[l])
    choices: dict[str, str] = {}

    for i, letter in enumerate(sorted_letters):
        start_offset = len(f'\n{letter}. ')
        start = positions[letter] + start_offset
        if i + 1 < len(sorted_letters):
            end = positions[sorted_letters[i + 1]]
        else:
            am = re.search(r'\nAnswer:', block[positions[letter]:])
            end = positions[letter] + am.start() if am else len(block)
        choices[letter] = re.sub(r'\s+', ' ', block[start:end].strip())

    return choices


def split_wrong_explanations(wrong_text: str, correct: str) -> dict[str, str]:
    """Split 'Why the other options are wrong' into per-letter parts."""
    wrong_letters = [l for l in 'ABCD' if l != correct]
    wrong_text = wrong_text.strip()

    # Split on a letter at start-of-string or after ". "
    parts = re.split(r'(?:^|(?<=\. ))([A-D])(?::\s+|\s+)', wrong_text)
    result: dict[str, str] = {}
    for j in range(1, len(parts), 2):
        if j + 1 < len(parts):
            ltr = parts[j]
            expl = parts[j + 1].strip().rstrip('. ')
            if ltr in wrong_letters:
                result[ltr] = expl

    # Fallback: use full text for all wrong options
    if not result:
        for l in wrong_letters:
            result[l] = wrong_text

    return result


def parse_q4_question(q_num: int, domain: int, skill: str, block: str):
    """Parse one Part 4 question block into a dict."""
    choices = parse_choices(block)
    if not choices:
        print(f"  SKIP Q{q_num}: no choices", file=sys.stderr)
        return None

    # Stem: first newline after header → first "\nA. "
    first_newline = block.find('\n')
    choice_a = re.search(r'\nA\. ', block)
    if not choice_a:
        return None
    stem = re.sub(r'\s+', ' ', block[first_newline:choice_a.start()].strip())

    # Answer letter
    am = re.search(r'\nAnswer:\s+([A-D])', block)
    if not am:
        print(f"  SKIP Q{q_num}: no answer", file=sys.stderr)
        return None
    correct = am.group(1)

    # Why correct
    wc = re.search(
        rf'Why {correct} is correct:\s+(.+?)(?=Why the other options are wrong:|$)',
        block, re.DOTALL
    )
    correct_expl = re.sub(r'\s+', ' ', wc.group(1).strip()) if wc else ''

    # Why others wrong
    wo = re.search(r'Why the other options are wrong:\s*(.+?)$', block, re.DOTALL)
    wrong_expls: dict[str, str] = {}
    if wo:
        wt = re.sub(r'\s+', ' ', wo.group(1).strip())
        wrong_expls = split_wrong_explanations(wt, correct)

    return {
        'num': q_num,
        'domain': domain,
        'skill': skill,
        'stem': stem,
        'choices': choices,
        'correct': correct,
        'correct_idx': LETTER_TO_IDX[correct],
        'correct_expl': correct_expl,
        'wrong_expls': wrong_expls,
    }


def build_q4_card(q: dict) -> str:
    num = q['num']
    correct_idx = q['correct_idx']

    choices_html = ''
    for letter in 'ABCD':
        idx = LETTER_TO_IDX[letter]
        txt = html_module.escape(q['choices'].get(letter, ''))
        choices_html += (
            f'\n        <div class="choice-row" data-idx="{idx}" onclick="selectChoice(this)">'
            f'<div class="choice-ctrl"></div>'
            f'<span class="choice-letter">{letter}.</span>'
            f'<div class="choice-text">{txt}</div></div>'
        )

    expls_html = ''
    for letter in 'ABCD':
        idx = LETTER_TO_IDX[letter]
        if letter == q['correct']:
            et = html_module.escape(q['correct_expl'])
        else:
            et = html_module.escape(q['wrong_expls'].get(letter, ''))
        expls_html += (
            f'\n        <div class="expl-block" data-idx="{idx}">'
            f'<div class="expl-badge">{letter}</div>'
            f'<div class="expl-body"><div class="expl-label">Explanation</div>'
            f'<div class="expl-text">{et}</div></div></div>'
        )

    # Format matches parser.ts normalizeDomain regex: "Domain <CanonicalName>"
    domain_name = DOMAIN_NAMES.get(q['domain'], f"Domain {q['domain']}")
    key_txt = html_module.escape(f"Domain {domain_name}")
    stem_html = html_module.escape(q['stem'])

    return (
        f'  <div class="question-card" id="q{num}" data-qnum="{num}" data-correct="[{correct_idx}]">\n'
        f'    <div class="question-body">\n'
        f'      <div class="question-stem"><p>{stem_html}</p></div>\n'
        f'      <div class="choices-section" id="choices-{num}">{choices_html}\n      </div>\n'
        f'      <div class="explanations-section quiz-hidden" id="expls-{num}">{expls_html}\n      </div>\n'
        f'      <div class="key-learning-box quiz-hidden">\n'
        f'        <div class="key-learning-label">💡 Key Learning Point</div>\n'
        f'        <div class="key-learning-text">{key_txt}</div>\n'
        f'      </div>\n'
        f'    </div>\n'
        f'  </div>\n'
    )


def build_q5_card(q: dict, answer_info: dict) -> str:
    num = q['num']
    correct_letter = answer_info['answer']
    correct_idx = LETTER_TO_IDX[correct_letter]
    part4_q = answer_info['part4_q']
    domain = answer_info['domain']

    choices_html = ''
    for letter in 'ABCD':
        idx = LETTER_TO_IDX[letter]
        txt = html_module.escape(q['choices'].get(letter, ''))
        choices_html += (
            f'\n        <div class="choice-row" data-idx="{idx}" onclick="selectChoice(this)">'
            f'<div class="choice-ctrl"></div>'
            f'<span class="choice-letter">{letter}.</span>'
            f'<div class="choice-text">{txt}</div></div>'
        )

    expls_html = ''
    for letter in 'ABCD':
        idx = LETTER_TO_IDX[letter]
        if letter == correct_letter:
            et = html_module.escape(f'Correct. Full explanation: see Part 4 Q{part4_q}.')
        else:
            et = html_module.escape(f'Incorrect. Full explanation: see Part 4 Q{part4_q}.')
        expls_html += (
            f'\n        <div class="expl-block" data-idx="{idx}">'
            f'<div class="expl-badge">{letter}</div>'
            f'<div class="expl-body"><div class="expl-label">Explanation</div>'
            f'<div class="expl-text">{et}</div></div></div>'
        )

    domain_name = DOMAIN_NAMES.get(domain, f'Domain {domain}')
    key_txt = html_module.escape(f'Domain {domain_name} \u00b7 See Part 4 Q{part4_q} for full explanation')
    stem_html = html_module.escape(q['stem'])

    return (
        f'  <div class="question-card" id="q{num}" data-qnum="{num}" data-correct="[{correct_idx}]">\n'
        f'    <div class="question-body">\n'
        f'      <div class="question-stem"><p>{stem_html}</p></div>\n'
        f'      <div class="choices-section" id="choices-{num}">{choices_html}\n      </div>\n'
        f'      <div class="explanations-section quiz-hidden" id="expls-{num}">{expls_html}\n      </div>\n'
        f'      <div class="key-learning-box quiz-hidden">\n'
        f'        <div class="key-learning-label">💡 Key Learning Point</div>\n'
        f'        <div class="key-learning-text">{key_txt}</div>\n'
        f'      </div>\n'
        f'    </div>\n'
        f'  </div>\n'
    )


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


def extract_part4(pdf) -> list[dict]:
    text = get_pages_text(pdf, PART4_PAGES)

    # Slice from first Q1 header
    first_q = re.search(r'Q1\s+Domain\s+1\s*·', text)
    if first_q:
        text = text[first_q.start():]

    headers = list(re.finditer(r'Q(\d+)\s+Domain\s+(\d+)\s*·\s*([^\n]+)', text))
    print(f"  Found {len(headers)} Q headers", file=sys.stderr)

    questions = []
    for i, m in enumerate(headers):
        q_num = int(m.group(1))
        domain = int(m.group(2))
        skill = m.group(3).strip()
        start = m.start()
        end = headers[i + 1].start() if i + 1 < len(headers) else len(text)
        block = text[start:end]

        q = parse_q4_question(q_num, domain, skill, block)
        if q:
            questions.append(q)

    return questions


def extract_part5_questions(pdf) -> list[dict]:
    text = get_pages_text(pdf, PART5_PAGES)

    headers = list(re.finditer(r'(?:^|\n)M(\d+)\n', text))
    print(f"  Found {len(headers)} M headers", file=sys.stderr)

    questions = []
    for i, m in enumerate(headers):
        m_num = int(m.group(1))
        start = m.start() + (1 if m.group(0).startswith('\n') else 0)
        end = headers[i + 1].start() + 1 if i + 1 < len(headers) else len(text)
        block = '\n' + text[start:end].strip()  # prepend \n for parse_choices

        choices = parse_choices(block)
        # Stem: from after "M{n}\n" to first choice
        inner = text[start:end].strip()
        inner_no_header = re.sub(r'^M\d+\n?', '', inner).strip()
        choice_a = re.search(r'\nA\. ', '\n' + inner_no_header)
        if choice_a:
            stem = re.sub(r'\s+', ' ', inner_no_header[:choice_a.start()].strip())
        else:
            stem = re.sub(r'\s+', ' ', inner_no_header.strip())

        questions.append({'num': m_num, 'stem': stem, 'choices': choices})

    return questions


def extract_answer_key(pdf) -> dict[int, dict]:
    text = get_pages_text(pdf, KEY_PAGES)
    key: dict[int, dict] = {}
    for m in re.finditer(r'M(\d+)\s+([A-D])\s+(\d+)\s+Q(\d+)', text):
        mock_num = int(m.group(1))
        key[mock_num] = {
            'answer': m.group(2),
            'domain': int(m.group(3)),
            'part4_q': int(m.group(4)),
        }
    print(f"  Found {len(key)} answer key entries", file=sys.stderr)
    return key


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    with pdfplumber.open(PDF_PATH) as pdf:
        print(f"PDF: {len(pdf.pages)} pages", file=sys.stderr)

        # --- Part 4 ---
        print("Extracting Part 4 ...", file=sys.stderr)
        p4_qs = extract_part4(pdf)
        print(f"  Parsed {len(p4_qs)} questions", file=sys.stderr)

        out4 = OUTPUT_DIR / "Complete Study Guide - Part 4 Practice.html"
        with open(out4, 'w', encoding='utf-8') as f:
            f.write(HTML_HEAD.format(
                set_id='sg-ccar-p-part4-practice',
                set_title='Complete Study Guide \u2013 Part 4 Practice (200Q)',
            ))
            for q in p4_qs:
                f.write(build_q4_card(q))
            f.write(HTML_FOOT)
        print(f"  Wrote {out4}", file=sys.stderr)

        # --- Part 5 ---
        print("Extracting Part 5 ...", file=sys.stderr)
        p5_qs = extract_part5_questions(pdf)
        print(f"  Parsed {len(p5_qs)} questions", file=sys.stderr)

        print("Extracting answer key ...", file=sys.stderr)
        key = extract_answer_key(pdf)

        out5 = OUTPUT_DIR / "Complete Study Guide - Part 5 Mock Exam.html"
        missing = 0
        with open(out5, 'w', encoding='utf-8') as f:
            f.write(HTML_HEAD.format(
                set_id='sg-ccar-p-part5-mock',
                set_title='Complete Study Guide \u2013 Part 5 Mock Exam (70Q)',
            ))
            for q in p5_qs:
                info = key.get(q['num'])
                if info:
                    f.write(build_q5_card(q, info))
                else:
                    print(f"  WARNING: no key entry for M{q['num']}", file=sys.stderr)
                    missing += 1
            f.write(HTML_FOOT)
        print(f"  Wrote {out5} ({missing} missing key entries)", file=sys.stderr)


if __name__ == '__main__':
    main()
