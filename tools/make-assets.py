"""Renders the raster art used by the game (run: python tools/make-assets.py).
   wood.jpg   board surface (maple grain)        stage.jpg  dark table tile behind the board
   puck-r.png / puck-b.png   bevelled hex pieces, lit and shadowed   icon.png  favicon
   Everything is computed here (noise, height field, lighting), so the files can be regenerated or tuned."""
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter, zoom
import os
OUT = os.path.join(os.path.dirname(__file__), '..', 'img'); os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

def fbm(h, w, scales, weights):
    out = np.zeros((h, w))
    for s, wt in zip(scales, weights):
        g = rng.random((max(2, h // s + 2), max(2, w // s + 2)))
        out += wt * zoom(g, (h / g.shape[0], w / g.shape[1]), order=3)[:h, :w]
    return out / sum(weights)

def wood(W=1600, H=1200):
    y, x = np.mgrid[0:H, 0:W].astype(float)
    warp = (fbm(H, W, [400, 160, 60], [1, .5, .25]) - .5) * 70
    ring = np.sin(2 * np.pi * (y + warp + .05 * x) / 46.0)
    ring = np.sign(ring) * np.abs(ring) ** .8
    fib = zoom(rng.random((H, -(-W // 36))), (1, 36), order=1)[:H, :W]
    fib = gaussian_filter(fib, (.6, 0))
    pores = zoom(rng.random((-(-H // 2), -(-W // 26))), (2, 26), order=0)[:H, :W]
    pores = (pores > .965).astype(float); pores = gaussian_filter(pores, (.5, 2))
    big = fbm(H, W, [500, 200], [1, .6])
    t = .55 + .07 * ring + .22 * (fib - .5) * 2 + .20 * (big - .5) - .45 * pores
    t = np.clip(t, 0, 1)[..., None]
    dark, light = np.array([168, 124, 78]), np.array([226, 193, 144])
    img = dark * (1 - t) + light * t
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

def stage(S=512):
    n = rng.normal(0, 1, (S, S))
    base = 27 + 3.2 * gaussian_filter(n, .7) * 3 + 1.4 * fbm(S, S, [64, 16], [1, .5])
    img = np.stack([base, base + 1.5, base + 3], -1)
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

def puck(color, S=320, SS=2):
    N = S * SS; c = N / 2; R = N * .40                       # puck circumradius (pointy-top hexagon)
    y, x = np.mgrid[0:N, 0:N].astype(float); x -= c; y -= c
    ap = R * np.sqrt(3) / 2
    d = np.full((N, N), 1e9)
    for k in range(6):
        a = np.pi / 6 + k * np.pi / 3                           # edge normals of a pointy-top hexagon
        d = np.minimum(d, ap - (x * np.cos(a) + y * np.sin(a)))
    inside = d >= 0
    bev = ap * .30
    h = np.clip(d / bev, 0, 1); h = h * h * (3 - 2 * h)       # bevel profile
    dome = np.clip(1 - np.hypot(x, y) / R, 0, 1)
    h = h * (.82 + .18 * dome)
    gy, gx = np.gradient(gaussian_filter(h, 1.2 * SS))
    k = 26 * SS
    nx, ny, nz = -gx * k, -gy * k, np.ones_like(h); L = np.sqrt(nx**2 + ny**2 + nz**2); nx, ny, nz = nx / L, ny / L, nz / L
    lx, ly, lz = -.45, -.65, .62; ll = np.sqrt(lx**2 + ly**2 + lz**2); lx, ly, lz = lx / ll, ly / ll, lz / ll
    diff = np.clip(nx * lx + ny * ly + nz * lz, 0, 1)
    hx_, hy_, hz_ = lx, ly, lz + 1; hl = np.sqrt(hx_**2 + hy_**2 + hz_**2)
    spec = np.clip((nx * hx_ + ny * hy_ + nz * hz_) / hl, 0, 1) ** 55
    sky = np.clip(.55 + .45 * (-(y / R) * .6 - (x / R) * .4), 0, 1)       # soft studio reflection on the flat top
    flat = (d > bev * 1.1)
    col = np.array(color, float) / 255
    amb = .38
    shade = amb + .78 * diff
    rgb = col[None, None, :] * shade[..., None]
    rgb += (.10 * sky * flat)[..., None] * (1 - col)[None, None, :] * .8
    rgb += (.60 * spec)[..., None]
    rgb += rng.normal(0, .012, (N, N, 1))
    rgb = np.clip(rgb, 0, 1)
    alpha = inside.astype(float)
    # shadow: blurred silhouette, offset down-right
    sh = np.roll(np.roll(alpha, int(R * .10), 0), int(R * .06), 1)
    sh = gaussian_filter(sh, R * .07) * .55
    rgba = np.zeros((N, N, 4))
    a_top = gaussian_filter(alpha, .8 * SS)
    out_a = a_top + sh * (1 - a_top)
    out_rgb = (rgb * a_top[..., None] + 0 * (1 - a_top[..., None]))
    rgba[..., :3] = np.where(out_a[..., None] > 0, out_rgb / np.maximum(out_a[..., None], 1e-6), 0)
    rgba[..., 3] = out_a
    im = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((S, S), Image.LANCZOS)
    return im

wood().save(f'{OUT}/wood.jpg', quality=84, optimize=True)
stage().save(f'{OUT}/stage.jpg', quality=88, optimize=True)
RED, BLUE = (186, 48, 44), (44, 100, 170)
puck(RED).save(f'{OUT}/puck-r.png', optimize=True)
puck(BLUE).save(f'{OUT}/puck-b.png', optimize=True)
puck(RED).resize((64, 64), Image.LANCZOS).save(f'{OUT}/icon.png', optimize=True)
print('ok')
