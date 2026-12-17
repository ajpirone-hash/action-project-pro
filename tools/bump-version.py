#!/usr/bin/env python3
"""Bump the app version everywhere it lives, in one go:  python3 tools/bump-version.py v1.09

The version is in index.html in three places that must agree: the app-version meta tag (the update banner compares it),
the header label, and the ?v= on every js/ and css/ file (so phones fetch the new files instead of an old cached copy).
The smoke tests fail if they disagree."""
import re, sys, os
v = sys.argv[1]
assert re.fullmatch(r'v\d+\.\d+', v), 'use a version like v1.09'
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html')
h = open(p, encoding='utf-8').read()
h, a = re.subn(r'(<meta name="app-version" content=")v\d+\.\d+', r'\g<1>' + v, h)
h, b = re.subn(r'(class="ver"[^>]*>· )v\d+\.\d+', r'\g<1>' + v, h)
h, c = re.subn(r'((?:src|href)="(?:js|css)/[^"?]+\?v=)[^"]+', r'\g<1>' + v, h)
open(p, 'w', encoding='utf-8').write(h)
print(f'meta {a}, header {b}, files {c} -> {v}')
