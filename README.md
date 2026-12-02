# ImoKo‘prik

**An experimental AI-assisted communication prototype for Uzbek Sign Language.**

> **Slogan:** “Imolar orqali muloqot sari.”

## Overview

ImoKo‘prik is an accessibility-focused project exploring ways to support communication between Deaf and hard-of-hearing people and hearing people in Uzbekistan. The current repository contains a browser-based prototype, data-collection and model-training utilities, and an optional local IP-camera bridge.

The project focuses on Uzbek Sign Language and Uzbek fingerspelling. It does not assume that American Sign Language (ASL) or another sign language can be substituted for Uzbek Sign Language.

## Current prototype features

- **Conversation interface:** a shared, single-page interface for a signing user and a hearing user.
- **Fingerspelling experiments:** browser-side hand-landmark processing and a K-nearest-neighbour (KNN) baseline for the configured letter classes.
- **Consent-based data collection:** a Python utility for collecting hand landmarks from participants who have given informed consent.
- **User-recorded word signs:** tools for recording and testing a limited set of user-provided word-sign samples.
- **Text-to-sign demonstration:** displays fingerspelling sequences and recorded word-sign motions as a 2D hand-skeleton animation.
- **Speech features:** optional browser speech recognition and text-to-speech, depending on browser and language support. Speech recognition may send audio to the browser's configured speech service.
- **Model utilities:** CSV import/export, evaluation helpers, and a configurable class-label map.
- **Optional IP-camera bridge:** a local RTSP camera bridge in `kamera.py`.

These are prototype capabilities, not a claim of a complete or reliable translation service.

## Quick start

### Run the browser prototype (recommended)

No Python packages are required for the basic web interface.

**Windows**

1. Download or clone this repository.
2. Run `run_web.bat`.
3. Open `http://localhost:8000` in your browser.
4. Allow camera access when using camera-based features.

**macOS / Linux**

```bash
python -m http.server 8000 --directory web
```

Then open `http://localhost:8000`.

The MediaPipe browser component is loaded from a CDN when the camera feature is used, so that feature requires an internet connection on first use.

### Install the Python utilities

Python 3.9–3.12 is recommended for the listed dependencies.

```bash
python -m venv .venv
```

Activate the environment:

**Windows PowerShell**

```powershell
.venv\\Scripts\\Activate.ps1
```

**macOS / Linux**

```bash
source .venv/bin/activate
```

Install dependencies:

```bash
python -m pip install -r requirements.txt
```

### Data collection and model training

```bash
python src/collect.py
python src/train.py
python src/live.py
```

Data collection asks for consent and an anonymous participant code. Do not collect anyone's data without informed consent. Training requires a local `data/landmarks.csv` file created through the collection workflow; participant data is excluded from this repository.

### Optional IP camera

On Windows, run `kamera.bat`, or run `python kamera.py` after installing the dependencies. Set `KAMERA_IP` to the camera's local IP address. The script prompts for the camera verification code if `KAMERA_PAROL` is not set. Never commit camera credentials or private network details.

## Tests

```bash
python tests/test_pipeline.py
node tests/test_logic.mjs
```

The tests include synthetic fixtures. Passing synthetic tests does **not** establish real-world recognition accuracy or validate the sign-language content.

## Repository structure

```text
.
├── config/       # Tentative fingerspelling configuration
├── data/         # Local data files (participant data is not committed)
├── models/       # Locally trained models (model artifacts are not committed)
├── src/          # Python collection, feature, training, and demo utilities
├── tests/        # Python and JavaScript tests
├── web/          # Browser prototype
│   ├── data/     # Class labels and configuration
│   ├── app.js
│   ├── index.html
│   └── logic.js
├── kamera.py     # Optional local RTSP camera bridge
└── README.md
```

## Data, privacy, and licensing

- The third-party `web/data/base.csv` sample dataset is intentionally **not included** because its redistribution licence has not been verified.
- Participant recordings, landmarks, consent records, and locally trained models are excluded from version control by `.gitignore`.
- Obtain informed consent before collecting any participant data, use anonymous participant IDs, and explain how data will be stored and used.
- The standard browser mode processes camera frames in the browser. The optional speech-recognition feature may send audio to a third-party speech service; explain this to users before they enable it.
- Do not commit passwords, API keys, camera credentials, `.env` files, private videos, or personal data.
- The Commissioner typeface is loaded from Google Fonts and is distributed there under the SIL Open Font License 1.1. See the [font licence](https://github.com/google/fonts/blob/main/ofl/commissioner/OFL.txt).
- A licence for the project's own source code has not yet been selected. Until a licence is added, do not assume that the project's code may be reused or redistributed.

## Known limitations

- The configured fingerspelling class map is tentative and must be checked with Uzbek Sign Language users and qualified specialists.
- The omitted third-party sample dataset is not bundled, so a fresh clone does not have that preloaded training data. Users must provide properly licensed data or collect their own consented samples.
- Word-sign recognition only works for samples recorded by the user in the prototype; it is not a general sign-language vocabulary model.
- The current feature representation is based primarily on hand landmarks and does not fully capture facial expression, mouth patterns, body movement, or sign-language grammar.
- Text-to-sign is a limited fingerspelling / recorded-motion demonstration. It is not automatic natural-language translation into Uzbek Sign Language.
- This version does not contain a 3D avatar.
- The project has not been validated at scale with the Deaf community. Do not present synthetic test scores as real-world accuracy.

## Collaboration

Feedback and collaboration from Uzbek Sign Language users, Deaf community members, sign-language interpreters, educators, linguists, and accessibility researchers are important. Signs, labels, and user-facing behaviour should be reviewed with relevant community members and specialists.

---

**Project name:** ImoKo‘prik  
**Slogan:** Imolar orqali muloqot sari.  
**Status:** Experimental prototype / under active development.
