"""Preprocessing + Random Forest features for the DR severity models.

Both functions are copied verbatim from diabetic_retinopathy_updated.ipynb
(cells 7 and 10). Their logic is unmodified. Changing anything here will
silently invalidate the trained models, which were fitted on these exact
transforms.

`img_size` is defined at module level because the notebook's `preprocess`
references it as a global.
"""

import cv2
import numpy as np
from skimage.feature import local_binary_pattern

img_size = 380


# --- verbatim from notebook cell 7 ----------------------------------------
def preprocess(path):
    img = cv2.imread(str(path))
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    mask = gray > 7
    if mask.sum() > 0:
        rows = np.where(mask.any(1))[0]; cols = np.where(mask.any(0))[0]
        img = img[rows[0]:rows[-1]+1, cols[0]:cols[-1]+1]
    img = cv2.resize(img, (img_size, img_size), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(img, cv2.COLOR_RGB2LAB)
    l, a, b = cv2.split(lab)
    l = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(l)
    img = cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2RGB)
    return img.astype(np.uint8)


# --- verbatim from notebook cell 10 ---------------------------------------
def extract_features(img):
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    feats = []
    for c in range(3):
        ch = img[:, :, c].astype(np.float32)
        feats += [ch.mean(), ch.std()]
    lbp = local_binary_pattern(gray, P=8, R=1, method="uniform")
    hist, _ = np.histogram(lbp, bins=10, range=(0, 10), density=True)
    feats += hist.tolist()
    se = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    dark = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, se)
    bright = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, se)
    feats += [dark.mean(), dark.std(), bright.mean(), bright.std()]
    return feats


def extract_all(x):
    return np.array([extract_features(img) for img in x], dtype=np.float32)
