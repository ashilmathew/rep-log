# Rep Log

A workout tracker that installs on your phone, works offline and syncs between devices. It logs every set, suggests your next weights, shows exercises in 3D and can check your form from a video.

**Live app:** [mytrackere.netlify.app](https://mytrackere.netlify.app)

![Progress page with coach notes, the exercise library, and a 3D demo of a cable lateral raise](docs/screenshots.png)

*Screenshots use demo data.*

## Features

- **Logging:** weight, reps and reps in reserve for each set, with a rest timer and your last session alongside
- **Progress:** lift trends, sets per muscle, muscle recovery and automatic coach notes
- **3D demos:** animated exercises with form cues and common mistakes, built with Three.js
- **Form check:** scores each rep from a video using pose detection
- **Offline first:** saves in the browser, then syncs when you are back online
- **Optional sensor:** an ESP32 with an MPU6050 streams motion over Bluetooth to count reps and measure bar speed, with an optional EMG muscle sensor
- **Reminders and backups:** optional Telegram messages and daily database backups

## How it fits together

```mermaid
flowchart LR
    S["ESP32 + MPU6050 sensor"] -- "Bluetooth LE, 50 Hz" --> A
    A["React app (Netlify)"] <-- "HTTPS sync" --> B["Flask API (PythonAnywhere)"]
    A --- L[("Browser storage")]
    B --- D[("SQLite")]
```

| Folder | What it holds |
|---|---|
| `frontend/` | React app built with Vite |
| `backend/` | Flask API, daily jobs and tests |
| `firmware/` | Arduino sketch for the ESP32 sensor |

## Account security

- Passwords and recovery codes are stored as hashes, and so are sign-in tokens
- Two-step sign-in with an authenticator app
- Lockout after 5 wrong passwords in 15 minutes
- Owner tools need two-step sign-in and a fresh confirmation
- Strict browser security headers, and only listed sites can call the API

## Run it locally

You need Node.js 18 or newer and Python 3.10 or newer.

Start the API:

```bash
git clone https://github.com/ashilmathew/rep-log.git
cd rep-log/backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python flask_app.py             # http://localhost:5000
```

In a second terminal, start the app:

```bash
cd rep-log/frontend
npm install
cp .env.example .env            # Windows: copy .env.example .env
npm run dev                     # http://localhost:5173
```

Open http://localhost:5173 and create an account. The first account becomes the server owner.

The pose detection models are not in this repo, so form check and body scan need them added to `backend/models/`. Everything else works without them.

## Run the tests

```bash
cd backend
python -m unittest test_api
```

## Deploy

1. **API:** upload `backend/flask_app.py` to PythonAnywhere, then paste `wsgi_pythonanywhere.py` into the WSGI file and fill in its placeholders.
2. **App:** replace `YOUR-USERNAME` in `frontend/netlify.toml`, `frontend/public/netlify.toml` and `frontend/public/_headers`, then deploy the `frontend` folder to Netlify.
3. **Your own domain:** if you want API calls to go through your site, add it to `PROXIED` in `frontend/src/main.jsx` and to `REPLOG_ORIGINS` on the server.

## Known limitations

- Most of the interface is in one large file, `frontend/src/App.jsx`. Splitting it into components is the next step.
- Bluetooth sensors need a browser with Web Bluetooth, such as Chrome on Android.
- Form scores and body estimates are rough guides, not medical advice.

## Credits

- 3D body: [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh and weights (CC0)
- Pose detection: MediaPipe BlazePose and MoveNet by Google (Apache 2.0)
- Fonts: Barlow and Barlow Condensed (SIL Open Font License)
