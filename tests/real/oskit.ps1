param([string]$cmd, [string]$a1, [string]$a2, [string]$a3, [string]$a4, [string]$a5)
$ErrorActionPreference = 'Stop'
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class OsKit {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
"@
[OsKit]::SetProcessDPIAware() | Out-Null
# Sem isto a saída passa pela página de código do console: um título de janela com aspas curvas (“ ”) virava
# aspas retas e quebrava o JSON do 'fg' em quem lê (lib.cjs lê como UTF-8).
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$VK = @{ ctrl = 0x11; shift = 0x10; alt = 0x12; ENTER = 0x0D; ESC = 0x1B; TAB = 0x09; BACK = 0x08 }
function Vk([string]$t) { if ($VK.ContainsKey($t)) { return [byte]$VK[$t] } return [byte][char]($t.ToUpper()[0]) }
switch ($cmd) {
  'fg' {
    $h = [OsKit]::GetForegroundWindow(); $sb = New-Object System.Text.StringBuilder 256
    [OsKit]::GetWindowText($h, $sb, 256) | Out-Null; $p = 0; [OsKit]::GetWindowThreadProcessId($h, [ref]$p) | Out-Null
    @{ pid = $p; title = $sb.ToString() } | ConvertTo-Json -Compress
  }
  'click' {
    [OsKit]::SetCursorPos([int]$a1, [int]$a2) | Out-Null; Start-Sleep -Milliseconds 120
    [OsKit]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60
    [OsKit]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 150
  }
  'drag' {
    $x1 = [int]$a1; $y1 = [int]$a2; $x2 = [int]$a3; $y2 = [int]$a4; $n = 12
    [OsKit]::SetCursorPos($x1, $y1) | Out-Null; Start-Sleep -Milliseconds 150
    [OsKit]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 120
    for ($i = 1; $i -le $n; $i++) {
      [OsKit]::SetCursorPos([int]($x1 + ($x2 - $x1) * $i / $n), [int]($y1 + ($y2 - $y1) * $i / $n)) | Out-Null
      # mouse_event MOVE relativo 0 para gerar WM_MOUSEMOVE
      [OsKit]::mouse_event(1, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40
    }
    Start-Sleep -Milliseconds 150
    [OsKit]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 200
  }
  'keys' {
    foreach ($tok in $a1.Split(',')) {
      $parts = $tok.Split('+'); $key = $parts[-1]; $mods = @(); if ($parts.Length -gt 1) { $mods = $parts[0..($parts.Length - 2)] }
      foreach ($m in $mods) { [OsKit]::keybd_event((Vk $m), 0, 0, [UIntPtr]::Zero) }
      [OsKit]::keybd_event((Vk $key), 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40
      [OsKit]::keybd_event((Vk $key), 0, 2, [UIntPtr]::Zero)
      [array]::Reverse($mods); foreach ($m in $mods) { [OsKit]::keybd_event((Vk $m), 0, 2, [UIntPtr]::Zero) }
      Start-Sleep -Milliseconds 70
    }
    Start-Sleep -Milliseconds 150
  }
  'capture' {
    Add-Type -AssemblyName System.Drawing
    $w = [int]$a3; $h = [int]$a4
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen([int]$a1, [int]$a2, 0, 0, (New-Object System.Drawing.Size $w, $h))
    $bmp.Save($a5, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
  }
  'pixel' {
    Add-Type -AssemblyName System.Drawing
    $bmp = New-Object System.Drawing.Bitmap 1, 1; $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen([int]$a1, [int]$a2, 0, 0, (New-Object System.Drawing.Size 1, 1)); $c = $bmp.GetPixel(0, 0)
    "$($c.R),$($c.G),$($c.B)"
  }
  default { throw "comando desconhecido: $cmd" }
}
