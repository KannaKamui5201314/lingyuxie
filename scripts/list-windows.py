import ctypes
from ctypes import wintypes

user32 = ctypes.windll.user32
EnumWindows = user32.EnumWindows
EnumWindowsProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)

rows = []


def cb(hwnd, _lparam):
    n = user32.GetWindowTextLengthW(hwnd)
    buf = ctypes.create_unicode_buffer(n + 1) if n else ctypes.create_unicode_buffer(1)
    if n:
        user32.GetWindowTextW(hwnd, buf, n + 1)
    title = buf.value
    r = wintypes.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(r))
    w = r.right - r.left
    h = r.bottom - r.top
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    rows.append((w * h, hwnd, w, h, pid.value, bool(user32.IsWindowVisible(hwnd)), title))
    return True


EnumWindows(EnumWindowsProc(cb), 0)
rows.sort(reverse=True)
for area, hwnd, w, h, pid, vis, title in rows[:18]:
    print(f"{hwnd:>9} {w:>5}x{h:<5} pid={pid:<6} vis={int(vis)} area={area:<9} {title[:44]}")
