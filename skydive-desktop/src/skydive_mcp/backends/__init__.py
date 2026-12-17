from skydive_mcp.backends.base import DesktopBackend
from skydive_mcp.backends.mock import MockBackend

__all__ = ["DesktopBackend", "MockBackend", "create_backend"]


def create_backend(mock: bool = False):
    if mock:
        return MockBackend()
    import sys
    if sys.platform.startswith("win"):
        from skydive_mcp.backends.windows import WindowsBackend
        return WindowsBackend()
    # 非 Windows 默认 Mock，避免导入失败
    return MockBackend()
