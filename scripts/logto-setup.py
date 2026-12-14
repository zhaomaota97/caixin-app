#!/usr/bin/env python3
"""为 caixin-app（安卓）建 Logto native 应用。"""
import json
import os
import urllib.error
import urllib.parse
import urllib.request

TOKEN_URL = "https://admin.auth.focus.beer/oidc/token"
API = "https://auth.focus.beer/api"
RESOURCE = "https://default.logto.app/api"
CID = "m-default"
SECRET = os.environ["LOGTO_M_DEFAULT_SECRET"]   # 从环境变量取，勿写死（会进公开仓库）

APP_NAME = "caixin-android"
SCHEME = "com.zhouyu.kancaixin"
REDIRECT_URIS = [f"{SCHEME}:/callback"]
POST_LOGOUT = [f"{SCHEME}:/"]


def token():
    data = urllib.parse.urlencode({
        "grant_type": "client_credentials", "client_id": CID, "client_secret": SECRET,
        "resource": RESOURCE, "scope": "all",
    }).encode()
    req = urllib.request.Request(TOKEN_URL, data=data,
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read())["access_token"]


def call(tok, method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method,
                                 headers={"Authorization": f"Bearer {tok}",
                                          "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            raw = resp.read()
            return resp.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")


tok = token()
st, apps = call(tok, "GET", "/applications")
existing = next((a for a in (apps or []) if a.get("name") == APP_NAME), None)
if existing:
    print(f"[app] 已存在 client_id={existing['id']}")
    app = existing
else:
    st, app = call(tok, "POST", "/applications", {
        "name": APP_NAME, "type": "Native", "description": "看财新 安卓客户端",
        "oidcClientMetadata": {"redirectUris": REDIRECT_URIS, "postLogoutRedirectUris": POST_LOGOUT},
    })
    print(f"[app] 创建 -> {st} {app if st != 200 else app.get('id')}")

st, app2 = call(tok, "GET", f"/applications/{app['id']}")
print(json.dumps({"client_id": app["id"], "redirect_uris": REDIRECT_URIS}, ensure_ascii=False, indent=2))
