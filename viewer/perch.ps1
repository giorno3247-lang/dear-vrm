# Dev-only helper: list visible top-level window rectangles as JSON lines.
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public class PerchWin {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int v, int size);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
  static string Esc(string s) { return s.Replace("\\", "\\\\").Replace("\"", "\\\""); }
  public static string[] List() {
    var lines = new List<string>();
    // EnumWindows walks front-to-back, so the running index is the
    // z-order (smaller = nearer the front). The perch judgement uses
    // it to ignore top edges hidden behind a window in front.
    int z = 0;
    EnumWindows((h, l) => {
      if (IsWindowVisible(h) && !IsIconic(h)) {
        // Cloaked windows (other virtual desktops, suspended UWP)
        // report as visible but are not on screen; skip them so she
        // never sits on an edge nobody can see.
        int cloaked;
        bool isCloaked = DwmGetWindowAttribute(h, 14, out cloaked, sizeof(int)) == 0 && cloaked != 0;
        var sb = new StringBuilder(256);
        GetWindowText(h, sb, 256);
        RECT r;
        // Extended frame bounds = the visible frame, without the
        // invisible resize border GetWindowRect includes.
        bool haveRect = DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) == 0
          || GetWindowRect(h, out r);
        if (!isCloaked && sb.Length > 0 && haveRect) {
          lines.Add("{\"hwnd\":" + h.ToInt64() + ",\"z\":" + z + ",\"title\":\"" + Esc(sb.ToString()) + "\",\"left\":" + r.Left +
            ",\"top\":" + r.Top + ",\"right\":" + r.Right + ",\"bottom\":" + r.Bottom + "}");
          z++;
        }
      }
      return true;
    }, IntPtr.Zero);
    return lines.ToArray();
  }
}
"@
[PerchWin]::List()
