import re
import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..auth import create_token, current_user, hash_password, user_code, verify_password
from ..db import get_db

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=6, max_length=128)
    role: str = "user"  # 'user' | 'creator'


class LoginIn(BaseModel):
    username: str
    password: str


def _user_out(row) -> dict:
    return {"id": row["id"], "username": row["username"], "role": row["role"], "user_code": user_code(row["id"])}


@router.post("/register", status_code=201)
def register(body: RegisterIn, conn=Depends(get_db)):
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", body.username):
        raise HTTPException(422, "Username hanya boleh huruf, angka, titik, strip, underscore.")
    if body.role not in ("user", "creator"):
        raise HTTPException(422, "role harus 'user' atau 'creator'.")
    try:
        cur = conn.execute("INSERT INTO users (username, password_hash, role) VALUES (?,?,?)",
                           (body.username, hash_password(body.password), body.role))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Username sudah dipakai.")
    row = conn.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone()
    return _user_out(row)


@router.post("/login")
def login(body: LoginIn, conn=Depends(get_db)):
    row = conn.execute("SELECT * FROM users WHERE username=?", (body.username,)).fetchone()
    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(401, "Username atau password salah.")
    return {"access_token": create_token(row["id"], row["username"], row["role"]),
            "token_type": "bearer", "user": _user_out(row)}


@router.get("/me")
def me(user=Depends(current_user), conn=Depends(get_db)):
    row = conn.execute("SELECT * FROM users WHERE id=?", (user["id"],)).fetchone()
    return _user_out(row)
