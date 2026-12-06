"""Lambert-93 (EPSG:2154) <-> WGS84, sans dépendance (formules IGN NTG_71)."""
import math
A, E = 6378137.0, 0.0818191910428158
N, C, XS, YS = 0.7256077650532670, 11754255.426096, 700000.0, 12655612.049876
LON0 = math.radians(3.0)

def to_l93(lat, lon):
    phi, lam = math.radians(lat), math.radians(lon)
    L = math.log(math.tan(math.pi / 4 + phi / 2) * ((1 - E * math.sin(phi)) / (1 + E * math.sin(phi))) ** (E / 2))
    r = C * math.exp(-N * L)
    g = N * (lam - LON0)
    return XS + r * math.sin(g), YS - r * math.cos(g)

def to_wgs(x, y):
    dx, dy = x - XS, y - YS
    r = math.hypot(dx, dy)
    g = math.atan2(dx, -dy)
    lam = LON0 + g / N
    L = -math.log(r / C) / N
    phi = 2 * math.atan(math.exp(L)) - math.pi / 2
    for _ in range(10):
        phi = 2 * math.atan(((1 + E * math.sin(phi)) / (1 - E * math.sin(phi))) ** (E / 2) * math.exp(L)) - math.pi / 2
    return math.degrees(phi), math.degrees(lam)
