const { transformSync } = require('esbuild')

module.exports = function (source) {
  return transformSync(source, { loader: 'jsx', jsx: 'automatic', format: 'esm' }).code
}
