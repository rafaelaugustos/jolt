import * as values from '../../src/web/entries/values.js'
import * as scroll from '../../src/web/entries/scroll.js'
import * as layout from '../../src/web/entries/layout.js'
import * as sharedLayout from '../../src/web/entries/shared-layout.js'
import * as lists from '../../src/web/entries/lists.js'
import * as reorder from '../../src/web/entries/reorder.js'
import * as gestures from '../../src/web/entries/gestures.js'
import * as press from '../../src/web/entries/press.js'
import * as bottomSheet from '../../src/web/entries/bottom-sheet.js'
import * as interactiveNavigation from '../../src/web/entries/interactive-navigation.js'
import * as sharedNavigation from '../../src/web/entries/shared-navigation.js'
import * as sensors from '../../src/web/entries/sensors.js'
import * as haptics from '../../src/web/entries/haptics.js'
import * as keyboard from '../../src/web/entries/keyboard.js'
import * as physics from '../../src/web/entries/physics.js'
import * as shapes from '../../src/web/entries/shapes.js'
import * as blur from '../../src/web/entries/blur.js'
import * as glass from '../../src/web/entries/glass.js'
import * as effects from '../../src/web/entries/effects.js'
import * as text from '../../src/web/entries/text.js'
import * as stroke from '../../src/web/entries/stroke.js'
import * as states from '../../src/web/entries/states.js'
import * as timeline from '../../src/web/entries/timeline.js'
import * as rig from '../../src/web/entries/rig.js'
import * as zoom from '../../src/web/entries/zoom.js'
import * as property from '../../src/web/entries/property.js'
import * as diagnostics from '../../src/web/entries/diagnostics.js'
import * as engine from '../../src/web/entries/engine.js'
import { sequence } from '../../src/web/sequence.js'

/** Every Web feature entry, for fixture pages driven from Playwright. */
export const features = {
  ...values,
  ...scroll,
  ...layout,
  ...sharedLayout,
  ...lists,
  ...reorder,
  ...gestures,
  ...press,
  ...bottomSheet,
  ...interactiveNavigation,
  ...sharedNavigation,
  ...sensors,
  ...haptics,
  ...keyboard,
  ...physics,
  ...shapes,
  ...blur,
  ...glass,
  ...effects,
  ...text,
  ...stroke,
  ...states,
  ...timeline,
  ...rig,
  ...zoom,
  ...property,
  ...diagnostics,
  ...engine,
  sequence,
}

declare global {
  var jolt: typeof features
}

export function exposeFeatures() {
  globalThis.jolt = features
}
