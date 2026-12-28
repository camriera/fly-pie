# Joins the sources into one self-contained HTML file.
import subprocess,glob,re,base64,sys,os
os.chdir(os.path.dirname(os.path.abspath(__file__))); dev='--dev' in sys.argv; small=not dev or '--min' in sys.argv
os.makedirs('build',exist_ok=True)
src=''.join(open(f).read()+'\n' for f in sorted(glob.glob('src/[0-9]*.js'))); page=open('src/page.html').read()
names=sorted(set(re.findall(r'\bTHREE\.([A-Za-z]\w+)',src)))
open('build/three-entry.js','w').write('export { '+', '.join(names)+' } from "three";')
subprocess.run(['node_modules/.bin/esbuild','build/three-entry.js','--bundle','--minify','--format=iife','--global-name=THREE','--legal-comments=inline','--outfile=build/three.js','--log-level=error'],check=True)
text=''.join(sorted(set(src+page)|set(map(chr,range(32,127)))))
open('build/chars.txt','w').write(text); css=''
F='node_modules/@fontsource/'
for fam,pk,w in [('DelaS','dela-gothic-one',400),('BokuS','yuji-boku',400),('DotS','dotgothic16',400),('ZenS','zen-kaku-gothic-new',500),('ZenS','zen-kaku-gothic-new',700)]:
  for sub,rng in (('latin','U+0-2FF,U+2000-206F'),('japanese','U+A5,U+2190-21FF,U+2212,U+25A0-26FF,U+3000-FFEF')):
    out=f'build/{pk}-{w}-{sub}.woff2'; inp=f'{F}{pk}/files/{pk}-{sub}-{w}-normal.woff2'
    subprocess.run(['pyftsubset',inp,'--text-file=build/chars.txt','--flavor=woff2','--output-file='+out],check=True,stderr=subprocess.DEVNULL)
    css+=f"@font-face{{font-family:{fam};font-weight:{w};src:url(data:font/woff2;base64,{base64.b64encode(open(out,'rb').read()).decode()}) format('woff2');unicode-range:{rng}}}\n"
three=open('build/three.js').read().replace('</script','<\\/script')
game='(() => {\n"use strict";\nconst DEV = '+('true' if dev else 'false')+';\n'+src+'})();'
if small: # the release is minified: smaller, and quicker to read for the browser. The dev build stays readable
  def tiny(code,kind): return subprocess.run(['node_modules/.bin/esbuild','--minify','--loader='+kind,'--target=es2022,chrome111,firefox115,safari16.4','--log-level=error'],input=code,capture_output=True,text=True,check=True).stdout.strip()
  game=tiny(game,'js'); page=re.sub(r'(<style>)(.*?)(</style>)',lambda m:m[1]+'/*FONTS*/'+tiny(m[2].replace('/*FONTS*/',''),'css')+m[3],page,count=1,flags=re.S)
html=page.replace('/*FONTS*/',css).replace('/*THREE*/',three).replace('/*GAME*/',game)
out=('build/dev-min.html' if small else 'build/dev.html') if dev else 'fly-pie.html'; open(out,'w').write(html); print(out,len(html)//1024,'KB',len(names),'three exports')
