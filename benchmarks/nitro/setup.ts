import { initializeAndroid } from 'nitro-ui-cli/init-android'
import { initializeIOS } from 'nitro-ui-cli/init-ios'
const host = process.argv[2]
if (host !== 'react' && host !== 'vue') throw new Error('Expected react or vue.')
const name = host === 'react' ? 'JoltReact' : 'JoltVue'
const id = 'org.rafaelaugusto.jolt.nitro.' + host
const root = import.meta.dir
await initializeIOS({ root, bundleIdentifier: id, displayName: name })
await initializeAndroid({ root, applicationId: id, name })
