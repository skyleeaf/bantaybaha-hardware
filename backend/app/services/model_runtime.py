"""Quantile-GRU runtime loader (implemented against ml/ artifacts).

The loader returns ``None`` when no trained artifact exists, which makes the
forecasting service fall back to the persistence baseline. This module never
invents predictions.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

from ..config import Settings

logger = logging.getLogger(__name__)

REPO_ROOT = Path(__file__).resolve().parents[3]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


def load_model_if_available(settings: Settings):
    artifact = Path(settings.ml_artifact_path)
    if not artifact.is_file():
        return None
    try:
        from ml.quantile_gru import QuantileGRURuntime

        return QuantileGRURuntime.load(artifact)
    except Exception as exc:
        logger.warning("Could not load Quantile-GRU artifact %s: %s", artifact, exc)
        return None
