import os
import shutil
import subprocess
import tempfile
from groq import Groq
from dotenv import load_dotenv
from groq_api import groq_key_manager

load_dotenv()

MAX_GROQ_AUDIO_BYTES = 22 * 1024 * 1024  # Safe margin below Groq's 25MB limit


def _get_audio_duration(file_path: str) -> float:
    """Returns audio duration in seconds using ffprobe, or 0.0 on failure."""
    try:
        res = subprocess.run(
            [
                "ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", file_path
            ],
            capture_output=True, text=True, check=True
        )
        return float(res.stdout.strip())
    except Exception:
        return 0.0


def transcribe_audio(audio_path: str) -> dict:
    """
    Transcribes an audio file using Groq's Whisper API with multi-key failover.
    Automatically splits large files (>22MB) into 10-minute chunks using ffmpeg.
    """
    if not groq_key_manager.has_keys():
        raise ValueError("GROQ_API_KEY / GROQ_API_KEYS environment variable is not set")

    if not os.path.exists(audio_path):
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    def _transcribe_single(file_path: str):
        def _call(api_key: str):
            client = Groq(api_key=api_key)
            with open(file_path, "rb") as audio_file:
                return client.audio.transcriptions.create(
                    file=(os.path.basename(file_path), audio_file.read()),
                    model="whisper-large-v3",
                    response_format="verbose_json",
                )

        return groq_key_manager.execute_with_failover(_call)

    file_size = os.path.getsize(audio_path)

    if file_size <= MAX_GROQ_AUDIO_BYTES:
        transcription = _transcribe_single(audio_path)
        return {
            "text": transcription.text,
            "segments": getattr(transcription, "segments", []),
        }

    # File exceeds Groq's 25MB limit -> split into 10-minute MP3 chunks
    if not shutil.which("ffmpeg"):
        raise ValueError(
            f"Audio file is {file_size / (1024*1024):.1f}MB (exceeds Groq 25MB limit) and ffmpeg is not installed."
        )

    chunk_duration = 600  # 10 minutes
    full_text = []
    all_segments = []
    temp_dir = tempfile.mkdtemp(prefix="groq_chunks_")

    try:
        chunk_pattern = os.path.join(temp_dir, "chunk_%03d.mp3")
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", audio_path,
                "-f", "segment", "-segment_time", str(chunk_duration),
                "-c:a", "libmp3lame", "-b:a", "64k", "-ac", "1", "-ar", "16000",
                chunk_pattern,
            ],
            capture_output=True, text=True, check=True,
        )

        chunk_files = sorted(
            os.path.join(temp_dir, f) for f in os.listdir(temp_dir) if f.endswith(".mp3")
        )
        if not chunk_files:
            raise ValueError("ffmpeg failed to produce audio chunks")

        offset = 0.0
        for chunk_path in chunk_files:
            result = _transcribe_single(chunk_path)
            if getattr(result, "text", None):
                full_text.append(result.text.strip())
            for seg in getattr(result, "segments", []) or []:
                seg_copy = dict(seg) if isinstance(seg, dict) else {
                    "start": getattr(seg, "start", 0.0),
                    "end": getattr(seg, "end", 0.0),
                    "text": getattr(seg, "text", ""),
                }
                seg_copy["start"] = float(seg_copy.get("start", 0.0)) + offset
                seg_copy["end"] = float(seg_copy.get("end", 0.0)) + offset
                all_segments.append(seg_copy)

            dur = _get_audio_duration(chunk_path)
            offset += dur if dur > 0 else chunk_duration

        return {
            "text": " ".join(full_text).strip(),
            "segments": all_segments,
        }
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)
