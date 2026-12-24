#!/usr/bin/env python3
"""Validate relative Markdown links, including heading fragments."""

import os
import re
import sys
import urllib.parse

HEADING_RE = re.compile(r'^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$')
LINK_RE = re.compile(r'\[[^\]]*\]\(([^)\s]+)\)')


def strip_inline_markdown(text):
    text = re.sub(r'<[^>]+>', '', text)
    text = re.sub(r'!\[([^\]]*)\]\([^)]*\)', r'\1', text)
    text = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', text)
    text = text.replace('`', '')
    return re.sub(r'[*~]', '', text).strip()


def slugify(text):
    slug = strip_inline_markdown(text).lower()
    slug = re.sub(r'[^\w\-\s]', '', slug)
    return re.sub(r'\s', '-', slug)


def heading_slugs(content):
    slugs = set()
    seen = {}
    for line in content.splitlines():
        match = HEADING_RE.match(line)
        if not match:
            continue
        base = slugify(match.group(1))
        count = seen.get(base, 0)
        seen[base] = count + 1
        slugs.add(base if count == 0 else f'{base}-{count}')
    return slugs


def read_text(path):
    with open(path, encoding='utf-8', errors='replace') as handle:
        return handle.read()


def check(root):
    broken = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d != '.git']
        for fn in filenames:
            if not fn.endswith('.md'):
                continue
            page = os.path.join(dirpath, fn)
            content = read_text(page)
            for match in LINK_RE.finditer(content):
                raw = match.group(1)
                if raw.startswith(('http://', 'https://', 'mailto:', 'data:')):
                    continue
                path_part, _, fragment = raw.partition('#')
                path = urllib.parse.unquote(path_part)
                fragment = urllib.parse.unquote(fragment)
                if path:
                    target = os.path.normpath(os.path.join(dirpath, path))
                    if not os.path.exists(target):
                        broken.append((page, raw, 'missing path'))
                        continue
                else:
                    target = page
                if fragment and target.endswith('.md') and os.path.isfile(target):
                    target_content = (
                        content if os.path.normpath(target) == os.path.normpath(page)
                        else read_text(target)
                    )
                    if fragment not in heading_slugs(target_content):
                        broken.append((page, raw, 'missing heading fragment'))
    return broken


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else '.'
    broken = check(root)
    if broken:
        for page, raw, reason in broken:
            print(f'BROKEN ({reason}): {page} -> {raw}')
        return 1
    print('All relative markdown links and heading fragments resolve.')
    return 0


if __name__ == '__main__':
    sys.exit(main())