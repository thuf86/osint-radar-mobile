#!/usr/bin/env python3
"""Junta APKs sem assinatura de arquiteturas diferentes, da mesma versão, em um APK universal.

uso: merge-universal.py saida.apk base.apk outro.apk [...]
Só as bibliotecas nativas (lib/<arquitetura>/) dos outros são acrescentadas. O resto precisa ser igual.
Depois rode zipalign -P 16 -f 4 e assine.
"""
import sys, zipfile

out, base, *others = sys.argv[1:]
with zipfile.ZipFile(out, 'w') as z, zipfile.ZipFile(base) as b:
    names = {i.filename: i.CRC for i in b.infolist()}
    for i in b.infolist():
        z.writestr(i, b.read(i))
    for path in others:
        with zipfile.ZipFile(path) as o:
            rest = {i.filename: i.CRC for i in o.infolist() if not i.filename.startswith('lib/')}
            mine = {k: v for k, v in names.items() if not k.startswith('lib/')}
            different = sorted(k for k in rest.keys() | mine.keys() if rest.get(k) != mine.get(k))
            print(path, 'diferenças fora de lib/:', different or 'nenhuma')
            # Código ou recursos diferentes indicam compilações distintas; metadados de build podem variar.
            serious = [k for k in different if k.endswith(('.dex', '.arsc', '.bundle')) or k == 'AndroidManifest.xml']
            if serious:
                sys.exit(f'{path}: compilação diferente da base: {serious}')
            for i in o.infolist():
                if i.filename.startswith('lib/') and i.filename not in names:
                    z.writestr(i, o.read(i))
                    names[i.filename] = i.CRC
print(out, sorted({n.split('/')[1] for n in names if n.startswith('lib/')}))
