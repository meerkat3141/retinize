"""Model loading and ensemble prediction.

Three models run on every image and their probability vectors are averaged:

    softmax CNN   - EfficientNetB0, 5 logits -> softmax
    ordinal CNN   - EfficientNetB0, 4 threshold logits -> cumulative decode
    random forest - handcrafted image features -> predict_proba

The ordinal model's raw sigmoids are cumulative ("P(severity > k)"), a
different quantity from a per-class probability. Averaging them directly
would be meaningless, so they are decoded into a proper 5-class
distribution first, see ordinal_decode().

Class names and the ordinal decode parameters come from model_config.json,
not from constants in this file.
"""

import json
from pathlib import Path

import numpy as np

# Makes the pip CUDA libraries visible to TF. Not present on Hugging Face
# Spaces, where the image already has them on the loader path.
try:
    import cuda_setup  # noqa: F401
except ImportError:
    pass

import joblib
import tensorflow as tf
from tensorflow import keras

from preprocessing import preprocess, extract_features

BACKEND_DIR = Path(__file__).resolve().parent
MODELS_DIR = BACKEND_DIR / "models"

with open(BACKEND_DIR / "model_config.json") as fh:
    CONFIG = json.load(fh)

NUM_CLASSES = CONFIG["num_classes"]
LABELS = CONFIG["labels"]
_ORD = CONFIG["ordinal_decode"]
ORD_THRESHOLD = _ORD["threshold"]
ORD_EPS = _ORD["eps"]

# Below this the result is presented as uncertain regardless of agreement.
LOW_CONFIDENCE = 0.50

# Pin to one GPU and grow memory on demand. Without this TF reserves almost
# all memory on EVERY visible GPU the moment it initialises, which on a
# shared box starves whatever else is training. Must run before the models
# below are loaded, devices cannot be reconfigured once initialised.
_GPUS = tf.config.list_physical_devices("GPU")
if _GPUS:
    try:
        tf.config.set_visible_devices(_GPUS[0], "GPU")
        tf.config.experimental.set_memory_growth(_GPUS[0], True)
    except RuntimeError as exc:  # already initialised elsewhere in-process
        print(f"[inference] could not pin GPU: {exc}")

# --------------------------------------------------------------------------
# Model singletons, loaded once at import, never per request.
#
# compile=False: the ordinal model was compiled with the notebook's custom
# ordinal_loss, which is not importable here and is not needed for inference.
# --------------------------------------------------------------------------
print("[inference] loading models ...")
MODEL_A = keras.models.load_model(MODELS_DIR / "model_a_softmax.keras", compile=False)
MODEL_B = keras.models.load_model(MODELS_DIR / "model_b_ordinal.keras", compile=False)
RF = joblib.load(MODELS_DIR / "rf_model.pkl")
print("[inference] models loaded.")


class PredictionError(Exception):
    """Raised when an uploaded file cannot be read or processed as an image."""


def softmax_probabilities(logits):
    """Numerically stable softmax over the last axis."""
    z = logits - logits.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)


def ordinal_decode(logits):
    """Turn cumulative threshold logits into a per-class probability vector.

    The head emits P(severity > k) for k = 0..3, so the raw sigmoids are
    cumulative and monotonically decreasing in principle. Averaging them
    with the other models' per-class probabilities would be comparing
    different quantities, so they are differenced into a proper
    distribution first.

    Transcribed from CONFIG["ordinal_decode"]:
        pred  = (sigmoid(logits) > threshold).sum()
        mono  = minimum.accumulate(cum)        # repair non-monotonic output
        p[0]  = 1 - mono[0]
        p[k]  = clip(mono[k-1] - mono[k], 0, None)
        p[-1] = mono[-1]
        p    /= p.sum() + eps

    Returns (predicted_class, probability_vector).
    """
    cum = 1.0 / (1.0 + np.exp(-np.asarray(logits, dtype="float64")))
    pred = int((cum > ORD_THRESHOLD).sum())

    mono = np.minimum.accumulate(cum)
    proba = np.zeros(NUM_CLASSES, dtype="float64")
    proba[0] = 1.0 - mono[0]
    for k in range(1, NUM_CLASSES - 1):
        proba[k] = np.clip(mono[k - 1] - mono[k], 0, None)
    proba[-1] = mono[-1]
    proba /= proba.sum() + ORD_EPS

    return pred, proba


def rf_probabilities(features):
    """RF probabilities widened to all NUM_CLASSES columns.

    predict_proba only carries columns for classes seen in training, so map
    through rf.classes_ rather than assuming column i means class i.
    """
    raw = RF.predict_proba(features.reshape(1, -1))[0]
    proba = np.zeros(NUM_CLASSES, dtype="float64")
    for col, cls in enumerate(RF.classes_):
        proba[int(cls)] = raw[col]
    return proba


def ensemble_predict(image_path):
    """Run all three models and average them into one distribution.

    Returns (ensemble_proba, per_model_predicted_classes). The per-model
    classes are used only to detect internal disagreement, they are not
    shown to the user as separate results.
    """
    try:
        # preprocess() takes a PATH, not an array: it reads the file, crops
        # the fundus to its bounding box, resizes and applies CLAHE.
        img = preprocess(image_path)  # uint8 RGB, 380x380
    except Exception as exc:
        raise PredictionError(
            "This file could not be read as an image. Please upload a "
            "standard photo file such as JPG or PNG."
        ) from exc

    if img is None:
        raise PredictionError(
            "This file could not be read as an image. Please upload a "
            "standard photo file such as JPG or PNG."
        )

    x = img.astype("float32")  # EfficientNet rescales internally

    proba_a = softmax_probabilities(MODEL_A.predict(x[None, ...], verbose=0)[0])
    pred_b, proba_b = ordinal_decode(MODEL_B.predict(x[None, ...], verbose=0)[0])
    proba_rf = rf_probabilities(np.asarray(extract_features(img), dtype="float32"))

    proba_ens = (proba_a + proba_b + proba_rf) / 3.0
    per_model = [int(proba_a.argmax()), pred_b, int(proba_rf.argmax())]
    return proba_ens, per_model


def predict(image_path):
    """High level entry point used by the API layer.

    Returns a dict with the predicted label, per class probabilities (in
    label order), a confidence score, and whether the models disagreed
    enough that the result should be flagged as uncertain internally.
    """
    proba, per_model = ensemble_predict(image_path)
    pred = int(proba.argmax())
    confidence = float(proba[pred])

    return {
        "predicted_label": LABELS[pred],
        "predicted_index": pred,
        "confidence": confidence,
        "probabilities": {LABELS[i]: float(proba[i]) for i in range(NUM_CLASSES)},
        "models_disagree": len(set(per_model)) > 1,
        "low_confidence": confidence < LOW_CONFIDENCE,
    }
