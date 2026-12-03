# Native desktop motion acceptance

Build the Jolt package from the repository root, then install the optional platform runtime with `npm ci --prefix benchmarks/desktop-motion`. The examples use the compiled desktop entries. They exercise a real control, read its presentation during playback, replace its active animation, suspend during a fade and check disposal.

On a macOS GUI session with Node 22, run `node benchmarks/desktop-motion/appkit.mjs`. Supply a fresh MOV path to record the AppKit window. The host imports AppKit and QuartzCore before constructing a layer-backed view.

`appkit-recipes.mjs` and `windows-recipes.mjs` cover the grouped call. Each places a control without playback, reveals opacity and `y` under one handle after a delay with a cubic-bezier easing, reads the overshoot of a named spring, catches a moving track with a spring and checks that it keeps the incoming velocity, sets both scale axes, suspends and resumes the owner, switches reduced motion on during playback and halves the time scale. They take the same optional recording path. The AppKit script also posts the real `NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification` to the workspace notification centre before and after disposal.

`appkit-origin.mjs` and `windows-origin.mjs` check the pivot. On AppKit the script reads the presented layer frame every 12 ms while `scaleX`, `scale` and `rotate` play, resizes the view while it is scaled, switches to a top-left origin, and checks a view outside a window and one inside a flipped superview. It takes the same optional recording path. On Windows the script reads the transformed centre through `TransformToVisual` while scaled and rotated, before and after a resize, checks a top-left origin and that disposal restores the element's `RenderTransformOrigin`.

`appkit-instant.mjs` places a property without playback and starts an animation in the same turn. In an offscreen window, after a frame change, it reads the keyframes Core Animation received and checks that they start at the placed value. Then it plays the recorded demo: a number placed below its slot and a word placed to the left, each moving back in the same turn. It takes the same optional recording path. `windows-recipes.mjs` runs the same pair on Windows and reads `TranslateTransform.X` during playback.

The Windows example needs Node 22, Windows XAML Islands and a prepared host executable. From the repository root on Windows run the following commands.

```powershell
node benchmarks/desktop-motion/windows-host.mjs .local/runtime/node.exe
.local/runtime/node.exe benchmarks/desktop-motion/windows.mjs
.local/runtime/node.exe benchmarks/desktop-motion/windows-recipes.mjs
.local/runtime/node.exe benchmarks/desktop-motion/windows-origin.mjs
```

The hosted Windows workflow enables client animations on its disposable runner and supplies FFmpeg to capture the window. It also exercises immediate placement with reduced motion. Applications should respect the user's system preference.
