import ts from 'typescript'
import { join, basename, resolve } from 'node:path'
import { client, bench } from './kartsim.mjs'

// KartSim's generated modules also initialise thousands of menu/catalog entries
// at module scope. Limit those three modules to the declaration graph used by
// the stock kart, reset handler and chase camera. Copy each declaration verbatim,
// including its float constant order. Keep driving.js and all TS owners intact.
const generated = join(client, 'generated')
export function kartRuntime() {
  const files = ['driving.js','formats.js','vehicle.js','library.js'].map(f=>join(generated,f))
  files.push(join(bench,"kartenv.ts"))
  const program = ts.createProgram(files,{allowJs:true,noResolve:true,noLib:true,target:ts.ScriptTarget.ESNext})
  const checker = program.getTypeChecker()
  const wanted = {
    'vehicle.js': new Set(['pr','mL','wL','gL']),
    'formats.js': new Set(['Ol','zB']),
    'library.js': new Set(),
    'kartenv.ts':new Set(['KartAnimation']),
  }
  for (const s of program.getSourceFile(files[0]).statements) {
    if (!ts.isImportDeclaration(s)) continue
    const keep=wanted[basename(s.moduleSpecifier.text)]
    if (keep) for(const spec of s.importClause.namedBindings.elements) keep.add((spec.propertyName??spec.name).text)
  }

  function subset(path, exports) {
    const src=program.getSourceFile(path)
    const declarations=new Map()
    const keep=new Set()
    for(const s of src.statements) {
      if(ts.isImportDeclaration(s)) keep.add(s)
      if(ts.isVariableStatement(s)) {
        for(const d of s.declarationList.declarations) declarations.set(d.name.text,s)
      } else if (s.name) declarations.set(s.name.text,s)
    }
    function visit(n) {
      if(ts.isIdentifier(n)) {
        const owner=checker.getSymbolAtLocation(n)?.declarations?.[0]
        if (owner?.getSourceFile()===src && (owner.parent===src || owner.parent?.parent?.parent===src)){
          const s=declarations.get(n.text)
          if(s && !keep.has(s)) {keep.add(s); visit(s)}
        }
      }
      ts.forEachChild(n,visit)
    }
    for(const name of exports) {
      const s=declarations.get(name)
      if(s&&!keep.has(s)){keep.add(s);visit(s)}
    }
    // TS strips unused named imports when it emits JS.
    const body=src.statements.filter(s=>keep.has(s)).map(s=>s.getText(src)).join('\n')
    return body+'\nexport { '+[...exports].join(',')+' };'
  }
  return {name:'kartsim-driving',setup(b) {
    b.onResolve({filter:/^\.\/(action-space|finish-context)$/},args=>{
      if(args.importer.includes('/webclone/live/'))return {path:resolve(bench,args.path+'.ts')}
    })
    b.onResolve({filter:/\/(?:license-mission|license-item-race|hazard-traps|ai-race)$/},args=>{
      if (/\/timeattack\/driving-(loop|input-bridge)\.ts$/.test(args.importer))
        return {path:resolve('src/engine/solo-only.js')}
    })
    b.onLoad({filter:/\/(?:generated\/(formats|vehicle|library)\.js|bench\/kartenv\.ts)$/},({path})=>({
      contents:ts.transpile(subset(path,wanted[basename(path)]),{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ESNext}),loader:'js'
    }))
  }}
}
