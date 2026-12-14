import { readFileSync } from 'node:fs'
import { compileInteraction } from '../../dist/core/interaction-graph.js'
import { InteractionCore } from '../../dist/core/interaction-core.js'

const [fixture, name, parameters] = process.argv.slice(2)
const document = JSON.parse(readFileSync(fixture, 'utf8'))
const { packed } = compileInteraction(document, name, {
  parameters: JSON.parse(parameters),
})
const core = new InteractionCore(packed)
const tokens = readFileSync(0, 'utf8').trim().split(/\s+/).filter(Boolean)
const format = (value) => value.toPrecision(17)
const lines = [`P ${packed.length} ${packed.join(' ')}`]
const events = () => {
  const drained = core.drain()
  if (drained.length) lines.push(`E ${drained.map(format).join(' ')}`)
}
for (let at = 0; at < tokens.length;) {
  const command = tokens[at++]
  const int = () => Number.parseInt(tokens[at++])
  const num = () => Number(tokens[at++])
  if (command === 'c') core.contact(int(), int() !== 0, int() !== 0)
  else if (command === 'l') core.locate(int(), num(), num())
  else if (command === 'n') core.pinch(int(), num(), num())
  else if (command === 'o') core.rotate(int(), num(), num())
  else if (command === 't') core.to(int(), num(), num(), int() !== 0)
  else if (command === 'b') core.begin(int())
  else if (command === 'm') core.move(int(), num(), num(), num(), num())
  else if (command === 'e') core.end(int(), num(), num(), int() !== 0)
  else if (command === 'p') core.press(int(), int() !== 0)
  else if (command === 'x') core.cancel()
  else if (command === 'r') core.setReduced(int() !== 0)
  else if (command === 's') {
    const moving = core.step(num())
    events()
    const nodes = Array.from(
      { length: core.nodeCount },
      (_, i) => `${format(core.value(i))} ${format(core.velocity(i))}`,
    )
    lines.push(`S ${moving ? 1 : 0} ${core.frames} ${nodes.join(' ')}`.trimEnd())
    continue
  } else throw new Error(`Unknown command ${command}`)
  events()
}
process.stdout.write(lines.join('\n') + '\n')
