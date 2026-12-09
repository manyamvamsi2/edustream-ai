import os
import uuid
import re
import json
import subprocess
import urllib.request
from typing import Optional, Dict, Any
import yt_dlp

DOWNLOAD_DIR = "downloads"
os.makedirs(DOWNLOAD_DIR, exist_ok=True)


def extract_youtube_id(url: str) -> Optional[str]:
    """Extract Youtube 11-character video ID from any YouTube URL format."""
    patterns = [
        r'(?:v=|/)([0-9A-Za-z_-]{11}).*',
        r'(?:embed/|v/|shorts/)([0-9A-Za-z_-]{11})',
        r'youtu\.be/([0-9A-Za-z_-]{11})'
    ]
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    return None


def _get_cookie_file() -> Optional[str]:
    """Return path to YouTube cookies file if configured."""
    secret_path = "/etc/secrets/cookies.txt"
    if os.path.exists(secret_path) and os.path.getsize(secret_path) > 0:
        return secret_path
    env_cookies = os.getenv("YOUTUBE_COOKIES", "").strip()
    if env_cookies:
        tmp_path = "/tmp/youtube_cookies.txt"
        with open(tmp_path, "w", encoding="utf-8") as f:
            f.write(env_cookies)
        return tmp_path
    return None


def get_direct_youtube_transcript(url: str) -> Optional[Dict[str, Any]]:
    """
    Attempts to fetch subtitles/captions directly via youtube-transcript-api,
    then falls back to yt-dlp + Whisper, and finally Gemini native YouTube URL understanding.
    """
    video_id = extract_youtube_id(url)
    if video_id:
        try:
            from youtube_transcript_api import YouTubeTranscriptApi
            ytt_api = YouTubeTranscriptApi()
            transcript_list = ytt_api.fetch(video_id)
            segments = []
            full_text = []
            for item in transcript_list:
                text = getattr(item, "text", None) or (item.get("text") if isinstance(item, dict) else "")
                start = getattr(item, "start", 0.0) if not isinstance(item, dict) else item.get("start", 0.0)
                duration = getattr(item, "duration", 0.0) if not isinstance(item, dict) else item.get("duration", 0.0)
                if text:
                    segments.append({"start": start, "end": start + duration, "text": text})
                    full_text.append(text)
            joined = " ".join(full_text).strip()
            if joined:
                return {"text": joined, "segments": segments}
        except Exception as e:
            print(f"youtube-transcript-api failed: {e}")

    # 2. Fallback to yt-dlp audio download + Whisper transcription
    audio_path = None
    try:
        from transcription import transcribe_audio
        audio_path = download_youtube_audio(url)
        transcript = transcribe_audio(audio_path)
        if transcript and transcript.get("text"):
            return transcript
    except Exception as e:
        print(f"yt-dlp + Whisper fallback failed: {e}")
    finally:
        if audio_path and os.path.exists(audio_path):
            try:
                os.remove(audio_path)
            except Exception:
                pass

    # 3. Rock-solid fallback: Gemini native YouTube URL understanding
    try:
        from gemini_youtube import get_gemini_youtube_transcript
        transcript, _meta = get_gemini_youtube_transcript(url)
        if transcript and transcript.get("text"):
            return transcript
    except Exception as e:
        print(f"Gemini YouTube fallback failed: {e}")

    return None


def download_youtube_audio(url: str) -> str:
    """Downloads audio from a YouTube URL using yt-dlp."""
    video_id = str(uuid.uuid4())
    output_template = os.path.join(DOWNLOAD_DIR, f"{video_id}.%(ext)s")
    ydl_opts = {
        'format': 'bestaudio/best',
        'outtmpl': output_template,
        'quiet': True,
        'no_warnings': True,
        'noplaylist': True,
        'postprocessors': [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '128',
        }],
        'extractor_args': {
            'youtube': {
                'player_client': ['android', 'ios']
            }
        }
    }
    cookie_file = _get_cookie_file()
    if cookie_file:
        ydl_opts['cookiefile'] = cookie_file

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
        expected_file = os.path.join(DOWNLOAD_DIR, f"{video_id}.mp3")
        if os.path.exists(expected_file):
            return expected_file
        raise FileNotFoundError("Audio file was not created successfully.")
    except Exception as e:
        raise Exception(f"Failed to download video from {url}: {str(e)}")


def get_video_info(url: str) -> dict:
    """
    Extracts video metadata using oEmbed first (100% immune to bot blocking)
    with yt-dlp as fallback.
    """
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
    except Exception:
        return {"title": "YouTube Video", "thumbnail": "", "duration": "Unknown"}


def extract_audio_from_video(video_path: str) -> str:
    """Extracts MP3 audio from a local video file using ffmpeg."""
    audio_path = os.path.join(DOWNLOAD_DIR, f"{uuid.uuid4()}.mp3")
    subprocess.run(
        ["ffmpeg", "-y", "-i", video_path, "-vn", "-acodec", "libmp3lame", "-q:a", "4", audio_path],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return audio_path
