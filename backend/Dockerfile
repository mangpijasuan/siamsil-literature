FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    SIAMSIL_DATA_ROOT=/data \
    SIAMSIL_LANGUAGE_DB=/data/siamsil_language.sqlite \
    SIAMSIL_BIBLE_VERSIONS_DB=/data/bible_versions.sqlite \
    SIAMSIL_DATA_DIR=/data/json

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

RUN groupadd --system --gid 1001 siamsil \
    && useradd --system --uid 1001 --gid siamsil --no-create-home siamsil \
    && mkdir -p /data \
    && chown siamsil:siamsil /data \
    && chmod 0755 /app

COPY . .

RUN chmod 0644 /app/entrypoint.py

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/live', timeout=3)" || exit 1

# Entrypoint migrates any legacy root-owned /data volume safely, then drops privileges to UID/GID 1001.
# First boot downloads the data bundle (about 600 MB) into the volume, hence the long healthcheck timeout in compose.
ENTRYPOINT ["python", "/app/entrypoint.py"]
CMD ["sh", "-c", "python scripts/fetch_data.py && alembic upgrade head && exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log --timeout-graceful-shutdown 30"]
