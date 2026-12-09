# 班级积分大师 - Windows 桌面悬浮图标
# 单击图标打开主程序；拖动移动位置；右键可退出。
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DpiHelper {
    [DllImport("user32.dll")]
    public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")]
    public static extern int GetDpiForSystem();
}
"@
$scale = 1.0
try{
    [DpiHelper]::SetProcessDPIAware() | Out-Null
    $scale = [DpiHelper]::GetDpiForSystem() / 96.0
}catch{ $scale = 1.0 }

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$appPath = Join-Path $rootDir '班级积分大师.html'
$iconPath = Join-Path $scriptDir 'float-icon.png'
$posDir = Join-Path $env:APPDATA 'ClassScoreMaster'
$posFile = Join-Path $posDir 'float-pos.txt'

$mutex = New-Object System.Threading.Mutex($false, 'ClassScoreMaster.FloatIcon')
if(-not $mutex.WaitOne(0)){ exit }

[System.Windows.Forms.Application]::EnableVisualStyles()

$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
$size = [int](78 * $scale)
$form.Size = New-Object System.Drawing.Size($size, $size)
$form.TopMost = $true
$form.ShowInTaskbar = $false
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.BackColor = [System.Drawing.Color]::FromArgb(255, 183, 3)

# 圆角窗体
$radius = [int](18 * $scale)
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddArc(0, 0, $radius, $radius, 180, 90)
$path.AddArc($size - $radius, 0, $radius, $radius, 270, 90)
$path.AddArc($size - $radius, $size - $radius, $radius, $radius, 0, 90)
$path.AddArc(0, $size - $radius, $radius, $radius, 90, 90)
$path.CloseFigure()
$form.Region = New-Object System.Drawing.Region($path)

$picture = New-Object System.Windows.Forms.PictureBox
$picture.Dock = [System.Windows.Forms.DockStyle]::Fill
$picture.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom
$picture.BackColor = [System.Drawing.Color]::Transparent
$picture.Cursor = [System.Windows.Forms.Cursors]::Hand
if(Test-Path $iconPath){
  $picture.Image = [System.Drawing.Image]::FromFile($iconPath)
}
$form.Controls.Add($picture)

$tip = New-Object System.Windows.Forms.ToolTip
$tip.SetToolTip($picture, '班级积分大师：单击打开，拖动移动，右键菜单')

function Open-App {
  if(Test-Path $appPath){
    Start-Process -FilePath $appPath
  }else{
    [System.Windows.Forms.MessageBox]::Show("没有找到主程序：$appPath", '班级积分大师', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Warning) | Out-Null
  }
}
function Save-Position {
  try{
    if(-not (Test-Path $posDir)){ New-Item -ItemType Directory -Path $posDir -Force | Out-Null }
    Set-Content -Path $posFile -Value ("{0},{1}" -f $form.Left, $form.Top) -Encoding ASCII
  }catch{}
}

$script:dragging = $false
$script:dragMoved = $false
$script:dragOffset = New-Object System.Drawing.Point(0, 0)

function Start-Drag {
  $script:dragging = $true
  $script:dragMoved = $false
  $script:dragOffset = New-Object System.Drawing.Point([System.Windows.Forms.Cursor]::Position.X - $form.Left, [System.Windows.Forms.Cursor]::Position.Y - $form.Top)
}
function Do-Move {
  if(-not $script:dragging){ return }
  $p = [System.Windows.Forms.Cursor]::Position
  $newX = $p.X - $script:dragOffset.X
  $newY = $p.Y - $script:dragOffset.Y
  if([Math]::Abs($newX - $form.Left) -gt 3 -or [Math]::Abs($newY - $form.Top) -gt 3){ $script:dragMoved = $true }
  $form.Location = New-Object System.Drawing.Point($newX, $newY)
}
function End-Drag {
  if(-not $script:dragging){ return }
  $script:dragging = $false
  if($script:dragMoved){ Save-Position } else { Open-App }
}

$picture.Add_MouseDown({ Start-Drag })
$picture.Add_MouseMove({ Do-Move })
$picture.Add_MouseUp({ End-Drag })
$form.Add_MouseDown({ Start-Drag })
$form.Add_MouseMove({ Do-Move })
$form.Add_MouseUp({ End-Drag })

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemOpen = $menu.Items.Add('打开班级积分大师')
$itemOpen.Add_Click({ Open-App })
$itemSep = $menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$itemExit = $menu.Items.Add('退出浮标')
$itemExit.Add_Click({ $form.Close() })
$picture.ContextMenuStrip = $menu
$form.ContextMenuStrip = $menu

# 恢复上次位置，否则放在屏幕右下角
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$form.Left = $screen.Right - $form.Width - 22
$form.Top = $screen.Bottom - $form.Height - 82
try{
  if(Test-Path $posFile){
    $parts = ((Get-Content $posFile -Raw) -replace "`r|`n", '').Split(',')
    if($parts.Count -eq 2){
      $x = [int]$parts[0]; $y = [int]$parts[1]
      $form.Left = [Math]::Max($screen.Left, [Math]::Min($x, $screen.Right - $form.Width))
      $form.Top = [Math]::Max($screen.Top, [Math]::Min($y, $screen.Bottom - $form.Height))
    }
  }
}catch{}

[System.Windows.Forms.Application]::Run($form)
