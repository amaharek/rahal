"""Tells phones that links to this website may open the app. Each store checks its own file."""

from fastapi import APIRouter

from ..config import settings
from ..errors import problem

router = APIRouter(prefix="/.well-known")

# Pages people send each other. The language in front is optional.
SHARED = ("/c/*", "/race/*", "/r/*")


@router.get("/assetlinks.json")
async def android() -> list[dict[str, object]]:
    if not (certs := settings().android_certs):
        raise problem(404, "no_page")
    target = {
        "namespace": "android_app",
        "package_name": settings().app_id,
        "sha256_cert_fingerprints": certs.split(","),
    }
    return [{"relation": ["delegate_permission/common.handle_all_urls"], "target": target}]


@router.get("/apple-app-site-association")
async def iphone() -> dict[str, object]:
    if not (team := settings().apple_team):
        raise problem(404, "no_page")
    paths = [{"/": prefix + path} for path in SHARED for prefix in ("", "/??")]
    app = {"appIDs": [f"{team}.{settings().app_id}"], "components": paths}
    return {"applinks": {"details": [app]}}
