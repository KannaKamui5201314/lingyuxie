import ctypes
import sys
import time
from ctypes import wintypes

from PIL import ImageGrab

user32 = ctypes.windll.user32
EnumWindows = user32.EnumWindows
EnumWindowsProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)

SW_RESTORE = 9
HWND_TOPMOST = -1
SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_SHOWWINDOW = 0x0040
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004


def find(keyword):
    hits = []

    def cb(hwnd, _lparam):
        n = user32.GetWindowTextLengthW(hwnd)
        if n:
            buf = ctypes.create_unicode_buffer(n + 1)
            user32.GetWindowTextW(hwnd, buf, n + 1)
            if keyword.lower() in buf.value.lower():
                hits.append((hwnd, buf.value))
        return True

    EnumWindows(EnumWindowsProc(cb), 0)
    return hits


def biggest(hits):
    best, area = None, 0
    for h, t in hits:
        r = wintypes.RECT()
        user32.GetWindowRect(h, ctypes.byref(r))
        a = (r.right - r.left) * (r.bottom - r.top)
        if a > area:
            area, best = a, (h, t)
    return best


def force_foreground(hwnd):
    fg = user32.GetForegroundWindow()
    fg_thread = user32.GetWindowThreadProcessId(fg, None)
    t_thread = user32.GetWindowThreadProcessId(hwnd, None)
    attached = False
    if fg_thread and t_thread and fg_thread != t_thread:
        attached = bool(user32.AttachThreadInput(fg_thread, t_thread, True))
    user32.ShowWindow(hwnd, SW_RESTORE)
    user32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_SHOWWINDOW)
    user32.SetForegroundWindow(hwnd)
    user32.BringWindowToTop(hwnd)
    if attached:
        user32.AttachThreadInput(fg_thread, t_thread, False)
    return user32.GetForegroundWindow() == hwnd


def click(x, y):
    user32.SetCursorPos(int(x), int(y))
    time.sleep(0.15)
    user32.mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)
    time.sleep(0.08)
    user32.mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)


dev = biggest(find("WeChat Web Devtools"))
if not dev:
    print("NO_DEVTOOL")
    raise SystemExit(1)

force_foreground(dev[0])
time.sleep(0.8)

# 模拟器手机屏在窗口内的相对位置（1250x1000 窗口，右侧设备区）
r = wintypes.RECT()
user32.GetWindowRect(dev[0], ctypes.byref(r))
ox, oy = r.left, r.top

steps = [
    ("tap-title", int(ox + 1120), int(oy + 690), 2.6),
    ("home", 0, 0, 0),
]

for name, x, y, wait in steps:
    if name == "home":
        img = ImageGrab.grab()
        img.save(r"D:\chenchuang\灵与械\shots\devtool-home.png")
        print("saved home")
        break
    click(x, y)
    time.sleep(wait)
