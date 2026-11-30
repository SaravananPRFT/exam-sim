#!/usr/bin/env python3
"""
Build CCAR-F Practice Exam v2 HTML from LinkedIn Dump PDF.

Pipeline:
  1. Extract & parse PDF -> questions_v2.json
  2. Validate JSON (60 questions, all fields present)
  3. Render CCAR-F_Practice_Exam_v2.html using Set 12 template structure
"""
import re
import json
import html as html_module
import sys
from pathlib import Path

PDF_PATH     = Path("C:/Users/saravanan.sankaran/CCAR-F/Linked In Dump.pdf")
TEMPLATE     = Path("C:/Users/saravanan.sankaran/CCAR-F/anthropic-exam-sim/data/sets/ccar-f/Study Guide - Q&A Set 12.html")
OUT_JSON     = Path("C:/Users/saravanan.sankaran/CCAR-F/anthropic-exam-sim/scripts/questions_v2.json")
OUT_HTML     = Path("C:/Users/saravanan.sankaran/CCAR-F/anthropic-exam-sim/data/sets/ccar-f/LinkedIn Dump.html")

# Plain-text domain names matching CCAR_F_DOMAINS; H() will escape & -> &amp; when emitted into HTML
DOMAIN_NAMES = {
    "1": "Agentic Architecture & Orchestration",
    "2": "Tool Design & MCP Integration",
    "3": "Claude Code Configuration & Workflows",
    "4": "Prompt Engineering & Structured Output",
    "5": "Context Management & Reliability",
}
L2I = {"A": 0, "B": 1, "C": 2, "D": 3, "E": 4}

# ─── Phase 1: Extract PDF ──────────────────────────────────────────────────────

def extract_pdf_text():
    from pdfminer.high_level import extract_text as pm_extract
    pages = []
    from pypdf import PdfReader
    total = len(PdfReader(str(PDF_PATH)).pages)
    for i in range(total):
        t = pm_extract(str(PDF_PATH), page_numbers=[i])
        pages.append(t)
    return pages


def clean_text(raw: str) -> str:
    """Remove footer lines and page numbers, normalise whitespace."""
    # Remove footer pattern
    raw = re.sub(r'CCAR-F Practice Questions v2[^\n]*\n', '', raw)
    # Remove standalone page numbers
    raw = re.sub(r'^\s*\d{1,2}\s*$', '', raw, flags=re.MULTILINE)
    # Collapse more than 2 consecutive blank lines to 2
    raw = re.sub(r'\n{3,}', '\n\n', raw)
    return raw.strip()


# ─── Phase 2: Parse questions section ─────────────────────────────────────────

SCENARIO_HDR = re.compile(r'^Scenario (\d+):\s*(.+)', re.MULTILINE)
QUESTION_HDR = re.compile(
    r'^Question (\d+\.\d+)\s+·\s+Multiple\s+(choice|response)\s+·\s+select\s+(ONE|TWO|THREE)\s+·\s+Domain\s+(\d+)',
    re.MULTILINE | re.IGNORECASE
)
CHOICE_LINE  = re.compile(r'^([A-E])\.\s*(.*)', re.MULTILINE)


def merge_choice_blocks(text_between_choices: list[str]) -> str:
    """Given raw lines between letter markers, clean into one string."""
    merged = " ".join(
        line.strip() for line in text_between_choices
        if line.strip()
    )
    return re.sub(r'\s+', ' ', merged).strip()


def parse_question_block(qnum_str: str, q_type: str, q_count: str, domain: str, block: str):
    """
    Parse one question block (text from after the header to next header).
    Returns dict with question, multi, choices.
    """
    is_multi = (q_type.lower() == "response")
    lines = block.split('\n')

    # Find all choice positions
    choice_positions = []
    for i, line in enumerate(lines):
        m = CHOICE_LINE.match(line)
        if m:
            choice_positions.append((i, m.group(1), m.group(2).strip()))

    if not choice_positions:
        # Fallback: probably all choice text is on separate lines
        pass

    # Question stem: everything before the first choice
    stem_lines = lines[:choice_positions[0][0]] if choice_positions else lines
    stem = " ".join(l.strip() for l in stem_lines if l.strip())
    stem = re.sub(r'\s+', ' ', stem).strip()
    # Remove trailing (Select TWO.) / (Select TWO) from stem if present
    stem = re.sub(r'\s*\(Select\s+TWO\.?\)\s*$', '', stem, flags=re.IGNORECASE).strip()

    # Parse choices
    choices = []
    for ci, (pos, letter, inline_text) in enumerate(choice_positions):
        end_pos = choice_positions[ci + 1][0] if ci + 1 < len(choice_positions) else len(lines)
        # Collect all lines for this choice
        all_lines = [inline_text] if inline_text else []
        for li in range(pos + 1, end_pos):
            stripped = lines[li].strip()
            if stripped:
                all_lines.append(stripped)
        choice_text = re.sub(r'\s+', ' ', " ".join(all_lines)).strip()
        choices.append({"letter": letter, "text": choice_text})

    return {
        "stem": stem,
        "multi": is_multi,
        "domain": domain,
        "choices": choices,
    }


def parse_questions_section(text: str, scenarios: dict) -> dict:
    """
    Returns {qnum_str: {stem, multi, domain, choices, scenario_text}}.
    scenarios: {scenario_num_str: (title, intro_text)}
    """
    questions = {}
    # Find all question headers
    q_matches = list(QUESTION_HDR.finditer(text))
    for qi, m in enumerate(q_matches):
        qnum_str = m.group(1)          # e.g. "1.1"
        q_type   = m.group(2)          # "choice" or "response"
        q_count  = m.group(3)          # "ONE", "TWO", etc.
        domain   = m.group(4)          # "1" .. "5"
        block_start = m.end()
        block_end   = q_matches[qi + 1].start() if qi + 1 < len(q_matches) else len(text)
        block = text[block_start:block_end]
        parsed = parse_question_block(qnum_str, q_type, q_count, domain, block)
        # Determine scenario number from qnum (e.g. "1.1" -> "1")
        scenario_num = qnum_str.split('.')[0]
        parsed['scenario_text'] = scenarios.get(scenario_num, ("", ""))[1]
        questions[qnum_str] = parsed
    return questions


def extract_scenarios(text: str) -> dict:
    """
    Returns {scenario_num: (title, intro_text)}.
    """
    scenarios = {}
    s_matches = list(SCENARIO_HDR.finditer(text))
    q_first_matches = list(QUESTION_HDR.finditer(text))
    # Build a quick lookup of first question position per scenario
    first_q_pos = {}
    for m in q_first_matches:
        snum = m.group(1).split('.')[0]
        if snum not in first_q_pos:
            first_q_pos[snum] = m.start()

    for sm in s_matches:
        snum  = sm.group(1)
        title = sm.group(2).strip()
        intro_start = sm.end()
        intro_end   = first_q_pos.get(snum, sm.end() + 500)
        intro_text  = text[intro_start:intro_end]
        intro_text  = re.sub(r'\s+', ' ', intro_text).strip()
        scenarios[snum] = (title, intro_text)
    return scenarios


# ─── Phase 3: Parse answer key ────────────────────────────────────────────────

ANSWER_HDR   = re.compile(r'^(\d+\.\d+)\s+[—\-]+\s+Correct:\s+([A-E](?:,\s*[A-E])*)', re.MULTILINE)
WHY_NOT_RE   = re.compile(r'Why not the others:\s*(.*)', re.DOTALL)

# Match segments in "Why not the others" like "A text; B text"
# We look for "; [A-E] " as a split boundary (not at start of string)
# Also handle "A and B text; C text" patterns
WHY_SPLIT_RE = re.compile(r'(?:;\s*)(?=[A-E](?:\s+and\s+[A-E])*\s+\w)')


def parse_why_not(why_text: str, correct_letters: set) -> dict:
    """
    Parse "Why not the others" text into {letter: explanation}.
    Returns mapping for incorrect choices. correct_letters entries are skipped.
    """
    result = {}
    # Split by semicolons that are followed by a letter (possibly "A and B")
    # First, let's try to split on ";\s*[A-E] " patterns
    segments = WHY_SPLIT_RE.split(why_text)
    for seg in segments:
        seg = seg.strip()
        if not seg:
            continue
        # Find which letters this segment starts with
        m = re.match(r'^([A-E](?:\s+and\s+[A-E])*)\s+(.+)', seg, re.DOTALL)
        if m:
            letters_part = m.group(1)
            explanation = re.sub(r'\s+', ' ', m.group(2)).strip()
            explanation = explanation.rstrip(';').rstrip('.').strip()
            # Extract all letters mentioned
            letters = re.findall(r'[A-E]', letters_part)
            for letter in letters:
                if letter not in correct_letters:
                    result[letter] = explanation
        else:
            # Try without the leading letter pattern - might be continuation
            pass
    return result


def parse_answer_key(text: str) -> dict:
    """
    Returns {qnum_str: {correct_letters, correct_indices, is_multi, rationale, why_not_map}}.
    """
    answers = {}
    a_matches = list(ANSWER_HDR.finditer(text))
    for ai, m in enumerate(a_matches):
        qnum_str      = m.group(1)
        correct_raw   = m.group(2)
        correct_letters = set(re.findall(r'[A-E]', correct_raw))
        block_start = m.end()
        block_end   = a_matches[ai + 1].start() if ai + 1 < len(a_matches) else len(text)
        block = text[block_start:block_end].strip()

        # Split into rationale and "Why not"
        wn_match = re.search(r'Why not the others:', block, re.IGNORECASE)
        if wn_match:
            rationale_raw = block[:wn_match.start()].strip()
            why_not_raw   = block[wn_match.end():].strip()
        else:
            rationale_raw = block.strip()
            why_not_raw   = ""

        rationale = re.sub(r'\s+', ' ', rationale_raw).strip()
        why_not_map = parse_why_not(why_not_raw, correct_letters) if why_not_raw else {}

        answers[qnum_str] = {
            "correct_letters": sorted(correct_letters),
            "correct_indices": sorted(L2I[l] for l in correct_letters),
            "is_multi": len(correct_letters) > 1,
            "rationale": rationale,
            "why_not_map": why_not_map,
        }
    return answers


# ─── Phase 4: Merge into question objects ─────────────────────────────────────

def build_qnum(scenario: int, q_in_scenario: int) -> int:
    """Convert e.g. scenario=1, q=1 -> qnum=1; scenario=2, q=1 -> qnum=11."""
    return (scenario - 1) * 10 + q_in_scenario


def merge_data(questions: dict, answers: dict) -> list:
    """
    Combine question content with answers. Returns list of 60 question objects
    sorted by sequential qnum 1-60.
    """
    result = []
    for qnum_str, qdata in questions.items():
        parts = qnum_str.split('.')
        scenario_n = int(parts[0])
        q_n        = int(parts[1])
        qnum       = build_qnum(scenario_n, q_n)

        ans = answers.get(qnum_str, {})
        correct_letters = ans.get("correct_letters", [])
        correct_indices = ans.get("correct_indices", [])
        is_multi        = ans.get("is_multi", False)
        rationale       = ans.get("rationale", "")
        why_not_map     = ans.get("why_not_map", {})

        # Build per-choice explanations
        explanations = []
        for c in qdata["choices"]:
            letter = c["letter"]
            if letter in (ans.get("correct_letters") or []):
                explanations.append(rationale)
            else:
                explanations.append(why_not_map.get(letter, ""))

        result.append({
            "qnum":        qnum,
            "label":       qnum_str,       # "1.1", "2.3", etc.
            "scenario":    qdata["scenario_text"],
            "domain":      qdata["domain"],
            "question":    qdata["stem"],
            "multi":       is_multi,
            "choices":     qdata["choices"],
            "correct":     correct_indices,
            "explanations": explanations,
            "key_learning": rationale + f" Domain {DOMAIN_NAMES.get(qdata['domain'], '')}",
        })

    result.sort(key=lambda x: x["qnum"])
    return result


# ─── Phase 5: Validate ────────────────────────────────────────────────────────

def validate(questions: list) -> list:
    errors = []
    if len(questions) != 60:
        errors.append(f"Expected 60 questions, got {len(questions)}")
    seen_nums = set()
    for q in questions:
        n = q["qnum"]
        if n in seen_nums:
            errors.append(f"Duplicate qnum {n}")
        seen_nums.add(n)
        for field in ("scenario", "question", "choices", "correct", "key_learning"):
            if not q.get(field):
                errors.append(f"Q{n}: missing {field}")
        if not q["multi"] and len(q["correct"]) != 1:
            errors.append(f"Q{n}: single-select but {len(q['correct'])} correct indices")
        if q["multi"] and len(q["correct"]) < 2:
            errors.append(f"Q{n}: multi but {len(q['correct'])} correct indices")
        if len(q["explanations"]) != len(q["choices"]):
            errors.append(f"Q{n}: {len(q['choices'])} choices but {len(q['explanations'])} explanations")
    return errors


# ─── Phase 6: Render HTML ─────────────────────────────────────────────────────

H = html_module.escape


def render_choice_rows(choices, q):
    rows = []
    for c in choices:
        rows.append(
            f'                    <div class="choice-row" data-idx="{L2I[c["letter"]]}" onclick="selectChoice(this)">\n'
            f'                        <div class="choice-ctrl"></div>\n'
            f'                        <span class="choice-letter">{H(c["letter"])}.</span>\n'
            f'                        <div class="choice-text">{H(c["text"])}</div>\n'
            f'                    </div>'
        )
    return "\n".join(rows)


def render_expl_blocks(choices, explanations):
    blocks = []
    for i, (c, expl) in enumerate(zip(choices, explanations)):
        blocks.append(
            f'                    <div class="expl-block" data-idx="{i}">\n'
            f'                        <div class="expl-badge">{H(c["letter"])}</div>\n'
            f'                        <div class="expl-body">\n'
            f'                            <div class="expl-label">Explanation</div>\n'
            f'                            <div class="expl-text">{H(expl) if expl else "See key learning point."}</div>\n'
            f'                        </div>\n'
            f'                    </div>'
        )
    return "\n".join(blocks)


def render_question_card(q):
    n       = q["qnum"]
    label   = q["label"]
    correct = json.dumps(q["correct"])
    multi   = ' data-multi="true"' if q["multi"] else ''
    mbadge  = '                    <span class="multi-badge">Select two</span>' if q["multi"] else ''
    title   = f"Question {n} ({label})"
    stem    = H(f'SCENARIO: {q["scenario"]}') + "  " + H(f'QUESTION: {q["question"]}')
    stem    = stem.replace('  ', '<br/><br/>')
    choice_rows  = render_choice_rows(q["choices"], q)
    expl_blocks  = render_expl_blocks(q["choices"], q["explanations"])
    key_learning = H(q["key_learning"])
    domain_tag   = H(DOMAIN_NAMES.get(q["domain"], f"Domain {q['domain']}").replace("&amp;", "&"))

    return f"""        <div class="question-card" id="q{n}" data-qnum="{n}" data-correct="{H(correct)}"{multi}>
            <div class="question-header" onclick="toggleQuestion(this)">
                <div class="question-header-left">
                    <div class="q-status-dot" id="dot-{n}"></div>
                    <span class="q-title">{H(title)}</span>
                    {mbadge}
                    <span class="q-badge" id="badge-{n}"></span>
                </div>
                <span class="q-collapse-icon">&#8743;</span>
            </div>
            <div class="question-body">
                <div class="question-stem"><p>{stem}</p></div>
                <div class="choices-section" id="choices-{n}">
{choice_rows}
                </div>
                <div class="explanations-section quiz-hidden" id="expls-{n}">
{expl_blocks}
                </div>
                <div class="key-learning-box quiz-hidden">
                    <div class="key-learning-label">&#128161; Key Learning Point</div>
                    <div class="key-learning-text">{key_learning}</div>
                </div>
            </div>
        </div>"""


def render_nav_pills(questions):
    pills = ['    <span class="qnav-lbl">Go to:</span>', '    <a class="nav-pill" href="#toc">Contents</a>']
    for q in questions:
        n = q["qnum"]
        pills.append(f'    <a class="nav-pill" href="#q{n}">Q{n}</a>')
    return "\n".join(pills)


def render_toc(questions):
    items = []
    for q in questions:
        n    = q["qnum"]
        stem = q["question"][:80].replace("<", "&lt;").replace(">", "&gt;")
        items.append(
            f'<li><a href="#q{n}"><span class="toc-num">Q{n}</span>'
            f'<span class="toc-text">SCENARIO: {H(q["scenario"][:60])}...</span></a></li>'
        )
    return "\n".join(items)


def render_quiz_data(questions):
    data = []
    for q in questions:
        data.append({
            "num": q["qnum"],
            "correctIndices": q["correct"],
            "isMulti": q["multi"],
        })
    return json.dumps(data, separators=(',', ':'))


def build_html(questions: list) -> str:
    template_text = TEMPLATE.read_text(encoding="utf-8")

    # ── Extract head (everything before </head>) ──────────────────────────────
    head_match = re.search(r'<head>(.*?)</head>', template_text, re.DOTALL)
    head_content = head_match.group(1)
    # Update title and add meta tags for the exam simulator
    head_content = re.sub(
        r'<title>.*?</title>',
        '<title>CCAR-F Practice Exam &mdash; LinkedIn Dump</title>',
        head_content
    )
    head_content += '\n    <meta name="set-id" content="linkedin-dump">\n    <meta name="set-title" content="LinkedIn Dump">'

    # ── Build all question cards ───────────────────────────────────────────────
    cards = "\n".join(render_question_card(q) for q in questions)

    # ── Nav pills ─────────────────────────────────────────────────────────────
    nav_pills_html = render_nav_pills(questions)

    # ── TOC items ─────────────────────────────────────────────────────────────
    toc_items = render_toc(questions)

    # ── QUIZ_DATA for JS ──────────────────────────────────────────────────────
    quiz_data_js = render_quiz_data(questions)

    html_parts = []
    html_parts.append('<!DOCTYPE html>')
    html_parts.append('<html lang="en">')
    html_parts.append('<head>')
    html_parts.append(head_content)
    html_parts.append('</head>')
    html_parts.append('<body>')
    html_parts.append('')
    html_parts.append('<header class="site-header">')
    html_parts.append('    <div class="site-logo">CCAR-F <em>Practice Exam</em></div>')
    html_parts.append('    <div class="header-actions">')
    html_parts.append('        <span style="color:#9ea8b3;font-size:0.82rem;">Version 2</span>')
    html_parts.append('        <a href="#toc">Contents</a>')
    html_parts.append('    </div>')
    html_parts.append('</header>')
    html_parts.append('')
    # Stats panel (copied from template using balanced-div extraction)
    sp_start = template_text.find('<!-- Stats panel')
    sp_div_start = template_text.find('<div class="stats-panel"', sp_start)
    # Walk forward counting open/close divs to find the matching closing tag
    depth = 0
    pos = sp_div_start
    sp_end = sp_div_start
    while pos < len(template_text):
        open_m  = re.search(r'<div\b', template_text[pos:])
        close_m = re.search(r'</div>', template_text[pos:])
        if not close_m:
            break
        if open_m and open_m.start() < close_m.start():
            depth += 1
            pos += open_m.start() + 4
        else:
            depth -= 1
            sp_end = pos + close_m.start() + 6
            pos += close_m.start() + 6
            if depth == 0:
                break
    html_parts.append(template_text[sp_start:sp_end])
    html_parts.append('')
    html_parts.append('<div class="hero">')
    html_parts.append('    <div class="hero-eyebrow">Claude Certified Architect Foundations</div>')
    html_parts.append('    <h1>Practice Exam &mdash; LinkedIn Dump</h1>')
    html_parts.append('    <p class="hero-sub">Select your answers, then click <strong style="color:#a78bfa;">Submit Quiz</strong> to see results</p>')
    html_parts.append('</div>')
    html_parts.append('')
    html_parts.append('<div class="qnav">')
    html_parts.append(nav_pills_html)
    html_parts.append('</div>')
    html_parts.append('')
    html_parts.append('<div class="page-body">')
    html_parts.append('')
    html_parts.append('    <div class="toc-wrap" id="toc">')
    html_parts.append('        <div class="toc-head">')
    html_parts.append('            <h2>Table of Contents</h2>')
    html_parts.append('            <span class="toc-count">60 questions</span>')
    html_parts.append('        </div>')
    html_parts.append(f'        <ol class="toc-list">{toc_items}</ol>')
    html_parts.append('    </div>')
    html_parts.append('')
    html_parts.append('    <div class="controls-bar">')
    html_parts.append('        <button class="ctrl-btn" onclick="collapseAll()">Collapse all</button>')
    html_parts.append('        <button class="ctrl-btn" onclick="expandAll()">Expand all</button>')
    html_parts.append('    </div>')
    html_parts.append('')
    html_parts.append(cards)
    html_parts.append('')
    html_parts.append('</div>')
    html_parts.append('')
    html_parts.append('<footer class="page-footer">')
    html_parts.append('    <p><strong>CCAR-F Practice Exam &mdash; Version 2</strong></p>')
    html_parts.append('    <p style="margin-top:4px;">Based on: CCAR-F Practice Questions v2 &mdash; Matthew Purcell</p>')
    html_parts.append('</footer>')
    html_parts.append('')
    html_parts.append('<div class="submit-bar" id="submit-bar">')
    html_parts.append('    <div class="submit-progress">')
    html_parts.append('        <strong id="answered-count">0</strong> / 60 answered')
    html_parts.append('    </div>')
    html_parts.append('    <button class="submit-btn" id="submit-btn" onclick="submitQuiz()">Submit Quiz</button>')
    html_parts.append('</div>')
    html_parts.append('')
    html_parts.append('<button class="fab" onclick="window.scrollTo({top:0,behavior:\'smooth\'})" title="Back to top">&#8679;</button>')
    html_parts.append('')
    html_parts.append('<script>')
    html_parts.append(f'    const QUIZ_DATA = {quiz_data_js};')
    html_parts.append('    const TOTAL_Q = 60;')
    html_parts.append('')

    # Extract the JS functions from template (from qMeta onward)
    js_match = re.search(r'// Map qnum.*', template_text, re.DOTALL)
    if js_match:
        js_body = js_match.group(0)
        # Remove closing </script> tag if present
        js_body = re.sub(r'\s*</script>.*$', '', js_body, flags=re.DOTALL)
        html_parts.append(js_body)

    html_parts.append('</script>')
    html_parts.append('')
    html_parts.append('</body>')
    html_parts.append('</html>')

    return "\n".join(html_parts)


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    print("=== Phase 1: Extracting PDF ===")
    pages = extract_pdf_text()
    full_text = "\n\n".join(clean_text(p) for p in pages)

    # Split at answer key
    ak_split = re.search(r'Answer Key & Rationales', full_text)
    if not ak_split:
        print("ERROR: Could not find 'Answer Key & Rationales' section")
        sys.exit(1)
    questions_text = full_text[:ak_split.start()]
    answers_text   = full_text[ak_split.start():]
    print(f"  Questions section: {len(questions_text):,} chars")
    print(f"  Answer key section: {len(answers_text):,} chars")

    print("\n=== Phase 2: Parsing questions ===")
    scenarios = extract_scenarios(questions_text)
    print(f"  Found {len(scenarios)} scenarios")
    for k, (title, intro) in scenarios.items():
        print(f"  Scenario {k}: {title[:60]}")

    questions_raw = parse_questions_section(questions_text, scenarios)
    print(f"  Found {len(questions_raw)} questions")

    print("\n=== Phase 3: Parsing answer key ===")
    answers = parse_answer_key(answers_text)
    print(f"  Found {len(answers)} answer entries")

    print("\n=== Phase 4: Merging data ===")
    questions = merge_data(questions_raw, answers)
    print(f"  Merged {len(questions)} question objects")

    # Save JSON
    OUT_JSON.write_text(json.dumps(questions, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"  Saved -> {OUT_JSON}")

    print("\n=== Phase 5: Validating ===")
    errors = validate(questions)
    if errors:
        print(f"  ERRORS ({len(errors)}):")
        for e in errors:
            print(f"    - {e}")
        # Show first question for debugging
        if questions:
            q0 = questions[0]
            print(f"\n  First question debug:")
            print(f"    qnum={q0['qnum']}, label={q0['label']}")
            print(f"    question={q0['question'][:80]}")
            print(f"    choices={[c['letter'] for c in q0['choices']]}")
            print(f"    correct={q0['correct']}")
            print(f"    multi={q0['multi']}")
    else:
        print(f"  OK — all 60 questions valid")

    # Show sample stats
    multi_count = sum(1 for q in questions if q["multi"])
    domains = {}
    for q in questions:
        domains[q["domain"]] = domains.get(q["domain"], 0) + 1
    print(f"\n  Multi-select questions: {multi_count}")
    print(f"  5-choice questions: {sum(1 for q in questions if len(q['choices'])==5)}")
    print(f"  Domain distribution: {dict(sorted(domains.items()))}")

    # Sample: show Q1
    q1 = questions[0]
    print(f"\n  Q1 sample:")
    print(f"    Label: {q1['label']}, domain: {q1['domain']}, multi: {q1['multi']}")
    print(f"    Stem: {q1['question'][:100]}")
    print(f"    Choices: {[c['letter'] for c in q1['choices']]}")
    print(f"    Correct indices: {q1['correct']}")
    print(f"    Expl[0]: {q1['explanations'][0][:80]}")

    if errors:
        print("\nFix validation errors before building HTML.")
        return

    print("\n=== Phase 6: Building HTML ===")
    html_out = build_html(questions)
    OUT_HTML.write_text(html_out, encoding="utf-8")
    print(f"  Saved -> {OUT_HTML}")
    print(f"  File size: {OUT_HTML.stat().st_size:,} bytes")

    # Quick integrity check
    q_count_in_html = html_out.count('class="question-card"')
    has_closing = html_out.strip().endswith('</html>')
    print(f"  Question cards in HTML: {q_count_in_html}")
    print(f"  Closes with </html>: {has_closing}")
    print("\nDone.")


if __name__ == "__main__":
    main()
