"""Login dasar: hash password (scrypt) + JWT."""
import hashlib
import hmac
import os
import time

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from . import config
from .db import get_db

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return salt.hex() + "$" + dk.hex()


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, dk_hex = stored.split("$")
        dk = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1)
        return hmac.compare_digest(dk.hex(), dk_hex)
    except Exception:
        return False


def create_token(user_id: int, username: str, role: str) -> str:
    now = int(time.time())
    payload = {
        "sub": str(user_id),
        "username": username,
        "role": role,
        "iat": now,
        "exp": now + config.JWT_EXPIRE_MINUTES * 60,
    }
    return jwt.encode(payload, config.JWT_SECRET, algorithm=config.JWT_ALGORITHM)


def user_code(user_id: int) -> str:
    """ID untuk watermark dinamis, contoh: user_0421."""
    return f"user_{user_id:04d}"


def current_user(
    cred: HTTPAuthorizationCredentials = Depends(bearer),
    conn=Depends(get_db),
):
    if cred is None:
        raise HTTPException(401, "Token tidak ada. Login dulu.", headers={"WWW-Authenticate": "Bearer"})
    try:
        data = jwt.decode(cred.credentials, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token kedaluwarsa. Login ulang.")
    except jwt.PyJWTError:
        raise HTTPException(401, "Token tidak valid.")
    row = conn.execute("SELECT id, username, role FROM users WHERE id = ?", (int(data["sub"]),)).fetchone()
    if not row:
        raise HTTPException(401, "Pengguna tidak ditemukan.")
    return dict(row)


def require_creator(user=Depends(current_user)):
    if user["role"] != "creator":
        raise HTTPException(403, "Hanya akun kreator yang boleh mengunggah resep.")
    return user
