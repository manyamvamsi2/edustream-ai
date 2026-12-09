import os
import re
from typing import Any, Dict, Optional, Tuple
import httpx


def _extract_youtube_id(url: str) -> Optional[str]:
    patterns = [
        r'(?:v=|/)([0-9A-Za-z_-]{11}).*',
        r'(?:embed/|v/|shorts/)([0-9A-Za-z_-]{11})',
        r'youtu\.be/([0-9A-Za-z_-]{11})',
    ]
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    return None


def get_gemini_youtube_transcript(url: str) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """
    Fallback using Google Gemini native YouTube URL understanding via REST API.
    Returns (transcript_dict, metadata_dict).
    """
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise ValueError("GEMINI_API_KEY is not configured")

    video_id = _extract_youtube_id(url) or ""
    canonical_url = f"https://www.youtube.com/watch?v={video_id}" if video_id else url

    title = "YouTube Video"
    thumbnail = f"https://img.youtube.com/vi/{video_id}/hqdefault.jpg" if video_id else ""
    try:
        oembed_resp = httpx.get(
            "https://www.youtube.com/oembed",
            params={"url": canonical_url, "format": "json"},
            timeout=10.0,
        )
        if oembed_resp.status_code == 200:
            oembed_data = oembed_resp.json()
            title = oembed_data.get("title") or title
            thumbnail = oembed_data.get("thumbnail_url") or thumbnail
    except Exception as e:
        print(f"YouTube oEmbed failed (non-fatal): {e}")

    prompt = (
        "Watch and listen to this entire YouTube video carefully. "
        "Provide a complete, detailed transcript and comprehensive coverage of all spoken content, "
        "key explanations, on-screen text or code, examples, and concepts covered in the video. "
        "Output plain text suitable for generating a detailed educational summary, quiz, flashcards, and mind map."
    )
    payload = {
        "contents": [
            {
                "parts": [
                    {"file_data": {"file_uri": canonical_url}},
                    {"text": prompt},
                ]
            }
        ]
    }

    last_err = None
    for model in ("gemini-2.5-flash", "gemini-2.0-flash"):
        try:
            resp = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                params={"key": api_key},
                json=payload,
                timeout=120.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                candidates = data.get("candidates") or []
                parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
                text = "\n".join(p.get("text", "") for p in parts if p.get("text")).strip()
                if text and len(text) > 50:
                    return (
                        {"text": text, "segments": []},
                        {"title": title, "thumbnail": thumbnail, "duration": "YouTube Lecture"},
                    )
                last_err = f"{model} returned empty text"
            else:
                last_err = f"{model} HTTP {resp.status_code}: {resp.text[:300]}"
        except Exception as e:
            last_err = f"{model} error: {e}"
        print(f"Gemini YouTube fallback failed: {last_err}")

    raise RuntimeError(f"Gemini YouTube fallback failed: {last_err}")
