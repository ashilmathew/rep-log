"""Optional scheduled task (PythonAnywhere paid plans): backs up the database and sends Telegram messages that are due.
On the free plan, point a free pinger such as cron-job.org at /api/cron instead (the app shows the address).

Tasks tab → command:  python3 /home/YOUR_USERNAME/replog/tasks.py
Pick a UTC time; 01:35 UTC is 07:05 in India.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("REPLOG_ORIGINS", "https://mytrackere.netlify.app")

from flask_app import app, run_jobs  # noqa: E402

with app.app_context():
    for line in run_jobs("daily"):
        print(line)
