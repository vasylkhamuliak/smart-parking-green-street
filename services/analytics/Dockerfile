FROM python:3.15.3-slim-bookworm@sha256:d774b04182cb28e408cc2857045ca7de23fcd4e813e901ea7c7038c0f43c8017
WORKDIR /app
# Debian fixes often come before the next Python image.
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
RUN python -m pip install --no-cache-dir uv==0.13.7
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY analytics/ analytics/
RUN useradd --system --uid 10001 analytics && chown -R analytics:analytics /app
USER analytics
EXPOSE 8000
CMD [".venv/bin/uvicorn", "analytics.main:app", "--host", "0.0.0.0", "--port", "8000"]
