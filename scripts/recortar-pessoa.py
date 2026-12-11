#!/usr/bin/env python3
"""Recorta só a(s) pessoa(s) de uma foto, sem o fundo, e FISCALIZA o recorte (regras §7.1 e §7.2 de docs/REGRAS-SLIDES-PRO.md).

Recortar + fiscalizar:  python3 scripts/recortar-pessoa.py foto.jpg saida.png
Só fiscalizar um PNG:   python3 scripts/recortar-pessoa.py --so-qa recorte.png
Precisa de: pip install "rembg[cpu]"  (modelos baixados do GitHub do rembg na 1ª vez, sem custo).

Recorte: BiRefNet geral (alta resolução), sem retoque manual no contorno.
Fiscal (roda SEMPRE, também depois do recorte): gera <saida>.qa.json, <saida>.previa.jpg (fundo magenta) e
<saida>.achados.jpg (problemas marcados em vermelho). Sai com código 2 se houver BLOCKER: o recorte não pode ir para a arte.
"""
import argparse, json, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from rembg import remove, new_session
from scipy import ndimage

_sessoes = {}
def sessao(nome):
    if nome not in _sessoes: _sessoes[nome] = new_session(nome)
    return _sessoes[nome]

def recortar(caminho):
    # BiRefNet geral em alta resolução: preserva cabelo e contorno sem nenhum corte manual.
    # Nunca recortar o contorno da cabeça à mão: sobra de fundo se limpa só fora da silhueta.
    im = Image.open(caminho).convert('RGB')
    mascara = remove(im, session=sessao('birefnet-general'), only_mask=True).convert('L')
    out = im.convert('RGBA'); out.putalpha(mascara)
    return out.crop(mascara.point(lambda v: 255 if v > 8 else 0).getbbox())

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
    hum = np.asarray(remove(cinza, session=sessao('u2net_human_seg'), only_mask=True).convert('L')) > 40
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

def salvar_qa(rgba, saida):
    rel, caixas = fiscalizar(rgba)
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
    a = ap.parse_args()
    if a.so_qa:
        rel = salvar_qa(Image.open(a.entrada).convert('RGBA'), a.entrada)
    else:
        if not a.saida: ap.error('informe o arquivo de saída')
        out = recortar(a.entrada); out.save(a.saida)
        print(f'recorte {out.size[0]}x{out.size[1]} -> {a.saida}')
        rel = salvar_qa(out, a.saida)
    sys.exit(0 if rel['aprovado'] else 2)
