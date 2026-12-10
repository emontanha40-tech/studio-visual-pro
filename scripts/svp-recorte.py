#!/usr/bin/env python3
"""Recorta pessoas do fundo (PNG com transparência, aparado nas bordas). Local: nenhuma imagem sai da máquina.
Uso: svp-recorte.py entrada saida.png   (requer `pip install rembg[cpu]`; o modelo u2net_human_seg é baixado na 1ª vez)."""
import sys
from rembg import new_session, remove
from PIL import Image

entrada, saida = sys.argv[1], sys.argv[2]
img = Image.open(entrada)
res = remove(img, session=new_session("u2net_human_seg")).convert("RGBA")
caixa = res.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
if not caixa:
    sys.exit("nenhuma pessoa encontrada")
res.crop(caixa).save(saida)
