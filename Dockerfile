FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY EDISem3/backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY EDISem3/backend/app ./app
COPY EDISem3/ml ./ml

ENV PYTHONPATH=/app:/app/ml \
    DATABASE_PATH=/data/codesentra.sqlite \
    ARCHIVE_DIR=/data/uploads \
    PYTHONUNBUFFERED=1

RUN mkdir -p /data/uploads && useradd -m appuser && chown -R appuser:appuser /data /app
USER appuser

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
