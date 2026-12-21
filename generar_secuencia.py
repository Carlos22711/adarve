#!/usr/bin/env python3
"""
Genera los cuadros (WebP) de la portada inmersiva de Adarve Arquitectura.

Uso (desde la carpeta de tu repositorio):
    pip install pillow numpy
    python3 herramientas/generar_secuencia.py                 # genera computadora (h) y celular (v)
    python3 herramientas/generar_secuencia.py --solo h        # solo computadora
    python3 herramientas/generar_secuencia.py --cuadros 88    # cambia el número de cuadros

Para cambiar las 4 fotos, edita la lista FOTOS más abajo (nombres de archivos en assets/images/).
Después de generar, si cambias --cuadros, ajusta data-frames="NN" en index.html.
"""
import argparse, os, sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

# ----------------------------------------------------------------------------------
#  1) LAS 4 FOTOS (en orden). Cambia aquí los nombres para usar otras.
# ----------------------------------------------------------------------------------
FOTOS = [
    'sur77-detalle-2.jpg',   # 1 · vano con barandal y luz natural
    'principal-2.jpg',       # 2 · escalera y celosía de barro
    'principal-1.jpg',       # 3 · cocina terminada
    'principal-3.jpg',       # 4 · obra en proceso
]
# ----------------------------------------------------------------------------------
#  2) CÁMARA POR FOTO: (t_inicio, t_fin, zoom_inicio, zoom_fin, y_inicio, y_fin)
#     t va de 0 a 1 a lo largo de todo el recorrido; y es la altura de la foto (0 arriba, 1 abajo)
# ----------------------------------------------------------------------------------
CAMARA = [
    (0.00, 0.34, 1.00, 1.12, 0.66, 0.42),
    (0.20, 0.62, 1.00, 1.14, 0.70, 0.48),
    (0.46, 0.86, 1.00, 1.14, 0.62, 0.42),
    (0.70, 1.00, 1.00, 1.12, 0.66, 0.46),
]
# 3) TRANSICIONES entre fotos: (t_inicio, t_fin, dirección del frente de luz)
#    'sube' = de abajo hacia arriba · 'derecha' = de izquierda a derecha · 'baja' = de arriba hacia abajo
#    (si las cambias, actualiza también data-fronts en index.html)
TRANSICIONES = [(0.22, 0.38, 'derecha'), (0.50, 0.64, 'sube'), (0.76, 0.90, 'baja')]

CALIDAD_WEBP = 60
ease = lambda t: t * t * (3 - 2 * t)
seg = lambda t, a, b: min(1.0, max(0.0, (t - a) / (b - a)))
CALIDO = np.array([1.0, 0.74, 0.46], dtype=np.float32)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--imagenes', default='assets/images')
    ap.add_argument('--salida', default='assets/seq')
    ap.add_argument('--cuadros', type=int, default=88)
    ap.add_argument('--solo', choices=['h', 'v'])
    a = ap.parse_args()
    for kind in ([a.solo] if a.solo else ['h', 'v']):
        generar(kind, a)

def generar(kind, a):
    W, H = (1280, 720) if kind == 'h' else (720, 1280)
    out = os.path.join(a.salida, kind); os.makedirs(out, exist_ok=True)
    bases = []
    for f in FOTOS:
        im = Image.open(os.path.join(a.imagenes, f)).convert('RGB')
        if kind == 'h': size = (1300, round(im.height * 1300 / im.width))        # ancho fijo
        else:           size = (round(im.width * 1380 / im.height), 1380)        # alto fijo
        im = im.resize(size, Image.LANCZOS)
        im = ImageEnhance.Contrast(im).enhance(1.05)
        bases.append(im)

    gy, gx = np.mgrid[0:H, 0:W].astype(np.float32); xn, yn = gx / W, gy / H
    d = np.sqrt(((xn - 0.5) * 1.1) ** 2 + ((yn - 0.5) * 1.1) ** 2)
    vineta = (1 - np.clip((d - 0.35) / 0.55, 0, 1) ** 1.6 * 0.45)[..., None]

    def camara(i, t):
        t0, t1, z0, z1, y0, y1 = CAMARA[i]
        s = ease(seg(t, t0, t1)); z = z0 + (z1 - z0) * s; cy = y0 + (y1 - y0) * s
        im = bases[i]; bw, bh = im.size
        ww, wh = (1280 / z, 720 / z) if kind == 'h' else (720 / z, 1280 / z)
        ww, wh = min(ww, bw), min(wh, bh)
        x0 = min(max(0.5 * bw - ww / 2, 0), bw - ww); yy0 = min(max(cy * bh - wh / 2, 0), bh - wh)
        fr = im.crop((int(x0), int(yy0), int(x0 + ww), int(yy0 + wh))).resize((W, H), Image.LANCZOS)
        return np.asarray(fr, dtype=np.float32) / 255

    def frente(direccion, s):
        """devuelve (M, dist): M=1 donde ya ganó la foto nueva; dist = distancia al frente"""
        soft = 0.07
        if direccion == 'sube':
            f = 1.08 - 1.18 * s + 0.035 * np.sin(xn * 6.0 + s * 5.0) + 0.05 * (xn - 0.5); v = yn - f
        elif direccion == 'derecha':
            f = -0.08 + 1.16 * s + 0.035 * np.sin(yn * 6.0 + s * 5.0) + 0.05 * (yn - 0.5); v = f - xn
        else:
            f = -0.08 + 1.16 * s + 0.035 * np.sin(xn * 6.0 + s * 5.0) + 0.05 * (xn - 0.5); v = f - yn
        M = np.clip(v / soft * 0.5 + 0.5, 0, 1); M = M * M * (3 - 2 * M)
        return M, v

    N = a.cuadros
    for n in range(N):
        t = n / (N - 1)
        img = camara(0, t)
        for k, (ta, tb, direccion) in enumerate(TRANSICIONES):
            s = ease(seg(t, ta, tb))
            if s <= 0: continue
            nueva = camara(k + 1, t)
            M, v = frente(direccion, s)
            img = img * (1 - M[..., None]) + nueva * M[..., None]
            if 0 < s < 1:
                anillo = np.exp(-(v / 0.018) ** 2) * (np.sin(np.pi * s) ** 0.6)
                lum = 0.299 * nueva[..., 0] + 0.587 * nueva[..., 1] + 0.114 * nueva[..., 2]
                hi = np.clip((lum - 0.80) / 0.20, 0, 1)
                brillo = np.asarray(Image.fromarray((hi * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10)), dtype=np.float32) / 255
                img = img + anillo[..., None] * CALIDO * 0.55 + (brillo * M)[..., None] * CALIDO * 0.5
        img = np.clip(img * vineta, 0, 1)
        Image.fromarray((img * 255).astype(np.uint8)).save(os.path.join(out, f'f-{n + 1:03d}.webp'), 'WEBP', quality=CALIDAD_WEBP, method=4)
    kb = sum(os.path.getsize(os.path.join(out, x)) for x in os.listdir(out)) // 1024
    print(f'listo {kind}: {N} cuadros, {kb} KB -> {out}')

if __name__ == '__main__':
    main()
