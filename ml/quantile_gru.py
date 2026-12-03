"""1-layer PyTorch Quantile-GRU (32 hidden units) + artifact runtime.

Architecture follows SPECS.md §4.2 exactly: a single GRU layer, a linear
head producing q10/q50/q90 for the 15/30/45/60-minute horizons, trained with
Pinball Loss. Quantiles are parameterised with positive increments so the
ordering ``0 <= q10 <= q50 <= q90`` holds by construction for any input.
"""

from __future__ import annotations

from pathlib import Path

import torch
import torch.nn as nn
import torch.nn.functional as F

HORIZONS = (15, 30, 45, 60)
QUANTILES = (0.10, 0.50, 0.90)
HIDDEN_UNITS = 32


class QuantileGRU(nn.Module):
    def __init__(
        self,
        input_size: int = 2,
        hidden_units: int = HIDDEN_UNITS,
        horizons: tuple[int, ...] = HORIZONS,
        quantiles: tuple[float, ...] = QUANTILES,
    ) -> None:
        super().__init__()
        if len(quantiles) != 3:
            raise ValueError("This implementation expects exactly 3 quantiles")
        self.input_size = input_size
        self.hidden_units = hidden_units
        self.horizons = tuple(horizons)
        self.quantiles = tuple(quantiles)
        self.gru = nn.GRU(input_size, hidden_units, num_layers=1, batch_first=True)
        self.head = nn.Linear(hidden_units, len(self.horizons) * 3)
        self._init_head()

    def _init_head(self) -> None:
        """Start as the persistence baseline and learn signed corrections.

        Each horizon's three outputs are (lower spread, median delta, upper
        spread). Initialising the deltas to zero and the softplus spreads
        small means an untrained model already predicts ``d_hat = d(t)``.
        """
        with torch.no_grad():
            self.head.weight.mul_(0.1)
            self.head.bias.zero_()
            for horizon_index in range(len(self.horizons)):
                self.head.bias[horizon_index * 3 + 0] = -2.5
                self.head.bias[horizon_index * 3 + 1] = 0.0
                self.head.bias[horizon_index * 3 + 2] = -2.5

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """x: (batch, seq_len, features) -> (batch, horizons, 3).

        The GRU sees normalised depth in feature 0; the last observed depth
        anchors a residual head so the model degrades to Persistence when it
        has learned nothing, then learns to correct it.
        """
        last_depth = x[:, -1, 0]
        _, hidden = self.gru(x)
        raw = self.head(hidden[-1]).view(-1, len(self.horizons), 3)
        q50 = torch.clamp(last_depth.unsqueeze(-1) + raw[..., 1], min=0.0)
        q10 = torch.clamp(q50 - F.softplus(raw[..., 0]), min=0.0)
        q90 = q50 + F.softplus(raw[..., 2])
        return torch.stack((q10, q50, q90), dim=-1)

    def parameter_count(self) -> int:
        return sum(p.numel() for p in self.parameters())


def pinball_loss(
    predictions: torch.Tensor,
    targets: torch.Tensor,
    quantiles: tuple[float, ...] = QUANTILES,
) -> torch.Tensor:
    """Mean Pinball (quantile) loss.

    predictions: (batch, horizons, 3); targets: (batch, horizons).
    """
    tau = torch.tensor(quantiles, dtype=predictions.dtype, device=predictions.device)
    error = targets.unsqueeze(-1) - predictions
    loss = torch.maximum(tau * error, (tau - 1.0) * error)
    return loss.mean()


class QuantileGRURuntime:
    """Inference wrapper that loads a saved artifact and de-normalises output."""

    def __init__(
        self,
        model: QuantileGRU,
        depth_scale: float,
        rain_scale: float,
        seq_len: int,
    ) -> None:
        self.model = model.eval()
        self.depth_scale = float(depth_scale)
        self.rain_scale = float(rain_scale)
        self.seq_len = int(seq_len)

    @classmethod
    def save(
        cls,
        model: QuantileGRU,
        path: str | Path,
        *,
        depth_scale: float,
        rain_scale: float,
        seq_len: int,
    ) -> Path:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        torch.save(
            {
                "state_dict": model.state_dict(),
                "input_size": model.input_size,
                "hidden_units": model.hidden_units,
                "horizons": model.horizons,
                "quantiles": model.quantiles,
                "depth_scale": depth_scale,
                "rain_scale": rain_scale,
                "seq_len": seq_len,
            },
            path,
        )
        return path

    @classmethod
    def load(cls, path: str | Path) -> QuantileGRURuntime:
        payload = torch.load(Path(path), map_location="cpu", weights_only=True)
        model = QuantileGRU(
            input_size=payload.get("input_size", 2),
            hidden_units=payload.get("hidden_units", HIDDEN_UNITS),
            horizons=tuple(payload.get("horizons", HORIZONS)),
            quantiles=tuple(payload.get("quantiles", QUANTILES)),
        )
        model.load_state_dict(payload["state_dict"])
        return cls(
            model,
            depth_scale=payload["depth_scale"],
            rain_scale=payload["rain_scale"],
            seq_len=payload["seq_len"],
        )

    def predict(
        self,
        depths: list[float] | tuple[float, ...],
        rainfall_mm: float = 0.0,
        horizons: tuple[int, ...] = HORIZONS,
    ) -> dict[int, tuple[float, float, float]]:
        depths = [max(0.0, float(value)) for value in depths]
        if not depths:
            depths = [0.0]
        window = depths[-self.seq_len :]
        if len(window) < self.seq_len:
            window = [window[0]] * (self.seq_len - len(window)) + window

        features = torch.tensor(
            [
                [
                    [depth / self.depth_scale, float(rainfall_mm) / self.rain_scale]
                    for depth in window
                ]
            ],
            dtype=torch.float32,
        )
        with torch.no_grad():
            output = self.model(features)[0].cpu().numpy()

        result: dict[int, tuple[float, float, float]] = {}
        for horizon in horizons:
            index = round(horizon / 15.0) - 1
            if index < 0 or index >= output.shape[0]:
                continue
            q10, q50, q90 = (float(value) * self.depth_scale for value in output[index])
            q10 = max(0.0, round(q10, 2))
            q50 = max(q10, round(q50, 2))
            q90 = max(q50, round(q90, 2))
            result[int(horizon)] = (q10, q50, q90)
        return result
