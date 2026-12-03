param([long]$WindowHandle, [int]$ClientX, [int]$ClientY)
# A synthetic pen generates native WM_POINTER hover messages on a hosted desktop.
# Its tip stays up. Both positions are relative to this fixture's own client area.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Threading;
public static class JoltHover {
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct Info {
    public uint Type, Id, Frame, Flags;
    public IntPtr Device, Window;
    public Point Pixel, Himetric, RawPixel, RawHimetric;
    public uint Time, History;
    public int Input;
    public uint KeyStates;
    public ulong Performance;
    public int ButtonChange;
  }
  [StructLayout(LayoutKind.Sequential)] struct Pen {
    public Info Info;
    public uint Flags, Mask, Pressure, Rotation;
    public int TiltX, TiltY;
  }
  [StructLayout(LayoutKind.Explicit, Size=152)] struct Pointer {
    [FieldOffset(0)] public uint Type;
    [FieldOffset(8)] public Pen Pen;
  }
  [DllImport("user32.dll", SetLastError=true)] static extern IntPtr CreateSyntheticPointerDevice(uint type, uint count, uint mode);
  [DllImport("user32.dll", SetLastError=true)] static extern bool InjectSyntheticPointerInput(IntPtr device, ref Pointer pointer, uint count);
  [DllImport("user32.dll")] static extern void DestroySyntheticPointerDevice(IntPtr device);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd, ref Point point);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
  public static void Run(IntPtr hwnd, int x, int y) {
    var device = CreateSyntheticPointerDevice(3, 1, 3);
    if (device == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
    try {
      var dpi = GetDpiForWindow(hwnd) / 96.0;
      var point = new Point { X=(int)(x*dpi), Y=(int)(y*dpi) };
      if (!ClientToScreen(hwnd, ref point)) throw new System.ComponentModel.Win32Exception();
      var p = new Pointer { Type=3 };
      p.Pen.Info.Type=3;
      p.Pen.Info.Id=1;
      for (int i=0;i<24;i++) {
        p.Pen.Info.Flags=0x20002; // UPDATE | INRANGE
        p.Pen.Info.Pixel=point;
        p.Pen.Info.Pixel.X+=i%3;
        if(!InjectSyntheticPointerInput(device,ref p,1)) throw new System.ComponentModel.Win32Exception();
        Thread.Sleep(40);
      }
      p.Pen.Info.Pixel.X+=360;
      if(!InjectSyntheticPointerInput(device,ref p,1)) throw new System.ComponentModel.Win32Exception();
      Thread.Sleep(400);
      p.Pen.Info.Flags=0x20000; // UPDATE, leaving range
      if(!InjectSyntheticPointerInput(device,ref p,1)) throw new System.ComponentModel.Win32Exception();
    } finally { DestroySyntheticPointerDevice(device); }
  }
}
'@
[JoltHover]::Run([IntPtr]$WindowHandle, $ClientX, $ClientY)
