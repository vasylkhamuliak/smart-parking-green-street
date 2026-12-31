FROM python:3.13.11-slim-bookworm@sha256:20080e807bfc404f8450b185cf0fc95d553462673598549613735f70a5b4d5d0
WORKDIR /app
RUN python -m pip install --no-cache-dir uv==0.13.7
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY analytics/ analytics/
RUN useradd --system --uid 10001 analytics && chown -R analytics:analytics /app
USER analytics
EXPOSE 8000
CMD [".venv/bin/uvicorn", "analytics.main:app", "--host", "0.0.0.0", "--port", "8000"]
