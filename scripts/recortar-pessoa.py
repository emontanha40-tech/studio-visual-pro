#!/usr/bin/env python3
"""Recorta só a(s) pessoa(s) de uma foto, sem o fundo (regra §7.1 de docs/REGRAS-SLIDES-PRO.md).

Uso: python3 scripts/recortar-pessoa.py foto.jpg saida.png [--previa previa.jpg]
Precisa de: pip install "rembg[cpu]"  (modelos baixados do GitHub do rembg na 1ª vez, sem custo).
Método: máscara fina do birefnet-portrait, limitada pela silhueta humana do u2net_human_seg
(tira restos de logo/telão que o primeiro modelo às vezes mantém), borda afinada 1 px contra halo.
Sempre confira a prévia em magenta: o que sobrar entre cabeças deve ser limpo à mão.
"""
import argparse
from PIL import Image, ImageChops, ImageFilter
from rembg import remove, new_session

ap = argparse.ArgumentParser()
ap.add_argument('entrada'); ap.add_argument('saida'); ap.add_argument('--previa')
a = ap.parse_args()
im = Image.open(a.entrada).convert('RGB')
fina = remove(im, session=new_session('birefnet-portrait'), only_mask=True).convert('L')
humana = remove(im, session=new_session('u2net_human_seg'), only_mask=True).convert('L')
limite = humana.point(lambda v: 255 if v > 60 else 0).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(4))
mascara = ImageChops.multiply(fina, limite).filter(ImageFilter.MinFilter(3))
out = im.convert('RGBA'); out.putalpha(mascara)
caixa = mascara.point(lambda v: 255 if v > 8 else 0).getbbox()
out = out.crop(caixa); out.save(a.saida)
if a.previa:
    fundo = Image.new('RGBA', out.size, (230, 90, 200, 255)); fundo.alpha_composite(out); fundo.convert('RGB').save(a.previa)
print(f'ok {out.size[0]}x{out.size[1]} -> {a.saida}')
