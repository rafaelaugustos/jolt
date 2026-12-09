import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The OS draws these static surfaces while the renderer starts. Jolt owns the intro after mount.
export function installLaunchSurface(root) {
  const source = fileURLToPath(new URL('.', import.meta.url))
  const android = join(root, 'android/app/src/main')
  const ios = join(root, 'ios/NitroUI')
  cpSync(join(source, 'res'), join(android, 'res'), { recursive: true })
  cpSync(join(source, 'Press.xcassets'), join(ios, 'Press.xcassets'), { recursive: true })
  const manifest = join(android, 'AndroidManifest.xml')
  const plist = join(ios, 'Info.plist')
  const replace = (file, pattern, replacement) => {
    const original = readFileSync(file, 'utf8')
    if (original.includes(replacement)) return
    if (!pattern.test(original))
      throw new Error('Unrecognized launch template in ' + file)
    writeFileSync(file, original.replace(pattern, replacement))
  }
  replace(
    manifest,
    /android:theme="@style\/NitroUITheme"/,
    'android:icon="@drawable/press_icon" android:theme="@style/PressTheme"',
  )
  replace(
    plist,
    /<key>UILaunchScreen<\/key>\s*<dict\s*\/>/,
    '<key>UILaunchScreen</key>\n\t<dict>\n\t\t<key>UIColorName</key>\n\t\t<string>PressInk</string>\n\t</dict>',
  )
}
