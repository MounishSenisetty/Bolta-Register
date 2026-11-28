#!/bin/sh
set -e
# Apply migrations (idempotent) then start the API. Same command is used on Render.
alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
