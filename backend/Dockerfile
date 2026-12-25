# Build from the repository root: the image includes the map packs.
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS build
WORKDIR /srv/backend
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY backend/pyproject.toml backend/uv.lock backend/.python-version ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --frozen --no-dev --no-install-project

FROM python:3.12-slim-bookworm
WORKDIR /srv/backend
RUN useradd --uid 10001 --no-create-home rahal
COPY --from=build /srv/backend/.venv .venv
COPY backend/rahal_engine rahal_engine
COPY backend/app app
COPY backend/alembic alembic
COPY backend/alembic.ini .
COPY data/packs /srv/data/packs
ENV PATH=/srv/backend/.venv/bin:$PATH PYTHONUNBUFFERED=1 PYTHONPATH=/srv/backend
USER rahal
EXPOSE 8000
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=12 \
  CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"]
# Idle connections stay open longer than Caddy keeps them (2 minutes). With uvicorn's own 5 seconds,
# a request could arrive just as its connection closed, and get lost.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*", \
     "--ws-ping-interval", "10", "--ws-ping-timeout", "10", "--timeout-graceful-shutdown", "5", \
     "--timeout-keep-alive", "130"]
