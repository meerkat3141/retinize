import json
from pathlib import Path

import cv2
import numpy as np

# needed on some environments to expose pip-installed cuda libs to tensorflow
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

LOW_CONFIDENCE = 0.50

# must run before models load, avoids one gpu grabbing all memory on a shared box
_GPUS = tf.config.list_physical_devices("GPU")
if _GPUS:
    try:
        tf.config.set_visible_devices(_GPUS[0], "GPU")
        tf.config.experimental.set_memory_growth(_GPUS[0], True)
    except RuntimeError as exc:
        print(f"[inference] could not pin GPU: {exc}")

# compile=False: custom training loss isn't needed for inference
print("[inference] loading models ...")
MODEL_A = keras.models.load_model(MODELS_DIR / "model_a_softmax.keras", compile=False)
MODEL_B = keras.models.load_model(MODELS_DIR / "model_b_ordinal.keras", compile=False)
RF = joblib.load(MODELS_DIR / "rf_model.pkl")
print("[inference] models loaded.")

# grad-cam model: shares model_b's weights, just also exposes the last conv layer
_GRAD_MODEL = keras.models.Model(
    inputs=MODEL_B.inputs,
    outputs=[MODEL_B.get_layer(CONFIG["final_conv_layer"]).output, MODEL_B.output],
)


class PredictionError(Exception):
    pass


def softmax_probabilities(logits):
    z = logits - logits.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)


def ordinal_decode(logits):
    # the ordinal head outputs cumulative p(severity > k), not per-class
    # probabilities, so decode it into a proper distribution before averaging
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
    # predict_proba only has columns for classes seen in training, so map
    # through rf.classes_ rather than assuming column i is class i
    raw = RF.predict_proba(features.reshape(1, -1))[0]
    proba = np.zeros(NUM_CLASSES, dtype="float64")
    for col, cls in enumerate(RF.classes_):
        proba[int(cls)] = raw[col]
    return proba


def generate_gradcam(img):
    # heatmap of where the ordinal model's last conv layer is most active
    # for its own output, resized and blended back onto the input image
    x = tf.convert_to_tensor(img.astype("float32")[None, ...])
    with tf.GradientTape() as tape:
        conv_output, logits = _GRAD_MODEL(x)
        target = tf.reduce_mean(logits[0])

    grads = tape.gradient(target, conv_output)
    pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
    conv_output = conv_output[0]
    heatmap = tf.reduce_sum(conv_output * pooled_grads, axis=-1)
    heatmap = tf.maximum(heatmap, 0)
    heatmap = (heatmap / (tf.reduce_max(heatmap) + 1e-8)).numpy()

    heatmap = cv2.resize(heatmap, (img.shape[1], img.shape[0]))
    heatmap_bgr = cv2.applyColorMap(np.uint8(255 * heatmap), cv2.COLORMAP_JET)
    heatmap_rgb = cv2.cvtColor(heatmap_bgr, cv2.COLOR_BGR2RGB).astype("float32")

    overlay = 0.55 * img.astype("float32") + 0.45 * heatmap_rgb
    return np.clip(overlay, 0, 255).astype(np.uint8)


def ensemble_predict(image_path):
    try:
        img = preprocess(image_path)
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

    x = img.astype("float32")

    proba_a = softmax_probabilities(MODEL_A.predict(x[None, ...], verbose=0)[0])
    pred_b, proba_b = ordinal_decode(MODEL_B.predict(x[None, ...], verbose=0)[0])
    proba_rf = rf_probabilities(np.asarray(extract_features(img), dtype="float32"))

    proba_ens = (proba_a + proba_b + proba_rf) / 3.0
    per_model = [int(proba_a.argmax()), pred_b, int(proba_rf.argmax())]
    return proba_ens, per_model, img


def predict(image_path):
    proba, per_model, img = ensemble_predict(image_path)
    pred = int(proba.argmax())
    confidence = float(proba[pred])

    try:
        gradcam_image = generate_gradcam(img)
    except Exception as exc:
        print(f"[inference] gradcam failed: {exc}")
        gradcam_image = None

    return {
        "predicted_label": LABELS[pred],
        "predicted_index": pred,
        "confidence": confidence,
        "probabilities": {LABELS[i]: float(proba[i]) for i in range(NUM_CLASSES)},
        "models_disagree": len(set(per_model)) > 1,
        "low_confidence": confidence < LOW_CONFIDENCE,
        "gradcam_image": gradcam_image,
    }
