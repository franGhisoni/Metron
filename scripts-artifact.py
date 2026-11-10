# Convierte dist-single/index.html en una página para publicar como Artifact (sin html/head/body propios).
import re, sys
s = open('dist-single/index.html', encoding='utf-8').read()
s = re.sub(r'<!doctype html>\s*', '', s, flags=re.I)
s = re.sub(r'</?html[^>]*>|</?head>|</?body>', '', s)
s = re.sub(r'<meta name="viewport"[^>]*>\s*|<link rel="preconnect"[^>]*>\s*', '', s)
open(sys.argv[1], 'w', encoding='utf-8').write(s.strip())
