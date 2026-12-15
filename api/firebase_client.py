import base64
import json
import os
from functools import lru_cache

import firebase_admin
from firebase_admin import auth, credentials, firestore, messaging


@lru_cache(maxsize=1)
def init_firebase():
    if not firebase_admin._apps:
        b64_key = os.getenv("FIREBASE_SERVICE_ACCOUNT_B64", "").strip()
        key_path = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "").strip()

        if b64_key:
            decoded = base64.b64decode(b64_key).decode("utf-8")
            cred = credentials.Certificate(json.loads(decoded))
            firebase_admin.initialize_app(cred)
        elif key_path and os.path.exists(key_path):
            cred = credentials.Certificate(key_path)
            firebase_admin.initialize_app(cred)
        else:
            # Fallback for local emulator or default Google credentials
            firebase_admin.initialize_app()

    return {
        "db": firestore.client(),
        "auth": auth,
        "messaging": messaging,
    }


def get_db():
    return init_firebase()["db"]


def get_auth():
    return init_firebase()["auth"]


def get_messaging():
    return init_firebase()["messaging"]
