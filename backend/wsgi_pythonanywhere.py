# Paste this into your PythonAnywhere WSGI file
# (Web tab → "WSGI configuration file" link), replacing everything in it.
import os
import sys

# Your Netlify address and your own domain, comma-separated, no trailing slash.
os.environ["REPLOG_ORIGINS"] = "https://YOUR-SITE.netlify.app,https://gym.YOURDOMAIN.com"
# How many accounts may ever be created. 1 = only you.
os.environ["REPLOG_MAX_USERS"] = "1"

project = "/home/YOUR_PA_USERNAME/replog"
if project not in sys.path:
    sys.path.insert(0, project)

from flask_app import app as application  # noqa: E402
