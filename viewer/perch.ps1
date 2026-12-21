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
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
  static string Esc(string s) { return s.Replace("\\", "\\\\").Replace("\"", "\\\""); }
  public static string[] List() {
    var lines = new List<string>();
    EnumWindows((h, l) => {
      if (IsWindowVisible(h) && !IsIconic(h)) {
        var sb = new StringBuilder(256);
        GetWindowText(h, sb, 256);
        RECT r;
        if (sb.Length > 0 && GetWindowRect(h, out r)) {
          lines.Add("{\"hwnd\":" + h.ToInt64() + ",\"title\":\"" + Esc(sb.ToString()) + "\",\"left\":" + r.Left +
            ",\"top\":" + r.Top + ",\"right\":" + r.Right + ",\"bottom\":" + r.Bottom + "}");
        }
      }
      return true;
    }, IntPtr.Zero);
    return lines.ToArray();
  }
}
"@
[PerchWin]::List()
