#!/usr/bin/env python3
"""Gera um index.html único (CSS, JS e imagens embutidos) a partir do projeto.
Uso: python3 tools/build_single.py [saida.html]   (rode na pasta do projeto)"""
import re, sys, base64, mimetypes, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'dist', 'index.html')
def data_uri(rel):
    p = os.path.join(root, rel); mt = mimetypes.guess_type(p)[0] or 'application/octet-stream'
    return f'data:{mt};base64,' + base64.b64encode(open(p, 'rb').read()).decode()
imgs = {}
for d, _, fs in [w for top in ('img', 'audio') for w in os.walk(os.path.join(root, top))]:
    for f in fs: rel = os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/'); imgs[rel] = data_uri(rel)
def inline_imgs(s, css=False):
    s = s.replace('img/el/${n[0]}.jpg', '${window.OP_ICONS.EL[n[0]]}')
    for rel in sorted(imgs, key=len, reverse=True):
        s = s.replace(('../' + rel) if css else rel, imgs[rel])
        if css: s = s.replace(rel, imgs[rel])
    return s
html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
def css_repl(m):
    c = open(os.path.join(root, m.group(1)), encoding='utf-8').read()
    return '<style>\n' + inline_imgs(c, True) + '\n</style>'
html = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">', css_repl, html)
def js_repl(m):
    c = open(os.path.join(root, m.group(1)), encoding='utf-8').read()
    c = inline_imgs(c).replace('</script', '<\\/script')
    return f'<script>/* {m.group(1)} */\n' + c + '\n</script>'
html = re.sub(r'<script src="(js/[^"]+)"></script>', js_repl, html)
html = inline_imgs(html)
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w', encoding='utf-8').write(html)
left = re.findall(r'(?:src|href)="(?!data:|https?:|#)([^"]+)"', html)
print(out, f'{len(html)/1024:.0f} KB', 'referências locais restantes:', left)
