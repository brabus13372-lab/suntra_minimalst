from __future__ import annotations

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    database_url: str = "postgresql://suntra_app:suntra_app_local_pass@127.0.0.1:55432/suntra"
    database_admin_url: str = "postgresql://postgres@127.0.0.1:55432/suntra"
    redis_url: str = ""

    jwt_secret: str = "dev-suntra-jwt-secret-change-in-production-32bytes-min"
    jwt_algorithm: str = "HS256"
    jwt_access_ttl_minutes: int = 30
    jwt_refresh_ttl_days: int = 14

    # 32-byte URL-safe base64 key or passphrase derived via SHA-256 for AES-256-GCM
    credential_encryption_key: str = "dev-suntra-aes256-gcm-master-key-change-in-prod"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cookie_secure: bool = False
    enable_demo_login: bool = True

    brute_force_max_attempts: int = 5
    brute_force_window_seconds: int = 300
    brute_force_lockout_seconds: int = 300

    db_pool_min_size: int = 4
    db_pool_max_size: int = 30

    # Phase 3: LiteLLM Proxy, OpenAI-compatible LLM, Orchestrator, PII Vault & Telegram
    litellm_base_url: str = ""
    litellm_api_key: str = ""
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = "deepseek/deepseek-chat"
    llm_router_model: str = ""
    llm_reasoning_model: str = ""  # Empty defaults to llm_model to avoid ProxyAPI HTTP 400 on deepseek-reasoner
    llm_router_reasoning_effort: str = "none"
    llm_executor_reasoning_effort: str = "low"
    llm_reasoning_effort: str = "high"
    llm_revise_reasoning_effort: str = "low"
    llm_mode: str = "auto"  # "auto" | "litellm" | "openai" | "mock"
    llm_timeout_seconds: float = 45.0

    # Safety & hardening settings
    enable_output_verifier: bool = True
    max_verifier_retries: int = 1
    enable_llm_judge: bool = False
    tool_timeout_seconds: float = 4.0
    max_input_chars: int = 4000
    rag_min_score: float = 2.5
    fail_closed_on_llm_error: bool = True
    enforce_token_budget: bool = True

    debounce_seconds: float = 0.0  # 0.0 for instant/test; set 2.5 in production Telegram bots
    chat_rate_limit_max: int = 30
    chat_rate_limit_window_seconds: int = 600
    pii_vault_ttl_seconds: int = 1800
    idempotency_ttl_seconds: int = 86400

    telegram_send_enabled: bool = False
    telegram_api_base: str = "https://api.telegram.org"
    telegram_bot_token: str = ""
    telegram_manager_chat_id: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
