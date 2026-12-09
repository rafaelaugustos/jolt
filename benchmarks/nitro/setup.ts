import { initializeAndroid } from 'nitro-ui-cli/init-android'
import { initializeIOS } from 'nitro-ui-cli/init-ios'
const host = process.argv[2]
if (host !== 'react' && host !== 'vue') throw new Error('Expected react or vue.')
const press = process.argv[3] === 'kinetic-press'
const name = press ? 'KineticPress' : host === 'react' ? 'JoltReact' : 'JoltVue'
const id =
  (press ? 'org.rafaelaugusto.kineticpress.' : 'org.rafaelaugusto.jolt.nitro.') + host
const root = import.meta.dir
await initializeIOS({
  root,
  bundleIdentifier: id,
  displayName: press ? 'Kinetic Press' : name,
})
await initializeAndroid({ root, applicationId: id, name })
