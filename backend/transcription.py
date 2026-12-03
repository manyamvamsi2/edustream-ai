import os
import shutil
import subprocess
import tempfile
from groq import Groq
from dotenv import load_dotenv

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
    Transcribes the given audio file using Groq's Whisper API.
    Automatically splits audio files exceeding 22MB into 10-minute mono chunks
    so long lectures never hit Groq's 25MB upload limit.
    """
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise Exception("GROQ_API_KEY not found in environment variables.")

    client = Groq(api_key=api_key)

    try:
        file_size = os.path.getsize(audio_path)
        print(f"Starting cloud transcription for {audio_path} ({file_size / (1024*1024):.2f} MB) via Groq...")

        if file_size <= MAX_GROQ_AUDIO_BYTES:
            with open(audio_path, "rb") as file:
                transcription = client.audio.transcriptions.create(
                    file=(os.path.basename(audio_path), file.read()),
                    model="whisper-large-v3",
                    response_format="verbose_json",
                )
                return transcription.model_dump()

        # Split large audio into 10-minute mono 48kbps mp3 segments
        temp_dir = tempfile.mkdtemp(prefix="whisper_chunks_")
        try:
            chunk_pattern = os.path.join(temp_dir, "chunk_%03d.mp3")
            subprocess.run(
                [
                    "ffmpeg", "-y", "-i", audio_path,
                    "-vn", "-ac", "1", "-ar", "16000", "-b:a", "48k",
                    "-f", "segment", "-segment_time", "600",
                    chunk_pattern
                ],
                check=True, capture_output=True
            )

            chunk_files = sorted(
                os.path.join(temp_dir, f) for f in os.listdir(temp_dir) if f.endswith(".mp3")
            )
            if not chunk_files:
                raise Exception("FFmpeg produced no audio chunks for large file.")

            combined_text_parts = []
            combined_segments = []
            time_offset = 0.0

            for chunk_file in chunk_files:
                with open(chunk_file, "rb") as cf:
                    part = client.audio.transcriptions.create(
                        file=(os.path.basename(chunk_file), cf.read()),
                        model="whisper-large-v3",
                        response_format="verbose_json",
                    ).model_dump()

                if part.get("text"):
                    combined_text_parts.append(part["text"].strip())

                for seg in part.get("segments", []):
                    shifted = dict(seg)
                    shifted["start"] = round(float(seg.get("start", 0.0)) + time_offset, 2)
                    shifted["end"] = round(float(seg.get("end", 0.0)) + time_offset, 2)
                    combined_segments.append(shifted)

                chunk_dur = _get_audio_duration(chunk_file)
                time_offset += chunk_dur if chunk_dur > 0 else 600.0

            return {
                "text": " ".join(combined_text_parts),
                "segments": combined_segments,
            }
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)

    except Exception as e:
        print(f"Failed to transcribe audio via Groq: {str(e)}")
        raise Exception(f"Transcription failed: {str(e)}")
