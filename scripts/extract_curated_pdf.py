#!/usr/bin/env python3
"""
Extract CCAR-P questions from Curated PDFs and generate HTML question set files.

Usage:
  python -I extract_curated_pdf.py <pdf_path> <out_html> <set_id> <set_title> <format>
  format = "practice" (PDF 4) | "exam" (PDFs 5/6/7)
"""

import sys
import re
import html as htmlmod
import pdfplumber

# Maps PDF domain text -> app domain enum value
DOMAIN_MAP = {
    'integration': 'Integration',
    'solution design and architecture': 'Solution Design & Architecture',
    'evaluation, testing, and optimization': 'Evaluation, Testing & Optimization',
    'governance, safety, and risk management': 'Governance, Safety & Risk Management',
    'stakeholder communication and lifecycle management': 'Stakeholder Communication & Lifecycle Management',
    'developer productivity and operational enablement': 'Developer Productivity & Operational Enablement',
    'claude models, prompting, and context engineering': 'Claude Models, Prompting & Context Engineering',
    # Short prefixes for split lines in answer key tables
    'governance, safety': 'Governance, Safety & Risk Management',
    'stakeholder communication': 'Stakeholder Communication & Lifecycle Management',
    'stakeholder': 'Stakeholder Communication & Lifecycle Management',
    'developer productivity': 'Developer Productivity & Operational Enablement',
    'claude models, prompting': 'Claude Models, Prompting & Context Engineering',
    'evaluation, testing': 'Evaluation, Testing & Optimization',
    'solution design': 'Solution Design & Architecture',
    'claude models': 'Claude Models, Prompting & Context Engineering',
}

HEADER_PATTERNS = [
    r'Curated Q&A CCAR-P .+',
    r'Source: .+',
    r'Practice questions: .+',
    r'Mock exam \d+: .+',
    r'A timed practice exam .+',
    r'Unlike the practice questions.+',
    r'Original questions written.+',
    r'How to take it\..+',
    r'Questions$',
    r'Tip\. .+',
]

HEADER_RE = re.compile('|'.join(f'({p})' for p in HEADER_PATTERNS))


def normalize_domain(raw: str) -> str:
    if not raw:
        return 'Unknown'
    cleaned = ' '.join(raw.lower().split())
    # Try longest match first
    for key in sorted(DOMAIN_MAP.keys(), key=len, reverse=True):
        if cleaned.startswith(key):
            return DOMAIN_MAP[key]
    return 'Unknown'


def extract_text(pdf_path: str) -> str:
    lines = []
    with pdfplumber.open(pdf_path) as pdf:
        for page in pdf.pages:
            t = page.extract_text()
            if t:
                lines.append(t)
    return '\n'.join(lines)


def clean_text(text: str) -> str:
    """Remove page headers, footers, and normalize whitespace."""
    result = []
    for line in text.split('\n'):
        stripped = line.strip()
        if HEADER_RE.match(stripped):
            continue
        result.append(stripped)
    # Join and normalize multiple blank lines to single
    cleaned = '\n'.join(result)
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    return cleaned.strip()


def escape(text: str) -> str:
    return htmlmod.escape(text, quote=True)


def parse_practice_format(text: str):
    """Parse PDF 4: inline domain + inline rationale after each question."""
    # Split on "Answer and rationale" boundaries
    parts = re.split(r'\nAnswer and rationale\n', text)
    # parts[0] = intro + Q1 body, parts[1] = Q1 rationale + Q2 body, etc.
    # Build pairs: (question_text, rationale_text)
    questions = []

    # First element: has intro text then first question
    # Subsequent even indices in original list: question body
    # Odd indices: rationale

    # Actually: parts = [intro+Q1, R1+Q2, R2+Q3, ..., RN]
    # We need to split each part[i] (for i>=1) into rationale and next question

    # Find all question starts in each chunk
    Q_START = re.compile(r'(?:^|\n)(\d+)\. ')

    # Collect all question numbers and their texts
    all_text = text

    # Split by "Answer and rationale" to get blocks
    blocks = re.split(r'\nAnswer and rationale\n', all_text)

    q_dicts = []

    for i, block in enumerate(blocks):
        if i == 0:
            # May contain intro text then question 1 start
            q_starts = list(Q_START.finditer(block))
            if q_starts:
                # Find where Q1 starts
                first_q = q_starts[0]
                q_text = block[first_q.start():].strip()
                q_dicts.append({'body': q_text, 'rationale': ''})
        elif i < len(blocks) - 1:
            # This block: rationale for Q(i), then start of Q(i+1)
            # Find where the next question starts
            q_starts = list(Q_START.finditer(block))
            if q_starts:
                split_pos = q_starts[0].start()
                rationale = block[:split_pos].strip()
                next_q_text = block[split_pos:].strip()
                if q_dicts:
                    q_dicts[-1]['rationale'] = rationale
                q_dicts.append({'body': next_q_text, 'rationale': ''})
            else:
                if q_dicts:
                    q_dicts[-1]['rationale'] = block.strip()
        else:
            # Last block: just rationale for the last question
            if q_dicts:
                q_dicts[-1]['rationale'] = block.strip()

    parsed = []
    for qd in q_dicts:
        q = parse_question_body_practice(qd['body'], qd['rationale'])
        if q:
            parsed.append(q)

    return parsed


def parse_question_body_practice(body: str, rationale: str):
    """Parse a single question body from PDF 4 format."""
    # Pattern: "N. Domain. Stem\nA. ...\nB. ...\nC. ...\nD. ..."
    # Domain ends at the second ". " (period + space)
    lines = body.strip().split('\n')
    if not lines:
        return None

    first_line = lines[0]
    # Extract question number
    m = re.match(r'^(\d+)\.\s+', first_line)
    if not m:
        return None
    qnum = int(m.group(1))
    rest = first_line[m.end():]

    # Extract domain: text before the next ". " that starts the stem
    # Domain names can include commas, so we look for ". " followed by capital letter
    domain_match = re.match(r'^(.+?)\.\s+([A-Z].+)$', rest)
    if domain_match:
        domain_text = domain_match.group(1).strip()
        stem_start = domain_match.group(2).strip()
    else:
        domain_text = ''
        stem_start = rest.strip()

    domain = normalize_domain(domain_text)

    # Reconstruct full text to find choices
    full_body = '\n'.join(lines)

    # Find choices
    choices = {}
    choice_positions = {}
    for letter in ['A', 'B', 'C', 'D', 'E']:
        m = re.search(rf'(?:^|\n){letter}\. (.+?)(?=\n[A-E]\. |\Z)', full_body, re.DOTALL)
        if m:
            choices[letter] = ' '.join(m.group(1).split())
            choice_positions[letter] = m.start()

    if len(choices) < 2:
        return None

    # Build stem: everything from qnum line through choice start
    # Stem = first_line part after domain + continuation lines until A.
    stem_lines = [stem_start]
    for line in lines[1:]:
        if re.match(r'^[A-E]\. ', line):
            break
        stem_lines.append(line.strip())
    stem = ' '.join(' '.join(stem_lines).split())

    # Parse rationale: "LETTER. explanation text"
    correct_letter = ''
    explanation = ''
    if rationale:
        rat_m = re.match(r'^([A-E])\.\s+(.+)', rationale, re.DOTALL)
        if rat_m:
            correct_letter = rat_m.group(1)
            explanation = ' '.join(rat_m.group(2).split())

    letters = ['A', 'B', 'C', 'D', 'E']
    correct_idx = letters.index(correct_letter) if correct_letter in letters else 0

    return {
        'qnum': qnum,
        'domain': domain,
        'domain_text': domain_text,
        'stem': stem,
        'choices': choices,
        'correct_letter': correct_letter,
        'correct_idx': correct_idx,
        'explanation': explanation,
    }


def parse_exam_format(text: str):
    """Parse PDFs 5, 6, 7: questions body + answer key table at end."""
    # Split on "Answer key"
    parts = re.split(r'\nAnswer key\n', text, maxsplit=1)
    if len(parts) < 2:
        print('WARNING: Could not find "Answer key" section', file=sys.stderr)
        return []

    questions_text = parts[0]
    answer_key_text = parts[1]

    # Parse questions
    questions_body = parse_exam_questions(questions_text)

    # Parse answer key
    answer_key = parse_answer_key(answer_key_text)

    # Merge
    merged = []
    for qnum, q in questions_body.items():
        if qnum in answer_key:
            ak = answer_key[qnum]
            q['correct_letter'] = ak['answer']
            letters = ['A', 'B', 'C', 'D', 'E']
            q['correct_idx'] = letters.index(ak['answer']) if ak['answer'] in letters else 0
            q['domain'] = ak['domain']
            q['explanation'] = ak['why']
        merged.append(q)

    merged.sort(key=lambda x: x['qnum'])
    return merged


def parse_exam_questions(text: str):
    """Parse question bodies from the exam questions section."""
    questions = {}

    # Find all question starts: "N. QuestionStem"
    Q_START = re.compile(r'(?:^|\n)(\d+)\. (?!\d)')

    matches = list(Q_START.finditer(text))
    for i, m in enumerate(matches):
        qnum = int(m.group(1))
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        q_text = text[m.start():end].strip()
        q = parse_exam_question_body(qnum, q_text)
        if q:
            questions[qnum] = q

    return questions


def parse_exam_question_body(qnum: int, text: str):
    """Parse a single exam question body (no inline domain)."""
    lines = text.strip().split('\n')
    if not lines:
        return None

    # Build stem: lines before first choice
    stem_lines = []
    choices = {}
    in_choice = None

    for line in lines:
        line = line.strip()
        m = re.match(r'^([A-E])\. (.+)$', line)
        if m:
            in_choice = m.group(1)
            choices[in_choice] = m.group(2).strip()
        elif in_choice:
            choices[in_choice] += ' ' + line
        else:
            # Strip the leading "N. " from first line
            stripped = re.sub(r'^\d+\. ', '', line)
            if stripped:
                stem_lines.append(stripped)

    stem = ' '.join(' '.join(stem_lines).split())

    # Clean up choices
    for k in choices:
        choices[k] = ' '.join(choices[k].split())

    if not choices:
        return None

    return {
        'qnum': qnum,
        'stem': stem,
        'choices': choices,
        'correct_letter': '',
        'correct_idx': 0,
        'domain': 'Unknown',
        'explanation': '',
    }


def parse_answer_key(text: str):
    """Parse the answer key table from exam PDFs.

    Table format:
    # Answer Domain Why
    1 C Solution Design and Explanation text that may
    Architecture wrap to next line
    2 D Integration Another explanation
    ...
    """
    result = {}

    # Remove table header line
    text = re.sub(r'^# Answer Domain Why\n', '', text, flags=re.MULTILINE)
    # Also remove any repeated header lines
    text = re.sub(r'# Answer Domain Why\n', '', text)

    lines = [l.strip() for l in text.split('\n') if l.strip()]

    # State machine to parse multi-line entries
    current_entry = None
    pending_domain_continuation = False

    # Known domain prefixes to detect when a continuation line is part of domain
    DOMAIN_PREFIXES = [
        'Solution Design', 'Evaluation, Testing', 'Governance, Safety',
        'Stakeholder Communication', 'Developer Productivity', 'Claude Models',
        'Integration', 'Architecture', 'Optimization', 'Management', 'Enablement', 'Engineering'
    ]

    # We'll try a different approach: regex to find line starting with number + letter + domain
    # Pattern: "^(\d+) ([A-E]) (.+)"
    ENTRY_START = re.compile(r'^(\d+)\s+([A-E])\s+(.+)$')

    # First, join all lines and try to find each entry
    # Entries start with a number at beginning of line
    entries_raw = []
    current = None
    for line in lines:
        m = ENTRY_START.match(line)
        if m:
            if current:
                entries_raw.append(current)
            current = {'num': int(m.group(1)), 'answer': m.group(2), 'rest': m.group(3)}
        elif current:
            current['rest'] += ' ' + line
    if current:
        entries_raw.append(current)

    for entry in entries_raw:
        qnum = entry['num']
        answer = entry['answer']
        rest = entry['rest'].strip()

        # rest = "DomainText ExplanationText"
        # We need to split domain from explanation
        domain = 'Unknown'
        why = rest

        # Try to match known domain names at the start of rest
        rest_lower = rest.lower()
        matched_domain = None
        for key in sorted(DOMAIN_MAP.keys(), key=len, reverse=True):
            if rest_lower.startswith(key):
                matched_domain = DOMAIN_MAP[key]
                why = rest[len(key):].strip()
                domain = matched_domain
                break

        if domain == 'Unknown':
            # Try to find a domain by scanning the beginning words
            # Look for known domain words
            for key in sorted(DOMAIN_MAP.keys(), key=len, reverse=True):
                # Normalize the rest for comparison
                rest_norm = ' '.join(rest.split())
                key_title = key.title()
                # Also try "and" -> "&" substitution
                if rest_norm.lower().startswith(key):
                    domain = DOMAIN_MAP[key]
                    why = rest_norm[len(key):].strip()
                    break

        result[qnum] = {
            'answer': answer,
            'domain': domain,
            'why': ' '.join(why.split()),
        }

    return result


def build_html(questions: list, set_id: str, set_title: str, rating: int = 5) -> str:
    """Generate the HTML question set file."""
    lines = [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '  <meta charset="UTF-8">',
        f'  <meta name="set-id" content="{escape(set_id)}">',
        f'  <meta name="set-title" content="{escape(set_title)}">',
        f'  <meta name="set-rating" content="{rating}">',
        '</head>',
        '<body>',
    ]

    letters = ['A', 'B', 'C', 'D', 'E']

    for q in questions:
        qnum = q['qnum']
        correct_idx = q.get('correct_idx', 0)
        correct_indices = [correct_idx]
        domain = q.get('domain', 'Unknown')
        stem = escape(q.get('stem', ''))
        explanation = escape(q.get('explanation', ''))
        choices = q.get('choices', {})
        correct_letter = q.get('correct_letter', '')

        lines.append(f'  <div class="question-card" id="q{qnum}" data-qnum="{qnum}" data-correct="[{correct_idx}]">')
        lines.append('    <div class="question-body">')
        lines.append(f'      <div class="question-stem"><p>{stem}</p></div>')
        lines.append(f'      <div class="choices-section" id="choices-{qnum}">')

        for i, letter in enumerate(letters):
            if letter in choices:
                choice_text = escape(choices[letter])
                lines.append(
                    f'        <div class="choice-row" data-idx="{i}" onclick="selectChoice(this)">'
                    f'<div class="choice-ctrl"></div>'
                    f'<span class="choice-letter">{letter}.</span>'
                    f'<div class="choice-text">{choice_text}</div></div>'
                )

        lines.append('      </div>')
        lines.append(f'      <div class="explanations-section quiz-hidden" id="expls-{qnum}">')

        for i, letter in enumerate(letters):
            if letter in choices:
                if letter == correct_letter and explanation:
                    expl_text = escape(f'{explanation}')
                else:
                    # For non-correct options, we don't have individual explanations
                    # from these PDFs, so we leave them minimal
                    expl_text = ''
                if expl_text:
                    lines.append(
                        f'        <div class="expl-block" data-idx="{i}">'
                        f'<div class="expl-badge">{letter}</div>'
                        f'<div class="expl-body"><div class="expl-label">Explanation</div>'
                        f'<div class="expl-text">{expl_text}</div></div></div>'
                    )
                else:
                    lines.append(
                        f'        <div class="expl-block" data-idx="{i}">'
                        f'<div class="expl-badge">{letter}</div>'
                        f'<div class="expl-body"><div class="expl-label">Explanation</div>'
                        f'<div class="expl-text"></div></div></div>'
                    )

        lines.append('      </div>')
        lines.append('      <div class="key-learning-box quiz-hidden">')
        lines.append('        <div class="key-learning-label">&#x1F4A1; Key Learning Point</div>')
        lines.append(f'        <div class="key-learning-text">{escape(explanation)} Domain {escape(domain)}</div>')
        lines.append('      </div>')
        lines.append('    </div>')
        lines.append('  </div>')

    lines.append('</body>')
    lines.append('</html>')
    return '\n'.join(lines)


def main():
    if len(sys.argv) < 6:
        print('Usage: python -I extract_curated_pdf.py <pdf_path> <out_html> <set_id> <set_title> <format>', file=sys.stderr)
        sys.exit(1)

    pdf_path = sys.argv[1]
    out_html = sys.argv[2]
    set_id = sys.argv[3]
    set_title = sys.argv[4]
    fmt = sys.argv[5]  # "practice" or "exam"

    print(f'Extracting text from: {pdf_path}', file=sys.stderr)
    raw_text = extract_text(pdf_path)
    cleaned = clean_text(raw_text)

    if fmt == 'practice':
        questions = parse_practice_format(cleaned)
    elif fmt == 'exam':
        questions = parse_exam_format(cleaned)
    else:
        print(f'Unknown format: {fmt}', file=sys.stderr)
        sys.exit(1)

    print(f'Parsed {len(questions)} questions', file=sys.stderr)

    # Validate
    skipped = []
    valid = []
    for q in questions:
        if not q.get('stem'):
            skipped.append(q['qnum'])
            continue
        if not q.get('choices'):
            skipped.append(q['qnum'])
            continue
        if not q.get('correct_letter'):
            print(f'  WARNING: Q{q["qnum"]} has no correct answer', file=sys.stderr)
        valid.append(q)

    if skipped:
        print(f'Skipped questions (bad parse): {skipped}', file=sys.stderr)

    # Check for duplicates
    seen = set()
    dupes = []
    for q in valid:
        if q['qnum'] in seen:
            dupes.append(q['qnum'])
        seen.add(q['qnum'])
    if dupes:
        print(f'WARNING: Duplicate question numbers: {dupes}', file=sys.stderr)

    # Print domain distribution
    from collections import Counter
    domains = Counter(q['domain'] for q in valid)
    print('Domain distribution:', file=sys.stderr)
    for d, c in sorted(domains.items()):
        print(f'  {d}: {c}', file=sys.stderr)

    html_content = build_html(valid, set_id, set_title)
    with open(out_html, 'w', encoding='utf-8') as f:
        f.write(html_content)

    print(f'Written: {out_html}', file=sys.stderr)
    print(f'RESULT: {len(valid)} questions, {len(skipped)} skipped', file=sys.stderr)


if __name__ == '__main__':
    main()
