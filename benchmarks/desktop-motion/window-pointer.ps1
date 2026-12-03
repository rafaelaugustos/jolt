param([long]$WindowHandle, [int]$ClientX, [int]$ClientY)
Add-Type -Namespace Jolt -Name Pointer -MemberDefinition @'
[System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
public struct Point { public int X, Y; }
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool ClientToScreen(System.IntPtr hwnd, ref Point point);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern bool SetCursorPos(int x, int y);
[System.Runtime.InteropServices.DllImport("user32.dll")]
public static extern uint GetDpiForWindow(System.IntPtr hwnd);
'@
$point = New-Object Jolt.Pointer+Point
$scale = [Jolt.Pointer]::GetDpiForWindow([IntPtr]$WindowHandle) / 96.0
$point.X = [Math]::Round($ClientX * $scale)
$point.Y = [Math]::Round($ClientY * $scale)
if (![Jolt.Pointer]::ClientToScreen([IntPtr]$WindowHandle, [ref]$point)) { throw 'ClientToScreen failed' }
if (![Jolt.Pointer]::SetCursorPos($point.X, $point.Y)) { throw 'SetCursorPos failed' }
