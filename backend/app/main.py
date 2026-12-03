"""FastAPI application factory."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api import admin, auth, nodes, reports, telemetry
from .config import Settings, get_settings
from .db import Base, build_engine, build_session_factory
from .seed import seed_all


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    if settings.is_production:
        placeholders = (
            settings.jwt_secret_key,
            settings.gateway_api_key,
            settings.admin_password,
        )
        if any("CHANGE_ME" in value for value in placeholders):
            raise RuntimeError(
                "Refusing to start in production with placeholder secrets. "
                "Set JWT_SECRET_KEY, GATEWAY_API_KEY and ADMIN_PASSWORD."
            )

    app = FastAPI(
        title=settings.api_title,
        version="1.0.0",
        description=(
            "Hyperlocal flood nowcasting and road-level risk mapping for "
            "Valenzuela City (MacArthur Highway — Marulas & Karuhatan)."
        ),
    )

    engine = build_engine(settings.database_url)
    Base.metadata.create_all(engine)
    session_factory = build_session_factory(engine)
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = session_factory

    with session_factory() as session:
        seed_all(session, settings)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(auth.router, prefix="/api")
    app.include_router(nodes.router, prefix="/api")
    app.include_router(telemetry.router, prefix="/api")
    app.include_router(reports.public_router, prefix="/api")
    app.include_router(reports.motorist_router, prefix="/api")
    app.include_router(admin.router, prefix="/api")

    @app.get("/health", tags=["meta"])
    def health() -> dict[str, str]:
        return {"status": "ok", "service": "bantaybaha-api"}

    @app.get("/api/notice", tags=["meta"])
    def academic_notice() -> dict[str, str]:
        return {
            "notice": (
                "Academic prototype: sensor readings and forecasts are "
                "decision-support outputs, not official government road-closure orders."
            )
        }

    return app


app = create_app()
