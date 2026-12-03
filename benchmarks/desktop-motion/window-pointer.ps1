param([long]$WindowHandle, [int]$ClientX, [int]$ClientY)
Add-Type -Namespace Jolt -Name Pointer -MemberDefinition @'
[System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
public struct Point { public int X, Y; }
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool ClientToScreen(System.IntPtr hwnd, ref Point point);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern void mouse_event(uint flags, int x, int y, uint data, System.UIntPtr extra);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern System.IntPtr WindowFromPoint(Point p);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern System.IntPtr GetForegroundWindow();
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool SetCursorPos(int x, int y);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern System.IntPtr ChildWindowFromPointEx(System.IntPtr parent, Point point, uint flags);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool ScreenToClient(System.IntPtr window, ref Point point);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool PostMessage(System.IntPtr hwnd, uint msg, System.IntPtr wParam, System.IntPtr lParam);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern uint GetDpiForWindow(System.IntPtr hwnd);
'@
$point = New-Object Jolt.Pointer+Point
$scale = [Jolt.Pointer]::GetDpiForWindow([IntPtr]$WindowHandle) / 96.0
$point.X = [Math]::Round($ClientX * $scale)
$point.Y = [Math]::Round($ClientY * $scale)
if (![Jolt.Pointer]::ClientToScreen([IntPtr]$WindowHandle, [ref]$point)) { throw 'ClientToScreen failed' }
if (![Jolt.Pointer]::SetCursorPos($point.X, $point.Y)) { throw 'SetCursorPos failed' }

[Jolt.Pointer]::mouse_event(1, 1, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 60
[Jolt.Pointer]::mouse_event(1, -1, 0, 0, [UIntPtr]::Zero)
# A hosted runner may have no interactive input desktop. Route the mouse move
# to the XAML island child of this test window as well.
$target = [IntPtr]$WindowHandle
for ($i = 0; $i -lt 8; $i++) {
  $local = $point
  if (![Jolt.Pointer]::ScreenToClient($target, [ref]$local)) { throw 'ScreenToClient failed' }
  $child = [Jolt.Pointer]::ChildWindowFromPointEx($target, $local, 3)
  if ($child -eq [IntPtr]::Zero -or $child -eq $target) { break }
  $target = $child
}
$local = $point
[Jolt.Pointer]::ScreenToClient($target, [ref]$local) | Out-Null
$position = (($local.Y -band 65535) -shl 16) -bor ($local.X -band 65535)
if (![Jolt.Pointer]::PostMessage($target, 0x0200, [IntPtr]::Zero, [IntPtr]$position)) { throw 'Mouse post failed' }

Write-Output "pointer desktop: host=$WindowHandle foreground=$([Jolt.Pointer]::GetForegroundWindow()) child=$target at=$([Jolt.Pointer]::WindowFromPoint($point)) screen=$($point.X),$($point.Y)"
