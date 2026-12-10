import os
import time
import logging
import threading
from typing import Callable, Optional, TypeVar

try:
    import httpx
    HAS_HTTPX = True
except ImportError:
    import requests
    HAS_HTTPX = False

logger = logging.getLogger(__name__)

T = TypeVar("T")

RATE_LIMIT_KEYWORDS = (
    "429",
    "rate limit",
    "rate_limit",
    "tpd",
    "tpm",
    "rpd",
    "rpm",
    "quota",
    "too many requests",
    "tokens per day",
    "tokens per minute",
    "requests per day",
    "requests per minute",
    "capacity",
    "overloaded",
)

TRANSIENT_STATUS_CODES = {429, 500, 502, 503, 504}


class GroqKeyManager:
    """Thread-safe manager for multiple Groq API keys with automatic failover."""

    def __init__(self, cooldown_seconds: float = 60.0):
        self._lock = threading.Lock()
        self._cooldown_seconds = cooldown_seconds
        self._index = 0
        self._cooldowns: dict[str, float] = {}
        self._keys: list[str] = self._load_keys()

    def _load_keys(self) -> list[str]:
        keys: list[str] = []
        seen: set[str] = set()

        def add_key(raw: Optional[str]) -> None:
            if not raw:
                return
            k = raw.strip()
            if k and k not in seen:
                seen.add(k)
                keys.append(k)

        multi = os.getenv("GROQ_API_KEYS", "")
        if multi:
            for part in multi.split(","):
                add_key(part)

        for i in range(1, 11):
            add_key(os.getenv(f"GROQ_API_KEY_{i}"))

        add_key(os.getenv("GROQ_API_KEY"))
        return keys

    def reload_keys(self) -> list[str]:
        with self._lock:
            self._keys = self._load_keys()
            self._index = 0
            return list(self._keys)

    def has_keys(self) -> bool:
        with self._lock:
            if not self._keys:
                self._keys = self._load_keys()
            return len(self._keys) > 0

    def key_count(self) -> int:
        with self._lock:
            if not self._keys:
                self._keys = self._load_keys()
            return len(self._keys)

    @staticmethod
    def mask_key(key: str) -> str:
        if len(key) <= 8:
            return "***"
        return f"{key[:6]}...{key[-4:]}"

    def get_key(self) -> Optional[str]:
        with self._lock:
            if not self._keys:
                self._keys = self._load_keys()
            if not self._keys:
                return None

            now = time.monotonic()
            total = len(self._keys)
            for offset in range(total):
                idx = (self._index + offset) % total
                candidate = self._keys[idx]
                if self._cooldowns.get(candidate, 0.0) <= now:
                    self._index = idx
                    return candidate

            soonest_idx = min(
                range(total),
                key=lambda i: self._cooldowns.get(self._keys[i], 0.0),
            )
            self._index = soonest_idx
            return self._keys[soonest_idx]

    def mark_failed(self, failed_key: str, cooldown: Optional[float] = None) -> Optional[str]:
        with self._lock:
            if not self._keys:
                return None
            duration = self._cooldown_seconds if cooldown is None else cooldown
            self._cooldowns[failed_key] = time.monotonic() + duration
            if self._keys[self._index] == failed_key and len(self._keys) > 1:
                self._index = (self._index + 1) % len(self._keys)
            return self.get_key_unlocked()

    def get_key_unlocked(self) -> Optional[str]:
        if not self._keys:
            return None
        now = time.monotonic()
        total = len(self._keys)
        for offset in range(total):
            idx = (self._index + offset) % total
            candidate = self._keys[idx]
            if self._cooldowns.get(candidate, 0.0) <= now:
                self._index = idx
                return candidate
        return self._keys[self._index]

    @staticmethod
    def is_failover_error(status_code: Optional[int] = None, error_text: str = "") -> bool:
        if status_code in TRANSIENT_STATUS_CODES or status_code in (401, 403):
            return True
        lower = (error_text or "").lower()
        if any(kw in lower for kw in RATE_LIMIT_KEYWORDS):
            return True
        if any(code in lower for code in ("500", "502", "503", "504", "timeout", "timed out", "connection")):
            return True
        return False

    def execute_with_failover(self, fn: Callable[[str], T], max_attempts: Optional[int] = None) -> T:
        if not self.has_keys():
            raise RuntimeError("GROQ_API_KEY_MISSING - Please set GROQ_API_KEYS or GROQ_API_KEY")

        total_keys = self.key_count()
        attempts = max_attempts if max_attempts is not None else max(total_keys * 2, 4)
        last_error: Optional[Exception] = None

        for attempt in range(attempts):
            api_key = self.get_key()
            if not api_key:
                raise RuntimeError("GROQ_API_KEY_MISSING - No Groq API keys available")
            try:
                return fn(api_key)
            except Exception as exc:
                last_error = exc
                status_code = getattr(exc, "status_code", None)
                if status_code is None and hasattr(exc, "response") and exc.response is not None:
                    status_code = getattr(exc.response, "status_code", None)
                err_str = str(exc)

                if self.is_failover_error(status_code, err_str) and attempt < attempts - 1:
                    logger.warning(
                        f"Groq key {self.mask_key(api_key)} failed ({status_code or err_str[:120]}). "
                        f"Switching key (attempt {attempt + 1}/{attempts})..."
                    )
                    cooldown = 60.0 if (status_code == 429 or "rate" in err_str.lower() or "quota" in err_str.lower()) else 10.0
                    self.mark_failed(api_key, cooldown=cooldown)
                    if total_keys == 1 or attempt >= total_keys:
                        time.sleep(min(1.5 * (attempt - total_keys + 1), 5.0))
                    continue
                raise

        if last_error is not None:
            raise last_error
        raise RuntimeError("Groq API call failed across all keys")


groq_key_manager = GroqKeyManager()


def get_groq_key_manager() -> GroqKeyManager:
    return groq_key_manager


def generate_completion(prompt: str, max_retries: int = 7) -> str:
    if not groq_key_manager.has_keys():
        logger.error("GROQ_API_KEY / GROQ_API_KEYS environment variable is not set")
        return "ERROR: GROQ_API_KEY_MISSING - Please set GROQ_API_KEYS or GROQ_API_KEY in environment"

    model = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
    url = "https://api.groq.com/openai/v1/chat/completions"

    data = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "You are a helpful AI learning assistant. Provide clear, structured, and informative educational content.",
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.7,
        "max_tokens": 4096,
    }

    total_attempts = max(max_retries, groq_key_manager.key_count() * 2)

    def _call(api_key: str) -> str:
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        if HAS_HTTPX:
            with httpx.Client(timeout=50.0) as client:
                response = client.post(url, headers=headers, json=data)
        else:
            response = requests.post(url, headers=headers, json=data, timeout=50)

        if response.status_code != 200:
            err = RuntimeError(f"Groq API Error ({response.status_code}): {response.text[:300]}")
            err.status_code = response.status_code  # type: ignore[attr-defined]
            raise err

        result = response.json()
        completion = result.get("choices", [{}])[0].get("message", {}).get("content", "")
        if not completion:
            raise ValueError("Empty response from Groq API")
        logger.info("Groq API call successful")
        return completion

    try:
        return groq_key_manager.execute_with_failover(_call, max_attempts=total_attempts)
    except Exception as e:
        logger.error(f"Groq API error after failover attempts: {e}")
        return f"ERROR: {str(e)}"
