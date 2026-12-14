"""把 APK 与 OTA 包上传到 OSS（配合 CDN 分发）。

在 CI 里调用；未配置 OSS 环境变量时安全跳过（本地/灰度都不会失败）。

环境变量：
    OSS_ACCESS_KEY_ID / OSS_ACCESS_KEY_SECRET   RAM 子账号（只给目标 bucket 的写权限）
    OSS_BUCKET                                  例如 focus-static
    OSS_ENDPOINT                                默认 https://oss-cn-shanghai.aliyuncs.com
    OSS_PREFIX                                  对象名前缀，默认空（如 cdn/）
    VERSION_CODE                                Android versionCode，用于 APK 文件名
"""

from __future__ import annotations

import os
import pathlib
import sys
import tarfile
import tempfile

IMMUTABLE = {"Cache-Control": "public, max-age=31536000, immutable"}


def upload_file(bucket, key: str, path: str, headers: dict) -> None:
    bucket.put_object_from_file(key, path, headers=headers)
    size = os.path.getsize(path)
    print(f"  ✓ {key}  ({size/1024/1024:.1f} MB)")


def prune_old_apks(bucket, prefix: str, keep: int = 3) -> None:
    """只保留最近 keep 个 APK（OSS 里旧包没有下载价值，同名版本化的包留几个够回滚）。"""
    import re

    found = []
    for obj in oss2_objects(bucket, f"{prefix}apk/caixin/"):
        m = re.search(r"-v(\d+)\.apk$", obj.key)
        if m:
            found.append((int(m.group(1)), obj.key))
    found.sort(reverse=True)
    for _, key in found[keep:]:
        bucket.delete_object(key)
        print(f"  ↳ 清理旧包 {key}")


def oss2_objects(bucket, pfx: str):
    import oss2

    return oss2.ObjectIterator(bucket, prefix=pfx)


def main() -> int:
    ak = os.environ.get("OSS_ACCESS_KEY_ID", "").strip()
    sk = os.environ.get("OSS_ACCESS_KEY_SECRET", "").strip()
    bucket_name = os.environ.get("OSS_BUCKET", "").strip()
    endpoint = os.environ.get("OSS_ENDPOINT", "https://oss-cn-shanghai.aliyuncs.com").strip()
    prefix = os.environ.get("OSS_PREFIX", "").strip("/")
    prefix = f"{prefix}/" if prefix else ""
    version_code = os.environ.get("VERSION_CODE", "0")

    if not (ak and sk and bucket_name):
        print("未配置 OSS（OSS_BUCKET / AK），跳过 CDN 发布")
        return 0

    import oss2

    bucket = oss2.Bucket(oss2.Auth(ak, sk), endpoint, bucket_name)

    # ── APK：文件名已含 versionCode，可永久缓存 ──
    apk = pathlib.Path("caixin-app.apk")
    if apk.exists():
        upload_file(bucket, f"{prefix}apk/caixin/caixin-app-v{version_code}.apk", str(apk), IMMUTABLE)
        prune_old_apks(bucket, prefix, keep=3)
    else:
        print("⚠ 没找到 caixin-app.apk，跳过 APK")

    # ── OTA：解包后按目录结构上传（Expo bundle + assets，内容寻址） ──
    tgz = pathlib.Path("ota.tgz")
    if tgz.exists():
        with tempfile.TemporaryDirectory() as tmp:
            with tarfile.open(tgz) as tar:
                tar.extractall(tmp, filter="data")
            n = 0
            for p in sorted(pathlib.Path(tmp).rglob("*")):
                if not p.is_file():
                    continue
                rel = p.relative_to(tmp).as_posix()
                bucket.put_object_from_file(f"{prefix}ota/caixin/{rel}", str(p), headers=IMMUTABLE)
                n += 1
            print(f"  ✓ OTA 上传 {n} 个文件 → {prefix}ota/caixin/")
    else:
        print("⚠ 没找到 ota.tgz，跳过 OTA")

    print("CDN 发布完成")
    return 0


if __name__ == "__main__":
    sys.exit(main())
