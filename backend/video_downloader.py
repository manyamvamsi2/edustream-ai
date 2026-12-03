import os
import uuid
import re
import json
import urllib.request
from typing import Optional, Dict, Any
import yt_dlp

DOWNLOAD_DIR = "downloads"
os.makedirs(DOWNLOAD_DIR, exist_ok=True)

def extract_youtube_id(url: str) -> Optional[str]:
    """Extract YouTube 11-character video ID from any YouTube URL format."""
    patterns = [
        r'(?:v=|\/)([0-9A-Za-z_-]{11}).*',
        r'(?:embed\/|v\/|shorts\/)([0-9A-Za-z_-]{11})',
        r'youtu\.be\/([0-9A-Za-z_-]{11})'
    ]
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    return None

def get_direct_youtube_transcript(url: str) -> Optional[Dict[str, Any]]:
    """
    Attempts to fetch subtitles/captions directly via youtube-transcript-api.
    Uses configured YouTube cookies when present to avoid datacenter blocks.
    """
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
        video_id = extract_youtube_id(url)
        if not video_id:
            return None

        cookie_file = _get_cookie_file()

        # Support both youtube-transcript-api v1.x (fetch) and v0.6.x (get_transcript)
        transcript_list = None
        if hasattr(YouTubeTranscriptApi, "get_transcript"):
            kwargs = {"cookies": cookie_file} if cookie_file else {}
            try:
                transcript_list = YouTubeTranscriptApi.get_transcript(video_id, languages=['en', 'en-US', 'en-GB'], **kwargs)
            except Exception:
                transcript_list = YouTubeTranscriptApi.get_transcript(video_id, **kwargs)
        else:
            http_client = None
            if cookie_file:
                try:
                    import http.cookiejar
                    import requests
                    jar = http.cookiejar.MozillaCookieJar(cookie_file)
                    jar.load(ignore_discard=True, ignore_expires=True)
                    session = requests.Session()
                    session.cookies = jar
                    http_client = session
                except Exception:
                    http_client = None
            ytt_api = YouTubeTranscriptApi(http_client=http_client) if http_client else YouTubeTranscriptApi()
            try:
                transcript_list = ytt_api.fetch(video_id, languages=['en', 'en-US', 'en-GB'])
            except Exception:
                transcript_list = ytt_api.fetch(video_id)

        if transcript_list:
            full_text_parts = []
            segments = []
            for item in transcript_list:
                text = item.get("text", "") if isinstance(item, dict) else getattr(item, "text", "")
                start = float(item.get("start", 0) if isinstance(item, dict) else getattr(item, "start", 0))
                duration = float(item.get("duration", 0) if isinstance(item, dict) else getattr(item, "duration", 0))
                full_text_parts.append(text)
                segments.append({
                    "start": start,
                    "end": start + duration,
                    "text": text
                })
            return {
                "text": " ".join(full_text_parts),
                "segments": segments
            }
    except Exception as e:
        print(f"[TRANSCRIPT-API] Direct transcript unavailable or blocked: {e}")
        return None

def _get_cookie_file() -> Optional[str]:
    """
    Loads YouTube Netscape cookies from (in priority order):
    1. Render Secret Files (/etc/secrets/cookies.txt or /etc/secrets/yt_cookies.txt)
    2. Base64-encoded env var YOUTUBE_COOKIES_B64 (immune to newline/tab mangling)
    3. Raw env var YOUTUBE_COOKIES
    4. Local cookies.txt / yt_cookies.txt
    Copies/writes to a writable path in downloads/ so yt-dlp never hits read-only errors.
    """
    import base64
    dest_file = os.path.join(DOWNLOAD_DIR, "yt_cookies.txt")
    content = None
    source = None

    for secret_path in [
        "/etc/secrets/cookies.txt",
        "/etc/secrets/yt_cookies.txt",
        "cookies.txt",
        "yt_cookies.txt",
    ]:
        if os.path.exists(secret_path):
            try:
                with open(secret_path, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                source = secret_path
                break
            except Exception:
                pass

    if not content:
        b64_env = os.getenv("YOUTUBE_COOKIES_B64", "").strip()
        if b64_env:
            try:
                content = base64.b64decode(b64_env).decode("utf-8", errors="ignore")
                source = "YOUTUBE_COOKIES_B64"
            except Exception as e:
                print(f"[YT-COOKIES] Failed to decode YOUTUBE_COOKIES_B64: {e}")

    if not content:
        cookies_env = os.getenv("YOUTUBE_COOKIES", "").strip()
        if cookies_env:
            content = cookies_env.replace("\\r\\n", "\n").replace("\\n", "\n")
            source = "YOUTUBE_COOKIES"

    if not content:
        print("[YT-COOKIES] No YouTube cookies configured.")
        return None

    try:
        lines = [line for line in content.splitlines() if line.strip()]
        cookie_rows = [l for l in lines if not l.startswith("#") and "\t" in l]
        normalized = "\n".join(lines) + "\n"
        with open(dest_file, "w", encoding="utf-8") as f:
            f.write(normalized)
        print(f"[YT-COOKIES] Loaded {len(cookie_rows)} Netscape cookie rows from {source}")
        return dest_file
    except Exception as e:
        print(f"[YT-COOKIES] Failed writing cookie file: {e}")
        return None


def download_youtube_audio(url: str) -> str:
    """
    Downloads audio from YouTube using yt-dlp.
    Uses cookie-compatible default clients when YOUTUBE_COOKIES is provided,
    and avoids SABR-broken player_skip overrides.
    """
    video_id = str(uuid.uuid4())
    output_template = os.path.join(DOWNLOAD_DIR, f"{video_id}.%(ext)s")
    cookie_file = _get_cookie_file()

    ydl_opts = {
        'format': 'bestaudio/best/b',
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '64',
        }],
        'outtmpl': output_template,
        'quiet': False,
        'no_warnings': False,
        'noprogress': False,
        'noplaylist': True,
    }

    if cookie_file:
        # Desktop browser cookies work with default web/tv clients, NOT android/ios mobile clients
        ydl_opts['cookiefile'] = cookie_file

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])

        expected_file = os.path.join(DOWNLOAD_DIR, f"{video_id}.mp3")
        if os.path.exists(expected_file):
            return expected_file
        else:
            raise FileNotFoundError("Audio file was not created successfully.")
    except Exception as e:
        raise Exception(f"Failed to download video from {url}: {str(e)}")

def get_video_info(url: str) -> dict:
    """
    Extracts video metadata using oEmbed first (100% immune to bot blocking)
    with yt-dlp as fallback.
    """
    # 1. Try public YouTube oEmbed API (Never blocked on cloud IPs)
    try:
        oembed_url = f"https://www.youtube.com/oembed?url={url}&format=json"
        req = urllib.request.Request(oembed_url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=5) as response:
            data = json.loads(response.read().decode())
            return {
                "title": data.get("title", "YouTube Video"),
                "thumbnail": data.get("thumbnail_url", ""),
                "duration": "YouTube Lecture"
            }
    except Exception:
        pass

    # 2. Fallback to yt-dlp with mobile client
    ydl_opts = {
        'quiet': True,
        'no_warnings': True,
        'noplaylist': True,
        'extractor_args': {
            'youtube': {
                'player_client': ['android', 'ios']
            }
        }
    }
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            duration_sec = info.get('duration', 0)
            minutes = duration_sec // 60
            seconds = duration_sec % 60
            duration_str = f"{minutes}:{seconds:02d}"
            
            return {
                "title": info.get('title', 'Video'),
                "thumbnail": info.get('thumbnail', ''),
                "duration": duration_str
            }
    except Exception as e:
        print(f"Error fetching video info: {e}")
        return {
            "title": "YouTube Video",
            "thumbnail": "",
            "duration": "YouTube Lecture"
        }

def extract_audio_from_video(video_path: str) -> str:
    """Extracts audio from a local video file using ffmpeg."""
    import subprocess
    audio_path = video_path.rsplit('.', 1)[0] + ".mp3"
    try:
        command = [
            "ffmpeg", "-i", video_path,
            "-vn", "-acodec", "libmp3lame",
            "-q:a", "2", "-y", audio_path
        ]
        subprocess.run(command, check=True, capture_output=True)
        return audio_path
    except Exception as e:
        raise Exception(f"Failed to extract audio from video: {str(e)}")
