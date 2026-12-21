"""Fit Gaussian kernel density scores to the ink in the photograph."""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_gradient_magnitude

# The Mall Carnegie Mellon, Asamudra, CC BY 3.0.
im = Image.open('hall.jpg').crop((1670,1210,3590,2554)).convert('L').resize((640,448), Image.Resampling.LANCZOS)
dark = 1 - np.asarray(im, dtype=float)/255
y,x = np.indices(dark.shape)

# Keep the whole scene. Fade toward the paper with a soft, rounded vignette.
def smooth(t):
    t = np.clip(t,0,1)
    return t*t*(3-2*t)

edge = ((x-320)/320)**6 + ((y-224)/224)**6
fade = smooth(1-edge)*smooth((448-y)/65)
# Lift shadows in the foliage and let the distant skyline recede.
detail = dark - gaussian_filter(dark, 5)
tone = np.clip(dark + .65*detail,0,1)
weight = (.46 + .54*smooth((y-120)/144))*(.38+.62*smooth((x-120)/135))
weight *= 1-.58*smooth((y-386)/42)
ink = (tone**1.75 + 3.3*gaussian_gradient_magnitude(tone,.85))*fade*weight
print([(ink*v).sum()/ink.sum() for v in np.indices(ink.shape)])
# Save sigma * grad log p_sigma in signed bytes. Coarser scales need fewer samples.
with open('scores.bin','wb') as out:
    for i in range(19):
        sigma = 192 * 2**(-i/2)
        step = min(16, max(1, 2**int(np.floor(np.log2(sigma/3)))))
        a = ink.reshape(448//step,step,640//step,step).mean(axis=(1,3))
        s = sigma / step
        opts = dict(sigma=s, mode='constant', truncate=6)
        density = gaussian_filter(a, **opts)
        field = np.stack([gaussian_filter(a, order=o, **opts) for o in [(0,1),(1,0)]],axis=-1)
        score = s*field / np.maximum(density[...,None],1e-15)
        np.rint(np.clip(score*21,-127,127)).astype('int8').tofile(out)
