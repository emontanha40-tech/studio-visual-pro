#!/usr/bin/env python3
"""Recorta só a(s) pessoa(s) de uma foto, sem o fundo, e FISCALIZA o recorte (regras §7.1 e §7.2 de docs/REGRAS-SLIDES-PRO.md).

Recortar + fiscalizar:  python3 scripts/recortar-pessoa.py foto.jpg saida.png
Só fiscalizar um PNG:   python3 scripts/recortar-pessoa.py --so-qa recorte.png
Recorte do Canva:       python3 scripts/recortar-pessoa.py foto-original.jpg saida.png --canva recorte-canva.png
Precisa de: pip install "rembg[cpu]"  (modelos baixados do GitHub do rembg na 1ª vez, sem custo).

Recorte de estúdio: BiRefNet geral na foto + nas cabeças em resolução nativa + limpeza de cor da borda. Sem retoque manual.
Fiscal (roda SEMPRE, também depois do recorte): gera <saida>.qa.json, <saida>.previa.jpg (fundo magenta) e
<saida>.achados.jpg (problemas marcados em vermelho). Sai com código 2 se houver BLOCKER: o recorte não pode ir para a arte.
"""
import argparse, json, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from rembg import remove, new_session
from scipy import ndimage

def _mascara_aqui(im, modelo):
    return remove(im, session=new_session(modelo), only_mask=True).convert('L')

def mascara(im, modelo):
    """Roda o modelo num processo separado: a memória do ONNX (vários GB na foto inteira) volta ao sistema ao terminar.
    Sem isso, dois modelos seguidos + a limpeza de cor estouraram a memória do container."""
    import multiprocessing as mp
    with mp.get_context('spawn').Pool(1) as pool:
        return pool.apply(_mascara_aqui, (im, modelo))

def mascara_estudio(im):
    """Recorte de estúdio, em 3 passos, sem nenhum retoque manual:
    1. BiRefNet geral na foto inteira (silhueta do corpo);
    2. BiRefNet geral de novo SÓ na região das cabeças, em resolução nativa: o modelo trabalha em 1024 px,
       então na foto inteira a borda do cabelo sai grossa e puxa o fundo (logo, telão). No recorte da região, não;
    3. emenda suave entre as duas máscaras + limpeza de cor da borda (estimate_foreground_ml), que tira o brilho
       do fundo preso no contorno."""
    W, H = im.size
    m = np.asarray(mascara(im, 'birefnet-general'), dtype=np.float32) / 255
    ys, xs = np.where(m > 0.5)
    x0, x1, y0 = int(xs.min()), int(xs.max()), int(ys.min())
    altura = int(ys.max()) - y0
    bx0, by0 = max(0, x0 - 60), max(0, y0 - 60)
    bx1, by1 = min(W, x1 + 60), min(H, y0 + max(700, int(altura * 0.38)))
    cab = im.crop((bx0, by0, bx1, by1))
    mc = np.asarray(mascara(cab, 'birefnet-general'), dtype=np.float32) / 255
    # peso da máscara da região: 1 no meio, cai a 0 nas bordas laterais e de baixo (não no topo)
    hh, ww = mc.shape; f = 50
    wy = np.clip((hh - 1 - np.arange(hh)) / f, 0, 1)[:, None]
    wx = np.clip(np.minimum(np.arange(ww), ww - 1 - np.arange(ww)) / f, 0, 1)[None, :]
    if bx0 == 0: wx = np.maximum(wx, (np.arange(ww) < ww / 2)[None, :])
    if bx1 == W: wx = np.maximum(wx, (np.arange(ww) >= ww / 2)[None, :])
    peso = wy * wx
    m[by0:by1, bx0:bx1] = peso * mc + (1 - peso) * m[by0:by1, bx0:bx1]
    return m

def recortar(caminho):
    """Recorte de estúdio a partir da foto original (ver mascara_estudio)."""
    from pymatting import estimate_foreground_ml
    im = Image.open(caminho).convert('RGB')
    W, H = im.size
    m = mascara_estudio(im)
    m[m < 0.02] = 0; m[m > 0.98] = 1
    ys, xs = np.where(m > 0)
    cy0, cy1 = max(0, ys.min() - 4), min(H, ys.max() + 5)
    cx0, cx1 = max(0, xs.min() - 4), min(W, xs.max() + 5)
    rgb = np.asarray(im, dtype=np.float64)[cy0:cy1, cx0:cx1] / 255   # só a caixa da pessoa
    a = m[cy0:cy1, cx0:cx1].astype(np.float64)
    F = estimate_foreground_ml(rgb, a)
    out = np.dstack([np.clip(F, 0, 1), a])
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA')

def importar(caminho, foto=None):
    """Recorte pronto vindo do removedor de fundo do Canva (feito pelo cliente na foto original do celular).
    Apara a margem transparente e, com a foto original, compara com o recorte de estúdio: onde o Canva deixou
    pixel claro e sem cor que o estúdio diz ser fundo (ex.: logo do telão atrás da orelha), marca para conferir.
    NÃO apaga nada sozinho: no teste real, o brilho do cabelo também parecia resto de fundo."""
    rgba = Image.open(caminho).convert('RGBA')
    extras = []
    a = np.asarray(rgba.getchannel('A'))
    if (a < 10).mean() < 0.05:
        return rgba, [achado('BLOCKER', 'recorte', 'O arquivo do Canva não tem fundo transparente.', 'Baixar do Canva em PNG com fundo transparente.')]
    if foto:
        im = Image.open(foto).convert('RGB')
        if im.width > rgba.width:
            extras.append(achado('WARNING', 'resolucao', f'Recorte ({rgba.width} px) menor que a foto ({im.width} px): veio miniatura ou reduzido.', 'Baixar do Canva no tamanho original.'))
        if abs(im.width / im.height - rgba.width / rgba.height) < 0.01:
            m = np.asarray(Image.fromarray((mascara_estudio(im) * 255).astype(np.uint8)).resize(rgba.size, Image.LANCZOS))
            rgb = np.asarray(rgba.convert('RGB')).astype(np.float32)
            mx, mn = rgb.max(-1), rgb.min(-1)
            claro = (mx > 190) & ((mx - mn) / (mx + 1) < 0.12)
            duvida = ndimage.binary_opening((a > 77) & (m < 64) & claro, iterations=1)
            rot, n = ndimage.label(duvida)
            for i in range(1, n + 1):
                ys, xs = np.where(rot == i)
                if len(ys) > 30 * (rgba.width / 1500) ** 2:
                    extras.append(achado('WARNING', 'recorte', f'Possível resto de fundo ({len(ys)} px): o recorte de estúdio diz que é fundo.',
                                         'Conferir em zoom; se for fundo, usar a máscara de estúdio só nessa área, com transição suave.',
                                         [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]))
        else:
            extras.append(achado('WARNING', 'recorte', 'Proporção diferente da foto original: comparação com o recorte de estúdio não feita.', 'Enviar a foto original exata usada no Canva.'))
    caixa = rgba.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    x0, y0, x1, y1 = caixa
    corte = (max(0, x0 - 8), max(0, y0 - 8), min(rgba.width, x1 + 8), min(rgba.height, y1 + 8))
    for x in extras:
        if x.get('caixa'): x['caixa'] = [x['caixa'][0] - corte[0], x['caixa'][1] - corte[1], x['caixa'][2] - corte[0], x['caixa'][3] - corte[1]]
    return rgba.crop(corte), extras

def achado(sev, criterio, observado, correcao, caixa=None):
    return {'severidade': sev, 'criterio': criterio, 'observado': observado, 'correcao': correcao, 'caixa': caixa}

def fiscalizar(rgba, altura_minima=900):
    """Confere o recorte. Retorna (relatorio, caixas para marcar)."""
    a = np.asarray(rgba.getchannel('A'), dtype=np.uint8)
    rgb = np.asarray(rgba.convert('RGB'), dtype=np.float32)
    H, W = a.shape
    pessoa = a > 128
    area = int(pessoa.sum())
    achados = []
    if area == 0:
        return {'aprovado': False, 'achados': [achado('BLOCKER', 'recorte', 'Recorte vazio: nenhuma pessoa encontrada.', 'Usar outra foto.')]}, []
    # 1. transparência de verdade
    if (a < 10).mean() < 0.05:
        achados.append(achado('BLOCKER', 'recorte', 'A imagem quase não tem fundo transparente: parece não estar recortada.', 'Rodar o recorte antes de usar.'))
    # 2. pedaços soltos (restos de fundo fora do corpo)
    rot, n = ndimage.label(pessoa)
    if n > 1:
        tam = ndimage.sum(pessoa, rot, range(1, n + 1))
        maior = int(np.argmax(tam)) + 1
        for i, t in enumerate(tam, start=1):
            if i != maior and t > area * 0.002:
                ys, xs = np.where(rot == i)
                cx = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]
                achados.append(achado('BLOCKER', 'recorte', f'Pedaço solto fora do corpo ({int(t)} px).', 'Apagar o pedaço solto.', cx))
    # 3. resto de fundo grudado no corpo: o modelo de silhueta humana, rodado de novo sobre o recorte, não reconhece como pessoa
    cinza = Image.new('RGB', rgba.size, (128, 128, 128)); cinza.paste(rgba, mask=rgba.getchannel('A'))
    hum = np.asarray(mascara(cinza, 'u2net_human_seg')) > 40
    hum = ndimage.binary_dilation(hum, iterations=6)
    resto = pessoa & ~hum
    resto = ndimage.binary_opening(resto, iterations=2)
    fundo_perto = ndimage.binary_dilation(a < 10, iterations=4)
    rot2, n2 = ndimage.label(resto)
    for i in range(1, n2 + 1):
        m = rot2 == i
        t = int(m.sum())
        if t > area * 0.003:
            ys, xs = np.where(m)
            cx = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]
            # resto de fundo encosta no fundo transparente; objeto segurado (Bíblia, microfone) fica cercado pelo corpo
            encosta = bool((m & fundo_perto).any())
            sev = 'BLOCKER' if (t > area * 0.008 and encosta) else 'WARNING'
            txt = (f'Resto de fundo (logo, telão, parede) grudado na pessoa: {t} px.' if sev == 'BLOCKER'
                   else f'Área a conferir ({t} px): pode ser objeto na mão (Bíblia, microfone) ou resto de fundo.')
            achados.append(achado(sev, 'recorte', txt, 'Conferir a área marcada; se for fundo, limpar à mão e fiscalizar de novo.', cx))
    # 4. halo claro na borda
    borda = (a > 30) & (a < 220)
    if borda.sum() > 0:
        px = rgb[borda]
        lum = px.mean(axis=1); sat = (px.max(axis=1) - px.min(axis=1)) / np.maximum(px.max(axis=1), 1)
        halo = float(((lum > 205) & (sat < 0.12)).mean())
        if halo > 0.18:
            achados.append(achado('WARNING', 'recorte', f'Borda clara (halo) em {halo:.0%} do contorno.', 'Afinar a borda (MinFilter) ou limpar o contorno.'))
    # 5. pessoa cortada pela borda da foto (topo e laterais; a base pode ser cortada pela faixa de nome)
    for lado, faixa in (('topo', pessoa[0, :]), ('esquerda', pessoa[:, 0]), ('direita', pessoa[:, -1])):
        if faixa.mean() > 0.04:
            achados.append(achado('WARNING', 'recorte', f'A pessoa encosta na borda {lado} da foto (pode estar cortada).', 'Conferir se cabeça e braços estão inteiros; se não, pedir outra foto.'))
    # 6. resolução
    if H < altura_minima:
        achados.append(achado('WARNING', 'resolucao', f'Recorte com {H} px de altura (mínimo recomendado {altura_minima}).', 'Pedir foto maior para feed e story.'))
    # grade de transparência para o fiscal da arte saber onde a pessoa realmente cobre (48 colunas)
    cols = 48; rows = max(1, round(cols * H / W))
    g = Image.fromarray((pessoa * 255).astype(np.uint8)).resize((cols, rows), Image.BILINEAR)
    grade = [''.join('1' if v > 127 else '0' for v in linha) for linha in np.asarray(g)]
    bloqueado = any(x['severidade'] == 'BLOCKER' for x in achados)
    rel = {'aprovado': not bloqueado, 'recortada': True, 'largura': W, 'altura': H, 'area_pessoa': area,
           'achados': achados, 'grade': {'colunas': cols, 'linhas': rows, 'mapa': grade},
           'nao_verificado': ['Detalhe fino de cabelo (conferir a prévia ampliada)', 'Rosto alterado: o recorte nunca muda o rosto, mas a revisão humana é obrigatória']}
    return rel, [x['caixa'] for x in achados if x.get('caixa')]

def salvar_qa(rgba, saida, extras=()):
    rel, caixas = fiscalizar(rgba)
    rel['achados'] = list(extras) + rel['achados']
    caixas = [x['caixa'] for x in extras if x.get('caixa')] + caixas
    rel['aprovado'] = not any(x['severidade'] == 'BLOCKER' for x in rel['achados'])
    base = saida.rsplit('.', 1)[0]
    with open(base + '.qa.json', 'w', encoding='utf-8') as f: json.dump(rel, f, ensure_ascii=False, indent=1)
    fundo = Image.new('RGBA', rgba.size, (230, 90, 200, 255)); fundo.alpha_composite(rgba)
    fundo.convert('RGB').save(base + '.previa.jpg', quality=90)
    marc = fundo.convert('RGB'); d = ImageDraw.Draw(marc)
    for c in caixas: d.rectangle([c[0] - 6, c[1] - 6, c[2] + 6, c[3] + 6], outline=(255, 0, 0), width=6)
    marc.save(base + '.achados.jpg', quality=90)
    for x in rel['achados']: print(f"[{x['severidade']}] {x['observado']} -> {x['correcao']}")
    print(('APROVADO' if rel['aprovado'] else 'REPROVADO') + f" · {len(rel['achados'])} achado(s) · {base}.qa.json")
    return rel

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('entrada'); ap.add_argument('saida', nargs='?')
    ap.add_argument('--so-qa', action='store_true', help='só fiscaliza um PNG já recortado')
    ap.add_argument('--canva', metavar='RECORTE.png', help='usa o recorte do removedor de fundo do Canva (entrada = foto original, para comparar)')
    a = ap.parse_args()
    if a.canva:
        if not a.saida: ap.error('informe o arquivo de saída')
        out, extras = importar(a.canva, a.entrada); out.save(a.saida)
        print(f'recorte do Canva {out.size[0]}x{out.size[1]} -> {a.saida}', flush=True)
        rel = salvar_qa(out, a.saida, extras)
    elif a.so_qa:
        rel = salvar_qa(Image.open(a.entrada).convert('RGBA'), a.entrada)
    else:
        if not a.saida: ap.error('informe o arquivo de saída')
        out = recortar(a.entrada); out.save(a.saida)
        print(f'recorte {out.size[0]}x{out.size[1]} -> {a.saida}', flush=True)
        rel = salvar_qa(out, a.saida)
    sys.exit(0 if rel['aprovado'] else 2)
