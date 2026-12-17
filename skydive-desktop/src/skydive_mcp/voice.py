"""语音入口：VAD 分段、可选麦克风采集与可插拔转写器（第二阶段 P1）。"""

from __future__ import annotations

import array
import json
import math
import os
import shlex
import subprocess
import tempfile
import threading
import time
import wave
from typing import Any, Callable, Protocol


class VoiceUnavailable(RuntimeError):
    """没有可用的麦克风依赖/设备或转写器。"""


class StreamingTranscriber(Protocol):
    supports_partial: bool

    def reset(self) -> None: ...

    def feed(self, pcm: bytes) -> str: ...

    def finish(self, utterance_pcm: bytes) -> str: ...

    def close(self) -> None: ...


class MockStreamingTranscriber:
    """演示/测试转写器：按收到的帧逐步吐字，结束时返回完整文本。"""

    supports_partial = True

    def __init__(self, text: str = "打开示例窗口") -> None:
        self.text = text
        self._frames = 0

    def reset(self) -> None:
        self._frames = 0

    def feed(self, pcm: bytes) -> str:
        self._frames += 1
        if self._frames < 4:
            return ""
        n = min(len(self.text), max(1, int(len(self.text) * min(1.0, self._frames / 12.0))))
        return self.text[:n]

    def finish(self, utterance_pcm: bytes) -> str:
        return self.text

    def close(self) -> None:
        return None


class CommandStreamingTranscriber:
    """调用外部本地 ASR 命令（如 whisper.cpp）做整段转写。

    命令来自环境变量 SKYDIVE_ASR_CMD，可写 JSON 数组或命令行字符串；
    含 {wav} 占位符时替换为临时 WAV 路径，否则把 WAV 路径追加在末尾。
    """

    supports_partial = False

    def __init__(self, command: str, *, timeout_seconds: float = 60.0, sample_rate: int = 16000) -> None:
        raw = command.strip()
        if not raw:
            raise ValueError("SKYDIVE_ASR_CMD 为空")
        if raw.startswith("["):
            argv = [str(x) for x in json.loads(raw)]
        else:
            argv = shlex.split(raw, posix=True)
        if not argv:
            raise ValueError("SKYDIVE_ASR_CMD 无法解析")
        self._argv = argv
        self._timeout = float(timeout_seconds)
        self._sample_rate = int(sample_rate)

    def reset(self) -> None:
        return None

    def feed(self, pcm: bytes) -> str:
        return ""

    def finish(self, utterance_pcm: bytes) -> str:
        if not utterance_pcm:
            return ""
        fd, wav_path = tempfile.mkstemp(prefix="skydive_asr_", suffix=".wav")
        os.close(fd)
        try:
            with wave.open(wav_path, "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(self._sample_rate)
                wf.writeframes(utterance_pcm)
            argv: list[str] = []
            replaced = False
            for token in self._argv:
                if "{wav}" in token:
                    replaced = True
                    argv.append(token.replace("{wav}", wav_path))
                else:
                    argv.append(token)
            if not replaced:
                argv.append(wav_path)
            env = os.environ.copy()
            env.setdefault("PYTHONIOENCODING", "utf-8")
            proc = subprocess.run(
                argv,
                capture_output=True,
                timeout=self._timeout,
                env=env,
            )
            stdout = self._decode(proc.stdout)
            stderr = self._decode(proc.stderr)
            if proc.returncode != 0:
                raise RuntimeError(f"ASR 命令失败（退出码 {proc.returncode}）：{(stderr or stdout).strip()[:300]}")
            lines = [ln.strip() for ln in stdout.splitlines() if ln.strip()]
            return lines[-1] if lines else ""
        finally:
            try:
                os.unlink(wav_path)
            except OSError:
                pass

    @staticmethod
    def _decode(data: bytes | None) -> str:
        if not data:
            return ""
        for encoding in ("utf-8-sig", "utf-8", "mbcs", "gbk"):
            try:
                return data.decode(encoding)
            except (UnicodeDecodeError, LookupError):
                continue
        return data.decode("utf-8", errors="replace")

    def close(self) -> None:
        return None


def create_transcriber(*, mock: bool = False) -> StreamingTranscriber | None:
    """按环境变量选择转写器；未配置返回 None。"""
    cmd = os.environ.get("SKYDIVE_ASR_CMD", "").strip()
    if cmd:
        return CommandStreamingTranscriber(cmd)
    if mock or os.environ.get("SKYDIVE_MOCK", "").strip().lower() in {"1", "true", "yes", "on"}:
        return MockStreamingTranscriber(
            os.environ.get("SKYDIVE_MOCK_ASR_TEXT", "打开示例窗口并查看屏幕")
        )
    return None


class VadSegmenter:
    """基于能量的轻量 VAD：支持预卷、起始/静音确认、最长语句切分。"""

    def __init__(
        self,
        *,
        sample_rate: int = 16000,
        frame_ms: int = 30,
        energy_threshold: float = 0.012,
        start_frames: int = 3,
        end_frames: int = 22,
        pre_roll_frames: int = 6,
        max_utterance_seconds: float = 20.0,
    ) -> None:
        self.sample_rate = int(sample_rate)
        self.frame_bytes = max(2, self.sample_rate * int(frame_ms) // 1000 * 2)
        self.energy_threshold = float(energy_threshold)
        self.start_frames = max(1, int(start_frames))
        self.end_frames = max(1, int(end_frames))
        self.pre_roll_frames = max(0, int(pre_roll_frames))
        self.max_bytes = max(self.frame_bytes * 10, int(self.sample_rate * 2 * max_utterance_seconds))
        self._pending = bytearray()
        self._pre_roll: list[bytes] = []
        self._speech_run = 0
        self._silence_run = 0
        self._speaking = False
        self._buffer = bytearray()

    @property
    def speaking(self) -> bool:
        return self._speaking

    @staticmethod
    def rms(pcm: bytes) -> float:
        if len(pcm) < 2:
            return 0.0
        samples = array.array("h")
        samples.frombytes(pcm[: len(pcm) - (len(pcm) % 2)])
        if not samples:
            return 0.0
        total = 0.0
        for v in samples:
            total += float(v) * float(v)
        return math.sqrt(total / len(samples)) / 32768.0

    def _end_utterance(self) -> list[tuple[str, bytes | None]]:
        utterance = bytes(self._buffer)
        self._speaking = False
        self._buffer.clear()
        self._speech_run = 0
        self._silence_run = 0
        self._pre_roll.clear()
        return [("speech_end", utterance)]

    def push(self, pcm: bytes) -> list[tuple[str, bytes | None]]:
        events: list[tuple[str, bytes | None]] = []
        if not pcm:
            return events
        self._pending.extend(pcm)
        while len(self._pending) >= self.frame_bytes:
            frame = bytes(self._pending[: self.frame_bytes])
            del self._pending[: self.frame_bytes]
            loud = self.rms(frame) >= self.energy_threshold
            if not self._speaking:
                self._pre_roll.append(frame)
                if len(self._pre_roll) > self.pre_roll_frames + 1:
                    self._pre_roll.pop(0)
                if loud:
                    self._speech_run += 1
                else:
                    self._speech_run = 0
                if self._speech_run >= self.start_frames:
                    self._speaking = True
                    self._silence_run = 0
                    self._buffer.extend(b"".join(self._pre_roll))
                    self._pre_roll.clear()
                    events.append(("speech_start", None))
            else:
                self._buffer.extend(frame)
                if loud:
                    self._silence_run = 0
                else:
                    self._silence_run += 1
                if self._silence_run >= self.end_frames or len(self._buffer) >= self.max_bytes:
                    events.extend(self._end_utterance())
        return events


def run_voice_loop(
    stop_event: threading.Event,
    transcriber: StreamingTranscriber,
    emit: Callable[[dict[str, Any]], None],
    *,
    sample_rate: int = 16000,
    frame_ms: int = 30,
    energy_threshold: float = 0.012,
    partial_interval_ms: int = 350,
) -> None:
    """阻塞采集麦克风并实时发送状态/字幕事件；异常抛 VoiceUnavailable 或原始错误。"""
    try:
        import sounddevice as sd  # type: ignore
    except Exception as exc:  # noqa: BLE001
        raise VoiceUnavailable(
            "未安装语音采集依赖 sounddevice（可选安装：pip install sounddevice）"
        ) from exc

    vad = VadSegmenter(
        sample_rate=sample_rate,
        frame_ms=frame_ms,
        energy_threshold=energy_threshold,
    )
    block_frames = max(1, sample_rate * frame_ms // 1000)
    last_partial_at = 0.0
    last_partial = ""
    transcriber.reset()
    try:
        stream_ctx = sd.InputStream(
            samplerate=sample_rate,
            channels=1,
            dtype="int16",
            blocksize=block_frames,
        )
    except Exception as exc:  # noqa: BLE001
        raise VoiceUnavailable(f"无法打开麦克风：{exc}") from exc

    try:
        with stream_ctx as stream:
            emit({"type": "voice_status", "state": "listening", "text": "正在聆听…"})
            while not stop_event.is_set():
                data, _overflow = stream.read(block_frames)
                raw = data.tobytes() if hasattr(data, "tobytes") else bytes(data)
                events = vad.push(raw)
                for kind, utterance in events:
                    if kind == "speech_start":
                        transcriber.reset()
                        last_partial = ""
                        last_partial_at = 0.0
                        emit({"type": "voice_status", "state": "speaking", "text": "正在聆听…"})
                    elif kind == "speech_end" and utterance:
                        emit({"type": "voice_status", "state": "transcribing", "text": "正在识别…"})
                        try:
                            text = transcriber.finish(utterance)
                        except Exception as exc:  # noqa: BLE001
                            emit({"type": "voice_status", "state": "error", "text": f"识别失败：{exc}"})
                            text = ""
                        if text:
                            emit({
                                "type": "transcript",
                                "text": text,
                                "final": True,
                                "ts": time.time(),
                            })
                        emit({"type": "voice_status", "state": "listening", "text": "正在聆听…"})
                if vad.speaking and getattr(transcriber, "supports_partial", False):
                    partial = transcriber.feed(raw)
                    now = time.monotonic()
                    if (now - last_partial_at) * 1000.0 >= partial_interval_ms:
                        last_partial_at = now
                        if partial and partial != last_partial:
                            last_partial = partial
                            emit({
                                "type": "transcript",
                                "text": partial,
                                "final": False,
                                "ts": time.time(),
                            })
    finally:
        try:
            transcriber.close()
        except Exception:  # noqa: BLE001
            pass
