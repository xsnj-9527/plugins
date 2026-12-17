from PIL import Image
import io


def test_capture_screen_with_grid(backend):
    shot = backend.capture_screen(monitor_index=0, max_width=800, max_height=600, show_grid=True, grid_step=50)
    assert shot.png_bytes.startswith(bytes([0x89]) + b"PNG")
    img = Image.open(io.BytesIO(shot.png_bytes))
    assert img.size == (shot.meta.image_width, shot.meta.image_height)
    assert shot.meta.scale_x <= 1.0


def test_capture_virtual_desktop_negative_origin(backend):
    shot = backend.capture_screen(virtual_desktop=True, max_width=1000, max_height=400)
    assert shot.meta.physical_x == -1280
    assert shot.meta.physical_width == 3200


def test_list_windows_and_ui_tree(backend):
    wins = backend.list_windows()
    assert any("示例" in w.title for w in wins)
    tree = backend.get_ui_tree(interactive_only=True)
    assert any(e.name == "发送" for e in tree)
    el = backend.find_ui_element(name="删除")
    assert el is not None
    assert el.center_x > 0


def test_click_ui_records_action(backend):
    el = backend.find_ui_element(automation_id="btn_ok")
    backend.mouse_click(el.center_x, el.center_y)
    assert backend.actions[-1]["op"] == "mouse_click"


def test_annotate_and_clear(backend):
    ids = backend.annotate_screen([
        {"x": 10, "y": 10, "width": 50, "height": 50, "label": "测试", "duration_ms": 1000}
    ])
    assert len(ids) == 1
    assert ids[0] in backend._annotations
    backend.clear_annotations()
    assert backend._annotations == {}
