#!/usr/bin/env python3
"""Junta APKs sem assinatura de arquiteturas diferentes, da mesma versão, em um APK universal.

uso: merge-universal.py saida.apk base.apk outro.apk [...]
Só as bibliotecas nativas (lib/<arquitetura>/) dos outros são acrescentadas. O resto precisa ser igual.
Depois rode zipalign -P 16 -f 4 e assine.
"""
import copy, re, sys, zipfile

out, base, *others = sys.argv[1:]


def resources(z):
    """Textos dos recursos, na ordem. O React Native grava neles o IP da máquina que compilou, usado só em
    desenvolvimento; como o tamanho dele varia, os bytes mudam de posição mesmo em compilações iguais."""
    data = z.read('resources.arsc')
    texts = re.findall(rb'[\x20-\x7e\x80-\xff]{3,}', data)
    return [b'<ip>' if re.fullmatch(rb'10(\.\d{1,3}){3}', t) else t for t in texts if len(t) > 6]


with zipfile.ZipFile(out, 'w') as z, zipfile.ZipFile(base) as b:
    names = {i.filename: i.CRC for i in b.infolist()}
    for i in b.infolist():
        z.writestr(copy.copy(i), b.read(i))
    for path in others:
        with zipfile.ZipFile(path) as o:
            rest = {i.filename: i.CRC for i in o.infolist() if not i.filename.startswith('lib/')}
            mine = {k: v for k, v in names.items() if not k.startswith('lib/')}
            different = sorted(k for k in rest.keys() | mine.keys() if rest.get(k) != mine.get(k))
            print(path, 'diferenças fora de lib/:', different or 'nenhuma')
            # Código ou recursos diferentes indicam compilações distintas; metadados de build podem variar.
            serious = [k for k in different if k.endswith(('.dex', '.bundle')) or k == 'AndroidManifest.xml' or (k == 'resources.arsc' and resources(o) != resources(b))]
            if serious:
                sys.exit(f'{path}: compilação diferente da base: {serious}')
            for i in o.infolist():
                if i.filename.startswith('lib/') and i.filename not in names:
                    z.writestr(copy.copy(i), o.read(i))
                    names[i.filename] = i.CRC
print(out, sorted({n.split('/')[1] for n in names if n.startswith('lib/')}))
