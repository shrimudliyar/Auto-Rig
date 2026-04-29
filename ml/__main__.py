"""Allow running with `python -m ml`."""
from .api import app  # noqa: F401
import uvicorn

uvicorn.run("ml.api:app", host="0.0.0.0", port=8000, reload=True, log_level="info")
