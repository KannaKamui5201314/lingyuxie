import ctypes
from ctypes import wintypes

user32 = ctypes.windll.user32
EnumWindows = user32.EnumWindows
EnumWindowsProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)

found = []


def cb(hwnd, _lparam):
    if not user32.IsWindowVisible(hwnd):
        return True
    n = user32.GetWindowTextLengthW(hwnd)
    if n == 0:
        return True
    buf = ctypes.create_unicode_buffer(n + 1)
    user32.GetWindowTextW(hwnd, buf, n + 1)
    if "微信开发者工具" in buf.value or "wechat web devtools" in buf.value.lower():
        found.append((hwnd, buf.value))
    return True


EnumWindows(EnumWindowsProc(cb), 0)

if not found:
    print("NO_WINDOW")
    raise SystemExit(1)

hwnd, title = found[0]
HWND_TOPMOST = -1
SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_SHOWWINDOW = 0x0040
user32.ShowWindow(hwnd, 9)
user32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_SHOWWINDOW)
print("TOPMOST", hwnd, title)
