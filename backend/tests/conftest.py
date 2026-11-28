import os

# Pure-function tests never connect; this just satisfies required settings.
os.environ.setdefault("DATABASE_URL", "postgresql://u:p@localhost:5432/unit")
