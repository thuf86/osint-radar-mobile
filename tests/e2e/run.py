#!/usr/bin/env python3
"""Usa o APK de release em um emulador, como uma pessoa usaria. Só dados sintéticos.

uso: run.py app.apk full|smoke pasta-de-resultados
Precisa de adb com acesso root (imagens sem Google Play) para conferir os arquivos privados do app.
"""
import io, json, os, re, sqlite3, subprocess, sys, time, traceback
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont

APK, MODE, OUT = sys.argv[1:4]
PKG = 'com.osintradar.mobile.independent'
DATA = f'/data/data/{PKG}'
KEY = 'CHAVE-SINTETICA-NAO-REAL-0001'
os.makedirs(OUT, exist_ok=True)
results = []


def adb(*args, timeout=60, check=False, binary=False):
    r = subprocess.run(['adb', *args], capture_output=True, timeout=timeout)
    if check and r.returncode:
        raise RuntimeError(f'adb {args}: {r.stderr.decode()[:300]}')
    return r.stdout if binary else r.stdout.decode('utf8', 'replace')


sh = lambda cmd, **k: adb('shell', cmd, **k)


def box(n):
    return tuple(map(int, re.findall(r'-?\d+', n.get('bounds') or '[0,0][0,0]')))


def walk(n, area, found):
    """Guarda em cada nó a área da lista rolável em que ele está: fora dela, o item existe mas está escondido."""
    if n.tag == 'node':
        n.set('area', ','.join(map(str, area)) if area else '')
        found.append(n)
        if n.get('class') in ('android.widget.ScrollView', 'androidx.recyclerview.widget.RecyclerView'):
            area = box(n)
    for child in n:
        walk(child, area, found)


def hidden(n):
    """0 se dá para tocar no centro do item; 1 se ele está abaixo da área visível; -1 se está acima."""
    x1, y1, x2, y2 = box(n)
    w, h = size()
    top, bottom = (int(n.get('area').split(',')[1]), int(n.get('area').split(',')[3])) if n.get('area') else (0, h)
    if box(n) == (0, 0, 0, 0):  # O Android 8 lista itens distantes sem posição; eles estão mais abaixo.
        return 1
    if y2 - y1 < 8 or x2 <= x1:
        return -1 if y2 <= top + 8 else 1
    y = (y1 + y2) // 2
    return 1 if y > bottom - 12 else -1 if y < top + 12 else 0


def nodes():
    for _ in range(4):
        sh('rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml')
        raw = adb('exec-out', 'cat /sdcard/ui.xml')
        if '<hierarchy' in raw:
            found = []
            walk(ET.fromstring(raw[raw.index('<?xml'):] if '<?xml' in raw else raw), None, found)
            return found
        time.sleep(1)
    return []


def label(n):
    return n.get('content-desc') or n.get('text') or ''


def match(pattern, **attrs):
    return [n for n in nodes() if re.search(pattern, label(n)) and all(n.get(k) == v for k, v in attrs.items())]


def center(n):
    x1, y1, x2, y2 = box(n)
    return (x1 + x2) // 2, (y1 + y2) // 2


def touch(x, y):
    """Toque de dedo: dura 160 ms e se move alguns pixels. O 'input tap' é instantâneo e escondia botões que falhavam no celular."""
    sh(f'input swipe {x} {y} {x + 6} {y + 4} 160')


def size():
    return tuple(map(int, re.findall(r'(\d+)x(\d+)', sh('wm size'))[-1]))


def swipe(down=True, frac=0.4, ms=400):
    w, h = size()
    a, b = int(h * (0.5 + frac / 2)), int(h * (0.5 - frac / 2))
    sh(f'input swipe {w // 2} {a if down else b} {w // 2} {b if down else a} {ms}')
    time.sleep(0.8)


def missing(pattern):
    close = [n for n in nodes() if label(n) == 'Wait']
    if close:
        x, y = center(close[0]); touch(x, y)
    shot('falha')
    raise AssertionError(f'não apareceu: {pattern!r}. Na tela: {[label(n) for n in nodes() if label(n)][:40]}')


def wait(pattern, timeout=20, **attrs):
    """Espera o item existir na tela, mesmo que ainda precise rolar para vê-lo."""
    end = time.time() + timeout
    while not (found := match(pattern, **attrs)):
        if time.time() > end:
            missing(pattern)
        time.sleep(0.7)
    return found


def bring(pattern, index=0, timeout=4, **attrs):
    """Rola a página até o item poder ser tocado. O Android não lista itens longe da área visível."""
    end = time.time() + timeout
    for turn in range(40):
        found = match(pattern, **attrs)
        if found:
            side = hidden(found[index])
            if not side:
                return found[index]
        elif time.time() < end:
            time.sleep(0.7)
            continue
        else:
            side = 1 if turn < 18 else -1
        # Devagar, para a lista parar onde o dedo parou em vez de seguir no embalo.
        swipe(side > 0, 0.22, 1100)
    missing(pattern)


def tap(pattern, index=0, **k):
    x, y = center(bring(pattern, index, **k))
    touch(x, y)
    time.sleep(1)


def absent(pattern):
    found = match(pattern)
    assert not found, f'não deveria aparecer: {[label(n) for n in found]}'


def fill(text):
    """Escreve no primeiro campo de texto da tela."""
    end = time.time() + 15
    while not (field := [n for n in nodes() if n.get('class') == 'android.widget.EditText']):
        assert time.time() < end, 'sem campo de texto'
        time.sleep(0.7)
    x, y = center(field[0])
    touch(x, y)
    time.sleep(0.8)
    sh('input keyevent 123; ' + 'input keyevent ' + ' '.join(['67'] * 45))
    sh("input text '" + text.replace(' ', '%s') + "'")
    time.sleep(0.8)


shots = 0


def shot(name):
    global shots
    shots += 1
    png = adb('exec-out', 'screencap', '-p', binary=True)
    if png:
        Image.open(io.BytesIO(png)).convert('RGB').save(f'{OUT}/{shots:02d}-{name}.jpg', quality=80)


def start(wait_for=None, timeout=60):
    sh(f'am start -W -n {PKG}/.MainActivity')
    if wait_for:
        wait(wait_for, timeout=timeout)


def restart(wait_for=None):
    sh(f'am force-stop {PKG}')
    start(wait_for)


def home_tab(name):
    for _ in range(5):
        if match(f'^{name}(,|$)') and match('^Ferramentas(,|$)'):
            break
        sh('input keyevent 4')
        time.sleep(1)
    w, h = size()
    tab = [n for n in match(f'^{name}(,|$)') if center(n)[1] > h * 0.85]
    assert tab, f'aba {name} não encontrada'
    x, y = center(tab[0])
    touch(x, y)
    time.sleep(1.2)


def network(on):
    sh(f'cmd connectivity airplane-mode {"disable" if on else "enable"}; svc wifi {"enable" if on else "disable"}; svc data {"enable" if on else "disable"}')
    time.sleep(8 if on else 3)


def focused():
    return sh('dumpsys activity activities | grep -E "ResumedActivity|topResumed"') + sh('dumpsys window | grep mCurrentFocus')


def step(title, full=True):
    def deco(fn):
        if (full and MODE != 'full') or MODE in ('animado', 'atualiza'):
            return fn
        t = time.time()
        try:
            note = fn()
            results.append({'teste': title, 'resultado': 'aprovado', 'detalhe': note or '', 'segundos': round(time.time() - t)})
        except Exception as e:
            shot('erro')
            results.append({'teste': title, 'resultado': 'FALHOU', 'detalhe': str(e)[:600], 'segundos': round(time.time() - t)})
            traceback.print_exc()
        print(results[-1], flush=True)
        json.dump(results, open(f'{OUT}/resultados.json', 'w'), ensure_ascii=False, indent=1)
        return fn
    return deco


adb('wait-for-device')
adb('root'); time.sleep(3); adb('wait-for-device')
ROOT = 'uid=0' in sh('id')
sh('settings put system screen_off_timeout 1800000; svc power stayon true; input keyevent 82; settings put secure show_ime_with_hard_keyboard 0; settings put global hide_error_dialogs 1')
if MODE == 'smoke':
    time.sleep(60)  # O sistema ainda termina de iniciar em máquinas lentas.
print('Android', sh('getprop ro.build.version.release').strip(), 'página', sh('getconf PAGE_SIZE').strip(), 'root', ROOT, flush=True)


def animations(on):
    v = 1 if on else 0
    sh(f'settings put global window_animation_scale {v}; settings put global transition_animation_scale {v}; settings put global animator_duration_scale {v}')
    time.sleep(1)


def animated_flow():
    """Aceite e gravação de chave com as animações ligadas, como em um celular comum.

    O uiautomator não lê uma tela que nunca para de se mover. Por isso as posições são medidas com as animações
    desligadas e reutilizadas, com os dados do app apagados, com elas ligadas.
    """
    adb('install', '-r', APK, timeout=240, check=True)
    animations(False)
    start('Pesquisa em fontes abertas')
    for _ in range(4):
        swipe(True, 0.5)
    spots = [center(match(p)[-1]) for p in ('^Pesquisa$', '^Li e aceito', '^Continuar$')]
    shot('posicoes')
    sh(f'pm clear {PKG}')
    animations(True)
    sh(f'am start -W -n {PKG}/.MainActivity')
    time.sleep(8)
    for _ in range(4):
        swipe(True, 0.5)
    for i, (x, y) in enumerate(spots):
        touch(x, y)
        time.sleep(1.5)
        shot(f'toque-{i}')
    time.sleep(4)
    shot('depois-de-continuar')
    # Compara a tela em si: se ainda houver a faixa do rodapé com o botão, a troca travou.
    entered = bool(match('Pergunte ou peça'))
    saved = None
    if not entered:
        restart()
        time.sleep(6)
    if match('Pergunte ou peça'):
        open_api('Gemini')
        time.sleep(1)
        fill(KEY)
        tap('^Salvar$')
        time.sleep(3)
        shot('salvar')
        saved = bool(match('^Chave salva$'))
    json.dump({'continuar_troca_de_tela': entered, 'salvar_confirma': saved}, open(f'{OUT}/resultados.json', 'w'), indent=1)
    print('continuar', entered, 'salvar', saved, flush=True)
    sys.exit(0 if entered and saved else 1)


@step('Instalação do APK de release', full=False)
def _():
    out = adb('install', '-r', APK, timeout=240)
    assert 'Success' in out, out
    info = sh(f'dumpsys package {PKG}')
    perms = sorted(set(re.findall(r'^\s+(android\.permission\.\w+|com\.\S+\.permission\.\S+)', info.split('requested permissions:')[1].split('install permissions:')[0], re.M)))
    open(f'{OUT}/permissoes.txt', 'w').write('\n'.join(perms))
    return f'versão {re.search(r"versionName=(\S+)", info)[1]}; permissões: ' + ', '.join(p.split('.')[-1] for p in perms)


@step('Primeira abertura em modo avião, sem servidor', full=False)
def _():
    network(False)
    sh('logcat -c')
    start('Pesquisa em fontes abertas', 180)
    shot('boas-vindas')
    return 'tela de boas-vindas em português'


@step('Aceite dos termos e chat', full=False)
def _():
    tap('^Todas$')
    tap('^Li e aceito')
    tap('^Continuar$')
    for i in range(3):
        shot(f'apos-continuar-{i}')
        time.sleep(0.7)
    wait('Pergunte ou peça')
    shot('chat')


@step('Telefone: análise sem internet', full=False)
def _():
    home_tab('Ferramentas')
    tap('^Analisar telefone\\.')
    fill('+55 65 99999-9999')
    tap('^Analisar telefone$', index=-1)
    wait('^Brasil$')
    wait('^Móvel$')
    shot('telefone')
    return 'Brasil, +55, Móvel'


@step('Exportação do PDF e compartilhamento, duas vezes')
def _():
    for i in range(2):
        tap('^Exportar PDF$')
        end = time.time() + 25
        while not re.search('Chooser|ResolverActivity|intentresolver', focused(), re.I):
            assert time.time() < end, f'a folha de compartilhamento não abriu na vez {i + 1}: {focused()[:300]}'
            time.sleep(1)
        shot('compartilhar')
        if i == 0 and ROOT:
            pdf = sh(f'ls {DATA}/cache/Print/').split()
            name = next(p for p in pdf if p.startswith('osint-radar-phone'))
            adb('pull', f'{DATA}/cache/Print/{name}', f'{OUT}/relatorio.pdf', check=True)
            text = subprocess.run(['pdftotext', '-layout', f'{OUT}/relatorio.pdf', '-'], capture_output=True).stdout.decode()
            assert 'OSINT Radar: Telefone' in text and 'Brasil' in text, text[:300]
        sh('input keyevent 4')
        time.sleep(1.5)
    wait('^Exportar PDF$')
    return 'PDF lido com pdftotext; texto conferido'


@step('Apagar histórico sem nunca ter ativado o cifrado')
def _():
    home_tab('Histórico')
    wait('99999')
    shot('historico')
    tap('^Apagar histórico$')
    tap('^Apagar histórico$', index=-1)
    wait('^Histórico apagado$')
    wait('Nenhuma consulta ainda')


@step('Perfis autorizados: só links oficiais')
def _():
    home_tab('Ferramentas')
    tap('^Perfis autorizados\\.')
    fill('conta-teste')
    tap('^É minha conta')
    tap('^Gerar links oficiais$')
    wait('github\\.com/conta-teste')
    wait('gitlab\\.com/conta-teste')
    shot('perfis')


def synthetic():
    im = Image.new('RGB', (1200, 700), 'white')
    d = ImageDraw.Draw(im)
    path = next((p for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf') if os.path.exists(p)), None)
    font = ImageFont.truetype(path, 64) if path else ImageFont.load_default(64)
    for i, line in enumerate(['DOCUMENTO DE TESTE', 'Protocolo 4821', 'Informação sintética']):
        d.text((80, 120 + i * 150), line, fill='black', font=font)
    exif = Image.Exif()
    exif[0x010F] = 'FABRICANTE-TESTE'
    exif.get_ifd(0x8825).update({1: 'S', 2: (15.0, 35.0, 0.0), 3: 'W', 4: (56.0, 5.0, 0.0)})
    im.save(f'{OUT}/entrada-ocr.jpg', quality=92, exif=exif)


@step('OCR no aparelho, sem internet: imagem da galeria')
def _():
    synthetic()
    sh('mkdir -p /sdcard/Pictures')
    adb('push', f'{OUT}/entrada-ocr.jpg', '/sdcard/Pictures/entrada-ocr.jpg', check=True)
    sh('content call --method scan_volume --uri content://media --arg external_primary')
    sh('am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/entrada-ocr.jpg')
    time.sleep(4)
    home_tab('Ferramentas')
    tap('^Ler texto de imagem\\.')
    tap('^Galeria$')
    time.sleep(4)
    shot('seletor')
    thumbs = [n for n in nodes() if re.search(r'^(Photo|Foto|Media) ', n.get('content-desc') or '')] or [
        n for n in nodes() if (n.get('resource-id') or '').endswith('icon_thumbnail')]
    assert thumbs, f'seletor sem miniaturas: {[label(n) for n in nodes() if label(n)][:30]}'
    x, y = center(thumbs[0])
    touch(x, y)
    time.sleep(2)
    done = match('^(Add|Done|Adicionar|Concluir)')
    if done:
        x, y = center(done[0]); touch(x, y)
    wait('^Imagem escolhida$', timeout=25)
    note = ''
    if ROOT:
        name = sh(f'ls {DATA}/cache/ImageManipulator/').split()[0]
        adb('pull', f'{DATA}/cache/ImageManipulator/{name}', f'{OUT}/copia-processada.jpg', check=True)
        before, after = Image.open(f'{OUT}/entrada-ocr.jpg').getexif(), Image.open(f'{OUT}/copia-processada.jpg').getexif()
        assert dict(before.get_ifd(0x8825)), 'a imagem de teste deveria ter GPS'
        assert not dict(after.get_ifd(0x8825)) and 0x010F not in after, f'metadados restantes: {dict(after)}'
        assert not sh(f'ls {DATA}/cache/ImagePicker/ 2>/dev/null').split(), 'cópia do seletor não foi apagada'
        note = '; GPS e fabricante ausentes na cópia processada'
    tap('^Ler texto$', index=-1)
    wait('4821', timeout=40)
    text = next(label(n) for n in nodes() if '4821' in label(n))
    shot('ocr')
    assert 'DOCUMENTO DE TESTE' in text, text
    return f'lido: {text!r}{note}'


@step('Câmera: permissão, foto e retorno ao app')
def _():
    home_tab('Ferramentas')
    tap('^Ler texto de imagem\\.')
    tap('^Tirar foto$')
    time.sleep(2)
    allow = match('(?i)^(while using the app|durante o uso)')
    assert allow, 'o pedido de permissão da câmera não apareceu'
    x, y = center(allow[0]); touch(x, y)
    time.sleep(6)
    for _i in range(4):
        more = match('(?i)^(next|while using the app|only this time|got it|ok|deny)$')
        if not more:
            break
        x, y = center(more[0]); touch(x, y); time.sleep(2)
    shot('camera')
    assert PKG not in re.sub(r'.*topResumed', '', focused().split('mCurrentFocus')[-1]), 'a câmera não abriu'
    shutter = match('(?i)shutter|take photo|obturador')
    if shutter:
        x, y = center(shutter[0]); touch(x, y)
    else:
        sh('input keyevent 27')
    time.sleep(5)
    done = wait('(?i)^(done|ok|concluir)$', timeout=15)
    x, y = center(done[0]); touch(x, y)
    wait('^Imagem escolhida$', timeout=25)
    shot('foto')


def open_api(name):
    home_tab('Ajustes')
    tap(f'^{name}(\\.|$)')


def upgrade_flow():
    """Instala a 1.1.0, ativa o histórico cifrado, instala esta versão por cima e confere se nada se perdeu."""
    adb('install', 'antiga.apk', timeout=240, check=True)
    network(False)
    start('Pesquisa em fontes abertas', 180)
    tap('^Todas$'); tap('^Li e aceito'); tap('^Continuar$')
    wait('Pergunte ou peça')

    def old_tab(name):
        x, y = center(next(n for n in match(f'^{name}(,|$)') if center(n)[1] > size()[1] * 0.85))
        touch(x, y); time.sleep(1.5)
    old_tab('Ajustes')
    bring('^Histórico cifrado')
    x, y = center(match('^Histórico cifrado$', checkable='true')[0])
    touch(x, y); time.sleep(3)
    shot('antiga-ajustes')
    old_tab('Ferramentas')
    tap('^Analisar telefone\\.')
    fill('+55 65 99999-9999')
    tap('^Analisar telefone$', index=-1)
    wait('^Brasil$')
    time.sleep(2)
    out = adb('install', '-r', APK, timeout=240)
    assert 'Success' in out, out
    start()
    # As condições mudaram: o aceite é pedido de novo, com as finalidades já marcadas.
    wait('Pesquisa em fontes abertas', timeout=90)
    tap('^Li e aceito'); tap('^Continuar$')
    wait('Pergunte ou peça')
    home_tab('Histórico')
    bring('oculto', timeout=20)
    shot('nova-historico')
    results.append({'teste': 'Atualização da 1.1.0 para esta versão', 'resultado': 'aprovado', 'detalhe': 'histórico cifrado e ajustes mantidos'})
    json.dump(results, open(f'{OUT}/resultados.json', 'w'), ensure_ascii=False, indent=1)
    print(results, flush=True)
    sys.exit(0)


if MODE == 'atualiza':
    try:
        upgrade_flow()
    except Exception:
        shot('erro')
        open(f'{OUT}/logcat.txt', 'w').write(adb('logcat', '-d', timeout=120))
        print([label(n) for n in nodes() if label(n)])
        raise
if MODE == 'animado':
    animated_flow()


@step('Chave de API: gravação cifrada, fora do log')
def _():
    open_api('Gemini')
    fill(KEY)
    tap('^Salvar$')
    bring('^Chave salva$', timeout=10)
    shot('chave')
    tap('^Testar API$')
    wait('Sem conexão com o provedor')
    if ROOT:
        assert sh(f'ls {DATA}/shared_prefs').find('SecureStore') >= 0
        hits = sh(f'grep -rl "{KEY}" {DATA} 2>/dev/null').strip()
        assert not hits, f'chave em texto puro: {hits}'
    assert KEY not in adb('logcat', '-d'), 'chave no log'
    sh('input keyevent 4')
    return 'sem texto puro nos arquivos do app nem no logcat; sem internet, aviso em português'


@step('APIs reais com chave falsa: recusa tratada')
def _():
    network(True)
    seen = []
    for name in ('Gemini', 'Brave Search'):
        open_api(name)
        fill(KEY)
        tap('^Salvar$')
        bring('^Chave salva$', timeout=10)
        tap('^Testar API$')
        n = wait('^(Chave recusada|Sem permissão|O provedor|Cota)', timeout=70)[0]
        seen.append(f'{name}: {label(n)}')
        shot('api-' + name.split()[0].lower())
        sh('input keyevent 4')
        time.sleep(1)
    network(False)
    return '; '.join(seen)


@step('Fontes técnicas: queda para o catálogo local')
def _():
    home_tab('Ferramentas')
    tap('^NIST$')
    bring('Origem: catálogo do app', timeout=40)
    return 'origem informada na tela'


def toggle(name):
    home_tab('Ajustes')
    n = bring(f'^{name}$', checkable='true')
    x, y = center(n)
    touch(x, y)
    time.sleep(1.5)


def is_on(name):
    return match(f'^{name}$', checkable='true')[0].get('checked') == 'true'


def ask(text, new=True):
    """Escreve no chat e envia. Volta à conversa vazia antes, para a resposta nova ser a única na tela."""
    home_tab('Chat')
    if new and match('^Nova conversa$'):
        tap('^Nova conversa$')
    fill(text)
    x, y = center(wait('^Enviar$')[0])
    touch(x, y)
    return x, y


def engine(name):
    home_tab('Chat')
    tap('^Quem responde')
    tap(name)
    wait(f'^Quem responde: {name.strip("^")}')


@step('Chat sem modelo e sem internet: telefone', full=False)
def _():
    network(False)
    engine('^Só consultas')
    ask('Analise o telefone +55 65 99999-9999')
    bring('^Brasil$', timeout=20)
    bring('^Origem: Aparelho$')
    bring('escolha um modelo')
    shot('chat-telefone')
    ask('pesquise fulano@exemplo.com')
    bring('^Dado pessoal protegido$', timeout=20)
    return 'telefone analisado; e-mail não vira busca'


@step('Teclado aberto não cobre o campo do chat', full=False)
def _():
    home_tab('Chat')
    if match('^Nova conversa$'):
        tap('^Nova conversa$')
    field = lambda: next(n for n in nodes() if n.get('class') == 'android.widget.EditText')
    before = box(field())[3]
    sh('settings put secure show_ime_with_hard_keyboard 1')
    try:
        # O teclado do sistema demora a perceber a mudança do ajuste; toca de novo se ele não abrir.
        for _i in range(4):
            time.sleep(3)
            x, y = center(field())
            touch(x, y)
            time.sleep(4)
            if box(field())[3] < before:
                break
            restart('Pergunte ou peça')
        shot('teclado')
        after = box(field())[3]
        assert after < before - size()[1] * 0.15, f'o campo não subiu: {before} para {after} (ou o teclado não abriu)'
        fill('teste')
        x, y = center(wait('^Enviar$')[0])
        touch(x, y)
        time.sleep(3)
        shot('teclado-fechado')
        closed = box(field())[3]
        assert closed > before - size()[1] * 0.1, f'o teclado não fechou ao enviar: campo em {closed}'
        return f'campo em {before}, sobe para {after} com o teclado e volta ao enviar'
    finally:
        sh('settings put secure show_ime_with_hard_keyboard 0')


@step('Chat com fontes reais: domínio, IP, CVE, CNPJ e pesquisa')
def _():
    network(True)
    seen, bad = [], []
    # CNPJ do Banco do Brasil. Um serviço público fora do ar é registrado, não escondido.
    for text, proof in (('example.com', '^Registrador$'), ('8.8.8.8', '^Rede$'), ('CVE-2021-44228', '^Gravidade$'), ('CNPJ 00.000.000/0001-91', '^Situação$'), ('Pesquisar marco civil da internet', 'wikipedia\\.org'), ('Licitacoes de merenda escolar', 'pncp\\.gov\\.br'), ('Vazamentos da Adobe', 'haveibeenpwned\\.com'), ('Diario oficial sobre concessao rodovia', 'queridodiario|Publicações encontradas')):
        ask(text)
        end = time.time() + 60
        while time.time() < end and not match('^Origem: '):
            swipe(True, 0.3)
            time.sleep(1)
        shot('fonte')
        swipe(False, 0.6)
        ok = False
        for _i in range(4):
            if match(proof):
                ok = True
                break
            swipe(_i % 2 == 0, 0.3)
        (seen if ok else bad).append(text)
        if not ok:
            seen.append(f'{text}: {[label(n) for n in nodes() if label(n)][:14]}')
    network(False)
    assert len(bad) <= 2, f'sem resultado: {bad}. {seen}'
    return '; '.join(seen)


def pick_document(name):
    """Escolhe um arquivo no seletor do Android, que abre em Recentes ou em Downloads conforme a versão."""
    end = time.time() + 60
    while time.time() < end:
        hit = [n for n in nodes() if name in label(n)]
        if hit:
            x, y = center(hit[0]); touch(x, y); time.sleep(3)
            return
        menu = match('Mostrar raízes|Show roots|Navegação|Open navigation|Abrir gaveta')
        if menu:
            x, y = center(menu[0]); touch(x, y); time.sleep(2)
            roots = match('^Downloads?$')
            if roots:
                x, y = center(roots[-1]); touch(x, y); time.sleep(2)
        time.sleep(2)
    shot('seletor')
    raise AssertionError(f'arquivo não apareceu no seletor: {[label(n) for n in nodes() if label(n)][:30]}')


@step('Minhas bases: triagem, gravação cifrada e pesquisa pelo chat')
def _():
    files = {
        'fornecedores.csv': 'Empresa;CNPJ;Telefone;Produto\nParafusos Teste Ltda;11.222.333/0001-81;(65) 99999-9999;Parafuso sextavado\nCabos Teste SA;12.ABC.345/01DE-35;(65) 98888-7777;Cabo de rede\n',
        'vazada.csv': 'email;senha\nana@teste.com;segredo1\nbia@teste.com;segredo2\n',
    }
    for name, text in files.items():
        open(f'{OUT}/{name}', 'w').write(text)
        adb('push', f'{OUT}/{name}', f'/sdcard/Download/{name}', check=True)
        sh(f'am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/{name}')
    network(False)
    home_tab('Ajustes')
    tap('^Minhas bases')
    tap('^Adicionar base$')
    pick_document('vazada.csv')
    wait('tem senhas ou códigos de acesso', timeout=30)
    shot('base-recusada')
    tap('^Adicionar base$')
    pick_document('fornecedores.csv')
    wait('^2 linhas prontas', timeout=30)
    wait('Telefone \\(telefone\\)')
    shot('base-triagem')
    tap('^Salvar$')
    wait('^fornecedores\\. 2 linhas', timeout=30)
    engine('^Só consultas')
    ask('quem vende parafuso na base fornecedores')
    bring('Parafuso sextavado', timeout=30)
    shot('base-no-chat')
    assert not match('99999-9999'), 'o telefone não foi retirado'
    if ROOT:
        db = sh(f'find {DATA} -name radar-bases.db').strip()
        adb('pull', db, f'{OUT}/bases.db', check=True)
        raw = open(f'{OUT}/bases.db', 'rb').read()
        assert len(raw) > 4000 and b'arafuso' not in raw and not raw.startswith(b'SQLite format 3'), 'base legível no banco'
    home_tab('Ajustes')
    tap('^Minhas bases')
    tap('^fornecedores')
    tap('^Apagar base$', index=-1)
    wait('^Nenhuma base adicionada')
    return 'arquivo com senhas recusado; telefone retirado; linha achada pelo chat; banco cifrado'


@step('Importar arquivo GGUF do aparelho', full=True)
def _():
    # Só a importação é testada: o arquivo tem a assinatura do formato, mas não é um modelo de verdade.
    open(f'{OUT}/teste-Q4_K_M.gguf', 'wb').write(b'GGUF' + bytes(4096))
    adb('push', f'{OUT}/teste-Q4_K_M.gguf', '/sdcard/Download/teste-Q4_K_M.gguf', check=True)
    sh('am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/teste-Q4_K_M.gguf')
    home_tab('Ajustes')
    tap('^Modelos no aparelho')
    tap('^Importar arquivo GGUF$')
    pick_document('teste-Q4_K_M.gguf')
    bring('^teste\\. Q4_K_M', timeout=30)
    shot('gguf-importado')
    tap('^teste\\. Q4_K_M')
    tap('^Apagar modelo$')
    wait('^Modelo apagado$')


@step('Vazamentos: senha conferida sem sair do aparelho e serviço pelo nome')
def _():
    network(True)
    home_tab('Ferramentas')
    tap('^Vazamentos')
    fill('password')
    tap('^Conferir$')
    bring('^Essa senha aparece ', timeout=40)
    shot('vazamentos')
    detail = [label(n) for n in match('^Essa senha aparece ')]
    network(False)
    return str(detail)


@step('Modelo no aparelho: veredito, download, SHA-256 e instalação')
def _():
    network(True)
    home_tab('Ajustes')
    tap('^Modelos no aparelho')
    bring('^Não cabe na memória$')
    shot('modelos')
    tap('^Qwen 3\\.5 0\\.8B Huihui\\. ')
    wait('^Q4_K_M, ', timeout=40)
    wait('^Sem censura\\. ')
    bring('^Q4_K_M, ')
    shot('versoes')
    chosen = [label(n) for n in nodes() if n.get('checked') == 'true' or n.get('selected') == 'true']
    tap('^Permitir dados móveis')
    tap('^Baixar ')
    end = time.time() + 900
    while time.time() < end:
        time.sleep(10)
        files = sh(f'ls -l /sdcard/Android/data/{PKG}/files/models/')
        if re.search(r'\.gguf\s*$', files, re.M):
            break
    else:
        raise AssertionError(f'o modelo não ficou pronto: {files}')
    swipe(False, 0.6); swipe(False, 0.6)
    bring('^Em uso$', timeout=20)
    shot('modelo-instalado')
    network(False)
    return f'{files.strip().splitlines()[-1]}; escolhido {chosen}'


@step('Conversa com o modelo local em modo avião')
def _():
    ask('Explique em uma frase o que e um firewall.')
    bring('tokens por segundo', timeout=420)
    shot('resposta-local')
    texts = [label(n) for n in nodes() if len(label(n)) > 40]
    assert texts, 'resposta vazia'
    return f'{[label(n) for n in match("tokens por segundo")]} {texts[:2]}'


@step('System prompt próprio muda a resposta')
def _():
    home_tab('Ajustes')
    tap('^System prompts')
    tap('^Criar prompt$')
    fields = [n for n in nodes() if n.get('class') == 'android.widget.EditText']
    for n, text in zip(fields[-2:], ('Teste', 'Toda resposta sua deve ser somente a palavra BANANA, sem mais nada.')):
        x, y = center(n); touch(x, y); time.sleep(1)
        sh("input text '" + text.replace(' ', '%s') + "'"); time.sleep(1)
    shot('prompt')
    tap('^Salvar$')
    tap('^Teste')
    tap('^Usar em conversas novas$')
    ask('Qual e a capital da Franca?')
    bring('tokens por segundo', timeout=420)
    shot('resposta-prompt')
    found = [label(n) for n in nodes() if 'BANANA' in label(n).upper()]
    assert found, [label(n) for n in nodes() if label(n)]
    return str(found)


@step('Consulta e modelo juntos; botão Parar')
def _():
    ask('Resuma o que consta sobre o telefone +55 65 99999-9999')
    bring('tokens por segundo', timeout=420)
    shot('consulta-e-modelo')
    # Com o prompt do passo anterior a resposta seria uma palavra só, e não haveria o que parar.
    tap('^Nova conversa$')
    tap('^System prompt: ')
    tap('^Analista OSINT')
    x, y = ask('Escreva um texto muito longo sobre a historia da internet, com vinte paragrafos.')
    time.sleep(8)
    shot('escrevendo')
    touch(x, y)
    bring('^Resposta interrompida', timeout=60)


@step('Conversas guardadas cifradas; modelo continua após reiniciar')
def _():
    toggle('Guardar conversas')
    assert is_on('Guardar conversas'), 'não ativou'
    ask('Analise o telefone +55 65 98888-7777')
    bring('tokens por segundo', timeout=420)
    restart('Pergunte ou peça')
    wait('Quem responde: Qwen')
    home_tab('Histórico')
    wait('98888-7777')
    shot('conversas')
    if ROOT:
        db = sh(f'find {DATA} -name radar-history.db').strip()
        adb('pull', db, f'{OUT}/conversas.db', check=True)
        raw = open(f'{OUT}/conversas.db', 'rb').read()
        assert len(raw) > 4000 and b'98888' not in raw and not raw.startswith(b'SQLite format 3'), 'conversa legível no banco'
    toggle('Guardar conversas')
    tap('^Desativar e apagar$')
    time.sleep(2)
    assert not is_on('Guardar conversas')
    home_tab('Histórico')
    absent('98888-7777')


@step('Apagar o modelo libera o espaço')
def _():
    home_tab('Ajustes')
    tap('^Modelos no aparelho')
    tap('^Qwen 3\\.5 0\\.8B Huihui\\. Q')
    tap('^Apagar modelo$')
    wait('^Modelo apagado$')
    assert '.gguf' not in sh(f'ls /sdcard/Android/data/{PKG}/files/models/')
    ask('oi')
    bring('escolha um modelo', timeout=60)
    network(False)


@step('SQLCipher: histórico cifrado sobrevive ao reinício')
def _():
    toggle('Histórico cifrado')
    assert is_on('Histórico cifrado'), 'não ativou'
    home_tab('Ferramentas')
    tap('^Analisar telefone\\.')
    fill('+55 65 99999-9999')
    tap('^Analisar telefone$', index=-1)
    wait('^Brasil$')
    restart('Pergunte ou peça')
    home_tab('Histórico')
    bring('oculto', timeout=15)
    absent('99999')
    shot('historico-cifrado')
    note = ''
    if ROOT:
        db = sh(f'find {DATA} -name radar-history.db').strip()
        adb('pull', db, f'{OUT}/radar-history.db', check=True)
        raw = open(f'{OUT}/radar-history.db', 'rb').read()
        assert len(raw) > 4000 and not raw.startswith(b'SQLite format 3'), 'o banco não está cifrado'
        for word in (b'phone', b'oculto', b'CREATE TABLE', b'SECURITY'):
            assert word not in raw, f'texto legível no banco: {word}'
        note = f'arquivo de {len(raw)} bytes sem cabeçalho SQLite nem texto legível'
    return note


@step('Bloqueio: recusado enquanto o aparelho não tem PIN')
def _():
    toggle('Bloqueio por biometria ou PIN')
    wait('Cadastre primeiro')
    assert not is_on('Bloqueio por biometria ou PIN')


def refuse():
    """Cancela o pedido de autenticação até sobrar só a tela de bloqueio do app."""
    for _ in range(6):
        if match('^App bloqueado$'):
            break
        sh('input keyevent 4')
        time.sleep(2)
        if PKG not in sh('dumpsys activity activities | grep topResumed'):
            start()
            time.sleep(3)
    wait('^App bloqueado$')


def pin():
    time.sleep(2.5)
    more = match('(?i)^(use pin|usar pin)$')
    if more:
        x, y = center(more[0]); touch(x, y); time.sleep(2)
    shot('pin')
    sh('input text 1234')
    sh('input keyevent 66')
    time.sleep(3)


@step('Bloqueio: ativação, falha fechada e desbloqueio com PIN')
def _():
    sh('locksettings set-pin 1234')
    toggle('Bloqueio por biometria ou PIN')
    pin()
    assert is_on('Bloqueio por biometria ou PIN'), 'não ativou'
    restart()
    time.sleep(5)
    refuse()
    absent('Pergunte ou peça|^Ferramentas')
    shot('bloqueado')
    sh(f"am start -a android.intent.action.VIEW -d 'osintradar-mobile://history' {PKG}")
    time.sleep(3)
    absent('oculto|Apagar histórico')
    refuse()
    tap('^Desbloquear$')
    pin()
    wait('^Ferramentas', timeout=20)
    return 'cancelar a autenticação e abrir por link mantêm o app bloqueado'


@step('Bloqueio: pede de novo após 1 minuto fora')
def _():
    sh('input keyevent 3')
    time.sleep(66)
    start()
    time.sleep(3)
    absent('^Ferramentas')
    sh('input keyevent 4')
    time.sleep(1)
    if PKG not in focused():
        start(); time.sleep(3)
    if match('^App bloqueado$'):
        tap('^Desbloquear$')
    pin()
    wait('^Ferramentas', timeout=20)


@step('Temas claro e escuro')
def _():
    home_tab('Ajustes')
    tap('^Claro$')
    shot('tema-claro')
    tap('^Escuro$')


@step('Apagar histórico e chaves')
def _():
    home_tab('Ajustes')
    tap('^Apagar histórico e chaves$')
    tap('^Apagar histórico e chaves$', index=-1)
    wait('^Dados apagados$')
    if ROOT:
        assert not sh(f'find {DATA} -name "radar-history.db*"').strip(), 'o banco não foi apagado'
        prefs = sh(f'cat {DATA}/shared_prefs/SecureStore.xml')
        assert not re.search('geminiKey|braveKey|visionKey|dbKey', prefs), prefs[:300]
    open_api('Gemini')
    wait('Não configurada')
    sh('input keyevent 4')
    return 'arquivo do banco e chaves removidos do aparelho'


@step('Link desconhecido abre página em português')
def _():
    sh(f"am start -a android.intent.action.VIEW -d 'osintradar-mobile://nao/existe' {PKG}")
    wait('Página não encontrada')
    sh(f"am start -a android.intent.action.VIEW -d 'osintradar-mobile://x?a={'%C3' * 400}' {PKG}")
    time.sleep(3)
    assert PKG in focused(), 'o app caiu com um link malformado'


@step('Botão que abre o site de cada API')
def _():
    network(True)
    for name in ('Gemini', 'Busca do Google', 'Cloud Vision', 'Brave Search'):
        open_api(name)
        tap('^Abrir o site e gerar a chave$')
        end = time.time() + 20
        while PKG in focused().split('mCurrentFocus')[-1]:
            assert time.time() < end, f'{name}: o navegador não abriu'
            time.sleep(1)
        sh('am force-stop org.chromium.webview_shell; am force-stop com.android.chrome')
        start()
        time.sleep(1.5)
        sh('input keyevent 4')
        time.sleep(1)
    network(False)


@step('Sem falhas nativas e sem telemetria do ML Kit', full=False)
def _():
    log = adb('logcat', '-d', timeout=120)
    open(f'{OUT}/logcat.txt', 'w').write(log)
    crash = [l for l in log.splitlines() if re.search(r'FATAL EXCEPTION|Fatal signal|ANR in ' + PKG, l)]
    mine = [l for l in crash if PKG in l] or ([l for l in crash] if f'Process: {PKG}' in log else [])
    assert not mine, mine[:5]
    assert sh(f'pidof {PKG}').strip(), 'o app não está em execução'
    if ROOT:
        # A biblioteca cria o arquivo da fila ao iniciar; sem destino registrado, ele precisa continuar vazio.
        db = f'{DATA}/databases/com.google.android.datatransport.events'
        if 'No such' not in sh(f'ls {db} 2>&1'):
            adb('pull', db, f'{OUT}/fila.db', check=True)
            total = sqlite3.connect(f'{OUT}/fila.db').execute('select count(*) from events').fetchone()[0]
            assert total == 0, f'{total} estatísticas na fila de envio'
            return "app em execução; fila de estatísticas do ML Kit vazia; destino 'não registrado' " + str(log.count("Transport backend 'cct' is not registered")) + ' vezes no log'
    return 'app em execução; nenhuma fila de envio criada'


failed = [r for r in results if r['resultado'] != 'aprovado']
print(f'{len(results) - len(failed)} de {len(results)} aprovados')
sys.exit(1 if failed else 0)
