# Retinize

Retinize looks at a retinal fundus photograph and estimates the severity of
diabetic retinopathy on the standard five point scale: no DR, mild, moderate,
severe, and proliferative. It combines three separate machine learning
models into one result, and every result can be reviewed and, if needed,
overridden by a clinician with a note explaining why.

This is a research and educational project. It has not been clinically
validated and is not a medical device.

## How it works

Three models are trained on the same [APTOS 2019](https://www.kaggle.com/competitions/aptos2019-blindness-detection)
retinal image dataset and run on every upload:

| Model | Approach |
|---|---|
| Softmax CNN | EfficientNetB0 backbone, 5 unit softmax head |
| Ordinal CNN | EfficientNetB0 backbone, 4 unit sigmoid head, cumulative threshold decoding |
| Random forest | Handcrafted image features (colour, texture, morphology) |

Their probability vectors are averaged into one combined distribution. The
ordinal model's raw output is a cumulative quantity, P(severity > k), so it
is decoded into a proper per class distribution before averaging, see
`backend/inference.py`.

## Project structure

```
backend/            FastAPI application
  main.py           API routes
  inference.py       model loading and ensemble prediction
  database.py         SQLite storage for scan records
  schemas.py            request and response models
  preprocessing.py       image preprocessing and feature extraction
  model_config.json       class labels and ordinal decode parameters
  models/                  trained model files
  requirements.txt

frontend/            React application (Vite)
  src/
    pages/            Home, Scan, Dashboard
    components/         Sidebar, SpecularButton, CursorGrid, ProbabilityChart, Modal
    api.js               fetch wrappers for the backend
```

## Running it locally

### Prerequisites

- Python 3.11
- Node.js 18 or later

### Backend

```powershell
cd backend
python -m venv ../.venv
../.venv/Scripts/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```

The API is now at `http://127.0.0.1:8000`. Interactive docs at `/docs`.
Scan records and uploaded images persist in `backend/scans.db` and
`backend/uploads/`.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. The frontend reads the backend URL from
`frontend/.env` (`VITE_API_BASE`, defaults to `http://127.0.0.1:8000`).

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/config` | Severity labels and descriptions |
| POST | `/api/scans` | Upload an image plus patient details, run a prediction, store it |
| GET | `/api/scans` | List every stored scan |
| GET | `/api/scans/{id}` | Full detail for one scan |
| POST | `/api/scans/{id}/override` | Attach a reviewer override and note to a scan |

## Tech stack

- Backend: FastAPI, TensorFlow, scikit-learn, scikit-image, OpenCV, SQLite
- Frontend: React, Vite
- UI components: [React Bits](https://reactbits.dev) (Cursor Grid background,
  Specular Button)

## Disclaimer

Retinize was built as a student project on a small, single-source public
dataset. It has not been reviewed or approved by any regulator and is wrong
a meaningful fraction of the time, including confidently wrong. Do not use
it to make decisions about anyone's health. If you have diabetes, follow the
regular eye screening your health service offers regardless of what this
tool says.
