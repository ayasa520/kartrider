import {build} from 'esbuild'
import {kartRuntime} from './engine-plugin.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync} from 'node:fs'

export async function gameModule(exports='',name='test-sim'){
  mkdirSync('.cache',{recursive:true})
  const outfile=resolve('.cache/'+name+'.mjs')
  await build({
    stdin:{contents:`
      export * from './src/engine/core.js'
      export * from './src/engine/track.ts'
      ${exports}
    `,resolveDir:process.cwd()},
    platform:'node',target:'es2020',format:'esm',loader:{'.webp':'dataurl'},outfile,bundle:true,minify:true,plugins:[kartRuntime()]
  })
  return import(pathToFileURL(outfile))
}
