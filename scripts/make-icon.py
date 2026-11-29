#!/usr/bin/env python3
"""Draws the KutitPlay icon (accent ring + play triangle on near-black) with no dependencies. Usage: make-icon.py <size> <out.png>"""
import sys, zlib, struct, math
size = int(sys.argv[1]); out = sys.argv[2]; SS = 4; N = size * SS
BG = (11, 14, 20); ACC = (76, 194, 255); WHITE = (242, 244, 248)
def cov(x, y):  # colour at unit coords (0..1)
    # rounded-square mask is the whole image (TV masks icons itself); keep full-bleed dark square
    dx, dy = x - .5, y - .5; r = math.hypot(dx, dy)
    if .30 <= r <= .385: return ACC
    # play triangle, centred optically (shifted right a little)
    cx = .5 + .025; x0, x1 = cx - .11, cx + .15
    if x0 <= x <= x1:
        h = (x1 - x) / (x1 - x0) * .13
        if abs(y - .5) <= h: return WHITE
    return BG
rows = []
for py in range(size):
    row = bytearray([0])
    for px in range(size):
        acc = [0, 0, 0]
        for sy in range(SS):
            for sx in range(SS):
                c = cov((px * SS + sx + .5) / N, (py * SS + sy + .5) / N)
                for i in range(3): acc[i] += c[i]
        for i in range(3): row.append(round(acc[i] / (SS * SS)))
    rows.append(bytes(row))
def chunk(t, d): c = struct.pack('>I', len(d)) + t + d; return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b''.join(rows), 9)) + chunk(b'IEND', b'')
open(out, 'wb').write(png)
